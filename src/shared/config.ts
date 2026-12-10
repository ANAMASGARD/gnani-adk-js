import { setTimeout as delay } from "node:timers/promises";
export interface GnaniOptions {
  apiKey?: string;
  baseURL?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export class GnaniHttpError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter: string | null,
  ) {
    super(`Gnani request failed (HTTP ${status})`);
  }
}

export function settings(options: GnaniOptions = {}) {
  const url = new URL(options.baseURL ?? "https://api.vachana.ai");
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ))
  )
    throw new Error("Use an HTTPS API URL or a local test server.");
  const baseURL = url.href.replace(/\/+$/, "");
  const timeoutMs = options.timeoutMs ?? 60_000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1)
    throw new Error("Expected a positive timeoutMs.");
  const key = () => {
    const value = options.apiKey ?? process.env.GNANI_API_KEY;
    if (!value?.trim()) throw new Error("Set GNANI_API_KEY or supply apiKey.");
    return value;
  };
  const request: typeof fetch = async (input, init = {}) => {
    const target = new URL(
      input instanceof Request ? input.url : input.toString(),
    );
    const headers = new Headers(
      init.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    if (
      target.origin !== url.origin &&
      (headers.has("x-api-key-id") || headers.has("authorization"))
    )
      throw new Error("Refusing to forward credentials across origins.");
    const signal =
      init.signal ?? (input instanceof Request ? input.signal : undefined);
    const timeout = AbortSignal.timeout(timeoutMs);
    const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const get =
      (
        init.method ?? (input instanceof Request ? input.method : "GET")
      ).toUpperCase() === "GET";
    for (let attempt = 0; ; attempt++) {
      const res = await (options.fetch ?? globalThis.fetch)(input, {
        ...init,
        headers,
        redirect: "error",
        signal: deadline,
      });
      if (res.ok) return res;
      await res.body?.cancel();
      const retryAfter = res.headers.get("retry-after");
      if (!get || res.status !== 429 || attempt >= 2)
        throw new GnaniHttpError(res.status, retryAfter);
      const ms =
        retryAfter === null
          ? NaN
          : /^\d+$/.test(retryAfter)
            ? Number(retryAfter) * 1000
            : Date.parse(retryAfter) - Date.now();
      const delayMs = Math.max(
        1000 * 2 ** attempt,
        Number.isFinite(ms) ? ms : 0,
      );
      if (delayMs >= timeoutMs)
        throw new GnaniHttpError(res.status, retryAfter);
      await delay(delayMs, undefined, { signal: deadline });
    }
  };
  return { baseURL, key, request, timeoutMs };
}
