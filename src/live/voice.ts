import type { BaseLlmConnection, LlmRequest, LlmResponse } from "@google/adk";
import type { Blob as AudioBlob, Content } from "@google/genai";
import { Gnani, type EvonOptions } from "../llm/evon.js";
import { Prisma, type PrismaOptions } from "../stt/prisma.js";
import { Timbre, type TimbreOptions } from "../tts/timbre.js";

export interface VoiceOptions extends EvonOptions {
  transcription?: PrismaOptions;
  speech?: TimbreOptions;
}
type Input =
  | { content: Content; announce: boolean; signal: AbortSignal }
  | { partial: string }
  | { resume: true; signal: AbortSignal };
type Session = Awaited<ReturnType<Prisma["connect"]>>;

// A connection belongs to one runLive invocation. ADK sends history on open and
// sends back the results of functions it has executed.
export class GnaniVoice extends Gnani {
  readonly #voice: VoiceOptions;
  constructor(voice: VoiceOptions = {}) {
    super("evon-v3.5", voice);
    this.#voice = voice;
  }
  override async connect(request: LlmRequest): Promise<BaseLlmConnection> {
    const prisma = new Prisma(this.#voice),
      tts = new Timbre(this.#voice);
    const stt = this.#voice.transcription ?? { model: "prisma-v3.0" },
      speech = this.#voice.speech ?? { model: "timbre-v3.0" };
    const generate = this.generateContentAsync.bind(this);
    const history: Content[] = [];
    let turn = new AbortController(),
      socket: Session | undefined,
      inputRate: number | undefined,
      lastSegment: string | undefined;
    let failure: unknown;
    const lifetime = new AbortController();
    let inbox!: ReadableStreamDefaultController<Input>;
    const inputs = new ReadableStream<Input>(
      {
        start(c) {
          inbox = c;
        },
      },
      { highWaterMark: 16 },
    );
    function interrupt() {
      turn.abort();
      turn = new AbortController();
    }
    function close(error?: unknown) {
      if (lifetime.signal.aborted) return;
      failure = error;
      lifetime.abort();
      turn.abort();
      socket?.close();
      if (error) inbox.error(error);
      else inbox.close();
    }
    function put(item: Input) {
      if (lifetime.signal.aborted) return;
      if ((inbox.desiredSize ?? 0) <= 0) {
        close(new Error("Live input outpaced the consumer."));
        return;
      }
      inbox.enqueue(item);
    }
    async function listen(session: Session) {
      try {
        for await (const event of session.events) {
          if (event.type === "error")
            throw new Error("Prisma reported a transcription error.");
          if (event.type === "speech_start") {
            interrupt();
            continue;
          }
          if (event.type !== "transcript" || !event.text.trim()) continue;
          if (event.is_final === false) {
            put({ partial: event.text });
            continue;
          }
          if (event.segment_id && event.segment_id === lastSegment) continue;
          lastSegment = event.segment_id;
          interrupt();
          put({
            content: { role: "user", parts: [{ text: event.text }] },
            announce: true,
            signal: turn.signal,
          });
        }
        if (!lifetime.signal.aborted) close(new Error("Prisma disconnected."));
      } catch (err) {
        close(err);
      }
    }
    async function audio(blob: AudioBlob) {
      if (!blob.data) throw new Error("Missing PCM audio.");
      // DevTools 2.5 forwards browser blobs with the JSON spelling mime_type.
      const mimeType =
        blob.mimeType ??
        ("mime_type" in blob && typeof blob.mime_type === "string"
          ? blob.mime_type
          : "");
      const mime = /^audio\/pcm;\s*rate=(8000|16000|44100|48000)$/i.exec(
        mimeType,
      );
      if (!mime)
        throw new Error(
          "Expected mono PCM16 with audio/pcm;rate=<sample rate>.",
        );
      const rate = Number(mime[1]) as 8000 | 16000 | 44100 | 48000;
      if (inputRate !== undefined && rate !== inputRate)
        throw new Error("Input sample rate changed during the session.");
      if (!socket) {
        inputRate = rate;
        socket = await prisma.connect({
          ...stt,
          sampleRate: rate,
          abortSignal: lifetime.signal,
        });
        void listen(socket);
      }
      await socket.sendAudio(Buffer.from(blob.data, "base64"));
    }
    async function* speak(
      text: string,
      signal: AbortSignal,
    ): AsyncGenerator<LlmResponse> {
      signal.throwIfAborted();
      if (
        !text.trim() ||
        request.liveConnectConfig.responseModalities?.every(
          (m) => m !== "AUDIO",
        )
      )
        return;
      const rate = speech.audio_config?.sample_rate ?? 16000;
      const stream = await tts.stream(
        text,
        {
          ...speech,
          outputFormat: "pcm",
          audio_config: {
            ...speech.audio_config,
            sample_rate: rate,
            sample_width: 2,
            num_channels: 1,
          },
        },
        signal,
      );
      for await (const bytes of stream) {
        signal.throwIfAborted();
        yield {
          partial: true,
          content: {
            role: "model",
            parts: [
              {
                inlineData: {
                  mimeType: "audio/pcm;rate=" + rate,
                  data: Buffer.from(bytes).toString("base64"),
                },
              },
            ],
          },
        };
      }
    }
    async function* reply(signal: AbortSignal): AsyncGenerator<LlmResponse> {
      let pending = "";
      for await (const response of generate(
        { ...request, contents: history },
        true,
        signal,
      )) {
        signal.throwIfAborted();
        if (response.partial) {
          yield response;
          pending += (response.content?.parts ?? [])
            .filter((p) => !p.thought)
            .map((p) => p.text ?? "")
            .join("");
          while (pending.length) {
            const end = /[.!?।。！？](?:\s|$)/u.exec(pending);
            const size =
              end && end.index < 1800
                ? end.index + end[0].length
                : pending.length >= 1800
                  ? 1800
                  : 0;
            if (!size) break;
            const phrase = pending.slice(0, size);
            pending = pending.slice(size);
            yield* speak(phrase, signal);
          }
        } else if (response.content) {
          yield* speak(pending, signal);
          signal.throwIfAborted();
          history.push(response.content);
          const calling = response.content.parts?.some((p) => p.functionCall);
          yield { ...response, turnComplete: !calling };
        }
      }
    }
    return {
      async sendHistory(contents) {
        history.push(
          ...contents
            .map((c) => ({
              ...c,
              parts: c.parts?.filter((p) => !p.inlineData),
            }))
            .filter((c) => c.parts?.length),
        );
        if (history.at(-1)?.role === "user")
          put({ resume: true, signal: turn.signal });
      },
      async sendContent(content) {
        const announce = !content.parts?.some((p) => p.functionResponse);
        if (announce) interrupt();
        put({
          content,
          announce,
          signal: turn.signal,
        });
      },
      sendRealtime: audio,
      async sendActivityEnd() {
        await socket?.commit();
      },
      async sendActivityStart() {
        interrupt();
      },
      async *receive() {
        const reader = inputs.getReader();
        try {
          while (!lifetime.signal.aborted) {
            const { value, done } = await reader.read();
            if (done || lifetime.signal.aborted) break;
            if ("partial" in value) {
              yield {
                inputTranscription: { text: value.partial, finished: false },
                partial: true,
              };
              continue;
            }
            if ("content" in value) {
              history.push(value.content);
              if (value.announce) yield { content: value.content };
            }
            try {
              value.signal.throwIfAborted();
              yield* reply(value.signal);
            } catch (err) {
              if (lifetime.signal.aborted) break;
              if (!value.signal.aborted) throw err;
              yield { interrupted: true };
            }
          }
          if (failure) throw failure;
        } finally {
          reader.releaseLock();
          close();
        }
      },
      async close() {
        close();
      },
    };
  }
}
