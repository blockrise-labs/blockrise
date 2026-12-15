// Bridge in: every confirmed UTXO at a deposit address is credited once (duplicates are separate credits).
import type { Ctx } from "./ctx";
import { txidToBytes32 } from "./ctx";
import { WATCH_MS } from "./btc/api";
import { log } from "./log";

const WATCH_DAYS = 30;

export async function processDeposits(ctx: Ctx) {
  const deposits = await ctx.db.deposit.findMany({
    where: { createdAt: { gt: new Date(Date.now() - WATCH_DAYS * 86_400_000) } },
    include: { credits: true },
  });
  if (!deposits.length) return;
  const tip = await ctx.btc.tipHeight();
  const indexed = await ctx.idx.runesHeight();
  for (const d of deposits) {
    try {
      const utxos = await ctx.btc.utxos(d.depositAddress, WATCH_MS);
      for (const u of utxos) {
        const id = `${u.txid}:${u.vout}`;
        const existing = d.credits.find((c) => c.id === id);
        const confs = u.status.confirmed ? tip - u.status.block_height! + 1 : 0;
        if (!existing) {
          await ctx.db.depositCredit.create({ data: { id, depositId: d.id, txid: u.txid, vout: u.vout, runeAmount: "0", confirmations: confs, note: "Seen on Bitcoin, waiting for the Runes index." } });
          await ctx.db.deposit.update({ where: { id: d.id }, data: { status: "CREDITED" } });
          log("deposit", "utxo seen", { deposit: d.id, id });
          continue;
        }
        if (existing.status !== "CONFIRMING") continue;
        let amount = BigInt(existing.runeAmount.toFixed(0));
        if (amount === 0n && u.status.confirmed && indexed >= u.status.block_height!) {
          const runes = await ctx.idx.outputRunes(u.txid, u.vout);
          const hit = runes.find((r) => r.runeid === d.runeId);
          if (!hit) {
            await ctx.db.depositCredit.update({ where: { id }, data: { status: "FAILED", confirmations: confs, note: `No ${d.runeId} Runes in this output. It stays in custody; contact support with the txid.` } });
            continue;
          }
          amount = BigInt(hit.amount);
        }
        const ready = amount > 0n && confs >= ctx.env.DEPOSIT_CONFIRMATIONS;
        await ctx.db.depositCredit.update({
          where: { id },
          data: { runeAmount: amount.toString(), confirmations: confs, note: amount === 0n ? "Waiting for the Runes index." : ready ? "Minting on Robinhood Chain." : `${confs} of ${ctx.env.DEPOSIT_CONFIRMATIONS} confirmations.` },
        });
        if (!ready) continue;
        const outpoint = await ctx.chain.pub.readContract({ ...ctx.chain.launchpad, functionName: "outpointUsed", args: [outpointKey(u.txid, u.vout)] });
        if (outpoint) continue;
        await ctx.db.depositCredit.update({ where: { id }, data: { status: "MINTING" } });
        const hash = await ctx.chain.send("bridgeMint", () =>
          ctx.chain.wallet.writeContract({ ...ctx.chain.launchpad, functionName: "bridgeMint", args: [d.token as `0x${string}`, d.evmRecipient as `0x${string}`, amount, txidToBytes32(u.txid), u.vout] }),
        );
        await ctx.db.depositCredit.update({ where: { id }, data: { status: "MINTED", mintTx: hash, note: "Minted." } });
      }
    } catch (e) {
      log("deposit", "process failed", { deposit: d.id, error: String((e as Error).message) });
    }
  }
}

import { encodeAbiParameters, keccak256 } from "viem";
export const outpointKey = (txid: string, vout: number) =>
  keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "uint32" }], [txidToBytes32(txid), vout]));
