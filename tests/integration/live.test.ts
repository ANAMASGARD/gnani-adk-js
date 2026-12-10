import { Modality } from "@google/genai";
import { expect, it } from "vitest";
import { GnaniVoice } from "../../src/index.js";
const req = { contents: [], liveConnectConfig: {}, toolsDict: {} };
const event = (c: string) =>
  "data: " +
  JSON.stringify({
    choices: [{ delta: { content: c }, finish_reason: "stop" }],
  }) +
  "\n\ndata: [DONE]\n\n";
it("interrupts a pending response and accepts the next live turn without leaking audio", async () => {
  let count = 0;
  let started!: () => void;
  const first = new Promise<void>((r) => (started = r));
  const voice = new GnaniVoice({
    apiKey: "test",
    fetch: async (_, init) => {
      if (!count++) {
        started();
        return new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener(
            "abort",
            () => reject(init.signal?.reason),
            { once: true },
          ),
        );
      }
      return new Response(event("Second"), {
        headers: { "content-type": "text/event-stream" },
      });
    },
  });
  const connection = await voice.connect({
    ...req,
    liveConnectConfig: { responseModalities: [Modality.TEXT] },
  });
  const events = connection.receive();
  try {
    await connection.sendContent({ role: "user", parts: [{ text: "First" }] });
    await events.next();
    const outstanding = events.next();
    await first;
    await connection.sendActivityStart?.();
    expect((await outstanding).value).toMatchObject({ interrupted: true });
    await connection.sendContent({ role: "user", parts: [{ text: "Second" }] });
    await events.next();
    expect((await events.next()).value).toMatchObject({
      partial: true,
      content: { parts: [{ text: "Second" }] },
    });
    expect((await events.next()).value).toMatchObject({ turnComplete: true });
  } finally {
    await connection.close();
    await events.return();
  }
});

it("keeps explicitly supplied credentials out of model serialization", () => {
  expect(
    JSON.stringify(new GnaniVoice({ apiKey: "explicit-secret" })),
  ).not.toContain("explicit-secret");
});
