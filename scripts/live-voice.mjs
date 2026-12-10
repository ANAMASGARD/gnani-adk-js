import assert from "node:assert/strict";
import {
  FunctionTool,
  InMemoryRunner,
  LiveRequestQueue,
  LlmAgent,
} from "@google/adk";
import { z } from "zod";
import { GnaniVoice, Timbre } from "gnani-adk";
import { pacedFetch } from "./live-fetch.mjs";

// Render two recorded utterances once; both generations hear identical PCM.
const tts = new Timbre({ fetch: pacedFetch });
async function recording(text) {
  return Buffer.from(
    await tts.synthesize(text, {
      model: "timbre-v3.0",
      language: "en-IN",
      voice: "Arko",
      outputFormat: "pcm",
      audio_config: { sample_rate: 16000 },
    }),
  ).toString("base64");
}
const first = await recording(
  "Hello, please look up the station code for the city of New Delhi in India.",
);
const second = await recording(
  "Please remind me of the name of the city that I asked you about in my previous question.",
);
for (const generation of ["2.5", "3.0"]) {
  let inference,
    synthesis,
    toolCalls = 0;
  const appName = "voice",
    sessionId = "voice-" + generation,
    userId = "local";
  const runner = new InMemoryRunner({
    appName,
    agent: new LlmAgent({
      name: "guide",
      model: new GnaniVoice({
        reasoningEffort: "none",
        transcription: {
          model: "prisma-v" + generation,
          options: { language_code: "en-IN" },
        },
        speech: {
          model: "timbre-v" + generation,
          voice: generation === "2.5" ? "Kaveri" : "Arko",
          language: "en-IN",
        },
        fetch: async (url, init) => {
          if (String(url).endsWith("/chat/completions"))
            inference = performance.now();
          if (String(url).endsWith("/tts/sse")) synthesis = performance.now();
          return pacedFetch(url, init);
        },
      }),
      instruction:
        "Reply in one short English sentence. When asked to find a station code, call station_code. Repeat the returned code exactly. For a follow-up about the city, answer from history.",
      tools: [
        new FunctionTool({
          name: "station_code",
          description: "Get the station code for a city.",
          parameters: z.object({ city: z.string() }),
          execute: ({ city }) => {
            assert.match(city, /delhi|deli/i);
            toolCalls++;
            return { code: "KITE739" };
          },
        }),
      ],
    }),
  });
  const queue = new LiveRequestQueue();
  const send = (data) => {
    queue.sendRealtime({ mimeType: "audio/pcm;rate=16000", data });
    queue.sendActivityEnd();
  };
  let start = performance.now(),
    turn = 0,
    bytes = 0,
    power = 0,
    transcript,
    firstText,
    firstAudio,
    totalFirstAudio;
  const watchdog = setTimeout(() => queue.close(), 90000);
  try {
    send(first);
    for await (const e of runner.runLive({
      userId,
      sessionId,
      liveRequestQueue: queue,
    })) {
      if (e.errorMessage) throw new Error(e.errorMessage);
      const now = performance.now();
      if (e.author === "user" && e.content?.parts?.some((p) => p.text)) {
        transcript ??= now - start;
        console.log("Recognized:", e.content.parts.map((p) => p.text).join(""));
      }
      for (const p of e.content?.parts ?? []) {
        if (e.partial && p.text && !p.thought) firstText ??= now - inference;
        if (p.inlineData?.data) {
          firstAudio ??= now - synthesis;
          totalFirstAudio ??= now - start;
          const pcm = Buffer.from(p.inlineData.data, "base64");
          bytes += pcm.length;
          for (let i = 0; i + 1 < pcm.length; i += 2)
            power += pcm.readInt16LE(i) ** 2;
        }
      }
      if (e.turnComplete) {
        const answer =
          e.content?.parts
            ?.filter((p) => !p.thought)
            .map((p) => p.text ?? "")
            .join("") ?? "";
        assert.match(answer, turn === 0 ? /KITE[ -]?739/i : /delhi|deli/i);
        assert(bytes > 3200 && power / bytes > 200);
        console.log(
          JSON.stringify({
            generation,
            turn: turn + 1,
            finalTranscriptMs: Math.round(transcript),
            llmFirstTextMs: Math.round(firstText),
            ttsFirstAudioMs: Math.round(firstAudio),
            firstReplyAudioMs: Math.round(totalFirstAudio),
            endToEndMs: Math.round(now - start),
            bytes,
          }),
        );
        if (++turn === 2) queue.close();
        else {
          start = performance.now();
          bytes = power = 0;
          transcript = firstText = firstAudio = totalFirstAudio = undefined;
          send(second);
        }
      }
    }
    assert.equal(turn, 2);
    assert.equal(toolCalls, 1);
  } finally {
    clearTimeout(watchdog);
    queue.close();
    await runner.close();
  }
}
