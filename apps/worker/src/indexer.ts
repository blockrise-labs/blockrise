// Polls Blockrise contract events into Postgres; the app reads markets, trades and reserves only from here.
import { parseAbi, parseEventLogs, type Log } from "viem";
import { blockriseCurveAbi, blockriseLaunchpadAbi, blockriseRuneAbi, launchKey } from "@blockrise/shared";
import type { Prisma, PrismaClient } from "@blockrise/db";
import type { Chain } from "./chain";
import { log } from "./log";

const beaconAbi = parseAbi(["event Upgraded(address indexed implementation)", "event OwnershipTransferred(address indexed previousOwner, address indexed newOwner)"]);
// Admin/upgrade events kept as a public audit trail (proof-of-reserves page).
const PROTOCOL = new Set(["Upgraded", "OwnershipTransferStarted", "OwnershipTransferred", "RoleGranted", "RoleRevoked", "Paused", "Unpaused", "ParamsUpdated", "Initialized"]);
const CHUNK = 5_000n;
const lc = (a: string) => a.toLowerCase();
const dec = (v: bigint) => v.toString();

export async function indexOnce(db: PrismaClient, chain: Chain) {
  const head = (await chain.pub.getBlockNumber()) - 2n;
  // One cursor per deployment, so a redeploy starts from its own start block.
  const CURSOR = `evm:${lc(chain.launchpad.address)}`;
  const beacon = chain.net.deployment!.contracts.BlockriseRune.beacon;
  const cursor = await db.cursor.findUnique({ where: { key: CURSOR } });
  let from = cursor ? BigInt(cursor.block) + 1n : BigInt(chain.net.deployment!.startBlock);
  if (from > head) return 0;
  let processed = 0;
  while (from <= head) {
    const to = from + CHUNK - 1n > head ? head : from + CHUNK - 1n;
    const logs = await chain.pub.getLogs({ address: [chain.launchpad.address, chain.curve.address, beacon], fromBlock: from, toBlock: to });
    const parsed = [
      ...parseEventLogs({ abi: beaconAbi, logs: logs.filter((l) => lc(l.address) === lc(beacon)) }),
      ...parseEventLogs({ abi: blockriseCurveAbi, logs: logs.filter((l) => lc(l.address) === lc(chain.curve.address)) }),
      ...parseEventLogs({ abi: blockriseLaunchpadAbi, logs: logs.filter((l) => lc(l.address) === lc(chain.launchpad.address)) }),
    ].sort((a, b) => (a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1));
    const times = new Map<bigint, Date>();
    const ts = async (l: Log) => {
      const bn = l.blockNumber!;
      if (!times.has(bn)) times.set(bn, new Date(Number((await chain.pub.getBlock({ blockNumber: bn })).timestamp) * 1000));
      return times.get(bn)!;
    };
    for (const ev of parsed) {
      await handle(db, chain, ev, await ts(ev));
      processed++;
    }
    await db.cursor.upsert({ where: { key: CURSOR }, create: { key: CURSOR, block: Number(to) }, update: { block: Number(to) } });
    from = to + 1n;
  }
  if (processed) log("indexer", "indexed events", { processed, head });
  return processed;
}

type Ev = ReturnType<typeof parseEventLogs<typeof blockriseCurveAbi | typeof blockriseLaunchpadAbi | typeof beaconAbi>>[number];

const jsonArgs = (a: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : typeof v === "string" ? v.toLowerCase() : v]));

async function handle(db: PrismaClient, chain: Chain, ev: Ev, at: Date) {
  const id = `${ev.transactionHash}:${ev.logIndex}`;
  const a = ev.args as Record<string, any>;
  if (PROTOCOL.has(ev.eventName)) {
    await db.protocolEvent.upsert({
      where: { id },
      create: { id, contract: lc(ev.address), name: ev.eventName, args: jsonArgs(a) as Prisma.InputJsonObject, txHash: ev.transactionHash, blockNumber: Number(ev.blockNumber), timestamp: at },
      update: {},
    });
    return;
  }
  switch (ev.eventName) {
    case "MarketCreated": {
      const token = lc(a.token);
      const read = (functionName: "runeId" | "spacedRune" | "symbol" | "runeDivisibility") =>
        chain.pub.readContract({ address: a.token, abi: blockriseRuneAbi, functionName });
      const [runeId, spacedRune, ticker, div] = await Promise.all([read("runeId"), read("spacedRune"), read("symbol"), read("runeDivisibility")]);
      const price = ((a.virtualWeth as bigint) * 10n ** 18n) / ((a.virtualToken as bigint) + (a.curveTokens as bigint));
      const data = {
        runeId: String(runeId), spacedRune: String(spacedRune), ticker: String(ticker), divisibility: Number(div),
        supply: dec(a.supply), curveTokens: dec(a.curveTokens), lpTokens: dec(a.lpTokens), virtualWeth: dec(a.virtualWeth),
        virtualToken: dec(a.virtualToken), realWeth: "0", tokensLeft: dec(a.curveTokens), target: dec(a.target), lastPrice: dec(price),
        reserve: dec(a.supply), totalSupply: dec(a.supply), pool: lc(a.pool), etchTxid: "", createdTx: ev.transactionHash,
        createdBlock: Number(ev.blockNumber), createdAt: at,
      };
      await db.market.upsert({ where: { token }, create: { token, ...data }, update: data });
      break;
    }
    case "RuneActivated":
      await db.market.update({
        where: { token: lc(a.token) },
        data: { etchTxid: (a.etchTxid as string).slice(2), creator: /^0x0{40}$/i.test(a.creator) ? null : lc(a.creator), devBuyWeth: dec(a.devBuy) },
      });
      await db.launch.updateMany({ where: { runeId: a.runeId }, data: { tokenAddress: lc(a.token), activationTx: ev.transactionHash } });
      break;
    case "Trade": {
      const token = lc(a.token);
      await db.$transaction([
        db.trade.upsert({
          where: { id },
          create: {
            id, token, trader: lc(a.trader), isBuy: a.isBuy, wethAmount: dec(a.wethAmount), tokenAmount: dec(a.tokenAmount), fee: dec(a.fee),
            priceAfter: dec(a.priceAfter), realWethAfter: dec(a.realWeth), tokensLeftAfter: dec(a.tokensLeft), txHash: ev.transactionHash,
            blockNumber: Number(ev.blockNumber), timestamp: at,
          },
          update: {},
        }),
        db.market.update({
          where: { token },
          data: { realWeth: dec(a.realWeth), tokensLeft: dec(a.tokensLeft), lastPrice: dec(a.priceAfter), volumeWeth: { increment: dec(a.wethAmount) }, tradeCount: { increment: 1 } },
        }),
      ]);
      break;
    }
    case "CreatorFeeAccrued":
      await db.market.update({ where: { token: lc(a.token) }, data: { creatorFees: { increment: dec(a.amount) } } });
      break;
    case "TargetReached":
      await db.market.update({ where: { token: lc(a.token) }, data: { status: "GRADUATING" } });
      break;
    case "Graduated":
      await db.market.update({
        where: { token: lc(a.token) },
        data: { status: "GRADUATED", graduatedTx: ev.transactionHash, graduatedAt: at, lpLiquidity: dec(a.liquidity), realWeth: "0" },
      });
      break;
    case "ReserveAttested":
      await db.reserveAttestation.upsert({
        where: { id },
        create: { id, token: lc(a.token), reserve: dec(a.reserve), supply: dec(a.supply), btcRef: (a.btcRef as string).slice(2), txHash: ev.transactionHash, blockNumber: Number(ev.blockNumber), timestamp: at },
        update: {},
      });
      await db.market.updateMany({ where: { token: lc(a.token) }, data: { reserve: dec(a.reserve), totalSupply: dec(a.supply) } });
      break;
    case "BridgeMinted":
      await db.depositCredit.updateMany({
        where: { txid: (a.btcTxid as string).slice(2), vout: Number(a.vout) },
        data: { status: "MINTED", mintTx: ev.transactionHash },
      });
      break;
    case "ReleaseRequested":
      await db.release.upsert({
        where: { id: Number(a.id) },
        create: { id: Number(a.id), token: lc(a.token), user: lc(a.user), tokenAmount: dec(a.tokenAmount), runeAmount: dec(a.runeAmount), btcAddress: a.btcAddress, requestTx: ev.transactionHash },
        update: {},
      });
      break;
    case "ReleaseConfirmed":
      await db.release.update({ where: { id: Number(a.id) }, data: { status: "CONFIRMED", confirmTx: ev.transactionHash } });
      break;
    case "ReleaseRefunded":
      await db.release.update({ where: { id: Number(a.id) }, data: { status: "REFUNDED", refundTx: ev.transactionHash, note: a.reason } });
      break;
    case "LaunchPaid":
    case "LaunchPaymentSettled":
    case "LaunchPaymentRefunded": {
      const paid = ev.eventName === "LaunchPaid";
      const open = await db.launch.findMany({ where: { payWith: "ETH", ...(paid ? { payTx: null } : { payoutTx: null }) }, select: { id: true } });
      const hit = open.find((l) => launchKey(l.id) === lc(a.key));
      if (hit) await db.launch.update({ where: { id: hit.id }, data: paid ? { payTx: ev.transactionHash, paidWei: dec(a.amount) } : { payoutTx: ev.transactionHash } });
      break;
    }
    default:
      break;
  }
}
