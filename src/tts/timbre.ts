import { FunctionTool } from "@google/adk";
import type { GnaniProvider, GnaniStreamingSpeechOptions } from "gnani-ai";
import { z } from "zod";
import type { GnaniOptions } from "../shared/config.js";
import { deadline, speechProvider } from "../shared/speech.js";
import { voices } from "./voices.js";

export type TimbreOptions = Omit<
  GnaniStreamingSpeechOptions,
  "text" | "model" | "voice" | "speed" | "headers" | "abortSignal"
> &
  (
    | {
        model: "timbre-v2.5";
        voice?: (typeof voices)["timbre-v2.5"][number];
        speed?: number | "slow" | "medium" | "fast";
      }
    | {
        model: "timbre-v3.0";
        voice?: (typeof voices)["timbre-v3.0"][number];
        speed?: 0.8 | 1 | 1.2;
      }
  );

function request(
  text: string,
  options: TimbreOptions,
  abortSignal?: AbortSignal,
): GnaniStreamingSpeechOptions {
  if (!text.trim() || [...text].length > 2048)
    throw new RangeError("Supply 1–2048 characters of speech.");
  const catalog: readonly string[] = voices[options.model];
  if (!catalog || (options.voice && !catalog.includes(options.voice)))
    throw new Error("Unknown voice for this Timbre model.");
  const speed =
    typeof options.speed === "string"
      ? { slow: 0.85, medium: 1, fast: 1.15 }[options.speed]
      : options.speed;
  if (
    speed !== undefined &&
    !(options.model === "timbre-v3.0"
      ? [0.8, 1, 1.2].includes(speed)
      : speed >= 0.85 && speed <= 1.15)
  )
    throw new RangeError("Unsupported Timbre speed.");
  return { ...options, text, speed, abortSignal };
}

export class Timbre {
  private readonly provider: GnaniProvider;
  constructor(options: GnaniOptions = {}) {
    this.provider = speechProvider(options);
  }
  async synthesize(
    text: string,
    options: TimbreOptions,
    signal?: AbortSignal,
  ): Promise<Uint8Array> {
    const { model, audio_config, ...input } = request(text, options, signal);
    const { audio } = await this.provider.speech(model).doGenerate({
      ...input,
      providerOptions: audio_config ? { gnani: { audio_config } } : undefined,
    });
    return typeof audio === "string" ? Buffer.from(audio, "base64") : audio;
  }
  stream(text: string, options: TimbreOptions, signal?: AbortSignal) {
    return this.provider.tts.stream(request(text, options, signal));
  }
  async connect(signal?: AbortSignal) {
    const socket = await this.provider.tts.realtime.connect({
      abortSignal: deadline(30 * 60_000, signal),
    });
    return {
      synthesize: (
        text: string,
        options: TimbreOptions,
        signal?: AbortSignal,
      ) => socket.synthesize(request(text, options, signal)),
      close: socket.close,
    };
  }
}

export function synthesisTool(
  tts: Timbre,
  artifact: string,
  options: TimbreOptions,
) {
  return new FunctionTool({
    name: "synthesize_audio",
    description:
      "Speak the text and save a WAV audio artifact in this conversation.",
    parameters: z.object({ text: z.string().min(1).max(2048) }),
    execute: async ({ text }, ctx) => {
      if (!ctx) throw new Error("An ADK artifact context is required.");
      const audio = await tts.synthesize(
        text,
        { ...options, outputFormat: "wav" },
        ctx.abortSignal,
      );
      const version = await ctx.saveArtifact(artifact, {
        inlineData: {
          mimeType: "audio/wav",
          data: Buffer.from(audio).toString("base64"),
        },
      });
      return { artifact, version };
    },
  });
}
