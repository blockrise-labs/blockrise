"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePublicClient } from "wagmi";
import { txError } from "@/lib/contracts";

export type TxMsg = { tone: "ok" | "err"; text: string; hash?: string };

/** Send a wallet tx, wait for the receipt, refresh reads and the page; one place for busy/error state. */
export function useTx() {
  const client = usePublicClient();
  const qc = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<TxMsg | null>(null);

  async function run(label: string, send: () => Promise<`0x${string}`>, okText: string) {
    if (!client) return;
    setBusy(label);
    setMsg(null);
    try {
      const hash = await send();
      setBusy(`${label} · confirming`);
      const r = await client.waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("Transaction reverted");
      await qc.invalidateQueries();
      setMsg({ tone: "ok", text: okText, hash });
      router.refresh();
    } catch (e) {
      setMsg({ tone: "err", text: txError(e) });
    } finally {
      setBusy(null);
    }
  }
  return { busy, msg, run };
}
