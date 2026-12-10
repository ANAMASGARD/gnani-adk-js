import { setTimeout as delay } from "node:timers/promises";
// Keep consecutive live requests below the per-key limit, including ADK tool rounds.
let lastRequest = 0;
export async function pacedFetch(url, init) {
  await delay(Math.max(0, lastRequest + 1500 - Date.now()), undefined, {
    signal: init?.signal,
  });
  lastRequest = Date.now();
  return fetch(url, init);
}
