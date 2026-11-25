import { NextResponse } from "next/server";
import { commitAmountFor, commitPayment, isValidBtcAddress, validateRuneName } from "@blockrise/shared";
import { btcTipStrict, feeRate, runeTaken } from "@/lib/btc-server";
import { db, plain } from "@/lib/db";
import { env } from "@/lib/env";
import { launchInput } from "@/lib/launch-input";
import { NET } from "@/lib/network";
import { limited } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (limited(req, "launch", 10)) return NextResponse.json({ error: "Too many launches from this address, try again shortly" }, { status: 429 });
  const parsed = launchInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input", field: parsed.error.issues[0]?.path[0] }, { status: 400 });
  const v = parsed.data;
  if (!isValidBtcAddress(NET.btcNetwork, v.refundBtcAddress)) return NextResponse.json({ error: `Refund address must be a Bitcoin ${NET.btcNetwork} address`, field: "refundBtcAddress" }, { status: 400 });
  try {
    const [height, rate] = await Promise.all([btcTipStrict(), feeRate()]);
    const invalid = validateRuneName(NET.btcNetwork, height + 6, v.rune);
    if (invalid) return NextResponse.json({ error: invalid, field: "name" }, { status: 400 });
    if (await runeTaken(v.rune)) return NextResponse.json({ error: "Already etched on Bitcoin", field: "name" }, { status: 409 });
    const busy = await db().launch.findFirst({ where: { rune: v.rune, status: { in: ["AWAITING_FUNDS", "COMMIT_CONFIRMING", "REVEAL_BROADCAST", "VERIFYING_RESERVE", "ACTIVATING", "LIVE"] } } });
    if (busy) return NextResponse.json({ error: "Another Blockrise launch is already etching this name", field: "name" }, { status: 409 });
    const launch = await db().$transaction(async (tx) => {
      const created = await tx.launch.create({
        data: {
          rune: v.rune, spacedRune: v.spaced, spacers: v.spacers, ticker: v.ticker, symbol: v.symbol, divisibility: v.divisibility,
          supply: v.supplyBase.toString(), creatorEvm: v.creatorEvm.toLowerCase(), refundBtcAddress: v.refundBtcAddress,
          commitAddress: `pending:${crypto.randomUUID()}`, commitAmountSats: BigInt(commitAmountFor(rate)), feeRate: rate,
          expiresAt: new Date(Date.now() + env().COMMIT_TTL_HOURS * 3_600_000),
          events: { create: { status: "AWAITING_FUNDS", note: "Launch created. Waiting for the commit payment." } },
        },
      });
      const address = commitPayment(NET.btcNetwork, env().CUSTODY_PUBKEY, created.seq, v.rune).address!;
      return tx.launch.update({ where: { id: created.id }, data: { commitAddress: address } });
    });
    return NextResponse.json({ id: launch.id, commitAddress: launch.commitAddress, commitSats: Number(launch.commitAmountSats) }, { status: 201 });
  } catch (e) {
    console.error("launch create failed", e);
    return NextResponse.json({ error: "Bitcoin services did not answer, try again in a few seconds" }, { status: 503 });
  }
}

export async function GET(req: Request) {
  const creator = new URL(req.url).searchParams.get("creator")?.toLowerCase();
  if (!creator || !/^0x[0-9a-f]{40}$/.test(creator)) return NextResponse.json({ launches: [] });
  const launches = await db().launch.findMany({ where: { creatorEvm: creator }, orderBy: { createdAt: "desc" }, take: 20 });
  return NextResponse.json({ launches: plain(launches).map(({ revealHex: _r, ...l }) => l) });
}
