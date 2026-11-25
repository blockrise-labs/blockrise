import { NextResponse } from "next/server";
import { z } from "zod";
import { depositAddress } from "@blockrise/shared";
import { db, plain } from "@/lib/db";
import { env } from "@/lib/env";
import { NET } from "@/lib/network";
import { limited } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";
const input = z.object({ token: z.string().regex(/^0x[0-9a-fA-F]{40}$/), evmRecipient: z.string().regex(/^0x[0-9a-fA-F]{40}$/) });

export async function POST(req: Request) {
  if (limited(req, "deposit", 10)) return NextResponse.json({ error: "Too many deposit requests, try again shortly" }, { status: 429 });
  const p = input.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Pick a market and connect a wallet" }, { status: 400 });
  const token = p.data.token.toLowerCase();
  const market = await db().market.findUnique({ where: { token } });
  if (!market) return NextResponse.json({ error: "That Rune has no Blockrise market" }, { status: 404 });
  const d = await db().$transaction(async (tx) => {
    const created = await tx.deposit.create({
      data: { token, runeId: market.runeId, evmRecipient: p.data.evmRecipient.toLowerCase(), depositAddress: `pending:${crypto.randomUUID()}`, expiresAt: new Date(Date.now() + 7 * 86_400_000) },
    });
    return tx.deposit.update({ where: { id: created.id }, data: { depositAddress: depositAddress(NET.btcNetwork, env().CUSTODY_PUBKEY, created.seq) } });
  });
  return NextResponse.json({ deposit: plain(d) }, { status: 201 });
}

export async function GET(req: Request) {
  const r = new URL(req.url).searchParams.get("recipient")?.toLowerCase();
  if (!r || !/^0x[0-9a-f]{40}$/.test(r)) return NextResponse.json({ deposits: [] });
  const deposits = await db().deposit.findMany({ where: { evmRecipient: r }, include: { credits: { orderBy: { createdAt: "asc" } } }, orderBy: { createdAt: "desc" }, take: 20 });
  return NextResponse.json({ deposits: plain(deposits) }, { headers: { "cache-control": "no-store" } });
}
