import { NextResponse } from "next/server";
import { launchById } from "@/lib/data";
import { bitcoinTip } from "@/lib/chain-status";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const launch = await launchById(id);
  if (!launch) return NextResponse.json({ error: "Launch not found" }, { status: 404 });
  return NextResponse.json({ launch, btcTip: await bitcoinTip() }, { headers: { "cache-control": "no-store" } });
}
