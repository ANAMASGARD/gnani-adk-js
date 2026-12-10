import { expect, it } from "vitest";
import { FunctionTool, InMemoryRunner, LlmAgent } from "@google/adk";
import { Gnani } from "../../src/index.js";
import { z } from "zod";

it.each([
  [0, "none", undefined],
  [-1, "low", undefined],
  [256, "low", 256],
] as const)(
  "translates ADK thinking budget %i into Evon settings",
  async (thinkingBudget, effort, budget) => {
    const model = new Gnani("evon-v3.5", {
      apiKey: "test",
      reasoningEffort: "low",
      fetch: async (_url, init) => {
        const body = JSON.parse(String(init?.body));
        expect(body.reasoning_effort).toBe(effort);
        expect(body.reasoning_budget).toBe(budget);
        return Response.json({
          choices: [
            {
              message: { content: "answer", reasoning: "internal" },
              finish_reason: "stop",
            },
          ],
        });
      },
    });
    const { value } = await model
      .generateContentAsync({
        contents: [],
        toolsDict: {},
        liveConnectConfig: {},
        config: { thinkingConfig: { thinkingBudget, includeThoughts: false } },
      })
      .next();
    expect(value).toMatchObject({ content: { parts: [{ text: "answer" }] } });
  },
);

it("requires an explicit argument object before returning a tool call", async () => {
  const model = new Gnani("evon-v3.5", {
    apiKey: "explicit-test-key",
    fetch: async () =>
      Response.json({
        choices: [
          {
            message: { tool_calls: [{ id: "one", function: { name: "run" } }] },
            finish_reason: "tool_calls",
          },
        ],
      }),
  });
  expect(JSON.stringify(model)).not.toContain("explicit-test-key");
  await expect(
    model
      .generateContentAsync({
        contents: [],
        toolsDict: {},
        liveConnectConfig: {},
      })
      .next(),
  ).rejects.toThrow("Incomplete Evon tool call");
});

it("preserves an ADK tool call, result and system instruction across requests", async () => {
  let round = 0;
  const model = new Gnani("evon-v3.5", {
    apiKey: "test",
    fetch: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      expect(body.messages[0].content).toContain("Use lookup");
      const tool = {
        id: "call_1",
        type: "function",
        function: { name: "lookup", arguments: '{"item":"tea"}' },
      };
      if (!round++)
        expect(body.tools[0].function.parameters.properties.item.type).toBe(
          "string",
        );
      else
        expect(body.messages.at(-1)).toMatchObject({
          role: "tool",
          tool_call_id: "call_1",
          content: expect.stringContaining("R42"),
        });
      return Response.json({
        choices: [
          round === 1
            ? { message: { tool_calls: [tool] }, finish_reason: "tool_calls" }
            : { message: { content: "R42" }, finish_reason: "stop" },
        ],
      });
    },
  });
  const runner = new InMemoryRunner({
    agent: new LlmAgent({
      name: "shop",
      model,
      instruction: "Use lookup",
      tools: [
        new FunctionTool({
          name: "lookup",
          description: "Find code",
          parameters: z.object({ item: z.string() }),
          execute: ({ item }) => {
            expect(item).toBe("tea");
            return { code: "R42" };
          },
        }),
      ],
    }),
  });
  const events = await Array.fromAsync(
    runner.runEphemeral({
      userId: "tester",
      newMessage: { role: "user", parts: [{ text: "Find tea" }] },
    }),
  );
  expect(events.at(-1)?.content?.parts?.[0].text).toBe("R42");
  expect(round).toBe(2);
});

it("assembles fragmented UTF-8, indexed tool calls and usage without speaking reasoning", async () => {
  const chunks = [
    {
      choices: [
        {
          delta: {
            reasoning: "private",
            content: "न",
            tool_calls: [
              {
                index: 0,
                id: "aa",
                function: { name: "lookup", arguments: '{"a"' },
              },
            ],
          },
        },
      ],
    },
    {
      choices: [
        {
          delta: { tool_calls: [{ index: 0, function: { arguments: ":1}" } }] },
          finish_reason: "tool_calls",
        },
      ],
    },
    {
      choices: [],
      usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 },
    },
  ];
  const bytes = new TextEncoder().encode(
    chunks.map((c) => "data: " + JSON.stringify(c) + "\r\n\r\n").join("") +
      "data: [DONE]\n\n",
  );
  const model = new Gnani("evon-v3.5", {
    apiKey: "test",
    fetch: async () =>
      new Response(
        new ReadableStream({
          start(c) {
            for (const b of bytes) c.enqueue(Uint8Array.of(b));
            c.close();
          },
        }),
        { headers: { "content-type": "text/event-stream" } },
      ),
  });
  const events = await Array.fromAsync(
    model.generateContentAsync(
      { contents: [], toolsDict: {}, liveConnectConfig: {} },
      true,
    ),
  );
  expect(events[0].content?.parts).toEqual([{ text: "न" }]);
  expect(events.at(-1)).toMatchObject({
    usageMetadata: { totalTokenCount: 8 },
    content: {
      parts: [
        { thought: true, text: "private" },
        { text: "न" },
        { functionCall: { id: "aa", args: { a: 1 } } },
      ],
    },
  });
});

it("surfaces throttling without retrying billable requests", async () => {
  let calls = 0;
  const model = new Gnani("evon-v3.5", {
    apiKey: "secret",
    fetch: async () => {
      calls++;
      return new Response("secret", {
        status: 429,
        headers: { "retry-after": "5" },
      });
    },
  });
  await expect(
    model
      .generateContentAsync({
        contents: [],
        liveConnectConfig: {},
        toolsDict: {},
      })
      .next(),
  ).rejects.toMatchObject({
    status: 429,
    retryAfter: "5",
    message: "Gnani request failed (HTTP 429)",
  });
  expect(calls).toBe(1);
});

it("refuses multimodal input before inference and rejects truncated SSE", async () => {
  let requests = 0;
  const model = new Gnani("evon-v3.5", {
    apiKey: "test",
    fetch: async () => {
      requests++;
      return new Response(
        'data: {"choices":[{"delta":{"content":"half"}}]}\n\n',
        { headers: { "content-type": "text/event-stream" } },
      );
    },
  });
  const req = { contents: [], liveConnectConfig: {}, toolsDict: {} };
  await expect(
    model
      .generateContentAsync({
        ...req,
        contents: [
          {
            role: "user",
            parts: [{ inlineData: { mimeType: "audio/wav", data: "AAAA" } }],
          },
        ],
      })
      .next(),
  ).rejects.toThrow("only accepts text");
  expect(requests).toBe(0);
  await expect(
    Array.fromAsync(model.generateContentAsync(req, true)),
  ).rejects.toThrow("before [DONE]");
});
