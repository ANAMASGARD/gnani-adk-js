import {
  BaseLlm,
  type LlmRequest,
  type LlmResponse,
  type BaseLlmConnection,
} from "@google/adk";
import { FinishReason } from "@google/genai";
import { EventSourceParserStream } from "eventsource-parser/stream";
import { z } from "zod";
import { settings, type GnaniOptions } from "../shared/config.js";
import { chatRequest } from "./request.js";

const delta = z.object({
  content: z.string().nullish(),
  reasoning: z.string().nullish(),
  tool_calls: z
    .array(
      z.object({
        index: z.number().int().nonnegative().optional(),
        id: z.string().nullish(),
        function: z
          .object({
            name: z.string().nullish(),
            arguments: z.string().nullish(),
          })
          .nullish(),
      }),
    )
    .nullish(),
});
const packet = z.object({
  choices: z.array(
    z.object({
      finish_reason: z.string().nullish(),
      delta: delta.optional(),
      message: delta.optional(),
    }),
  ),
  usage: z
    .object({
      prompt_tokens: z.number(),
      completion_tokens: z.number(),
      total_tokens: z.number(),
    })
    .nullish(),
});
export interface EvonOptions extends GnaniOptions {
  reasoningEffort?: "none" | "minimal" | "low" | "medium" | "high";
}

export class Gnani extends BaseLlm {
  static override readonly supportedModels = [/^evon-v3\.5$/];
  readonly #options: EvonOptions;
  constructor(
    model: "evon-v3.5" | { model: string } = "evon-v3.5",
    options: EvonOptions = {},
  ) {
    const name = typeof model === "string" ? model : model.model;
    if (name !== "evon-v3.5") throw new Error("Unsupported Evon model.");
    super({ model: name });
    this.#options = options;
  }

  async *generateContentAsync(
    req: LlmRequest,
    stream = false,
    abortSignal?: AbortSignal,
  ): AsyncGenerator<LlmResponse, void> {
    const config = settings(this.#options);
    const chat = chatRequest(req);
    const body = {
      ...chat,
      stream,
      stream_options: stream ? { include_usage: true } : undefined,
      reasoning_effort: chat.reasoning_effort ?? this.#options.reasoningEffort,
    };
    const response = await config.request(
      config.baseURL + "/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "x-api-key-id": config.key(),
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
        signal:
          req.config?.abortSignal && abortSignal
            ? AbortSignal.any([req.config.abortSignal, abortSignal])
            : (req.config?.abortSignal ?? abortSignal),
      },
    );
    let text = "",
      thought = "",
      finish: string | undefined,
      usage: LlmResponse["usageMetadata"];
    const calls = new Map<number, { id: string; name: string; args: string }>();
    function consume(raw: unknown) {
      const { choices, usage: u } = packet.parse(raw);
      if (u)
        usage = {
          promptTokenCount: u.prompt_tokens,
          candidatesTokenCount: u.completion_tokens,
          totalTokenCount: u.total_tokens,
        };
      const c = choices[0],
        d = c?.delta ?? c?.message;
      if (c?.finish_reason) finish = c.finish_reason;
      text += d?.content ?? "";
      if (req.config?.thinkingConfig?.includeThoughts !== false)
        thought += d?.reasoning ?? "";
      for (const [i, call] of (d?.tool_calls ?? []).entries()) {
        const k = call.index ?? i,
          acc = calls.get(k) ?? { id: "", name: "", args: "" };
        acc.id += call.id ?? "";
        acc.name += call.function?.name ?? "";
        acc.args += call.function?.arguments ?? "";
        calls.set(k, acc);
      }
      return d;
    }
    if (stream) {
      if (
        !response.body ||
        !response.headers.get("content-type")?.startsWith("text/event-stream")
      ) {
        await response.body?.cancel();
        throw new Error("Expected an Evon event stream.");
      }
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .pipeThrough(new EventSourceParserStream({ maxBufferSize: 2 ** 20 }))
        .getReader();
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) throw new Error("Evon stream closed before [DONE].");
          if (value.data === "[DONE]") break;
          const payload: unknown = JSON.parse(value.data);
          if (payload && typeof payload === "object" && "error" in payload)
            throw new Error("Evon reported an error during streaming.");
          const d = consume(payload);
          if (d?.content)
            yield {
              content: { role: "model", parts: [{ text: d.content }] },
              partial: true,
            };
        }
      } finally {
        await reader.cancel();
        reader.releaseLock();
      }
    } else consume(await response.json());
    if (!finish) throw new Error("Evon returned no finish reason.");
    const parts: NonNullable<LlmResponse["content"]>["parts"] = [];
    if (thought) parts.push({ thought: true, text: thought });
    if (text) parts.push({ text });
    for (const { id, name, args } of calls.values()) {
      if (!name || !id || !args.trim())
        throw new Error("Incomplete Evon tool call.");
      parts.push({
        functionCall: {
          id,
          name,
          args: z.record(z.string(), z.unknown()).parse(JSON.parse(args)),
        },
      });
    }
    yield {
      content: { role: "model", parts },
      usageMetadata: usage,
      turnComplete: true,
      finishReason:
        finish === "length"
          ? FinishReason.MAX_TOKENS
          : finish === "content_filter"
            ? FinishReason.SAFETY
            : ["stop", "tool_calls"].includes(finish)
              ? FinishReason.STOP
              : FinishReason.OTHER,
    };
  }

  async connect(_request: LlmRequest): Promise<BaseLlmConnection> {
    throw new Error(
      "Evon is a text model. Use runAsync for text or streaming.",
    );
  }
}
