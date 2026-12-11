"use client";
import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";
import { Button, cx } from "../ui/primitives";
import { NET } from "@/lib/network";

type Unisat = {
  requestAccounts(): Promise<string[]>;
  switchChain?(chain: string): Promise<unknown>;
  sendBitcoin(to: string, sats: number, opts?: { feeRate?: number }): Promise<string>;
};
type XverseRpc = { request(method: string, params: unknown): Promise<{ result?: { txid?: string }; error?: { message?: string } }> };
type Win = Window & { unisat?: Unisat; XverseProviders?: { BitcoinProvider?: XverseRpc } };

/** Pay the commit address straight from a browser Bitcoin wallet; the wallet signs, Blockrise never sees the key. */
export function WalletPay({ address, sats, feeRate }: { address: string; sats: number; feeRate: number }) {
  const [wallets, setWallets] = useState<{ unisat: boolean; xverse: boolean }>({ unisat: false, xverse: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const w = window as Win;
    setWallets({ unisat: Boolean(w.unisat), xverse: Boolean(w.XverseProviders?.BitcoinProvider) });
  }, []);

  async function pay(kind: "unisat" | "xverse") {
    const w = window as Win;
    setBusy(kind);
    setNote(null);
    try {
      let txid: string | undefined;
      if (kind === "unisat" && w.unisat) {
        await w.unisat.switchChain?.(NET.btcNetwork === "mainnet" ? "BITCOIN_MAINNET" : "BITCOIN_TESTNET4");
        await w.unisat.requestAccounts();
        txid = await w.unisat.sendBitcoin(address, sats, { feeRate });
      } else if (kind === "xverse" && w.XverseProviders?.BitcoinProvider) {
        const r = await w.XverseProviders.BitcoinProvider.request("sendTransfer", { recipients: [{ address, amount: sats }] });
        if (r.error) throw new Error(r.error.message ?? "Xverse rejected the transfer");
        txid = r.result?.txid;
      }
      setNote({ ok: true, text: txid ? `Sent · ${txid.slice(0, 10)}… The tracker picks it up within seconds.` : "Sent. The tracker picks it up within seconds." });
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message?.slice(0, 140) || "Wallet closed before signing" });
    } finally {
      setBusy(null);
    }
  }

  if (!wallets.unisat && !wallets.xverse) return <p className="mt-3 text-xs leading-5 text-fg-3">Have Unisat or Xverse? Open this page in that browser to pay in one click.</p>;
  return (
    <div className="mt-4 space-y-2">
      {(["unisat", "xverse"] as const)
        .filter((k) => wallets[k])
        .map((k) => (
          <Button key={k} variant="primary" className="w-full" disabled={Boolean(busy)} onClick={() => void pay(k)}>
            <Wallet className="size-4" strokeWidth={1.5} />
            {busy === k ? "Waiting for signature" : `Pay with ${k === "unisat" ? "Unisat" : "Xverse"}`}
          </Button>
        ))}
      {note && <p className={cx("text-xs leading-5", note.ok ? "text-rh-ink" : "text-warn")} role="status">{note.text}</p>}
    </div>
  );
}
