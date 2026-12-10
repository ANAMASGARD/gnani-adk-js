# gnani-adk

An independent Gnani AI integration for Google ADK on the server. This development version supports Evon v3.5 chat, streaming, ADK function calls and structured output. Use Node 24.11+ for development and ADK 2.5.0. The package is private pending release.

Set `GNANI_API_KEY` in the server environment. No Google API key is required. Pass `new Gnani("evon-v3.5", { apiKey, baseURL, timeoutMs, reasoningEffort })` to override defaults. Only supply a trusted API endpoint.

```ts
import { InMemoryRunner, LlmAgent } from "@google/adk";
import { Gnani } from "gnani-adk";
const agent = new LlmAgent({ name: "assistant", model: new Gnani("evon-v3.5"), instruction: "Reply in English." });
const runner = new InMemoryRunner({ agent });
for await (const event of runner.runEphemeral({ userId: "local", newMessage: { role: "user", parts: [{ text: "Hello!" }] } })) {
  for (const part of event.content?.parts ?? []) if (!part.thought && part.text) console.log(part.text);
}
```

Run `npm ci`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build`. After building, run `node scripts/live-evon.mjs` to exercise a real streaming tool call, session history and schema-constrained output. The script makes billable requests. See [the CLI example](examples/chat-agent/agent.ts), [Gnani's API](https://docs.gnani.ai/api/LLM/overview) and [Google ADK](https://github.com/google/adk-js).

[Apache-2.0](LICENSE).

## Prisma speech recognition

Both Prisma models accept WAV, MP3, OGG, FLAC, AAC and M4A recordings of up to 30 seconds over REST. Supply a Blob or File with its audio MIME type. For longer recordings use batch. The server checks the duration. Select an explicit locale for v2.5 or use indic-auto with v3.0.

```ts
import { Prisma, transcriptionTool } from "gnani-adk";
const prisma = new Prisma();
const options = { model: "prisma-v3.0", options: { language_code: "indic-auto" } } as const;
const transcript = await prisma.transcribe(audioBlob, options);
const tool = transcriptionTool(prisma, "current-recording.wav", options);
```

Register the tool on an ADK agent after saving audio under that artifact name in its session. Only the transcript and metadata reach the model. Prisma's WebSocket accepts paced mono PCM16 audio, returns transcript events, and supports explicit commit and settings updates. The [working example](scripts/live-prisma.mjs) covers both WebSocket generations and URL and file batch jobs from creation to transcript download. The batch client also exposes list, get, cancel and presigned upload. Poll waits are bounded and accept an abort signal.

The documented large-file presigned job endpoint returned HTTP 404 during live verification. Both ordinary batch input methods completed. Use one of those while presigned job creation is unavailable.

## Timbre speech synthesis

```ts
import { Timbre } from "gnani-adk";
const tts = new Timbre();
const options = { model: "timbre-v3.0", voice: "Arko", language: "en-IN" } as const;
const wav = await tts.synthesize("Hello!", options);
const audio = await tts.stream("Hello!", { ...options, outputFormat: "pcm" });
for await (const chunk of audio) await playPCM(chunk); // application playback
```

Use `await tts.connect(signal)` for a reusable WebSocket. Send a complete phrase with `socket.synthesize(text, options)`, drain its audio stream, then send the next phrase. Close the socket in a finally block. Each request accepts up to 2,048 characters. The exported `voices` catalog is grouped by model. See the [REST, SSE and WebSocket example](scripts/live-timbre.mjs) and [runnable ADK speech tool example](scripts/live-speech-tools.mjs).
