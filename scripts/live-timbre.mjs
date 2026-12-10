import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { Timbre } from "gnani-adk";
import { pacedFetch } from "./live-fetch.mjs";
const timbre = new Timbre({ fetch: pacedFetch });
const text = "Hello, the weather is nice today.";
function decode(bytes, format) {
  const flags =
    format === "pcm" ? ["-f", "s16le", "-ar", "16000", "-ac", "1"] : [];
  const run = spawnSync(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      ...flags,
      "-i",
      "pipe:0",
      "-f",
      "s16le",
      "-ac",
      "1",
      "-ar",
      "16000",
      "pipe:1",
    ],
    { input: bytes },
  );
  assert.equal(run.status, 0, run.stderr?.toString());
  assert(run.stdout.length > 3200);
  let power = 0;
  for (let i = 0; i < run.stdout.length; i += 2)
    power += run.stdout.readInt16LE(i) ** 2;
  assert(Math.sqrt((2 * power) / run.stdout.length) > 20);
}
async function verify(stream) {
  const chunks = await Array.fromAsync(stream);
  assert(chunks.length > 1);
  decode(Buffer.concat(chunks), "pcm");
}
for (const model of ["timbre-v2.5", "timbre-v3.0"]) {
  const opts = {
    model,
    voice: model.endsWith("2.5") ? "Kaveri" : "Arko",
    language: "en-IN",
    audio_config: { sample_rate: 16000 },
  };
  decode(await timbre.synthesize(text, opts), "wav");
  console.log(model, "REST WAV decoded");
  await verify(await timbre.stream(text, { ...opts, outputFormat: "pcm" }));
  console.log(model, "SSE PCM decoded");
  await delay(1500);
  const ws = await timbre.connect(AbortSignal.timeout(30000));
  try {
    await verify(await ws.synthesize(text, { ...opts, outputFormat: "pcm" }));
    console.log(model, "WebSocket PCM decoded");
  } finally {
    ws.close();
  }
  await delay(1500);
}
