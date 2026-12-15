// Thin, validated clients for mempool.space (chain state) and Unisat (Runes index).
import { z } from "zod";
import type { Env } from "../env";

const utxo = z.object({
  txid: z.string(),
  vout: z.number(),
  value: z.number(),
  status: z.object({ confirmed: z.boolean(), block_height: z.number().optional(), block_hash: z.string().optional() }),
});
export type Utxo = z.infer<typeof utxo>;
const txStatus = z.object({ confirmed: z.boolean(), block_height: z.number().optional(), block_hash: z.string().optional() });
const fees = z.object({ fastestFee: z.number(), halfHourFee: z.number(), hourFee: z.number() });

async function getJson(url: string, init?: RequestInit) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${url} -> ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

// Public Bitcoin APIs rate-limit per IP: start calls at least this far apart instead of in bursts.
const SPACING_MS = 250;
/** How old an answer for a watched address (unpaid launch, bridge deposit) may be: within one Bitcoin block. */
export const WATCH_MS = 600_000;

export function mempool(env: Env) {
  const base = env.MEMPOOL_API.replace(/\/$/, "");
  let next = 0;
  const getJsonSpaced = async (url: string) => {
    const wait = next - Date.now();
    next = Math.max(next, Date.now()) + SPACING_MS;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    return getJson(url);
  };
  const seen = new Map<string, { at: number; value: Utxo[] }>();
  let tip = { at: 0, value: 0 };
  return {
    // Every loop asks for the tip; one answer per minute keeps keyless APIs (Blockstream: 700 requests/hour per IP) inside their limit.
    tipHeight: async () => {
      if (Date.now() - tip.at < 60_000) return tip.value;
      const value = Number(await (await fetch(`${base}/blocks/tip/height`, { signal: AbortSignal.timeout(20_000) })).text());
      if (!Number.isFinite(value) || value <= 0) throw new Error(`${base}/blocks/tip/height -> no height`);
      tip = { at: Date.now(), value };
      return value;
    },
    /** maxAgeMs > 0 reuses a recent answer: for addresses that are only being watched, not spent from. */
    utxos: async (address: string, maxAgeMs = 0) => {
      const hit = seen.get(address);
      if (maxAgeMs && hit && Date.now() - hit.at < maxAgeMs) return hit.value;
      const value = z.array(utxo).parse(await getJsonSpaced(`${base}/address/${address}/utxo`));
      seen.set(address, { at: Date.now(), value });
      return value;
    },
    txStatus: async (txid: string) => {
      const j = await getJsonSpaced(`${base}/tx/${txid}/status`);
      return j ? txStatus.parse(j) : null;
    },
    blockHash: async (height: number) => (await (await fetch(`${base}/block-height/${height}`, { signal: AbortSignal.timeout(20_000) })).text()).trim(),
    fees: async () => {
      const j = await getJson(`${base}/v1/fees/recommended`);
      if (j) return fees.parse(j);
      // Plain Esplora (e.g. Blockstream) only has fee-estimates: confirmation target in blocks -> sat/vB.
      const e = z.record(z.string(), z.number()).parse(await getJson(`${base}/fee-estimates`));
      const at = (n: string) => Math.max(1, Math.ceil(e[n] ?? 1));
      return { fastestFee: at("1"), halfHourFee: at("3"), hourFee: at("6") };
    },
    broadcast: async (hex: string) => {
      const r = await fetch(`${base}/tx`, { method: "POST", body: hex, signal: AbortSignal.timeout(20_000) });
      const text = (await r.text()).trim();
      if (!r.ok) throw new Error(`broadcast failed: ${text.slice(0, 300)}`);
      return text;
    },
  };
}

const unisatEnvelope = <T extends z.ZodType>(data: T) => z.object({ code: z.number(), msg: z.string().optional(), data: data.nullable().optional() });
const runeInfo = z.object({
  runeid: z.string(),
  rune: z.string(),
  spacedRune: z.string(),
  divisibility: z.number(),
  symbol: z.string(),
  etching: z.string(),
  premine: z.string(),
  height: z.number(),
});
export type RuneInfo = z.infer<typeof runeInfo>;
const runeUtxo = z.object({
  txid: z.string(),
  vout: z.number(),
  satoshi: z.number().optional(),
  height: z.number().optional(),
  runes: z.array(z.object({ runeid: z.string(), amount: z.string() })),
});
export type RuneUtxo = z.infer<typeof runeUtxo>;

export function unisat(env: Env) {
  const base = env.UNISAT_API.replace(/\/$/, "");
  const headers: Record<string, string> = env.UNISAT_API_KEY ? { Authorization: `Bearer ${env.UNISAT_API_KEY}` } : {};
  const call = async <T extends z.ZodType>(path: string, shape: T): Promise<z.infer<T> | null> => {
    const j = unisatEnvelope(shape).parse(await getJson(`${base}${path}`, { headers }));
    if (j.code !== 0) throw new Error(`unisat ${path}: ${j.msg}`);
    return (j.data ?? null) as z.infer<T> | null;
  };
  // The index moves once per block; caching its height keeps the loops inside the daily API quota.
  let height = { at: 0, value: 0 };
  return {
    indexedHeight: async () => (await call("/v1/indexer/blockchain/info", z.object({ blocks: z.number() })))?.blocks ?? 0,
    runesHeight: async () => {
      if (Date.now() - height.at < 120_000) return height.value;
      const value = (await call("/v1/indexer/runes/info-list?start=0&limit=1", z.object({ height: z.number() })))?.height ?? 0;
      height = { at: Date.now(), value };
      return value;
    },
    // Exact lookup: the info-list search is fuzzy, so a top-1 hit can miss an existing exact name.
    runeByName: async (name: string) => await call(`/v1/indexer/runes/${encodeURIComponent(name)}/info`, runeInfo),
    runeUtxos: async (address: string, runeId: string) =>
      (await call(`/v1/indexer/address/${address}/runes/${runeId}/utxo?start=0&limit=200`, z.object({ utxo: z.array(runeUtxo) })))?.utxo ?? [],
    outputRunes: async (txid: string, vout: number) =>
      (await call(`/v1/indexer/runes/utxo/${txid}/${vout}/balance`, z.array(z.object({ runeid: z.string(), amount: z.string() })))) ?? [],
  };
}

export type Mempool = ReturnType<typeof mempool>;
export type Unisat = ReturnType<typeof unisat>;
