import { NextResponse } from "next/server";
import { listMarkets } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ markets: await listMarkets() }, { headers: { "cache-control": "no-store" } });
}
