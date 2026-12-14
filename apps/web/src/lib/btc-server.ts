import "server-only";
import { z } from "zod";
import { env } from "./env";
import { cached } from "./cache";

export async function feeRate(): Promise<number> {
  return cached("btc-fees", 60_000, async () => {
    const r = await fetch(`${env().MEMPOOL_API}/v1/fees/recommended`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    const j = z.object({ halfHourFee: z.number(), fastestFee: z.number() }).parse(await r.json());
    // halfHourFee keeps etchings cheap; the worker prices the reveal from the same tier.
    return Math.max(1, Math.ceil(j.halfHourFee));
  });
}

export async function btcTipStrict(): Promise<number> {
  return cached("btc-tip", 30_000, async () => {
    const r = await fetch(`${env().MEMPOOL_API}/blocks/tip/height`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) throw new Error("tip unavailable");
    return Number(await r.text());
  });
}

/** Is the rune name already etched on Bitcoin (per the Runes index)? */
export async function runeTaken(rune: string): Promise<boolean> {
  const headers: Record<string, string> = env().UNISAT_API_KEY ? { Authorization: `Bearer ${env().UNISAT_API_KEY}` } : {};
  // Exact lookup: the info-list search is fuzzy, so a top-1 hit can miss an existing exact name.
  const r = await fetch(`${env().UNISAT_API}/v1/indexer/runes/${encodeURIComponent(rune)}/info`, { headers, signal: AbortSignal.timeout(10_000), cache: "no-store" });
  const j = z.object({ code: z.number(), data: z.object({ rune: z.string() }).nullable().optional() }).parse(await r.json());
  if (j.code !== 0) throw new Error("runes index unavailable");
  return j.data?.rune === rune;
}
