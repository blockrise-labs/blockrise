import { getPrisma } from "@blockrise/db";
import { loadEnv } from "./env";
import { makeChain } from "./chain";
import { makeCtx } from "./ctx";
import { indexOnce } from "./indexer";
import { processLaunches, processPayouts } from "./launches";
import { processDeposits } from "./deposits";
import { processReleases } from "./releases";
import { checkReserves, graduateReady } from "./reserves";
import { log } from "./log";

const env = loadEnv();
const db = getPrisma();
const chain = makeChain(env);
const ctx = makeCtx(env, db, chain);
let stopping = false;

function loop(name: string, everyMs: number, fn: () => Promise<unknown>) {
  const run = async () => {
    while (!stopping) {
      const started = Date.now();
      try {
        await fn();
      } catch (e) {
        log(name, "loop error", { error: String((e as Error).message) });
      }
      await new Promise((r) => setTimeout(r, Math.max(1000, everyMs - (Date.now() - started))));
    }
  };
  void run();
}

log("worker", "starting", { network: env.NETWORK, custody: ctx.custodyAddress, chainId: chain.net.chain.id });
loop("indexer", env.POLL_MS, async () => {
  await indexOnce(db, chain);
  await db.cursor.upsert({ where: { key: "worker:heartbeat" }, create: { key: "worker:heartbeat", block: Math.floor(Date.now() / 1000) }, update: { block: Math.floor(Date.now() / 1000) } });
});
// Separate loops so an index outage in one flow never stalls the others.
loop("launches", 30_000, () => processLaunches(ctx));
loop("payouts", 30_000, () => processPayouts(ctx));
loop("deposits", 30_000, () => processDeposits(ctx));
loop("releases", 30_000, () => processReleases(ctx));
loop("keeper", 15_000, () => graduateReady(ctx));
loop("reserves", 300_000, () => checkReserves(ctx));

for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.on(sig, async () => {
    stopping = true;
    log("worker", "stopping", { sig });
    await db.$disconnect();
    process.exit(0);
  });
}
