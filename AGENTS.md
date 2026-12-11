# Gnani for Google ADK

This independent server-side TypeScript package connects Gnani inference to Google ADK 2.5.0 and 2.6.0. The ADK runner owns session persistence, function execution and tool results. GnaniVoice implements the public live connection interface. Keep SDK-specific conversion here and reuse the published gnani-ai speech protocols. Use the package root for public exports. Ship ESM and CommonJS with their respective declarations. Use npm, tsdown, Vitest, Oxlint and Prettier. Maintain one development lockfile.

## Engineering rules

- Keep changes small and typed. Add dependencies only for a verified protocol or tooling need. Test through public interfaces. Do not patch installed dependencies.
- Read Gnani's documentation and the installed ADK interfaces before changing wire fields, model IDs, capabilities or timing assumptions. Do not expose an unverified transport as supported.
- Keep credentials, signed storage URLs and recordings out of logs and commits. Scope authentication to the configured API origin. Only uncredentialed offline checks run for pull requests. Pace live checks and never automatically replay billable mutations.
- Close sockets and queues on cancellation. Never synthesize thoughts or tool arguments. Let the application choose session artifact names. Keep speech bytes out of the LLM's text context.
- When changing behavior, update the relevant tests, README and validation record. Run formatting, lint, type checks, the offline suite and a production build. For release changes, test actual tarball consumers using npm, Yarn, pnpm, Bun and Deno. Separate upstream blockers from local failures.

## Verified progress

- [x] Initialization audit, Gnani documentation MCP and ADK interface verification.
- [x] Shared configuration, origin-scoped authentication, timeout, cancellation and bounded retries for throttled reads.
- [x] Evon v3.5 REST, streaming, ADK function calls and structured output.
- [x] Prisma v2.5 and v3.0 REST, WebSocket and batch transcription.
- [x] Timbre v2.5 and v3.0 REST, SSE and WebSocket synthesis.
- [x] ADK speech tools, audio artifacts, native live voice, interruption and multi-turn recall.
- [x] Unit tests, offline transport and runner integration, live provider and ADK end-to-end tests.
- [x] npm, Yarn, pnpm, Bun and Deno packed-consumer installation, declarations, imports and live execution.
- [x] CI configuration, runnable examples, packaging and release preparation.
- [ ] Large-file presigned batch job creation: implemented, HTTP 404 for the official direct request and the adapter with the same accepted credential. PUT and auth isolation tested offline.
- [x] Published gnani-adk 0.1.0 to public npm and verified fresh registry installs and live ADK execution.
- [x] Published the shorter README in gnani-adk 0.1.1. Verified the public `latest` tag, README, tarball and a clean npm install with Google ADK 2.5.0.
- [x] Release 0.1.2 supports ADK 2.5.0 and 2.6.0. All six live suites passed with 2.6.0 in a clean tarball consumer.
- [x] Published [0.1.2 on npm](https://www.npmjs.com/package/gnani-adk/v/0.1.2) and verified ADK CLI chat, recorded voice and transcription of the spoken reply from a clean npm install with ADK 2.6.0.

See [validation](docs/validation.md) for versions, evidence and limits. The ordinary URL and multipart batch flows both completed live. Prisma does not document interim transcript hypotheses. Browser voice was verified with a recorded virtual microphone, not physical hardware. An authorized maintainer must follow the [release procedure](docs/release.md).
