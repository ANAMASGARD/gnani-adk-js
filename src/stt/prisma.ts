import { FunctionTool } from "@google/adk";
import { z } from "zod";
import type {
  GnaniProvider,
  GnaniTranscriptionOptions,
  GnaniRealtimeTranscriptionOptions,
} from "gnani-ai";
import type { GnaniOptions } from "../shared/config.js";
import { deadline, speechProvider } from "../shared/speech.js";

export type PrismaOptions =
  | {
      model: "prisma-v2.5";
      options?: Extract<GnaniTranscriptionOptions, { bias_list?: string[] }>;
    }
  | {
      model: "prisma-v3.0";
      options?: Extract<GnaniTranscriptionOptions, { keyterms?: string[] }>;
    };
export class Prisma {
  private readonly provider: GnaniProvider;
  readonly batch: GnaniProvider["stt"]["batch"];
  constructor(options: GnaniOptions = {}) {
    this.provider = speechProvider(options);
    const batch = this.provider.stt.batch;
    this.batch = {
      ...batch,
      wait: (id, opts = {}) =>
        batch.wait(id, {
          ...opts,
          abortSignal: deadline(15 * 60_000, opts.abortSignal),
        }),
    };
  }
  async transcribe(
    audio: Blob,
    { model, options }: PrismaOptions,
    signal?: AbortSignal,
  ) {
    const result = await this.provider.transcription(model).doGenerate({
      audio: new Uint8Array(await audio.arrayBuffer()),
      mediaType: audio.type,
      providerOptions: options ? { gnani: options } : undefined,
      abortSignal: signal,
    });
    const meta = result.providerMetadata?.gnani;
    return {
      text: result.text,
      language:
        typeof meta?.detectedLanguageCode === "string"
          ? meta.detectedLanguageCode
          : undefined,
      requestId:
        typeof meta?.requestId === "string" ? meta.requestId : undefined,
      truncated: meta?.truncated === true,
    };
  }
  connect(
    options: PrismaOptions &
      Omit<GnaniRealtimeTranscriptionOptions, "model" | "options">,
  ): ReturnType<GnaniProvider["stt"]["realtime"]["connect"]> {
    return this.provider.stt.realtime.connect({
      ...options,
      abortSignal: deadline(15 * 60_000, options.abortSignal),
    });
  }
}

// The application chooses the session artifact. The model never supplies a path or URL.
export function transcriptionTool(
  prisma: Prisma,
  artifact: string,
  options: PrismaOptions,
) {
  return new FunctionTool({
    name: "transcribe_audio",
    description: "Transcribe the audio attached to this conversation.",
    parameters: z.object({}),
    execute: async (_, context) => {
      const data = (await context?.loadArtifact(artifact))?.inlineData;
      if (!data?.data || !data.mimeType?.startsWith("audio/"))
        throw new Error("Expected an audio artifact.");
      return prisma.transcribe(
        new Blob([Buffer.from(data.data, "base64")], { type: data.mimeType }),
        options,
        context?.abortSignal,
      );
    },
  });
}
