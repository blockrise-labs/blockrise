// Compares Runes held in custody with token supply plus releases still leaving custody.
import type { Ctx } from "./ctx";
import { custodyAddresses } from "./releases";
import { blockriseRuneAbi } from "@blockrise/shared";
import { log } from "./log";

export async function checkReserves(ctx: Ctx) {
  const markets = await ctx.db.market.findMany();
  for (const m of markets) {
    try {
      const utxos: { address: string; txid: string; vout: number; amount: string }[] = [];
      for (const address of await custodyAddresses(ctx, m.token)) {
        for (const u of await ctx.idx.runeUtxos(address, m.runeId)) {
          const amount = u.runes.find((r) => r.runeid === m.runeId)?.amount ?? "0";
          if (amount !== "0") utxos.push({ address, txid: u.txid, vout: u.vout, amount });
        }
      }
      const custody = utxos.reduce((s, u) => s + BigInt(u.amount), 0n);
      const supply = await ctx.chain.pub.readContract({ address: m.token as `0x${string}`, abi: blockriseRuneAbi, functionName: "totalSupply" });
      const scale = 10n ** BigInt(18 - m.divisibility);
      const inFlight = await ctx.db.release.findMany({ where: { token: m.token, status: { in: ["PENDING", "BROADCAST"] } } });
      const required = supply / scale + inFlight.reduce((s, r) => s + BigInt(r.runeAmount.toFixed(0)), 0n);
      const ok = custody >= required;
      await ctx.db.reserveCheck.create({ data: { token: m.token, runeId: m.runeId, custodyAmount: custody.toString(), supplyRune: required.toString(), ok, utxos } });
      if (!ok) log("reserves", "custody below supply", { token: m.token, custody, required });
    } catch (e) {
      log("reserves", "check failed", { token: m.token, error: String((e as Error).message) });
    }
  }
}

export async function graduateReady(ctx: Ctx) {
  const ready = await ctx.db.market.findMany({ where: { status: "GRADUATING" } });
  for (const m of ready) {
    const onchain = await ctx.chain.pub.readContract({ ...ctx.chain.curve, functionName: "markets", args: [m.token as `0x${string}`] });
    if (Number(onchain[7]) !== 2) continue;
    try {
      await ctx.chain.send("graduate", () => ctx.chain.wallet.writeContract({ ...ctx.chain.curve, functionName: "graduate", args: [m.token as `0x${string}`] }));
    } catch (e) {
      log("keeper", "graduation failed, will retry", { token: m.token, error: String((e as Error).message) });
    }
  }
}
