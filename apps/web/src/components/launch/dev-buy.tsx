"use client";
import { useMemo, useState } from "react";
import { keccak256, parseEther, toBytes } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { CURVE, LAUNCHPAD, blockriseCurveAbi, blockriseLaunchpadAbi } from "@/lib/contracts";
import { fmtEth } from "@/lib/format";
import { NET } from "@/lib/network";
import { TxNote } from "../tx-note";
import { useTx } from "../use-tx";
import { WalletButton } from "../wallet-button";
import { Button, Meta, Panel } from "../ui/primitives";

/** Creator's first buy: escrowed now, executed inside the activation tx before any public trade. */
export function DevBuy({ spacedRune, creator, live }: { spacedRune: string; creator: string; live: boolean }) {
  const { address, chainId } = useAccount();
  const [raw, setRaw] = useState("");
  const { busy, msg, run } = useTx();
  const { writeContractAsync } = useWriteContract();
  const nameKey = useMemo(() => keccak256(toBytes(spacedRune)), [spacedRune]);
  const isCreator = address?.toLowerCase() === creator.toLowerCase();
  const cap = useReadContract({ address: CURVE, abi: blockriseCurveAbi, functionName: "maxDevBuy", query: { enabled: Boolean(CURVE) } });
  const escrow = useReadContract({ address: LAUNCHPAD, abi: blockriseLaunchpadAbi, functionName: "devBuyEscrow", args: [nameKey, address!], query: { enabled: Boolean(address && LAUNCHPAD), refetchInterval: 10_000 } });
  const amount = useMemo(() => {
    try {
      return raw && Number(raw) > 0 ? parseEther(raw as `${number}`) : 0n;
    } catch {
      return 0n;
    }
  }, [raw]);
  const held = escrow.data ?? 0n;
  const room = cap.data !== undefined ? (cap.data > held ? cap.data - held : 0n) : undefined;
  if (!LAUNCHPAD || (live && held === 0n)) return null;

  return (
    <Panel className="p-5">
      <p className="text-[15px] text-fg">Creator first buy</p>
      <p className="mt-1 text-xs leading-5 text-fg-3">
        Lock ETH now and your buy fills inside the activation transaction, before anyone else can trade. {cap.data !== undefined && `Cap ${fmtEth(cap.data)} ETH per Rune.`}
      </p>
      {!address ? (
        <div className="mt-4"><WalletButton size="md" /></div>
      ) : !isCreator ? (
        <Meta className="mt-4 block">Connect the creator wallet to set a first buy</Meta>
      ) : (
        <>
          <dl className="mt-4 flex items-center justify-between font-mono text-xs">
            <dt className="text-fg-3">Locked for first buy</dt>
            <dd className="num text-fg">{fmtEth(held)} ETH</dd>
          </dl>
          {!live && (
            <div className="mt-3 flex gap-2">
              <input inputMode="decimal" value={raw} onChange={(e) => /^\d*\.?\d{0,18}$/.test(e.target.value) && setRaw(e.target.value)} placeholder="0.0" aria-label="First buy in ETH" className="num h-10 min-w-0 flex-1 rounded-[10px] border border-line bg-bg px-3 font-mono text-sm text-fg outline-none focus:border-line-2" />
              <Button
                variant="primary"
                disabled={Boolean(busy) || amount === 0n || (room !== undefined && amount > room) || chainId !== NET.chain.id}
                onClick={() => void run("Locking", () => writeContractAsync({ address: LAUNCHPAD!, abi: blockriseLaunchpadAbi, functionName: "fundDevBuy", args: [spacedRune], value: amount }), "First buy locked")}
              >
                {busy ?? (room !== undefined && amount > room ? "Over cap" : "Lock")}
              </Button>
            </div>
          )}
          {held > 0n && (
            <button className="mt-3 text-xs text-fg-3 underline decoration-line-2 underline-offset-4 hover:text-fg" disabled={Boolean(busy)} onClick={() => void run("Withdrawing", () => writeContractAsync({ address: LAUNCHPAD!, abi: blockriseLaunchpadAbi, functionName: "withdrawDevBuy", args: [spacedRune] }), "ETH returned to your wallet")}>
              Withdraw locked ETH
            </button>
          )}
          <TxNote msg={msg} />
        </>
      )}
    </Panel>
  );
}
