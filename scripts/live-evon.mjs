import assert from "node:assert/strict";
import {
  FunctionTool,
  InMemoryRunner,
  LlmAgent,
  StreamingMode,
} from "@google/adk";
import { z } from "zod";
import { Gnani } from "gnani-adk";
import { pacedFetch } from "./live-fetch.mjs";
const model = new Gnani("evon-v3.5", {
  reasoningEffort: "none",
  fetch: pacedFetch,
});
const appName = "live",
  userId = "local";
const runner = new InMemoryRunner({
  appName,
  agent: new LlmAgent({
    name: "clerk",
    model,
    instruction:
      "Reply in English. Always use lookup for a code. Use its exact result.",
    tools: [
      new FunctionTool({
        name: "lookup",
        description: "Look up the requested item code",
        parameters: z.object({ item: z.string() }),
        execute: ({ item }) => {
          assert.match(item, /tea/i);
          return { code: "KITE-739" };
        },
      }),
    ],
  }),
});
const session = await runner.sessionService.createSession({ appName, userId });
async function turn(text, stream = false) {
  return Array.fromAsync(
    runner.runAsync({
      userId,
      sessionId: session.id,
      newMessage: { role: "user", parts: [{ text }] },
      runConfig: {
        streamingMode: stream ? StreamingMode.SSE : StreamingMode.NONE,
        maxLlmCalls: 4,
      },
    }),
  );
}
const answer = (events) =>
  events
    .at(-1)
    ?.content?.parts?.filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("") ?? "";
const lookup = await turn("Look up the code for tea.", true);
assert(lookup.some((e) => e.content?.parts?.some((p) => p.functionResponse)));
assert.match(answer(lookup), /KITE-739/i);
const report = await turn(
  "Which item did I ask about? Answer in one English sentence.",
  true,
);

assert.match(answer(report), /tea/i);
assert(report.filter((e) => e.partial).length >= 2);
const structured = new InMemoryRunner({
  agent: new LlmAgent({
    name: "extract",
    model,
    outputSchema: {
      type: "OBJECT",
      properties: { quantity: { type: "INTEGER" } },
      required: ["quantity"],
    },
    instruction: "Extract the quantity.",
  }),
});
const result = await Array.fromAsync(
  structured.runEphemeral({
    userId,
    newMessage: { role: "user", parts: [{ text: "Three cups of tea" }] },
  }),
);
assert.deepEqual(JSON.parse(answer(result)), { quantity: 3 });
console.log(
  "Live ADK tool result, multi-turn streaming and structured output passed.",
);

// Verify rejection without sending the actual credential.
const invalid = new Gnani("evon-v3.5", {
  apiKey: "invalid-test-key",
  fetch: pacedFetch,
});
await assert.rejects(
  invalid
    .generateContentAsync({
      contents: [{ role: "user", parts: [{ text: "Hi" }] }],
      toolsDict: {},
      liveConnectConfig: {},
    })
    .next(),
  (e) => [401, 403].includes(e.status),
);
