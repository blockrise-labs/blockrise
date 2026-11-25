import { NextResponse } from "next/server";
import { bitcoinTip, robinhoodBlock } from "@/lib/chain-status";
import { limited } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Chain heads for the live counters on the site; both lookups are cached server-side. */
export async function GET(req: Request) {
  if (limited(req, "pulse", 90)) return NextResponse.json({ error: "slow down" }, { status: 429 });
  // A slow Bitcoin API must not stall the counters; the lookup keeps running and fills the cache for the next poll.
  const btc = Promise.race([bitcoinTip(), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  const [b, rh] = await Promise.all([btc, robinhoodBlock()]);
  return NextResponse.json({ btc: b, rh, at: Date.now() }, { headers: { "cache-control": "no-store" } });
}
