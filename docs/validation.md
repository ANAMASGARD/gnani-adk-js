# Validation on 11 December 2026

## gnani-adk 0.1.2 with Google ADK 2.6.0

A fresh npm project installed the release tarball alongside `@google/adk@2.6.0` and matching devtools. All six live test scripts passed against that installation.

- Evon v3.5 streamed a multi-turn conversation, used an ADK tool result and returned schema-constrained JSON.
- Prisma v2.5 and v3.0 recognized the expected words over REST and WebSocket. Public-URL and multipart batch jobs completed.
- Timbre v2.5 and v3.0 returned non-silent audio over REST, SSE and WebSocket. FFmpeg decoded all six outputs.
- The ADK speech tools transcribed and synthesized session artifacts. Both speech generations completed two recorded voice turns with a tool call and recall. An interrupted session discarded stale audio and answered its next turn.

Formatting, lint, type checking, all 20 offline tests and the production build passed. Fresh npm, Yarn, pnpm, Bun and Deno consumers ran the tarball with ADK 2.6.0. A separate npm consumer ran it with ADK 2.5.0. Deno initially held the new ADK release under its 24-hour dependency-age rule. The temporary release test project exempts its explicitly pinned Google ADK dependency.

### Public release verification

On December 11, 2026, npm published [gnani-adk 0.1.2](https://www.npmjs.com/package/gnani-adk/v/0.1.2) under the `latest` tag. The [GitHub release workflow](https://github.com/ANAMASGARD/gnani-adk-js/actions/runs/48726219300) passed its tests and received HTTP 404 on upload. The npm CLI staged the tested tarball, and a maintainer approved it. Both the staged download and the public tarball matched the tested archive byte for byte. The public tarball also matched its registry SHA-512 digest.

An empty npm project with a fresh cache installed `gnani-adk@0.1.2`, `@google/adk@2.6.0` and `@google/adk-devtools@2.6.0` from the public registry. The README agent answered “Paris” through the ADK CLI. In a separate live voice session, Prisma heard the recorded question about Japan, Evon answered and Timbre returned 3.28 seconds of 16 kHz audio. A separate Prisma v3.0 REST request transcribed that audio as “The capital city of Japan is Tokyo, Japan.”

## Initial release coverage with Google ADK 2.5.0

Tests used the published `@google/adk@2.5.0`, matching devtools, `gnani-ai@0.2.2`, TypeScript 7.0.2 and Vitest 5.1.2. The Gnani documentation MCP search, [API index](https://docs.gnani.ai/llms.txt), [capability matrix](https://docs.gnani.ai/api/introduction/capability-matrix), [voice catalog](https://docs.gnani.ai/api/TTS/available-voices), installed SDK declarations and runner source were checked. The JavaScript SDK calls a model's BaseLlmConnection directly. Its public interface does not require a Python CascadeLive port. Gnani's separate inference MCP server also transcribed the official English WAV with Prisma v3.0 and returned the expected words.

| Component            | Live result                                                                                                                                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evon v3.5 REST       | ADK extracted schema-constrained JSON. A deliberately invalid test credential was rejected.                                                                                                                                      |
| Evon v3.5 SSE        | The runner emitted incremental text, executed a registered function, sent back its result, used its returned code and recalled the previous user's item.                                                                         |
| Prisma v2.5          | REST, WebSocket and URL batch each returned the expected words from the official English sample.                                                                                                                                 |
| Prisma v3.0          | REST, WebSocket and multipart batch each returned the expected words from the same sample.                                                                                                                                       |
| Batch job management | Creation, start, polling, listing, file retrieval, transcript download and cancellation exercised. Signed PUT tested offline. The provider returned HTTP 404 for presigned job creation.                                         |
| Timbre v2.5 and v3.0 | Both returned WAV via REST and incremental PCM via SSE and WebSocket. FFmpeg decoded each response. Checks required actual non-silent samples.                                                                                   |
| ADK speech tools     | Evon invoked transcription on an application-selected session artifact, understood the text, and used synthesis to save a playable WAV. The model received the artifact name and version.                                        |
| ADK live runner      | Two recorded voice turns per generation, including a tool invocation and a follow-up answered from history. A separate live test interrupted audio output, rejected stale playback and completed a new turn in the same session. |
| ADK CLI and web      | CLI replay and Chrome web chat produced real Evon answers. Chrome's call button streamed an official recording via a virtual microphone and received reply PCM. A physical microphone/speaker pair was not tested.               |

## Presigned batch investigation

Using the same credential and host, listing ordinary jobs returned HTTP 200. The unmodified JSON example from [Gnani’s create-job documentation](https://docs.gnani.ai/api/STTBatch/Create_Job#presigned-upload-large-files) returned HTTP 404 with `Not Found` before it issued an upload URL. The adapter sent the same method, path, authentication, content type and JSON and also received HTTP 404. There is no verified alternate path or client-side fix. Use the ordinary multipart route for small files or a downloadable HTTPS URL for larger recordings. The adapter does not automatically create another job after failure.

## Clean packed consumers

Each consumer installed a local npm tarball in an empty directory, resolved both TypeScript declaration entry points under NodeNext and ran an ADK agent in streaming mode. Live checks included Evon chat, a REST Timbre-to-Prisma round trip and a Timbre SSE-to-Prisma WebSocket round trip. Node consumers also loaded the CommonJS entry point. A separate clean npm consumer used CommonJS for both ADK and this library and passed the same offline and live runner and speech checks.

| Installer    | Runtime used for live checks | Install and imports | Declarations | Live runner and speech |
| ------------ | ---------------------------- | ------------------- | ------------ | ---------------------- |
| npm 11.21.3  | Node 26.14.0                 | Passed              | Passed       | Passed                 |
| Yarn 1.22.22 | Node 26.14.0                 | Passed              | Passed       | Passed                 |
| pnpm 11.25.0 | Node 26.14.0                 | Passed              | Passed       | Passed                 |
| Bun 1.4.0    | Bun 1.4.0                    | Passed              | Passed       | Passed                 |
| Deno 2.9.4   | Deno 2.9.4                   | Passed              | Passed       | Passed                 |

An npm consumer also ran offline on Node 22.18.0. Node 24.24.0 and 26.14.0 ran the development tests. pnpm 11 initially rejected unapproved optional transitive build scripts, then passed with `--ignore-scripts`. No machine-wide approvals were changed. Deno's file dependency handling links a tarball as a directory, so its test serves the same unmodified bytes through an ephemeral local npm registry.

## Recorded timing

One sequential two-turn run produced the observations below, in milliseconds. The first turn included a tool call. The final transcript and end-to-end values start when the recording is queued and include real-time audio delivery. The Evon and Timbre columns start at their respective request calls and include any delay inserted by the live test to respect rate limits. Partial-transcript timing is unavailable because Prisma emits finalized segments. These are individual observations, not a latency guarantee.

| Speech generation | Turn | Final transcript | First Evon text | First Timbre audio | End of reply |
| ----------------- | ---: | ---------------: | --------------: | -----------------: | -----------: |
| 2.5               |    1 |             5043 |            1009 |               1634 |         8731 |
| 2.5               |    2 |             4272 |             441 |               1396 |         6293 |
| 3.0               |    1 |             4970 |            1027 |               1433 |         8548 |
| 3.0               |    2 |             4614 |             615 |               1251 |         6665 |

## Reproduction

- Offline: `npm ci`, `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`.
- Distribution: `npm run build`, `npm pack --dry-run`, `npm pack`, then `npm run test:compat -- <manager> gnani-adk-0.1.2.tgz`. Use `--live` after the tarball argument for real inference.
- All live services: `npm run test:e2e:live` after building, with FFmpeg and a server-side Gnani key. The live tests are intentionally excluded from PR runs.
- CLI: `npx adk run examples/chat-agent/agent.ts --session-service-uri memory://`. Web: `npm run web -- examples --session-service-uri memory://`. Keep unrelated service credentials out of the CLI environment.

The development lockfile audited with zero reported vulnerabilities. Catalog membership was checked against documentation; this exercise did not synthesize every voice, language or audio format.

## Public npm releases

### 0.1.1

The [public registry](https://registry.npmjs.org/gnani-adk/0.1.1) served `gnani-adk@0.1.1` under the `latest` tag. The registry README matched the shorter GitHub README, including the install command. The 52,308-byte tarball matched the tested archive and its registry SHA-512 digest. Every file under `dist/`, including the TypeScript declarations, was byte-for-byte identical to 0.1.0.

An anonymous npm install in an empty project with an empty cache resolved the public tarball alongside Google ADK 2.5.0. Separate npm, Yarn, pnpm, Bun and Deno projects resolved the TypeScript declarations and passed live streaming Evon chat and Timbre-to-Prisma speech round trips over REST and streaming transports. The Deno test used a temporary dependency-age cutoff one second after publication so it could install the new release immediately.

### 0.1.0

The [public registry](https://registry.npmjs.org/gnani-adk/0.1.0) served `gnani-adk@0.1.0` under the `latest` tag. Its 54,726-byte tarball matched the tested release byte for byte and passed the registry SHA-512 integrity check. An unauthenticated npm install in an empty project with an empty cache resolved the canonical registry tarball and installed Google ADK 2.5.0.

Fresh npm, Yarn, pnpm, Bun and Deno installations resolved the TypeScript declarations and passed live streaming Evon chat, REST speech and streaming speech round trips. Deno initially declined the new version under its 24-hour minimum dependency age. Its test used a temporary cutoff one second after the verified publication timestamp. No project or global Deno setting changed.
