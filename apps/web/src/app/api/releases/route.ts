import { NextResponse } from "next/server";
import { db, plain } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams.get("user")?.toLowerCase();
  if (!u || !/^0x[0-9a-f]{40}$/.test(u)) return NextResponse.json({ releases: [] });
  const releases = await db().release.findMany({ where: { user: u }, orderBy: { id: "desc" }, take: 20 });
  return NextResponse.json({ releases: plain(releases).map(({ btcHex: _h, ...r }) => r) }, { headers: { "cache-control": "no-store" } });
}
