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
