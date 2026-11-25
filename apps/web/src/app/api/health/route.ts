import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { rpcClient } from "@/lib/chain-status";
import { NET } from "@/lib/network";

export const dynamic = "force-dynamic";

/** Checks database, Robinhood Chain RPC (chain id must match) and worker heartbeat. */
export async function GET() {
  const out: Record<string, unknown> = { network: NET.key, chainId: NET.chain.id };
  let ok = true;
  try {
    await db().$queryRaw`SELECT 1`;
    const hb = await db().cursor.findUnique({ where: { key: "worker:heartbeat" } });
    const age = hb ? Math.floor(Date.now() / 1000) - hb.block : null;
    out.database = "ok";
    out.workerHeartbeatAgeSec = age;
    if (age === null || age > 300) {
      out.worker = "stale";
      ok = false;
    } else out.worker = "ok";
  } catch (e) {
    ok = false;
    out.database = `error: ${(e as Error).message.slice(0, 120)}`;
  }
  try {
    const c = rpcClient();
    const [id, block] = await Promise.all([c.getChainId(), c.getBlockNumber()]);
    out.rpc = id === NET.chain.id ? "ok" : `wrong chain ${id}`;
    out.block = Number(block);
    if (id !== NET.chain.id) ok = false;
  } catch (e) {
    ok = false;
    out.rpc = `error: ${(e as Error).message.slice(0, 120)}`;
  }
  return NextResponse.json({ status: ok ? "ok" : "degraded", ...out }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
