import assert from "node:assert/strict";
import { Prisma } from "gnani-adk";
import { pacedFetch } from "./live-fetch.mjs";
const prisma = new Prisma({ fetch: pacedFetch });
const url = "https://docs.gnani.ai/audio/samples/en-IN.wav";
const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
assert(response.ok);
const wav = Buffer.from(await response.arrayBuffer());
const audio = new File([wav], "sample.wav", { type: "audio/wav" });
assert.equal(wav.toString("ascii", 0, 4), "RIFF");
function pcmData(wav) {
  for (let i = 12; i + 8 <= wav.length;) {
    const n = wav.readUInt32LE(i + 4);
    if (wav.toString("ascii", i, i + 4) === "data")
      return wav.subarray(i + 8, i + 8 + n);
    i += 8 + n + (n % 2);
  }
  throw new Error("Missing WAV data chunk.");
}
const expected = /help|question/i;
for (const model of ["prisma-v2.5", "prisma-v3.0"]) {
  const options = { language_code: "en-IN" };
  const rest = await prisma.transcribe(audio, { model, options });
  assert.match(rest.text, expected);
  console.log(model, "REST", rest.text);
  const socket = await prisma.connect({
    model,
    options,
    sampleRate: 16000,
    abortSignal: AbortSignal.timeout(30000),
  });
  try {
    await socket.sendAudio(pcmData(wav));
    await socket.commit();
    let verified = false;
    for await (const event of socket.events) {
      if (event.type === "error") throw new Error(event.message);
      if (
        event.type === "transcript" &&
        event.is_final !== false &&
        expected.test(event.text)
      ) {
        console.log(model, "WS", event.text);
        verified = true;
        break;
      }
    }
    assert(verified);
  } finally {
    socket.close();
  }
  const config = { model, language_code: "en-IN" };
  const batch = prisma.batch;
  const job = await batch.create(
    model === "prisma-v2.5"
      ? { config, urls: [url] }
      : { config, files: [audio] },
  );
  await batch.start(job.job_id);
  const done = await batch.wait(job.job_id, {
    abortSignal: AbortSignal.timeout(180000),
  });
  assert.equal(done.status, "COMPLETED");
  const page = await batch.files(job.job_id);
  assert.equal(page.data.length, 1);
  assert(page.data[0].transcript_url);
  const result = await batch.transcript(page.data[0].transcript_url);
  assert.match(result.full_transcript, expected);
  console.log(model, "batch", result.full_transcript);
}
