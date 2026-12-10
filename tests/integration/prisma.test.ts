import { expect, it } from "vitest";
import { Prisma } from "../../src/index.js";

it("uploads typed multipart audio and preserves language and truncation metadata", async () => {
  const prisma = new Prisma({
    apiKey: "test",
    fetch: async (url, init) => {
      expect(String(url)).toMatch(/\/stt\/v3$/);
      const form = init?.body;
      if (!(form instanceof FormData)) throw new Error("Expected multipart");
      expect(form.get("keyterms")).toBe('["Bengaluru"]');
      expect(form.get("audio_file")).toBeInstanceOf(Blob);
      return Response.json({
        success: true,
        transcript: "Hello",
        detected_language_code: "en-IN",
        truncated: true,
      });
    },
  });
  const result = await prisma.transcribe(
    new Blob(["fixture"], { type: "audio/wav" }),
    { model: "prisma-v3.0", options: { keyterms: ["Bengaluru"] } },
  );
  expect(result).toMatchObject({
    text: "Hello",
    language: "en-IN",
    truncated: true,
  });
});
it("scopes credentials to the batch API and rejects signed storage redirects", async () => {
  const seen: string[] = [];
  const prisma = new Prisma({
    apiKey: "test",
    fetch: async (url, init) => {
      const h = new Headers(init?.headers);
      seen.push(String(url));
      expect(init?.redirect).toBe("error");
      if (String(url).includes("storage.example")) {
        expect(h.has("x-api-key-id")).toBe(false);
        return new Response(null, { status: 200 });
      }
      expect(String(url)).toBe("https://api.vachana.ai/stt/v3/batch/v2/jobs");
      expect(init?.method).toBe("POST");
      expect(h.get("content-type")).toMatch(/application\/json/);
      expect(h.get("x-api-key-id")).toBe("test");
      expect(JSON.parse(String(init?.body))).toEqual({
        config: { model: "prisma-v2.5", language_code: "en-IN" },
        source: { type: "direct_upload_url", files: [{ filename: "in.wav" }] },
      });
      return Response.json({
        job_id: "job",
        status: "CREATED",
        uploads: [
          {
            url: "https://storage.example/file",
            headers: { "content-type": "audio/wav" },
          },
        ],
      });
    },
  });
  const j = await prisma.batch.createUpload({
    config: { model: "prisma-v2.5", language_code: "en-IN" },
    filenames: ["in.wav"],
  });
  await prisma.batch.upload(j.uploads[0], new Blob(["bytes"]));
  expect(seen).toHaveLength(2);
});
