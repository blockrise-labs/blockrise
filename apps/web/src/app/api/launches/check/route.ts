import { NextResponse } from "next/server";
import { commitAmountFor, minimumNameLength, parseSpacedRune, validateRuneName } from "@blockrise/shared";
import { btcTipStrict, ethQuote, feeRate, runeTaken } from "@/lib/btc-server";
import { db } from "@/lib/db";
import { NET } from "@/lib/network";
import { limited } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (limited(req, "check", 120)) return NextResponse.json({ error: "Too many checks, slow down a moment" }, { status: 429 });
  const name = new URL(req.url).searchParams.get("name") ?? "";
  try {
    const [height, rate] = await Promise.all([btcTipStrict(), feeRate()]);
    const minLength = minimumNameLength(NET.btcNetwork, height + 6);
    let parsed;
    try {
      parsed = parseSpacedRune(name);
    } catch (e) {
      return NextResponse.json({ ok: false, reason: (e as Error).message, minLength, height, feeRate: rate, commitSats: commitAmountFor(rate) });
    }
    const invalid = validateRuneName(NET.btcNetwork, height + 6, parsed.rune);
    if (invalid) return NextResponse.json({ ok: false, reason: invalid, minLength, height, feeRate: rate, commitSats: commitAmountFor(rate), ...parsed });
    const pending = await db().launch.findFirst({ where: { rune: parsed.rune, status: { in: ["AWAITING_FUNDS", "COMMIT_CONFIRMING", "REVEAL_BROADCAST", "VERIFYING_RESERVE", "ACTIVATING", "LIVE"] } } });
    if (pending) return NextResponse.json({ ok: false, reason: "Another Blockrise launch is already etching this name", minLength, height, feeRate: rate, commitSats: commitAmountFor(rate), ...parsed });
    if (await runeTaken(parsed.rune)) return NextResponse.json({ ok: false, reason: "Already etched on Bitcoin", minLength, height, feeRate: rate, commitSats: commitAmountFor(rate), ...parsed });
    const eth = await ethQuote(commitAmountFor(rate), rate);
    return NextResponse.json({ ok: true, minLength, height, feeRate: rate, commitSats: commitAmountFor(rate), ethWei: eth?.wei.toString(), ...parsed });
  } catch {
    return NextResponse.json({ ok: false, reason: "Bitcoin services did not answer, try again in a few seconds" }, { status: 503 });
  }
}
