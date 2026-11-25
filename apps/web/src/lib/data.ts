import "server-only";
import { db, plain } from "./db";

export async function listMarkets() {
  const rows = await db().market.findMany({ orderBy: [{ status: "asc" }, { volumeWeth: "desc" }, { createdAt: "desc" }] });
  return plain(rows);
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
  const { revealHex: _hex, ...launch } = plain(row);
  return launch;
}
export type LaunchView = NonNullable<Awaited<ReturnType<typeof launchById>>>;
