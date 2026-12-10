# Gnani for Google ADK

This independent server-side TypeScript package connects Gnani inference to Google's ADK. ADK owns agent execution, history and function calls. Use npm, tsdown, Vitest and Prettier. Keep the root exports small and test through public ADK interfaces. Preserve ESM and CommonJS consumers. Add a dependency only when it replaces substantial protocol code.

Never commit credentials, recordings or signed storage URLs. Load GNANI_API_KEY on the server and keep auth scoped to the configured API origin. Do not replay billable mutations. Use abort signals and bounded live tests. Keep live tests opt-in, run offline checks on every change, and record upstream failures separately from passing checks.

## Progress

- [x] Audit initialization, Gnani documentation MCP and ADK 2.5.0 public interfaces.
- [x] Evon v3.5, shared configuration, streaming, tools and structured output.
- [x] Prisma v2.5 and v3.0 REST, WebSocket and batch.
- [x] Timbre v2.5 and v3.0 REST, SSE and WebSocket.
- [x] ADK speech tools and real-time voice sessions.
- [ ] Unit, integration, real inference and ADK end-to-end checks.
- [ ] Packed consumers: npm, Yarn, pnpm, Bun and Deno.
- [ ] Examples, documentation, CI and package release preparation.
- [ ] npm release verification (requires authorized publication).

Every milestone needs type checking, formatting, a build and the applicable offline and live tests. Update the README and this checklist when support changes. Keep the package private until publication is authorized.

Evon passed the offline runner test and live streaming tool, follow-up and schema tests. API errors expose HTTP status and Retry-After. Text generation never replays a request. Bind a model instance explicitly. Prisma, Timbre and live voice follow in separate PRs.

Prisma REST, WebSocket and batch returned recognizable English transcripts for both models, including v2.5 public-URL input and v3.0 multipart upload. The documented presigned job endpoint returned HTTP 404; its upload contract and credential isolation are covered offline. Prisma documents finalized transcripts and speech-start events, not interim hypotheses. Do not fabricate partial transcripts.

Both Timbre generations returned decodable, audible samples over REST, SSE and WebSocket. The checked catalog has 42 v2.5 and 34 v3.0 voices. The live ADK tool test read a session audio artifact, transcribed it, answered and saved the synthesized reply as a versioned WAV artifact.

ADK 2.5.0 calls BaseLlm.connect from Runner.runLive and passes tool results back to the connection. Use GnaniVoice for this cascade. Recorded two-turn tests passed for both speech generations, with actual ADK tool execution and conversation recall. The CLI and the Chrome web UI completed text turns; the web call button transmitted a virtual microphone recording and received reply PCM. Physical audio devices were not used.
Live interruption during audio output passed: the same runner session resumed, answered the replacement turn, and emitted no stale audio after acknowledgement.
