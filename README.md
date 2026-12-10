# gnani-adk

Gnani AI provider for the Google Agent Development Kit (ADK).

## Status

This repository currently contains the TypeScript library foundation. The only
export is `packageName`; Gnani API calls and agent integrations are not implemented
yet. The package is private during development and has not been published to npm.

## Development

Use Node.js 24.11+ (24 LTS) or Node.js 26+ for development. The package runtime
baseline is Node.js 22.18+. npm is the primary development package manager;
`package-lock.json` is the development lockfile.

```sh
npm ci
npm run format:check
npm run typecheck
npm run build
npm test
npm pack --dry-run
```

Google ADK 2.5.0 is installed for development and declared as a peer dependency
(`^2.5.0`). Google ADK DevTools is also installed for future agent examples.

After building, verify the ESM and CommonJS entry points:

```sh
node --input-type=module -e "import('gnani-adk').then(console.log)"
node -e "console.log(require('gnani-adk'))"
```

Both commands export `packageName` with the value `gnani-adk`.

## Commands

| Command                 | Purpose                                           |
| ----------------------- | ------------------------------------------------- |
| `npm run build`         | Build ESM, CommonJS, declarations and source maps |
| `npm run build:watch`   | Rebuild during development                        |
| `npm run typecheck`     | Check TypeScript without emitting files           |
| `npm test`              | Run the tests                                     |
| `npm run test:watch`    | Run tests in watch mode                           |
| `npm run format`        | Format source, tests and build configuration      |
| `npm run format:check`  | Check formatting                                  |
| `npm run web -- --help` | Show ADK web options                              |

`npm run web -- <agents-directory>` will launch the ADK development UI once agent
examples have been added. No agent examples are included in this initialization.

## Environment

```sh
cp .env.example .env
```

The `GNANI_API_KEY` placeholder is reserved for the upcoming provider
implementation. Setup and unit tests do not require an API key. Keep credentials
in the ignored `.env` file.

## Layout and roadmap

- `src/llm/`: planned Evon LLM integration
- `src/stt/`: planned Prisma speech-to-text integration
- `src/tts/`: planned Timbre text-to-speech integration
- `src/live/`: planned real-time voice pipeline
- `src/shared/`: shared provider utilities
- `tests/unit/`, `tests/integration/`, `tests/e2e/`: test suites
- `examples/`: future agent examples
- `.github/workflows/`: reserved for future CI workflows
- `dist/`: generated library output (ignored by Git)

LLM, STT, TTS, live voice, comprehensive tests, CI and npm publication are future
phases. Bun and Deno runtime compatibility has not been tested.

## License

[Apache-2.0](LICENSE).
