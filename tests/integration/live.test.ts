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

it.each(["interrupt", "close"] as const)(
  "does not start stale inference after %s at a user announcement",
  async (action) => {
    const requests: string[] = [];
    const voice = new GnaniVoice({
      apiKey: "test",
      fetch: async (_, init) => {
        requests.push(JSON.parse(String(init?.body)).messages.at(-1).content);
        return new Response(event("Answer"), {
          headers: { "content-type": "text/event-stream" },
        });
      },
    });
    const connection = await voice.connect({
      ...req,
      liveConnectConfig: { responseModalities: [Modality.TEXT] },
    });
    const events = connection.receive();
    const send = (text: string) =>
      connection.sendContent({ role: "user", parts: [{ text }] });
    try {
      await send("First");
      expect((await events.next()).value).toMatchObject({
        content: { role: "user" },
      });
      if (action === "close") {
        await connection.close();
        expect((await events.next()).done).toBe(true);
        expect(requests).toEqual([]);
      } else {
        await connection.sendActivityStart?.();
        await send("Second");
        await send("Third");
        expect((await events.next()).value).toMatchObject({
          interrupted: true,
        });
        for await (const result of events) {
          if (result.turnComplete) break;
        }
        expect(requests).toEqual(["Third"]);
      }
    } finally {
      await connection.close();
      await events.return();
    }
  },
);
