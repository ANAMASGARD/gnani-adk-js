import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { InMemoryRunner, LlmAgent, StreamingMode } from "@google/adk";
import { Gnani, Prisma, Timbre } from "gnani-adk";

const live = process.argv.includes("--live");
const offlineFetch = async (_url, init) => {
  const body = JSON.parse(String(init.body));
  assert.equal(body.stream, true);
  assert.equal(body.model, "evon-v3.5");
  const events = ["New ", "Delhi"].map((content) => ({
    choices: [{ delta: { content } }],
  }));
  events.push({ choices: [{ delta: {}, finish_reason: "stop" }] });
  return new Response(
    events.map((e) => "data: " + JSON.stringify(e) + "\n\n").join("") +
      "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  );
};
const options = live ? {} : { apiKey: "offline", fetch: offlineFetch };
const model = new Gnani("evon-v3.5", { ...options, reasoningEffort: "none" });
const runner = new InMemoryRunner({
  agent: new LlmAgent({
    name: "assistant",
    model,
    instruction: "Answer briefly in English.",
  }),
});
const events = await Array.fromAsync(
  runner.runEphemeral({
    userId: "consumer",
    newMessage: {
      role: "user",
      parts: [{ text: "What is the capital city of India?" }],
    },
    runConfig: { streamingMode: StreamingMode.SSE },
  }),
);
assert(events.some((e) => e.partial));
assert.match(
  events
    .at(-1)
    ?.content?.parts?.filter((p) => !p.thought)
    .map((p) => p.text)
    .join("") ?? "",
  /delhi/i,
);
await runner.close();
const prisma = new Prisma(options),
  tts = new Timbre(options);
if (live) {
  const speech = {
    model: "timbre-v3.0",
    voice: "Arko",
    language: "en-IN",
    audio_config: { sample_rate: 16000 },
  };
  const phrase =
    "Hello, how can I help you today? Please tell me your question.";
  const wav = await tts.synthesize(phrase, speech);
  const result = await prisma.transcribe(
    new Blob([wav], { type: "audio/wav" }),
    { model: "prisma-v3.0", options: { language_code: "en-IN" } },
  );
  assert.match(result.text, /help|question/i);
  await new Promise((r) => setTimeout(r, 1500));
  const audio = await Array.fromAsync(
    await tts.stream(phrase, { ...speech, outputFormat: "pcm" }),
  );
  assert(audio.length > 1);
  const socket = await prisma.connect({
    model: "prisma-v3.0",
    options: { language_code: "en-IN" },
    abortSignal: AbortSignal.timeout(30000),
  });
  try {
    await socket.sendAudio(Buffer.concat(audio));
    await socket.commit();
    let verified = false;
    for await (const e of socket.events) {
      if (e.type === "error") throw new Error(e.message);
      if (e.type === "transcript" && e.is_final !== false) {
        assert.match(e.text, /help|question/i);
        verified = true;
        break;
      }
    }
    assert(verified);
  } finally {
    socket.close();
  }
}
console.log(
  live
    ? "Packed live chat, speech and streaming passed."
    : "Packed offline ADK runner passed.",
);
