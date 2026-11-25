import { NextResponse } from "next/server";
import { attestations, getMarket, getTrades } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(token)) return NextResponse.json({ error: "Bad token address" }, { status: 400 });
  const market = await getMarket(token);
  if (!market) return NextResponse.json({ error: "Market not found" }, { status: 404 });
  const [trades, atts] = await Promise.all([getTrades(token), attestations(token.toLowerCase(), 10)]);
  return NextResponse.json({ market, trades, attestations: atts }, { headers: { "cache-control": "no-store" } });
}
