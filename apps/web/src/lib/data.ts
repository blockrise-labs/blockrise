import "server-only";
import { db, plain } from "./db";
import { isProjectWallet } from "./env";
import { logoUrl } from "./media";

export async function listMarkets() {
  const rows = await db().market.findMany({ orderBy: [{ status: "asc" }, { volumeWeth: "desc" }, { createdAt: "desc" }] });
  const launches = await db().launch.findMany({ where: { tokenAddress: { in: rows.map((r) => r.token) }, logo: { not: null } }, select: { tokenAddress: true, logo: true } });
  const logos = new Map(launches.map((l) => [l.tokenAddress, logoUrl(l.logo)]));
  return plain(rows.map((r) => ({ ...r, logo: logos.get(r.token) ?? null })));
}
export type MarketRow = Awaited<ReturnType<typeof listMarkets>>[number];

export async function getMarket(token: string) {
  const m = await db().market.findUnique({ where: { token: token.toLowerCase() } });
  return m ? plain(m) : null;
}

export async function getTrades(token: string, take = 200) {
  return plain(await db().trade.findMany({ where: { token: token.toLowerCase() }, orderBy: [{ blockNumber: "desc" }, { id: "desc" }], take }));
}
export type TradeRow = Awaited<ReturnType<typeof getTrades>>[number];

export async function launchForToken(token: string) {
  const l = await db().launch.findFirst({ where: { tokenAddress: token.toLowerCase() }, include: { events: { orderBy: { createdAt: "asc" } } } });
  return l ? plain(l) : null;
}

export async function latestReserveChecks() {
  const markets = await db().market.findMany({ select: { token: true } });
  const checks = await Promise.all(
    markets.map((m) => db().reserveCheck.findFirst({ where: { token: m.token }, orderBy: { checkedAt: "desc" } })),
  );
  return plain(checks.filter((c): c is NonNullable<typeof c> => c !== null));
}

export async function attestations(token?: string, take = 50) {
  return plain(await db().reserveAttestation.findMany({ where: token ? { token } : {}, orderBy: { blockNumber: "desc" }, take }));
}

export async function recentLaunches(take = 8) {
  return plain(await db().launch.findMany({ orderBy: { createdAt: "desc" }, take, include: { events: { orderBy: { createdAt: "desc" }, take: 1 } } }));
}

export async function protocolStats() {
  const [markets, live, trades, volume, releases, credits, heartbeat] = await Promise.all([
    db().market.count(),
    db().launch.count({ where: { status: "LIVE" } }),
    db().trade.count(),
    db().market.aggregate({ _sum: { volumeWeth: true } }),
    db().release.count({ where: { status: "CONFIRMED" } }),
    db().depositCredit.count({ where: { status: "MINTED" } }),
    db().cursor.findUnique({ where: { key: "worker:heartbeat" } }),
  ]);
  return {
    markets,
    liveLaunches: live,
    trades,
    volumeWeth: volume._sum.volumeWeth?.toFixed(0) ?? "0",
    releases,
    bridgeMints: credits,
    workerSeenAt: heartbeat ? heartbeat.block * 1000 : null,
  };
}
export type ProtocolStats = Awaited<ReturnType<typeof protocolStats>>;

export async function launchById(id: string) {
  const row = await db().launch.findUnique({ where: { id }, include: { events: { orderBy: { createdAt: "asc" } } } });
  if (!row) return null;
  const { revealHex: _hex, fundHex: _fund, ...launch } = plain(row);
  return launch;
}
export type LaunchView = NonNullable<Awaited<ReturnType<typeof launchById>>>;

/** Everything tied to one EVM address: launches it created, trades, bridge deposits and releases. */
export async function accountActivity(address: string) {
  const a = address.toLowerCase();
  const [launches, trades, deposits, releases] = await Promise.all([
    db().launch.findMany({ where: { creatorEvm: a }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, spacedRune: true, ticker: true, status: true, tokenAddress: true, logo: true, createdAt: true } }),
    db().trade.findMany({ where: { trader: a }, orderBy: { blockNumber: "desc" }, take: 50, include: { market: { select: { ticker: true, spacedRune: true } } } }),
    db().deposit.findMany({ where: { evmRecipient: a }, orderBy: { createdAt: "desc" }, take: 50, include: { credits: true } }),
    db().release.findMany({ where: { user: a }, orderBy: { id: "desc" }, take: 50, select: { id: true, token: true, runeAmount: true, btcAddress: true, status: true, requestTx: true, btcTxid: true, createdAt: true } }),
  ]);
  return plain({ launches, trades, deposits, releases });
}
export type AccountActivity = Awaited<ReturnType<typeof accountActivity>>;

export type ActivityItem = { kind: "buy" | "sell" | "launch" | "graduate"; at: string; ticker: string; spacedRune: string; token: string | null; wethAmount?: string; tokenAmount?: string; trader?: string; tx: string };

/** Live feed: trades, new markets and graduations, newest first. */
export async function activityFeed(take = 30): Promise<ActivityItem[]> {
  const [trades, markets] = await Promise.all([
    db().trade.findMany({ orderBy: [{ blockNumber: "desc" }, { id: "desc" }], take, include: { market: { select: { ticker: true, spacedRune: true } } } }),
    db().market.findMany({ orderBy: { createdAt: "desc" }, take: 10, select: { token: true, ticker: true, spacedRune: true, createdAt: true, createdTx: true, graduatedAt: true, graduatedTx: true } }),
  ]);
  const items: ActivityItem[] = [
    ...trades.map((t) => ({ kind: t.isBuy ? ("buy" as const) : ("sell" as const), at: t.timestamp.toISOString(), ticker: t.market.ticker, spacedRune: t.market.spacedRune, token: t.token, wethAmount: t.wethAmount.toFixed(0), tokenAmount: t.tokenAmount.toFixed(0), trader: isProjectWallet(t.trader) ? undefined : t.trader, tx: t.txHash })),
    ...markets.map((m) => ({ kind: "launch" as const, at: m.createdAt.toISOString(), ticker: m.ticker, spacedRune: m.spacedRune, token: m.token, tx: m.createdTx })),
    ...markets.filter((m) => m.graduatedAt && m.graduatedTx).map((m) => ({ kind: "graduate" as const, at: m.graduatedAt!.toISOString(), ticker: m.ticker, spacedRune: m.spacedRune, token: m.token, tx: m.graduatedTx! })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, take);
}

/** Fee revenue from indexed Trade events: total, creator share (accrued), protocol share (to the Safe). */
export async function feeTotals() {
  const [trades, perMarket] = await Promise.all([
    db().trade.aggregate({ _sum: { fee: true, wethAmount: true }, _count: true }),
    db().market.findMany({ orderBy: { volumeWeth: "desc" }, select: { token: true, ticker: true, spacedRune: true, volumeWeth: true, creatorFees: true, tradeCount: true, status: true } }),
  ]);
  const fees = await db().trade.groupBy({ by: ["token"], _sum: { fee: true } });
  const feeOf = new Map(fees.map((f) => [f.token, f._sum.fee?.toFixed(0) ?? "0"]));
  const total = trades._sum.fee?.toFixed(0) ?? "0";
  const creator = perMarket.reduce((s, m) => s + BigInt(m.creatorFees.toFixed(0)), 0n).toString();
  return plain({
    trades: trades._count,
    volume: trades._sum.wethAmount?.toFixed(0) ?? "0",
    total,
    creator,
    protocol: (BigInt(total) - BigInt(creator)).toString(),
    markets: perMarket.map((m) => ({ ...m, fees: feeOf.get(m.token) ?? "0" })),
  });
}
export type FeeTotals = Awaited<ReturnType<typeof feeTotals>>;

export async function protocolEvents(take = 100) {
  return plain(await db().protocolEvent.findMany({ orderBy: [{ blockNumber: "desc" }, { id: "desc" }], take }));
}
