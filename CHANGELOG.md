# Changelog

## 0.1.2

- Support Google ADK 2.6.0 alongside 2.5.0 for Evon, Prisma and Timbre.

## 0.1.1

- Put the npm install command and a minimal Evon agent at the top of the README. Move speech, streaming, voice and development examples to the [guide](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/docs/guide.md). The library and its dependencies are unchanged.

## 0.1.0

- Use Evon v3.5 in Google ADK 2.5.0 text agents, including streaming, function calls and schema-constrained output.
- Transcribe with both Prisma generations over REST, WebSocket or batch, and synthesize with both Timbre generations over REST, SSE or WebSocket.
- Read and write session audio artifacts through ADK tools. Run a cascaded voice session through ADK's native live runner.
- Ship ESM, CommonJS and TypeScript declarations in one server-side package.
