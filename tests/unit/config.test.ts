import { expect, it } from "vitest";
import { settings } from "../../src/shared/config.js";
it("rejects cross-origin credentials and bounds safe reads by the caller's deadline", async () => {
  let requests = 0;
  const c = settings({
    apiKey: "private",
    timeoutMs: 5,
    fetch: async () => {
      requests++;
      return new Response(null, {
        status: 429,
        headers: { "retry-after": "120" },
      });
    },
  });
  await expect(
    c.request("https://storage.example/signed", {
      headers: { "x-api-key-id": "private" },
    }),
  ).rejects.toThrow("across origins");
  expect(requests).toBe(0);
  await expect(
    c.request(c.baseURL + "/stt/v3/batch/jobs"),
  ).rejects.toMatchObject({ status: 429, retryAfter: "120" });
  expect(requests).toBe(1);
  expect(() => settings({ baseURL: "http://public.example" })).toThrow(/HTTPS/);
});
