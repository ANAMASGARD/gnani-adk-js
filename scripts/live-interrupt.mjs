import assert from "node:assert/strict";
import { InMemoryRunner, LlmAgent, LiveRequestQueue } from "@google/adk";
import { GnaniVoice } from "gnani-adk";
import { pacedFetch } from "./live-fetch.mjs";
const runner = new InMemoryRunner({
  agent: new LlmAgent({
    name: "reader",
    model: new GnaniVoice({ fetch: pacedFetch, reasoningEffort: "none" }),
    instruction: "Answer in English.",
  }),
});
const queue = new LiveRequestQueue(),
  userId = "listener",
  sessionId = "barge-in";
const say = (text) => queue.sendContent({ role: "user", parts: [{ text }] });
const timer = setTimeout(() => queue.close(), 45000);
let requested = false,
  interrupted = false,
  recovered = false,
  stale = 0;
try {
  say("Describe the seasons in four full sentences.");
  for await (const e of runner.runLive({
    userId,
    sessionId,
    liveRequestQueue: queue,
  })) {
    const audio = e.content?.parts?.some((p) => p.inlineData?.data);
    if (audio && !requested) {
      requested = true;
      queue.sendActivityStart();
    }
    if (e.interrupted) {
      interrupted = true;
      say("Answer with this exact word: mango.");
      continue;
    }
    if (interrupted && audio && !recovered) stale++;
    if (
      interrupted &&
      e.partial &&
      e.content?.parts?.some((p) => !p.thought && p.text)
    )
      recovered = true;
    if (interrupted && e.turnComplete) {
      assert.match(
        e.content?.parts
          ?.filter((p) => !p.thought)
          .map((p) => p.text)
          .join("") ?? "",
        /mango/i,
      );
      queue.close();
    }
  }
  assert(requested && interrupted && recovered);
  assert.equal(stale, 0);
  console.log(
    "Live ADK interruption stopped stale audio and the same session answered the next turn.",
  );
} finally {
  clearTimeout(timer);
  queue.close();
  await runner.close();
}
