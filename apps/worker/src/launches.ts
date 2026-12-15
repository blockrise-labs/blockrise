// Etching state machine: funding -> commit confirmations -> reveal -> index check -> on-chain activation.
import { COMMIT_CONFIRMATIONS, DUST_SATS, REVEAL_VBYTES, type LaunchStatusName } from "./types";
import type { Launch, Prisma } from "@blockrise/db";
import { buildCommitRefund, buildFund, buildReveal, type SpendInput } from "./btc/tx";
import { WATCH_MS } from "./btc/api";
import { childPriv } from "./btc/keys";
import { txidToBytes32, type Ctx } from "./ctx";
import { log } from "./log";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { ethLaunchSats, FUND_VBYTES, launchKey } from "@blockrise/shared";

const ACTIVE: LaunchStatusName[] = ["AWAITING_FUNDS", "COMMIT_CONFIRMING", "REVEAL_BROADCAST", "VERIFYING_RESERVE", "ACTIVATING"];

async function move(ctx: Ctx, l: Launch, status: LaunchStatusName, note: string, data: Prisma.LaunchUpdateInput = {}, ref?: string) {
  await ctx.db.launch.update({ where: { id: l.id }, data: { ...data, status, statusNote: note, events: { create: { status, note, ref } } } });
  log("launch", note, { id: l.id, status, ref });
}

async function note(ctx: Ctx, l: Launch, statusNote: string) {
  if (l.statusNote !== statusNote) await ctx.db.launch.update({ where: { id: l.id }, data: { statusNote } });
}

export async function processLaunches(ctx: Ctx) {
  const launches = await ctx.db.launch.findMany({ where: { status: { in: ACTIVE } }, orderBy: { createdAt: "asc" } });
  if (!launches.length) return;
  const tip = await ctx.btc.tipHeight();
  for (const l of launches) {
    try {
      await step(ctx, l, tip);
    } catch (e) {
      log("launch", "step failed", { id: l.id, error: String((e as Error).message) });
      await note(ctx, l, "Retrying: Bitcoin service did not answer");
    }
  }
}

async function nameTaken(ctx: Ctx, l: Launch) {
  const info = await ctx.idx.runeByName(l.rune);
  return info && info.etching !== l.revealTxid ? info : null;
}

async function refundCommit(ctx: Ctx, l: Launch, reason: string) {
  if (l.commitTxid == null || l.commitVout == null) return move(ctx, l, "FAILED", reason);
  const utxos = await ctx.btc.utxos(l.commitAddress);
  const u = utxos.find((x) => x.txid === l.commitTxid && x.vout === l.commitVout);
  if (!u) return move(ctx, l, "FAILED", reason);
  const fees = await ctx.btc.fees();
  try {
    const r = buildCommitRefund({
      net: ctx.net, masterPubHex: ctx.custody.masterPubHex, seq: l.seq, rune: l.rune, commit: u,
      childPriv: childPriv(ctx.custody, `etch:${l.seq}`), to: l.refundBtcAddress, feeRate: Math.max(fees.halfHourFee, 1),
    });
    await ctx.btc.broadcast(r.hex);
    const back = l.payWith === "ETH" ? "Bitcoin returned to the float; the ETH refund follows on Robinhood Chain." : "Funds returned to the refund address.";
    await move(ctx, l, "REFUNDED", `${reason} ${back}`, { refundTxid: r.txid }, r.txid);
  } catch (e) {
    await move(ctx, l, "FAILED", `${reason} Refund could not be built: ${(e as Error).message}`);
  }
}

async function step(ctx: Ctx, l: Launch, tip: number) {
  switch (l.status) {
    case "AWAITING_FUNDS": {
      if (l.payWith === "ETH") {
        if (!l.fundTxid) return fundFromFloat(ctx, l);
        // Funded already: make sure the funding tx is out there (a restart can land between save and broadcast).
        if (!(await ctx.btc.txStatus(l.fundTxid))) await ctx.btc.broadcast(l.fundHex!).catch((e) => log("launch", "fund rebroadcast failed", { id: l.id, e: String(e) }));
      }
      // Unpaid BTC launches are only being watched; ETH launches were just funded by the float and need a fresh answer.
      const utxos = await ctx.btc.utxos(l.commitAddress, l.payWith === "ETH" ? 0 : WATCH_MS);
      const u = utxos.sort((a, b) => b.value - a.value)[0];
      if (!u) {
        if (Date.now() > l.expiresAt.getTime()) await move(ctx, l, "EXPIRED", "No funding arrived before the commit window closed.");
        return;
      }
      if (u.value < DUST_SATS + REVEAL_VBYTES) {
        return refundCommit(ctx, { ...l, commitTxid: u.txid, commitVout: u.vout }, `Commit underfunded: received ${u.value} sats.`);
      }
      if (await nameTaken(ctx, l)) return refundCommit(ctx, { ...l, commitTxid: u.txid, commitVout: u.vout }, `${l.spacedRune} was etched by someone else first.`);
      await move(ctx, l, "COMMIT_CONFIRMING", `Commit seen: ${u.value} sats.`, { commitTxid: u.txid, commitVout: u.vout, commitHeight: u.status.block_height ?? null }, u.txid);
      return;
    }
    case "COMMIT_CONFIRMING": {
      const st = await ctx.btc.txStatus(l.commitTxid!);
      if (!st) return move(ctx, l, "AWAITING_FUNDS", "Commit transaction left the mempool; waiting for funds again.", { commitTxid: null, commitVout: null, commitHeight: null });
      if (!st.confirmed) {
        if (l.commitHeight) await move(ctx, l, "COMMIT_CONFIRMING", `Reorg: commit dropped out of block ${l.commitHeight}.`, { commitHeight: null });
        return note(ctx, l, "Commit in mempool, waiting for the first block.");
      }
      if (l.commitHeight && l.commitHeight !== st.block_height) {
        await move(ctx, l, "COMMIT_CONFIRMING", `Reorg: commit moved from block ${l.commitHeight} to ${st.block_height}.`, { commitHeight: st.block_height });
      } else if (!l.commitHeight) {
        await ctx.db.launch.update({ where: { id: l.id }, data: { commitHeight: st.block_height } });
      }
      const confs = tip - st.block_height! + 1;
      if (confs < COMMIT_CONFIRMATIONS) return note(ctx, l, `Commit has ${confs} of ${COMMIT_CONFIRMATIONS} confirmations.`);
      if (await nameTaken(ctx, l)) return refundCommit(ctx, l, `${l.spacedRune} was etched by someone else first.`);
      const fees = await ctx.btc.fees();
      const utxos = await ctx.btc.utxos(l.commitAddress);
      const u = utxos.find((x) => x.txid === l.commitTxid && x.vout === l.commitVout);
      if (!u) return note(ctx, l, "Commit output already spent; checking reveal.");
      const reveal = (feeSats: number) => buildReveal({
        net: ctx.net, masterPubHex: ctx.custody.masterPubHex, seq: l.seq,
        etching: { rune: l.rune, spacers: l.spacers, divisibility: l.divisibility, premine: BigInt(l.supply.toFixed(0)), symbol: l.symbol },
        commit: u, childPriv: childPriv(ctx.custody, `etch:${l.seq}`), custodyAddress: ctx.custodyAddress, feeSats,
        inscription: l.inscription ? utf8ToBytes(l.inscription) : undefined,
      });
      // Price the reveal from its real size; halfHourFee keeps etchings cheap at nano scale.
      const rate = Math.max(fees.halfHourFee, 1);
      const r = reveal(Math.min(Math.ceil((reveal(0).vsize + 1) * rate), u.value - DUST_SATS));
      await ctx.db.launch.update({ where: { id: l.id }, data: { revealHex: r.hex, revealTxid: r.txid } });
      await ctx.btc.broadcast(r.hex);
      return move(ctx, l, "REVEAL_BROADCAST", "Reveal broadcast with the etching runestone.", { revealTxid: r.txid }, r.txid);
    }
    case "REVEAL_BROADCAST": {
      const st = await ctx.btc.txStatus(l.revealTxid!);
      if (!st) {
        await ctx.btc.broadcast(l.revealHex!).catch((e) => log("launch", "rebroadcast failed", { id: l.id, e: String(e) }));
        return note(ctx, l, "Reveal re-broadcast after leaving the mempool.");
      }
      if (!st.confirmed) {
        if (l.revealHeight) await move(ctx, l, "REVEAL_BROADCAST", `Reorg: reveal dropped out of block ${l.revealHeight}.`, { revealHeight: null });
        return note(ctx, l, "Reveal in mempool, waiting for a block.");
      }
      if (l.revealHeight !== st.block_height) await ctx.db.launch.update({ where: { id: l.id }, data: { revealHeight: st.block_height } });
      const confs = tip - st.block_height! + 1;
      if (confs < ctx.env.REVEAL_CONFIRMATIONS) return note(ctx, l, `Reveal has ${confs} of ${ctx.env.REVEAL_CONFIRMATIONS} confirmations.`);
      return move(ctx, l, "VERIFYING_RESERVE", "Etching confirmed. Checking the Runes index for the premine in custody.", { revealHeight: st.block_height });
    }
    case "VERIFYING_RESERVE": {
      const st = await ctx.btc.txStatus(l.revealTxid!);
      if (!st?.confirmed) return move(ctx, l, "REVEAL_BROADCAST", "Reorg: reveal no longer confirmed.", { revealHeight: null });
      const indexed = await ctx.idx.runesHeight();
      if (indexed < st.block_height!) return note(ctx, l, `Runes index at block ${indexed}; etching is in block ${st.block_height}.`);
      const info = await ctx.idx.runeByName(l.rune);
      if (!info) return note(ctx, l, "Waiting for the Runes index to list the etching.");
      if (info.etching !== l.revealTxid) return move(ctx, l, "FAILED", `${l.spacedRune} was etched first by ${info.etching}.`);
      if (info.premine !== l.supply.toFixed(0) || info.divisibility !== l.divisibility) return move(ctx, l, "FAILED", "Indexed etching does not match the launch parameters.");
      const utxos = await ctx.idx.runeUtxos(ctx.custodyAddress, info.runeid);
      const held = utxos.reduce((s, u) => s + BigInt(u.runes.find((r) => r.runeid === info.runeid)?.amount ?? "0"), 0n);
      if (held < BigInt(info.premine)) return note(ctx, l, `Custody shows ${held} of ${info.premine} base units; waiting for the index.`);
      return move(ctx, l, "ACTIVATING", `Reserve verified: ${info.runeid} premine is in custody.`, { runeId: info.runeid }, info.runeid);
    }
    case "ACTIVATING": {
      const key = await ctx.chain.pub.readContract({ ...ctx.chain.launchpad, functionName: "runeKey", args: [l.runeId!] });
      const existing = await ctx.chain.pub.readContract({ ...ctx.chain.launchpad, functionName: "tokenOf", args: [key] });
      let hash: string | null = null;
      if (/^0x0{40}$/.test(existing)) {
        hash = await ctx.chain.send("activateRune", () =>
          ctx.chain.wallet.writeContract({
            ...ctx.chain.launchpad,
            functionName: "activateRune",
            args: [{ runeId: l.runeId!, spacedRune: l.spacedRune, ticker: l.ticker, divisibility: l.divisibility, supply: BigInt(l.supply.toFixed(0)), etchTxid: txidToBytes32(l.revealTxid!), creator: l.creatorEvm as `0x${string}` }],
          }),
        );
      }
      const token = await ctx.chain.pub.readContract({ ...ctx.chain.launchpad, functionName: "tokenOf", args: [key] });
      return move(ctx, l, "LIVE", "Market live on Robinhood Chain.", { tokenAddress: token.toLowerCase(), activationTx: hash ?? l.activationTx }, hash ?? undefined);
    }
  }
}

// ---------- ETH-paid launches ----------

// Float outputs already spent by a funding tx this process broadcast, until the API stops listing them.
const spentByFund = new Set<string>();

async function payment(ctx: Ctx, l: Launch) {
  const [payer, paidAt, status, amount] = await ctx.chain.pub.readContract({ ...ctx.chain.launchpad, functionName: "launchPayments", args: [launchKey(l.id)] });
  return { payer, paidAt: Number(paidAt) * 1000, status: Number(status) as 0 | 1 | 2 | 3, amount };
}

/** ETH paid on Robinhood Chain -> the float sends the exact commit amount to the launch's commit address. */
async function fundFromFloat(ctx: Ctx, l: Launch) {
  const p = await payment(ctx, l);
  if (p.status === 0) {
    if (Date.now() > l.expiresAt.getTime()) return move(ctx, l, "EXPIRED", "No ETH payment arrived before the quote expired.");
    return note(ctx, l, "Waiting for the ETH payment on Robinhood Chain.");
  }
  if (p.status !== 1) return move(ctx, l, "REFUNDED", "The ETH payment was reclaimed on Robinhood Chain.");
  const paid = { paidWei: p.amount.toString() };
  if (p.paidAt > l.quoteExpiresAt!.getTime() + 120_000) return move(ctx, l, "FAILED", "ETH arrived after the quote expired. It is on its way back in full.", paid);
  if (p.amount < BigInt(l.quoteWei!.toFixed(0))) return move(ctx, l, "FAILED", "ETH payment came in under the quote. It is on its way back in full.", paid);
  if (await nameTaken(ctx, l)) return move(ctx, l, "FAILED", `${l.spacedRune} was etched by someone else first. Your ETH is on its way back in full.`, paid);

  const rate = Math.max((await ctx.btc.fees()).halfHourFee, 1);
  const amount = Number(l.commitAmountSats);
  const need = amount + 250 * rate;
  const inputs: SpendInput[] = [];
  let sum = 0;
  for (const u of (await ctx.btc.utxos(ctx.float.address)).sort((a, b) => b.value - a.value)) {
    if (sum >= need) break;
    if (spentByFund.has(`${u.txid}:${u.vout}`)) continue;
    inputs.push({ txid: u.txid, vout: u.vout, value: u.value, priv: ctx.float.priv, script: ctx.float.script });
    sum += u.value;
  }
  if (sum < need) return move(ctx, l, "FAILED", "The Bitcoin float is refilling. Your ETH is on its way back in full.", paid);
  const f = buildFund({ net: ctx.net, inputs, to: l.commitAddress, amount, changeAddress: ctx.float.address, feeRate: rate });
  // Saved before broadcast so a restart rebroadcasts this tx instead of funding twice.
  await ctx.db.launch.update({ where: { id: l.id }, data: { ...paid, fundHex: f.hex, fundTxid: f.txid, expiresAt: new Date(Date.now() + ctx.env.COMMIT_TTL_HOURS * 3_600_000) } });
  for (const i of inputs) spentByFund.add(`${i.txid}:${i.vout}`);
  await ctx.btc.broadcast(f.hex);
  return move(ctx, l, "AWAITING_FUNDS", `ETH received. The float sent ${amount.toLocaleString("en-US")} sats to the commit address.`, {}, f.txid);
}

/** ETH kept on a refund: 0 if the float never paid, the Bitcoin fees burned if the commit came back, else the 20% cap. */
export function refundKeep(l: Pick<Launch, "fundTxid" | "refundTxid" | "feeRate" | "commitAmountSats">, amount: bigint) {
  const cap = amount / 5n;
  if (!l.fundTxid) return 0n;
  if (!l.refundTxid) return cap;
  const burned = BigInt((FUND_VBYTES + 120) * l.feeRate);
  const keep = (amount * burned) / BigInt(ethLaunchSats(Number(l.commitAmountSats), l.feeRate));
  return keep < cap ? keep : cap;
}

/** Settles ETH for live launches and refunds it for the rest; the contract enforces one payout per key. */
export async function processPayouts(ctx: Ctx) {
  const rows = await ctx.db.launch.findMany({
    where: { payWith: "ETH", payoutTx: null, status: { in: ["LIVE", "FAILED", "REFUNDED", "EXPIRED"] }, createdAt: { gt: new Date(Date.now() - 7 * 86_400_000) } },
  });
  for (const l of rows) {
    try {
      const p = await payment(ctx, l);
      if (p.status !== 1) continue;
      const key = launchKey(l.id);
      const hash =
        l.status === "LIVE"
          ? await ctx.chain.send("settleLaunchPayment", () => ctx.chain.wallet.writeContract({ ...ctx.chain.launchpad, functionName: "settleLaunchPayment", args: [key] }))
          : await ctx.chain.send("refundLaunchPayment", () => ctx.chain.wallet.writeContract({ ...ctx.chain.launchpad, functionName: "refundLaunchPayment", args: [key, refundKeep(l, p.amount)] }));
      await ctx.db.launch.update({ where: { id: l.id }, data: { payoutTx: hash, events: { create: { status: l.status, note: l.status === "LIVE" ? "ETH payment settled to the treasury." : "ETH refunded to the payer.", ref: hash } } } });
      log("launch", "eth payout", { id: l.id, hash });
    } catch (e) {
      log("launch", "eth payout failed", { id: l.id, error: String((e as Error).message) });
    }
  }
}
