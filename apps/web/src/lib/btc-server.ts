import "server-only";
import { z } from "zod";
import { env } from "./env";
import { cached } from "./cache";
import { ethLaunchSats, ethQuoteWei, floatAddress } from "@blockrise/shared";
import { db } from "./db";
import { NET } from "./network";
import { btcPerEth } from "./price";

export async function feeRate(): Promise<number> {
  return cached("btc-fees", 60_000, async () => {
    const r = await fetch(`${env().MEMPOOL_API}/v1/fees/recommended`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    // Plain Esplora (e.g. Blockstream) has no /v1/fees; its 3-block estimate is the same tier.
    if (r.status === 404) {
      const e = await fetch(`${env().MEMPOOL_API}/fee-estimates`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
      return Math.max(1, Math.ceil(z.record(z.string(), z.number()).parse(await e.json())["3"] ?? 1));
    }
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

/** Sats in the launch float not yet promised to an ETH launch that paid or may still pay. */
async function floatFree(): Promise<number> {
  const address = floatAddress(NET.btcNetwork, env().CUSTODY_PUBKEY);
  const total = await cached("btc-float", 30_000, async () => {
    const r = await fetch(`${env().MEMPOOL_API}/address/${address}/utxo`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) throw new Error("float unavailable");
    return z.array(z.object({ value: z.number() })).parse(await r.json()).reduce((s, u) => s + u.value, 0);
  });
  const open = await db().launch.findMany({
    where: { payWith: "ETH", status: "AWAITING_FUNDS", fundTxid: null, expiresAt: { gt: new Date() } },
    select: { commitAmountSats: true, feeRate: true },
  });
  return open.reduce((left, l) => left - ethLaunchSats(Number(l.commitAmountSats), l.feeRate), total);
}

/** ETH price of an etching, or null when the price feed is down or the float cannot cover it. */
export async function ethQuote(commitSats: number, rate: number): Promise<{ wei: bigint; sats: number } | null> {
  const sats = ethLaunchSats(commitSats, rate);
  const [perEth, free] = await Promise.all([btcPerEth(), floatFree().catch(() => 0)]);
  if (!perEth || free < sats) return null;
  return { wei: ethQuoteWei(sats, perEth), sats };
}
