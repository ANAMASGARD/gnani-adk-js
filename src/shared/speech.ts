import { createGnani } from "gnani-ai";
import { settings, type GnaniOptions } from "./config.js";
export function speechProvider(options: GnaniOptions) {
  const { key, baseURL, request } = settings(options);
  return createGnani({ apiKey: key(), baseURL, fetch: request });
}
export function deadline(ms: number, signal?: AbortSignal) {
  const timer = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timer]) : timer;
}
