"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { erc20Abi, parseUnits, type Address } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { ArrowDown, Bitcoin, Flame } from "lucide-react";
import { formatRuneAmount } from "@blockrise/shared";
import type { MarketRow } from "@/lib/data";
import { LAUNCHPAD, blockriseLaunchpadAbi, txError } from "@/lib/contracts";
import { fmtTokens, timeAgo } from "@/lib/format";
import { NET } from "@/lib/network";
import { WalletButton } from "../wallet-button";
import { AddressChip } from "../ui/address";
import { Button, ConfTicker, Meta, Panel, cx } from "../ui/primitives";
import { Qr } from "../ui/qr";

const DEPOSIT_CONFS = 3;
const field = "h-11 w-full rounded-[10px] border border-line bg-bg px-3 text-[15px] text-fg outline-none transition-colors placeholder:text-fg-3 focus:border-line-2";

type Credit = { id: string; txid: string; vout: number; runeAmount: string; confirmations: number; status: "CONFIRMING" | "MINTING" | "MINTED" | "FAILED"; mintTx: string | null; note: string | null };
type Deposit = { id: string; token: string; runeId: string; depositAddress: string; status: string; expiresAt: string; createdAt: string; credits: Credit[] };
type Release = { id: number; token: string; tokenAmount: string; runeAmount: string; btcAddress: string; status: "PENDING" | "BROADCAST" | "CONFIRMED" | "REFUNDED" | "FAILED"; requestTx: string; btcTxid: string | null; confirmTx: string | null; refundTx: string | null; note: string | null; createdAt: string };

export function Bridge({ markets }: { markets: MarketRow[] }) {
  const [dir, setDir] = useState<"in" | "out">("in");
  const [token, setToken] = useState(markets[0]?.token ?? "");
  const m = markets.find((x) => x.token === token);
  return (
    <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_420px]">
      <Panel ticks className="p-6">
        <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-bg p-1" role="tablist">
          {(
            [
              ["in", "Bitcoin → Robinhood Chain", Bitcoin],
              ["out", "Robinhood Chain → Bitcoin", Flame],
            ] as const
          ).map(([k, label, Icon]) => (
            <button key={k} role="tab" aria-selected={dir === k} onClick={() => setDir(k)} className={cx("flex h-10 items-center justify-center gap-2 rounded-lg text-sm transition-colors", dir === k ? "bg-raised text-fg" : "text-fg-3 hover:text-fg")}>
              <Icon className={cx("size-4", k === "in" ? "text-btc-ink" : "text-rh-ink")} strokeWidth={1.5} />
              <span className="hidden sm:inline">{label}</span>
              <span className="sm:hidden">{k === "in" ? "Bridge in" : "Bridge out"}</span>
            </button>
          ))}
        </div>
        <label htmlFor="rune" className="mt-6 block text-sm text-fg">Rune</label>
        <select id="rune" value={token} onChange={(e) => setToken(e.target.value)} className={cx(field, "mt-2 font-mono")}>
          {markets.map((x) => (
            <option key={x.token} value={x.token}>
              {x.spacedRune} · {x.ticker} · {x.runeId}
            </option>
          ))}
        </select>
        {m && (dir === "in" ? <BridgeIn m={m} /> : <BridgeOut m={m} />)}
      </Panel>
      <History markets={markets} />
    </div>
  );
}

function BridgeIn({ m }: { m: MarketRow }) {
  const { address } = useAccount();
  const qc = useQueryClient();
  const [dep, setDep] = useState<Deposit | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function request() {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/deposits", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: m.token, evmRecipient: address }) });
      const j = (await r.json()) as { deposit?: Deposit; error?: string };
      if (!r.ok || !j.deposit) throw new Error(j.error ?? "Request failed");
      setDep({ ...j.deposit, credits: [] });
      void qc.invalidateQueries({ queryKey: ["deposits"] });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-6">
      <ol className="grid gap-2 font-mono text-xs text-fg-3 sm:grid-cols-3">
        <li className="rounded-lg border border-line px-3 py-2">1 · Get a deposit address</li>
        <li className="rounded-lg border border-line px-3 py-2">2 · Send {m.ticker} Runes on Bitcoin</li>
        <li className="rounded-lg border border-line px-3 py-2">3 · {DEPOSIT_CONFS} conf → minted to you</li>
      </ol>
      {dep && dep.token === m.token ? (
        <div className="mt-6 grid gap-6 rounded-xl border border-line bg-bg p-5 sm:grid-cols-[auto_1fr]">
          <Qr value={`bitcoin:${dep.depositAddress}`} size={152} />
          <div className="min-w-0 space-y-3">
            <Meta>Deposit address · Bitcoin {NET.btcNetwork}</Meta>
            <AddressChip value={dep.depositAddress} full className="w-full justify-between" />
            <p className="text-xs leading-5 text-fg-3">
              Send Rune {m.runeId} only. Every confirmed output carrying it mints separately to {address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "your wallet"}, so a second transfer is a second credit. Valid for seven days.
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-6">
          {address ? (
            <Button variant="primary" size="lg" className="w-full" onClick={request} disabled={busy}>
              {busy ? "Deriving address" : "Get deposit address"}
            </Button>
          ) : (
            <WalletButton size="lg" />
          )}
        </div>
      )}
      {err && <p className="mt-3 text-sm text-warn">{err}</p>}
    </div>
  );
}

function BridgeOut({ m }: { m: MarketRow }) {
  const { address, chainId } = useAccount();
  const qc = useQueryClient();
  const client = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const [amt, setAmt] = useState("");
  const [btc, setBtc] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; hash?: string } | null>(null);
  const bal = useReadContract({ address: m.token as Address, abi: erc20Abi, functionName: "balanceOf", args: [address!], query: { enabled: Boolean(address), refetchInterval: 10_000 } });
  const scale = 10n ** BigInt(18 - m.divisibility);
  let runeUnits = 0n;
  try {
    runeUnits = amt ? parseUnits(amt as `${number}`, m.divisibility) : 0n;
  } catch {
    runeUnits = 0n;
  }
  const tokenAmount = runeUnits * scale;
  const tooMuch = bal.data !== undefined && tokenAmount > bal.data;
  const btcOk = NET.btcNetwork === "testnet4" ? /^(tb1|[mn2])[a-zA-Z0-9]{20,88}$/.test(btc.trim()) : /^(bc1|[13])[a-zA-Z0-9]{20,88}$/.test(btc.trim());

  async function release() {
    const launchpad = LAUNCHPAD;
    if (!launchpad || !client) return;
    setMsg(null);
    try {
      setBusy("Confirm in wallet");
      const hash = await writeContractAsync({ address: launchpad, abi: blockriseLaunchpadAbi, functionName: "requestRelease", args: [m.token as Address, tokenAmount, btc.trim()] });
      setBusy("Burning");
      const r = await client.waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("Transaction reverted");
      setAmt("");
      setMsg({ ok: true, text: "Burned. Custody is preparing the Bitcoin transfer", hash });
      void qc.invalidateQueries();
    } catch (e) {
      setMsg({ ok: false, text: txError(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-6 space-y-3">
      <div className="rounded-xl border border-line bg-bg p-3">
        <div className="flex justify-between">
          <Meta>Burn on {NET.chain.name}</Meta>
          {bal.data !== undefined && (
            <button className="font-mono text-xs text-fg-3 hover:text-fg" onClick={() => setAmt(formatRuneAmount(bal.data / scale, m.divisibility).replace(/,/g, ""))}>
              Balance {fmtTokens(bal.data)}
            </button>
          )}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <input inputMode="decimal" value={amt} onChange={(e) => new RegExp(`^\\d*\\.?\\d{0,${m.divisibility}}$`).test(e.target.value) && setAmt(e.target.value)} placeholder="0" aria-label="Amount" className="num min-w-0 flex-1 bg-transparent font-mono text-2xl text-fg outline-none placeholder:text-fg-3" />
          <span className="rounded-lg border border-line px-2.5 py-1 font-mono text-sm text-fg-2">{m.ticker}</span>
        </div>
      </div>
      <div className="flex justify-center"><ArrowDown className="size-4 text-fg-3" strokeWidth={1.5} /></div>
      <div className="rounded-xl border border-line bg-bg p-3">
        <Meta>Receive on Bitcoin {NET.btcNetwork}</Meta>
        <input value={btc} onChange={(e) => setBtc(e.target.value)} placeholder={NET.btcNetwork === "testnet4" ? "tb1p… or tb1q…" : "bc1p… or bc1q…"} spellCheck={false} aria-label="Bitcoin address" className="mt-2 w-full bg-transparent font-mono text-sm text-fg outline-none placeholder:text-fg-3" />
      </div>
      <p className="px-1 font-mono text-xs text-fg-3">Runes arrive in a 546-sat output at that address. Taproot (tb1p/bc1p) wallets with Runes support show them right away.</p>
      {!address ? (
        <WalletButton size="lg" />
      ) : chainId !== NET.chain.id ? (
        <Button size="lg" className="w-full" disabled>Switch wallet to {NET.chain.name}</Button>
      ) : (
        <Button variant="primary" size="lg" className="w-full" disabled={Boolean(busy) || runeUnits === 0n || tooMuch || !btcOk} onClick={release}>
          {busy ?? (runeUnits === 0n ? "Enter an amount" : tooMuch ? `Not enough ${m.ticker}` : !btcOk ? "Enter a Bitcoin address" : `Burn and release ${amt} ${m.ticker}`)}
        </Button>
      )}
      {msg && (
        <p className={cx("text-xs", msg.ok ? "text-rh-ink" : "text-warn")} role="status">
          {msg.text}
          {msg.hash && (
            <> · <a className="underline underline-offset-4" href={`${NET.explorer}/tx/${msg.hash}`} target="_blank" rel="noreferrer">view tx</a></>
          )}
        </p>
      )}
    </div>
  );
}

const CREDIT_COPY = { CONFIRMING: "Confirming", MINTING: "Minting", MINTED: "Minted", FAILED: "Held for review" } as const;
const RELEASE_COPY = { PENDING: "Queued for custody", BROADCAST: "Sent on Bitcoin", CONFIRMED: "Delivered", REFUNDED: "Refunded on-chain", FAILED: "Held for review" } as const;

function History({ markets }: { markets: MarketRow[] }) {
  const { address } = useAccount();
  const deps = useQuery({
    queryKey: ["deposits", address],
    enabled: Boolean(address),
    refetchInterval: 8000,
    queryFn: async () => ((await (await fetch(`/api/deposits?recipient=${address}`)).json()) as { deposits: Deposit[] }).deposits,
  });
  const rels = useQuery({
    queryKey: ["releases", address],
    enabled: Boolean(address),
    refetchInterval: 8000,
    queryFn: async () => ((await (await fetch(`/api/releases?user=${address}`)).json()) as { releases: Release[] }).releases,
  });
  const name = (t: string) => markets.find((x) => x.token === t);
  const credits = (deps.data ?? []).flatMap((d) => d.credits.map((c) => ({ ...c, d })));
  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <p className="text-[15px] text-fg">Your bridge activity</p>
        {!address && <p className="mt-2 text-sm text-fg-3">Connect a wallet to follow deposits and releases with their txids.</p>}
        {address && (deps.data?.length ?? 0) === 0 && (rels.data?.length ?? 0) === 0 && <p className="mt-2 text-sm text-fg-3">Deposits and releases from this wallet appear here, step by step.</p>}
      </Panel>
      {credits.length > 0 && (
        <Panel className="overflow-hidden">
          <p className="border-b border-line px-5 py-3 font-mono text-xs text-fg-3">Bridge in · credits</p>
          <ul className="divide-y divide-line">
            {credits.map((c) => {
              const mk = name(c.d.token);
              return (
                <li key={c.id} className="space-y-2 px-5 py-3">
                  <div className="flex items-center justify-between">
                    <span className="num font-mono text-sm text-fg">{mk ? `${formatRuneAmount(BigInt(c.runeAmount), mk.divisibility)} ${mk.ticker}` : c.runeAmount}</span>
                    <span className={cx("font-mono text-xs", c.status === "MINTED" ? "text-rh-ink" : c.status === "FAILED" ? "text-warn" : "text-btc-ink")}>{CREDIT_COPY[c.status]}</span>
                  </div>
                  <ConfTicker confs={c.confirmations} target={DEPOSIT_CONFS} />
                  <div className="flex flex-wrap gap-2">
                    <AddressChip value={`${c.txid}:${c.vout}`} href={`${NET.btcExplorer}/tx/${c.txid}`} chars={5} />
                    {c.mintTx && <AddressChip value={c.mintTx} href={`${NET.explorer}/tx/${c.mintTx}`} chars={5} />}
                  </div>
                  {c.note && <Meta className="block">{c.note}</Meta>}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
      {(deps.data ?? []).filter((d) => d.credits.length === 0).length > 0 && (
        <Panel className="overflow-hidden">
          <p className="border-b border-line px-5 py-3 font-mono text-xs text-fg-3">Open deposit addresses</p>
          <ul className="divide-y divide-line">
            {(deps.data ?? [])
              .filter((d) => d.credits.length === 0)
              .map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <AddressChip value={d.depositAddress} chars={6} />
                  <Meta>{name(d.token)?.ticker} · {d.status === "EXPIRED" ? "expired" : `opened ${timeAgo(d.createdAt)}`}</Meta>
                </li>
              ))}
          </ul>
        </Panel>
      )}
      {(rels.data?.length ?? 0) > 0 && (
        <Panel className="overflow-hidden">
          <p className="border-b border-line px-5 py-3 font-mono text-xs text-fg-3">Bridge out · releases</p>
          <ul className="divide-y divide-line">
            {rels.data!.map((r) => {
              const mk = name(r.token);
              return (
                <li key={r.id} className="space-y-2 px-5 py-3">
                  <div className="flex items-center justify-between">
                    <span className="num font-mono text-sm text-fg">{mk ? `${formatRuneAmount(BigInt(r.runeAmount), mk.divisibility)} ${mk.ticker}` : r.runeAmount}</span>
                    <span className={cx("font-mono text-xs", r.status === "CONFIRMED" ? "text-rh-ink" : r.status === "FAILED" ? "text-warn" : r.status === "REFUNDED" ? "text-fg-3" : "text-btc-ink")}>{RELEASE_COPY[r.status]}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <AddressChip value={r.requestTx} href={`${NET.explorer}/tx/${r.requestTx}`} chars={5} />
                    {r.btcTxid && <AddressChip value={r.btcTxid} href={`${NET.btcExplorer}/tx/${r.btcTxid}`} chars={5} />}
                    {r.refundTx && <AddressChip value={r.refundTx} href={`${NET.explorer}/tx/${r.refundTx}`} chars={5} />}
                  </div>
                  <Meta className="block">To {r.btcAddress.slice(0, 10)}…{r.btcAddress.slice(-6)} · {timeAgo(r.createdAt)}{r.note ? ` · ${r.note}` : ""}</Meta>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}
