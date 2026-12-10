import { once } from "node:events";
import { WebSocketServer } from "ws";
import { expect, it } from "vitest";
import { Prisma } from "../../src/index.js";

it("waits for readiness, sends 512-sample frames and flushes a partial PCM frame on commit", async () => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const address = server.address();
  if (typeof address !== "object" || !address)
    throw new Error("Expected a port.");
  const frames: Buffer[] = [];
  const headers: string[] = [];
  server.on("connection", (ws, req) => {
    headers.push(
      String(req.headers["x-api-key-id"]),
      String(req.headers.model),
      String(req.headers["x-sample-rate"]),
    );
    ws.send(
      JSON.stringify({ type: "connected", config: { sample_rate: 16000 } }),
    );
    ws.on("message", (data, binary) => {
      if (binary && Buffer.isBuffer(data)) frames.push(data);
      else if (JSON.parse(data.toString()).type === "commit")
        ws.send(
          JSON.stringify({ type: "transcript", text: "hello", is_final: true }),
        );
    });
  });
  try {
    const socket = await new Prisma({
      apiKey: "fixture",
      baseURL: "http://127.0.0.1:" + address.port,
    }).connect({
      model: "prisma-v3.0",
      abortSignal: AbortSignal.timeout(4000),
    });
    try {
      await socket.sendAudio(new Uint8Array(1026).fill(7));
      await socket.commit();
      const reader = socket.events.getReader();
      const { value: e } = await reader.read();
      reader.releaseLock();
      expect(e).toMatchObject({
        type: "transcript",
        is_final: true,
        text: "hello",
      });
      expect(headers).toEqual(["fixture", "prisma-v3.0", "16000"]);
      expect(frames.map((f) => f.length)).toEqual([1024, 1024]);
      expect([...frames[1].subarray(0, 4)]).toEqual([7, 7, 0, 0]);
    } finally {
      socket.close();
    }
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});
