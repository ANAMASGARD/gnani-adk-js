![Gnani.ai and Google ADK confetti banner](https://raw.githubusercontent.com/ANAMASGARD/gnani-adk-js/main/docs/assets/gnani-google-adk-confetti-banner.png)

# Gnani ADK

Use [Gnani AI](https://www.gnani.ai/) with [Google ADK](https://adk.dev/) in TypeScript. This independent provider supports Evon for chat, Prisma for transcription and Timbre for speech synthesis.

## Installation

```sh
npm install gnani-adk @google/adk@2.6.0
```

To run the example with the ADK CLI, install the development tools.

```sh
npm install --save-dev @google/adk-devtools@2.6.0
```

## Usage

Get a key from the [Gnani API dashboard](https://app.gnani.ai/voice) and set it in your terminal.

```sh
export GNANI_API_KEY="your-api-key"
```

Save this agent as `agent.ts`.

```ts
import { LlmAgent } from "@google/adk";
import { Gnani } from "gnani-adk";

export const rootAgent = new LlmAgent({
  name: "assistant",
  model: new Gnani("evon-v3.5", { reasoningEffort: "none" }),
  instruction: "Answer in the user's language.",
});
```

Run the agent in your terminal.

```sh
npx adk run ./agent.ts --session-service-uri memory://
```

## Documentation

- [Gnani API reference](https://docs.gnani.ai/) · [Google ADK for TypeScript](https://adk.dev/get-started/typescript/)
- [Speech, streaming and voice guide](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/docs/guide.md) · [Runnable examples](https://github.com/ANAMASGARD/gnani-adk-js/tree/main/examples)
- [npm package](https://www.npmjs.com/package/gnani-adk) · [Verified models and runtimes](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/docs/validation.md)
