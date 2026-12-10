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
    const res = await (options.fetch ?? globalThis.fetch)(input, {
      ...init,
      headers,
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new GnaniHttpError(res.status, res.headers.get("retry-after"));
    }
    return res;
  };
  return { baseURL, key, request, timeoutMs };
}
