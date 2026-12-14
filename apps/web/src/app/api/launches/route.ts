import { NextResponse } from "next/server";
import { commitAmountFor, commitPayment, ETH_QUOTE_TTL_MS, floatAddress, inscriptionBody, isValidBtcAddress, launchKey, validateRuneName } from "@blockrise/shared";
import { rpcClient } from "@/lib/chain-status";
import { LAUNCHPAD, blockriseLaunchpadAbi } from "@/lib/contracts";
import { btcTipStrict, ethQuote, feeRate, runeTaken } from "@/lib/btc-server";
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
  const eth = v.payWith === "eth";
  if (!eth && !isValidBtcAddress(NET.btcNetwork, v.refundBtcAddress)) return NextResponse.json({ error: `Refund address must be a Bitcoin ${NET.btcNetwork} address`, field: "refundBtcAddress" }, { status: 400 });
  try {
    const [height, rate] = await Promise.all([btcTipStrict(), feeRate()]);
    const invalid = validateRuneName(NET.btcNetwork, height + 6, v.rune);
    if (invalid) return NextResponse.json({ error: invalid, field: "name" }, { status: 400 });
    if (await runeTaken(v.rune)) return NextResponse.json({ error: "Already etched on Bitcoin", field: "name" }, { status: 409 });
    const busy = await db().launch.findFirst({ where: { rune: v.rune, status: { in: ["AWAITING_FUNDS", "COMMIT_CONFIRMING", "REVEAL_BROADCAST", "VERIFYING_RESERVE", "ACTIVATING", "LIVE"] } } });
    if (busy) return NextResponse.json({ error: "Another Blockrise launch is already etching this name", field: "name" }, { status: 409 });
    if (!LAUNCHPAD) return NextResponse.json({ error: "Launches open once contracts are live on this network" }, { status: 503 });
    // CREATE2 fixes the ERC-20 address before the etching, so the Bitcoin inscription can name it.
    const token = await rpcClient().readContract({ address: LAUNCHPAD, abi: blockriseLaunchpadAbi, functionName: "predictToken", args: [v.spaced] });
    const body = inscriptionBody({ rune: v.spaced, ticker: v.ticker, token, description: v.description, website: v.website });
    const inscription = new TextDecoder().decode(body);
    const commitSats = commitAmountFor(rate, body.length);
    const quote = eth ? await ethQuote(commitSats, rate) : null;
    if (eth && !quote) return NextResponse.json({ error: "ETH checkout is busy right now. Pay in BTC or try again in a few minutes", field: "payWith" }, { status: 503 });
    const quoteExpiresAt = new Date(Date.now() + ETH_QUOTE_TTL_MS);
    const launch = await db().$transaction(async (tx) => {
      const created = await tx.launch.create({
        data: {
          rune: v.rune, spacedRune: v.spaced, spacers: v.spacers, ticker: v.ticker, symbol: v.symbol, divisibility: v.divisibility,
          supply: v.supplyBase.toString(), creatorEvm: v.creatorEvm.toLowerCase(),
          refundBtcAddress: eth ? floatAddress(NET.btcNetwork, env().CUSTODY_PUBKEY) : v.refundBtcAddress,
          ...(quote && { payWith: "ETH" as const, quoteWei: quote.wei.toString(), quoteExpiresAt }),
          description: v.description, website: v.website, xUrl: v.xUrl, logo: v.logo, predictedToken: token.toLowerCase(), inscription,
          commitAddress: `pending:${crypto.randomUUID()}`, commitAmountSats: BigInt(commitSats), feeRate: rate,
          // An unpaid ETH quote lapses with a short grace; the worker extends it once the float funds the commit.
          expiresAt: quote ? new Date(quoteExpiresAt.getTime() + 5 * 60_000) : new Date(Date.now() + env().COMMIT_TTL_HOURS * 3_600_000),
          events: { create: { status: "AWAITING_FUNDS", note: quote ? "Launch created. Waiting for the ETH payment." : "Launch created. Waiting for the commit payment." } },
        },
      });
      const address = commitPayment(NET.btcNetwork, env().CUSTODY_PUBKEY, created.seq, v.rune, body).address!;
      return tx.launch.update({ where: { id: created.id }, data: { commitAddress: address } });
    });
    return NextResponse.json({ id: launch.id, commitAddress: launch.commitAddress, commitSats: Number(launch.commitAmountSats), ...(quote && { payKey: launchKey(launch.id), quoteWei: quote.wei.toString() }) }, { status: 201 });
  } catch (e) {
    console.error("launch create failed", e);
    return NextResponse.json({ error: "Bitcoin services did not answer, try again in a few seconds" }, { status: 503 });
  }
}

export async function GET(req: Request) {
  const creator = new URL(req.url).searchParams.get("creator")?.toLowerCase();
  if (!creator || !/^0x[0-9a-f]{40}$/.test(creator)) return NextResponse.json({ launches: [] });
  const launches = await db().launch.findMany({ where: { creatorEvm: creator }, orderBy: { createdAt: "desc" }, take: 20 });
  return NextResponse.json({ launches: plain(launches).map(({ revealHex: _r, fundHex: _f, ...l }) => l) });
}
