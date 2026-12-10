import { expect, it } from "vitest";
import { Prisma } from "../../src/index.js";
it("rejects cross-origin credentials and bounds safe reads by the caller's deadline", async () => {
  let requests = 0;
  const prisma = new Prisma({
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
    prisma.batch.upload(
      {
        url: "https://storage.example/signed",
        headers: { "x-api-key-id": "private" },
      },
      new Blob(["audio"]),
    ),
  ).rejects.toThrow("across origins");
  expect(requests).toBe(0);
  await expect(prisma.batch.list()).rejects.toMatchObject({
    status: 429,
    retryAfter: "120",
  });
  expect(requests).toBe(1);
  expect(() => new Prisma({ baseURL: "http://public.example" })).toThrow(
    /HTTPS/,
  );
});
