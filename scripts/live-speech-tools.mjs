import assert from "node:assert/strict";
import { InMemoryRunner, LlmAgent } from "@google/adk";
import {
  Gnani,
  Prisma,
  Timbre,
  transcriptionTool,
  synthesisTool,
} from "gnani-adk";
import { pacedFetch } from "./live-fetch.mjs";
const options = { fetch: pacedFetch },
  appName = "speech",
  userId = "local";
const runner = new InMemoryRunner({
  appName,
  agent: new LlmAgent({
    name: "reader",
    model: new Gnani("evon-v3.5", { ...options, reasoningEffort: "none" }),
    instruction:
      "Call the requested tool exactly once. Report its result in one English sentence.",
    tools: [
      transcriptionTool(new Prisma(options), "input.wav", {
        model: "prisma-v3.0",
        options: { language_code: "en-IN" },
      }),
      synthesisTool(new Timbre(options), "reply.wav", {
        model: "timbre-v2.5",
        language: "en-IN",
        voice: "Kaveri",
      }),
    ],
  }),
});
const { id: sessionId } = await runner.sessionService.createSession({
  appName,
  userId,
});
const key = { appName, userId, sessionId };
const response = await fetch("https://docs.gnani.ai/audio/samples/en-IN.wav");
assert(response.ok);
await runner.artifactService.saveArtifact({
  ...key,
  filename: "input.wav",
  artifact: {
    inlineData: {
      mimeType: "audio/wav",
      data: Buffer.from(await response.arrayBuffer()).toString("base64"),
    },
  },
});
async function turn(text, name) {
  const events = await Array.fromAsync(
    runner.runAsync({
      userId,
      sessionId,
      newMessage: { role: "user", parts: [{ text }] },
      runConfig: { maxLlmCalls: 4 },
    }),
  );
  const tool = events
    .flatMap((e) => e.content?.parts ?? [])
    .find((p) => p.functionResponse?.name === name)?.functionResponse;
  assert(tool && !tool.response?.error);
  return {
    tool: tool.response,
    answer:
      events
        .at(-1)
        ?.content?.parts?.filter((p) => !p.thought)
        .map((p) => p.text)
        .join("") ?? "",
  };
}
const heard = await turn(
  "Use transcribe_audio to tell me what is said in this recording.",
  "transcribe_audio",
);
assert.match(JSON.stringify(heard.tool), /help/i);
assert.match(heard.answer, /help|question|assist/i);
const spoken = await turn(
  "Use synthesize_audio to speak your previous answer in English.",
  "synthesize_audio",
);
assert.match(JSON.stringify(spoken.tool), /reply.wav/);
const saved = await runner.artifactService.loadArtifact({
  ...key,
  filename: "reply.wav",
});
const wav = Buffer.from(saved.inlineData.data, "base64");
assert.equal(wav.toString("ascii", 0, 4), "RIFF");
assert(wav.length > 3200);
console.log("Live ADK transcription and synthesis tools passed.");
