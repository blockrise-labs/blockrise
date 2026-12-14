"use client";
import { useEffect, useState } from "react";
import { useAccount, useWriteContract } from "wagmi";
import { launchKey } from "@blockrise/shared";
import { LAUNCHPAD, blockriseLaunchpadAbi } from "@/lib/contracts";
import { fmtEth } from "@/lib/format";
import { NET } from "@/lib/network";
import { TxNote } from "../tx-note";
import { useTx } from "../use-tx";
import { WalletButton } from "../wallet-button";
import { Button, Meta, Panel } from "../ui/primitives";
import { AddressChip } from "../ui/address";

/** One payLaunch tx on Robinhood Chain; the worker then sends the commit from the Bitcoin float. */
export function EthPay({ id, quoteWei, quoteExpiresAt, sats, payTx }: { id: string; quoteWei: string; quoteExpiresAt: string; sats: number; payTx: string | null }) {
  const { address, chainId } = useAccount();
  const { busy, msg, run } = useTx();
  const { writeContractAsync } = useWriteContract();
  const [left, setLeft] = useState(() => new Date(quoteExpiresAt).getTime() - Date.now());
  useEffect(() => {
    const t = setInterval(() => setLeft(new Date(quoteExpiresAt).getTime() - Date.now()), 1000);
    return () => clearInterval(t);
  }, [quoteExpiresAt]);
  const paid = Boolean(payTx || msg?.hash);
  const mm = Math.max(0, Math.floor(left / 60_000));
  const ss = Math.max(0, Math.floor((left % 60_000) / 1000)).toString().padStart(2, "0");

  return (
    <Panel className="p-5">
      <p className="text-[15px] text-fg">Pay the etching in ETH</p>
      <p className="num mt-4 font-mono text-[28px] leading-none text-fg">{fmtEth(quoteWei, 8)} ETH</p>
      <Meta className="mt-2 block">Covers {sats.toLocaleString("en-US")} sats on Bitcoin · {NET.chain.name}</Meta>
      {paid ? (
        <div className="mt-4 space-y-2">
          <Meta className="block text-rh-ink">ETH received. The float is sending the commit on Bitcoin.</Meta>
          {(payTx ?? msg?.hash) && <AddressChip value={(payTx ?? msg?.hash)!} href={`${NET.explorer}/tx/${payTx ?? msg?.hash}`} chars={8} />}
        </div>
      ) : left <= 0 ? (
        <Meta className="mt-4 block text-warn">Quote lapsed. Start the launch again for a fresh price.</Meta>
      ) : (
        <>
          <Meta className="mt-4 block">Quote holds for {mm}:{ss}</Meta>
          <div className="mt-3">
            {!address ? (
              <WalletButton size="lg" />
            ) : chainId !== NET.chain.id ? (
              <Button size="lg" className="w-full" disabled>Switch wallet to {NET.chain.name}</Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                disabled={Boolean(busy) || !LAUNCHPAD}
                onClick={() => void run("Paying", () => writeContractAsync({ address: LAUNCHPAD!, abi: blockriseLaunchpadAbi, functionName: "payLaunch", args: [launchKey(id)], value: BigInt(quoteWei) }), "ETH received")}
              >
                {busy ?? `Pay ${fmtEth(quoteWei, 8)} ETH`}
              </Button>
            )}
          </div>
        </>
      )}
      <TxNote msg={msg} />
      <p className="mt-4 text-xs leading-5 text-fg-3">
        If the Rune does not go live, the ETH comes back to the paying wallet. Unsettled after 48 hours, the payer can reclaim it straight from BlockriseLaunchpad.
      </p>
    </Panel>
  );
}
