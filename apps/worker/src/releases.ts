// Bridge out: burned tokens become a Bitcoin transfer of the same Rune amount from custody.
import { isValidBtcAddress, parseRuneId } from "@blockrise/shared";
import type { Ctx } from "./ctx";
import { txidToBytes32 } from "./ctx";
import { buildRelease, type SpendInput } from "./btc/tx";
import { log } from "./log";

export async function custodyAddresses(ctx: Ctx, token?: string) {
  const deps = await ctx.db.deposit.findMany({ where: token ? { token } : {}, select: { depositAddress: true } });
  return [ctx.custodyAddress, ...deps.map((d) => d.depositAddress)];
}

export async function processReleases(ctx: Ctx) {
  const releases = await ctx.db.release.findMany({ where: { status: { in: ["PENDING", "BROADCAST"] } }, orderBy: { id: "asc" } });
  if (!releases.length) return;
  const tip = await ctx.btc.tipHeight();
  for (const r of releases) {
    try {
      if (r.status === "PENDING") await send(ctx, r);
      else await track(ctx, r, tip);
    } catch (e) {
      const msg = String((e as Error).message);
      log("release", "process failed", { id: r.id, error: msg });
      if (r.note !== msg.slice(0, 200)) await ctx.db.release.update({ where: { id: r.id }, data: { note: msg.slice(0, 200) } });
    }
  }
}

async function send(ctx: Ctx, r: Awaited<ReturnType<Ctx["db"]["release"]["findMany"]>>[number]) {
  if (!isValidBtcAddress(ctx.net, r.btcAddress)) {
    await ctx.chain.send("refundRelease", () => ctx.chain.wallet.writeContract({ ...ctx.chain.launchpad, functionName: "refundRelease", args: [BigInt(r.id), "Invalid Bitcoin address for this network"] }));
    return;
  }
  const market = await ctx.db.market.findUnique({ where: { token: r.token } });
  if (!market) throw new Error("market not indexed yet");
  const need = BigInt(r.runeAmount.toFixed(0));
  const inputs: SpendInput[] = [];
  let got = 0n;
  for (const address of await custodyAddresses(ctx, r.token)) {
    if (got >= need) break;
    const live = new Set((await ctx.btc.utxos(address)).filter((u) => u.status.confirmed).map((u) => `${u.txid}:${u.vout}`));
    const key = await ctx.keyFor(address);
    if (!key) continue;
    for (const u of await ctx.idx.runeUtxos(address, market.runeId)) {
      if (got >= need || !live.has(`${u.txid}:${u.vout}`)) continue;
      got += BigInt(u.runes.find((x) => x.runeid === market.runeId)?.amount ?? "0");
      inputs.push({ txid: u.txid, vout: u.vout, value: u.satoshi ?? 546, ...key });
    }
  }
  if (got < need) throw new Error(`Custody index shows ${got} of ${need} base units; waiting for the Runes index.`);
  const runeOutpoints = new Set(inputs.map((i) => `${i.txid}:${i.vout}`));
  const mainKey = (await ctx.keyFor(ctx.custodyAddress))!;
  const fees = await ctx.btc.fees();
  const feeRate = Math.max(fees.halfHourFee, 1);
  const btcUtxos = (await ctx.btc.utxos(ctx.custodyAddress)).filter((u) => u.status.confirmed && u.value > 1000 && !runeOutpoints.has(`${u.txid}:${u.vout}`));
  // Only spend BTC-only outputs for fees so no other Rune balance moves.
  const runeHeavy = new Set((await ctx.idx.runeUtxos(ctx.custodyAddress, market.runeId)).map((u) => `${u.txid}:${u.vout}`));
  let feeBudget = 0;
  for (const u of btcUtxos.sort((a, b) => b.value - a.value)) {
    if (feeBudget > 2000 + 400 * feeRate) break;
    if (runeHeavy.has(`${u.txid}:${u.vout}`)) continue;
    inputs.push({ txid: u.txid, vout: u.vout, value: u.value, ...mainKey });
    feeBudget += u.value;
  }
  const { block, tx } = parseRuneId(market.runeId);
  const built = buildRelease({ net: ctx.net, inputs, to: r.btcAddress, edict: { block, tx, amount: need, output: 1 }, changeAddress: ctx.custodyAddress, feeRate });
  await ctx.db.release.update({ where: { id: r.id }, data: { btcHex: built.hex, btcTxid: built.txid } });
  await ctx.btc.broadcast(built.hex);
  await ctx.db.release.update({ where: { id: r.id }, data: { status: "BROADCAST", note: "Bitcoin transfer broadcast." } });
  log("release", "broadcast", { id: r.id, txid: built.txid });
}

async function track(ctx: Ctx, r: Awaited<ReturnType<Ctx["db"]["release"]["findMany"]>>[number], tip: number) {
  const st = await ctx.btc.txStatus(r.btcTxid!);
  if (!st) {
    await ctx.btc.broadcast(r.btcHex!);
    return;
  }
  if (!st.confirmed) return;
  const confs = tip - st.block_height! + 1;
  if (confs < ctx.env.REVEAL_CONFIRMATIONS) {
    await ctx.db.release.update({ where: { id: r.id }, data: { note: `${confs} of ${ctx.env.REVEAL_CONFIRMATIONS} confirmations on Bitcoin.` } });
    return;
  }
  const onchain = await ctx.chain.pub.readContract({ ...ctx.chain.launchpad, functionName: "releases", args: [BigInt(r.id)] });
  if (Number(onchain[3]) === 1) {
    await ctx.chain.send("confirmRelease", () => ctx.chain.wallet.writeContract({ ...ctx.chain.launchpad, functionName: "confirmRelease", args: [BigInt(r.id), txidToBytes32(r.btcTxid!)] }));
  }
}
