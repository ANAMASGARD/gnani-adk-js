import { expect, it } from "vitest";
import { Timbre } from "../../src/index.js";
it("passes synthesis options and yields audio from SSE through the completion packet", async () => {
  const timbre = new Timbre({
    apiKey: "test",
    fetch: async (_, init) => {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        speed: 0.85,
        model: "timbre-v2.5",
        audio_config: { container: "raw" },
      });
      return new Response(
        'event: chunk\ndata: {"audio":"AQI="}\n\nevent: complete\ndata: {"audio":"AwQ="}\n\n',
        { headers: { "content-type": "text/event-stream" } },
      );
    },
  });
  const chunks = await Array.fromAsync(
    await timbre.stream("hello", {
      model: "timbre-v2.5",
      speed: "slow",
      outputFormat: "pcm",
    }),
  );
  expect(chunks.map((c) => Array.from(c))).toEqual([
    [1, 2],
    [3, 4],
  ]);
});
it("rejects overlong input and incomplete streaming responses", async () => {
  const tts = new Timbre({
    apiKey: "test",
    fetch: async () =>
      new Response("event: start\ndata: {}\n\n", {
        headers: { "content-type": "text/event-stream" },
      }),
  });
  await expect(
    tts.synthesize("a".repeat(2049), { model: "timbre-v3.0" }),
  ).rejects.toThrow("2048");
  await expect(
    Array.fromAsync(await tts.stream("OK", { model: "timbre-v3.0" })),
  ).rejects.toThrow(/completion/);
});
