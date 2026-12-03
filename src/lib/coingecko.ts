import { db, now } from "./db.ts";

// Every price, list and stat in the game comes through this file. The key never leaves the server.
const KEY = process.env.COINGECKO_API_KEY;
const BASE = KEY ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
const GAP_MS = KEY ? 150 : 4500; // the keyless public API allows only a few calls a minute

export const ATTRIBUTION = "Data by Coingecko API";
export const hasKey = Boolean(KEY);

let last = 0;
let chain: Promise<unknown> = Promise.resolve();

async function fetchJson(path: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const res = await fetch(BASE + path, {
      headers: { accept: "application/json", ...(KEY ? { "x-cg-pro-api-key": KEY } : {}) },
      signal: AbortSignal.timeout(25_000),
    });
    if (res.ok) return res.json();
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 20_000 * (attempt + 1)));
      continue;
    }
    throw new Error(`Coingecko ${res.status} for ${path.split("?")[0]}`);
  }
}

/** GET with a cache in SQLite. Calls run one at a time so the rate limit holds across requests. */
export function cg<T>(path: string, maxAgeSeconds: number): Promise<T> {
  const run = async () => {
    const row = db().prepare("SELECT body, fetched_at FROM cache WHERE key = ?").get(path) as
      | { body: string; fetched_at: number }
      | undefined;
    if (row && now() - row.fetched_at < maxAgeSeconds) return JSON.parse(row.body) as T;
    const data = await fetchJson(path);
    db().prepare("INSERT OR REPLACE INTO cache (key, body, fetched_at) VALUES (?, ?, ?)").run(path, JSON.stringify(data), now());
    return data as T;
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}
