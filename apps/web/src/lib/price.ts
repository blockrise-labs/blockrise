import "server-only";
import { z } from "zod";
import { cached } from "./cache";

/** ETH and BTC in USD from a public price feed, for display only (trades always settle in WETH). */
function usdPrices() {
  return cached("usd-prices", 300_000, async () => {
    const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=ethereum,bitcoin&vs_currencies=usd", { signal: AbortSignal.timeout(6000), cache: "no-store" });
    const j = z.object({ ethereum: z.object({ usd: z.number() }), bitcoin: z.object({ usd: z.number() }) }).parse(await r.json());
    return { eth: j.ethereum.usd, btc: j.bitcoin.usd };
  });
}

/** BTC per 1 ETH. */
export async function btcPerEth(): Promise<number | null> {
  return usdPrices().then((p) => p.eth / p.btc).catch(() => null);
}

/** USD per 1 ETH. */
export async function ethUsd(): Promise<number | null> {
  return usdPrices().then((p) => p.eth).catch(() => null);
}

/** Sats per whole token from a WETH-wei-per-token price. */
export function satsPerToken(weiPerToken: bigint | string, rate: number | null) {
  if (rate === null) return null;
  const sats = (Number(BigInt(weiPerToken)) / 1e18) * rate * 1e8;
  if (!Number.isFinite(sats) || sats <= 0) return null;
  return sats >= 1 ? sats.toLocaleString("en-US", { maximumFractionDigits: 2 }) : sats.toPrecision(3);
}
