![Gnani.ai and Google ADK confetti banner](https://raw.githubusercontent.com/ANAMASGARD/gnani-adk-js/main/docs/assets/gnani-google-adk-confetti-banner.png)

# Gnani ADK

Use Gnani Evon, Prisma and Timbre in server-side [Google ADK](https://github.com/google/adk-js) agents. This independent integration targets `@google/adk@2.5.0`. ADK executes tools and owns session history. The [Gnani speech SDK](https://github.com/ANAMASGARD/gnani-ai-sdk) handles speech protocols. No Google or Gemini key is needed.

| Model                | REST                     | SSE                      | WebSocket         | Batch                    |
| -------------------- | ------------------------ | ------------------------ | ----------------- | ------------------------ |
| Evon v3.5            | Chat, tools, JSON schema | Streaming chat and tools | —                 | —                        |
| Prisma v2.5 and v3.0 | Transcription            | —                        | PCM transcription | Multipart and public URL |
| Timbre v2.5 and v3.0 | Audio                    | Streaming audio          | Phrase synthesis  | —                        |

All 14 model and transport combinations have been exercised live. The additional large-file **presigned upload** endpoint returned HTTP 404 at job creation. Use multipart uploads or public URLs for batch work. Prisma documents finalized transcripts and speech-start events; interim word hypotheses are unavailable. See [validation results](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/docs/validation.md) and [Gnani's API documentation](https://docs.gnani.ai/llms.txt).

## Installation

Install `gnani-adk` with its tested Google ADK peer. Choose the command for your package manager.

```sh
npm install gnani-adk @google/adk@2.5.0
yarn add gnani-adk @google/adk@2.5.0
pnpm add gnani-adk @google/adk@2.5.0
bun add gnani-adk @google/adk@2.5.0
deno add npm:gnani-adk npm:@google/adk@2.5.0
```

Set `GNANI_API_KEY` on the server. Alternatively pass `apiKey` in the constructor options. The default host is `https://api.vachana.ai`. Only override `baseURL` with an endpoint you trust. HTTP requests accept cancellation and default to a 60-second timeout. Throttled GETs may retry within that deadline. Inference and job submissions are never automatically replayed.

## Run your first agent

Set `GNANI_API_KEY` in your shell and install the ADK CLI with `npm install --save-dev @google/adk-devtools@2.5.0`. Save the following as `agent.ts`.

```ts
import { LlmAgent } from "@google/adk";
import { Gnani } from "gnani-adk";

export const rootAgent = new LlmAgent({
  name: "assistant",
  model: new Gnani("evon-v3.5", { reasoningEffort: "none" }),
  instruction: "Answer in the user's language.",
});
```

```sh
npx adk run ./agent.ts --session-service-uri memory://
```

## Streaming text

```ts
import { InMemoryRunner, LlmAgent, StreamingMode } from "@google/adk";
import { Gnani } from "gnani-adk";

const agent = new LlmAgent({
  name: "assistant",
  model: new Gnani("evon-v3.5", { reasoningEffort: "none" }),
  instruction: "Reply in English.",
});
const runner = new InMemoryRunner({ agent });
for await (const event of runner.runEphemeral({
  userId: "local",
  newMessage: { role: "user", parts: [{ text: "Hello!" }] },
  runConfig: { streamingMode: StreamingMode.SSE },
})) {
  if (event.partial) {
    for (const part of event.content?.parts ?? []) {
      if (part.text && !part.thought) process.stdout.write(part.text);
    }
  }
}
```

The last event contains the assembled answer. Print incremental events or the final answer once. See the runnable [function tool](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/examples/tool-calling/agent.ts) and [structured output](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/examples/structured-output/agent.ts) agents. [The live test](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/scripts/live-evon.mjs) checks that ADK actually executes the function, sends its result to Evon, retains context and obtains valid JSON.

## Speech recognition

```ts
import { readFile } from "node:fs/promises";
import { Prisma, transcriptionTool } from "gnani-adk";

const prisma = new Prisma();
const options = {
  model: "prisma-v3.0",
  options: { language_code: "indic-auto" },
} as const;
const audio = new Blob([await readFile("recording.wav")], {
  type: "audio/wav",
});
const { text, language } = await prisma.transcribe(audio, options);
console.log(text, language);
const tool = transcriptionTool(prisma, "current-recording.wav", options);
```

REST accepts WAV, MP3, OGG, FLAC, AAC and M4A files of up to 30 seconds. Pass a locale for v2.5. Register the tool on an ADK agent after saving audio under the chosen session artifact name. Only text and metadata enter the model context.

For streaming, open `prisma.connect({model, sampleRate, options, abortSignal})`, send mono PCM16 with `await session.sendAudio(bytes)`, then `await session.commit()`. Read `session.events` for finalized text and close the session in a finally block. Use `session.updateSettings()` for documented mid-session updates. For batch, use `prisma.batch.create()`, `start()`, `wait()`, `files()` and `transcript()`. Listing, cancellation and signed uploads are also exposed. [The recorded-audio example](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/scripts/live-prisma.mjs) demonstrates both transports and both model generations.

## Speech synthesis

```ts
import { writeFile } from "node:fs/promises";
import { Timbre } from "gnani-adk";

const tts = new Timbre();
const options = {
  model: "timbre-v3.0",
  voice: "Arko",
  language: "en-IN",
} as const;
await writeFile("hello.wav", await tts.synthesize("Hello!", options));
for await (const chunk of await tts.stream("Hello!", {
  ...options,
  outputFormat: "pcm",
})) {
  console.log("Received PCM samples:", chunk.byteLength / 2);
}
```

The exported `voices` catalog has 42 v2.5 voices and 34 v3.0 voices. All v2.5 voices speak the ten supported languages. Use [Gnani’s per-voice language recommendations](https://docs.gnani.ai/api/TTS/available-voices#timbre-v2-5-voices) to select a voice for a particular language. v3.0 also accepts inline audio tags. Use `tts.connect(signal)` for a reusable WebSocket. Send complete phrases of up to 2,048 characters with `socket.synthesize(text, options)` and drain each audio stream before sending the next phrase. Close the socket in a finally block. See [all three synthesis transports](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/scripts/live-timbre.mjs) and [an ADK agent using both speech tools](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/scripts/live-speech-tools.mjs). The synthesis tool saves WAV audio as a versioned session artifact.

## Live voice

[The voice agent](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/examples/voice-agent/agent.ts) uses `GnaniVoice` with ADK's native `Runner.runLive()`. A user turn goes through Prisma, Evon and ADK tools, then Timbre streams the spoken answer. Pass a `LiveRequestQueue` to the runner. Send base64 mono PCM16 at capture speed with `queue.sendRealtime({mimeType: "audio/pcm;rate=16000", data})`. Use `sendActivityEnd()` for explicit commit, `sendActivityStart()` for interruption, and `close()` on teardown. Discard queued playback when the runner reports an interruption. Reply events carry PCM in `inlineData`. The model has no native speech modality or server-side session resumption.

Run [the recorded two-turn example](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/scripts/live-voice.mjs) without a microphone. To try the browser UI, run `npm run build && npm run web -- examples --session-service-uri memory://`, select **voice-agent** and press the call button. For CLI text chat use `npx adk run examples/chat-agent/agent.ts --session-service-uri memory://`. Use an isolated shell environment containing the Gnani credential.

## Development

Use Node 24.11+ or 26 for development. The tested Node consumer baseline is 22.18.0. Keep one npm lockfile.

```sh
npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm pack --dry-run
npm pack
npm run test:compat -- npm gnani-adk-0.1.0.tgz
```

Replace the manager with `yarn`, `pnpm`, `bun` or `deno` to exercise its clean consumer. Add `--live` to exercise actual chat, REST speech and speech streaming. The pnpm fixture disables optional transitive install scripts. The Deno fixture serves the tarball from an isolated loopback registry. Set a server-side key and install FFmpeg before running `npm run test:e2e:live`. These sequential checks make billable calls. Ordinary tests and PR CI require no credentials.

## Release

On explicit authorization, review [the release steps](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/docs/release.md). No push, PR or tag publishes the package automatically.

[Apache-2.0](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/LICENSE).
