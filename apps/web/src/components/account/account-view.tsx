"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { erc20Abi, type Address } from "viem";
import { useAccount, useReadContract, useReadContracts, useWriteContract } from "wagmi";
import { CURVE, blockriseCurveAbi } from "@/lib/contracts";
import type { AccountActivity, MarketRow } from "@/lib/data";
import { fmtEth, fmtTokens, timeAgo } from "@/lib/format";
import { STATUS_COPY } from "@/lib/launch-status";
import { DEPLOYMENT, NET } from "@/lib/network";
import { TxNote } from "../tx-note";
import { useTx } from "../use-tx";
import { WalletButton } from "../wallet-button";
import { Button, ButtonLink, Meta, Panel, cx } from "../ui/primitives";

export function AccountView() {
  const { address } = useAccount();
  const markets = useQuery({ queryKey: ["v1-markets"], queryFn: async () => ((await (await fetch("/api/v1/markets")).json()) as { markets: MarketRow[] }).markets, refetchInterval: 15_000 });
  const activity = useQuery({ queryKey: ["v1-account", address], enabled: Boolean(address), queryFn: async () => (await (await fetch(`/api/v1/accounts/${address}`)).json()) as AccountActivity, refetchInterval: 15_000 });
  const list = markets.data ?? [];
  const balances = useReadContracts({
    contracts: list.map((m) => ({ address: m.token as Address, abi: erc20Abi, functionName: "balanceOf" as const, args: [address!] as const })),
    query: { enabled: Boolean(address) && list.length > 0, refetchInterval: 15_000 },
  });
  const owed = useReadContract({ address: CURVE, abi: blockriseCurveAbi, functionName: "creatorFeesOwed", args: [address!], query: { enabled: Boolean(address && CURVE), refetchInterval: 15_000 } });
  const { busy, msg, run } = useTx();
  const [payout, setPayout] = useState<"ETH" | "WETH">("ETH");
  const { writeContractAsync } = useWriteContract();

  if (!address)
    return (
      <Panel ticks className="grid place-items-center gap-4 p-10 text-center">
        <p className="text-lg text-fg">Connect to open your Blockrise account</p>
        <p className="max-w-md text-sm text-fg-3">Positions, Runes you launched, creator fees and every bridge leg, read straight from {NET.chain.name} and Bitcoin.</p>
        <WalletButton size="lg" />
      </Panel>
    );

  const positions = list
    .map((m, i) => ({ m, bal: (balances.data?.[i]?.result as bigint | undefined) ?? 0n }))
    .filter((p) => p.bal > 0n);
  const a = activity.data;
  const value = positions.reduce((s, p) => s + (p.bal * BigInt(p.m.lastPrice)) / 10n ** 18n, 0n);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0 space-y-4">
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <p className="text-[15px] text-fg">Positions</p>
            {value > 0n && <Meta className="num">≈ {fmtEth(value)} WETH at last price</Meta>}
          </div>
          {positions.length ? (
            <ul className="divide-y divide-line">
              {positions.map(({ m, bal }) => (
                <li key={m.token}>
                  <Link href={`/markets/${m.token}`} className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-raised/50">
                    <span className="min-w-0">
                      <span className="block truncate font-mono text-sm text-fg">{m.ticker}</span>
                      <span className="block truncate font-mono text-xs text-fg-3">{m.spacedRune}</span>
                    </span>
                    <span className="num text-right font-mono text-sm text-fg">
                      {fmtTokens(bal)}
                      <span className="block text-xs text-fg-3">≈ {fmtEth((bal * BigInt(m.lastPrice)) / 10n ** 18n)} WETH</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-6">
              <p className="text-sm text-fg-3">{balances.isLoading ? "Reading balances from every Rune market…" : "No Rune tokens in this wallet yet."}</p>
              <ButtonLink href="/markets" variant="primary">Browse markets</ButtonLink>
            </div>
          )}
        </Panel>

        <Panel className="overflow-hidden">
          <p className="border-b border-line px-5 py-3 text-[15px] text-fg">Trades</p>
          {a?.trades.length ? (
            <ul className="max-h-[360px] divide-y divide-line overflow-y-auto">
              {a.trades.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-2.5 font-mono text-xs">
                  <span className={t.isBuy ? "text-pos" : "text-neg"}>{t.isBuy ? "Buy" : "Sell"} {t.market.ticker}</span>
                  <span className="num text-fg">{fmtEth(t.wethAmount)} WETH</span>
                  <a href={`${NET.explorer}/tx/${t.txHash}`} target="_blank" rel="noreferrer" className="text-fg-3 hover:text-fg">{timeAgo(t.timestamp)}</a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-sm text-fg-3">Your curve trades land here, each with its transaction.</p>
          )}
        </Panel>

        <Panel className="overflow-hidden">
          <p className="border-b border-line px-5 py-3 text-[15px] text-fg">Bridge history</p>
          {a && (a.deposits.length || a.releases.length) ? (
            <ul className="divide-y divide-line">
              {a.deposits.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 font-mono text-xs">
                  <span className="text-btc-ink">In · Rune {d.runeId}</span>
                  <span className="text-fg-2">{d.credits.length ? `${d.credits.length} deposit${d.credits.length > 1 ? "s" : ""} · ${d.credits.filter((c) => c.status === "MINTED").length} minted` : d.status.toLowerCase()}</span>
                  <span className="text-fg-3">{timeAgo(d.createdAt)}</span>
                </li>
              ))}
              {a.releases.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 font-mono text-xs">
                  <span className="text-rh-ink">Out · #{r.id}</span>
                  <span className="text-fg-2">{r.status.toLowerCase()}</span>
                  {r.btcTxid ? (
                    <a href={`${NET.btcExplorer}/tx/${r.btcTxid}`} target="_blank" rel="noreferrer" className="text-fg-3 hover:text-fg">{timeAgo(r.createdAt)}</a>
                  ) : (
                    <span className="text-fg-3">{timeAgo(r.createdAt)}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-6">
              <p className="text-sm text-fg-3">Move a Rune between Bitcoin and {NET.chain.name}; both legs are tracked here.</p>
              <ButtonLink href="/bridge">Open bridge</ButtonLink>
            </div>
          )}
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel ticks className="p-5">
          <div className="flex items-center justify-between gap-3">
            <Meta>Creator fees · claimable</Meta>
            <div role="radiogroup" aria-label="Receive creator fees as" className="flex rounded-full border border-line p-0.5 font-mono text-[11px]">
              {(["ETH", "WETH"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={payout === k} onClick={() => setPayout(k)} className={cx("rounded-full px-2.5 py-0.5 transition-colors", payout === k ? "bg-fg text-bg" : "text-fg-3 hover:text-fg")}>
                  {k}
                </button>
              ))}
            </div>
          </div>
          <p className="num mt-2 font-mono text-3xl text-fg">{owed.data && owed.data > 0n ? `${fmtEth(owed.data)}` : "Clear"}</p>
          <Meta>{owed.data && owed.data > 0n ? `${payout}, paid to this wallet` : "Every trade on your Runes adds to this"}</Meta>
          <Button
            variant="primary"
            className="mt-4 w-full"
            disabled={!owed.data || owed.data === 0n || Boolean(busy)}
            onClick={() => void run("Claiming", () => writeContractAsync({ address: CURVE!, abi: blockriseCurveAbi, functionName: payout === "ETH" ? "claimCreatorFeesEth" : "claimCreatorFees" }), "Creator fees sent to your wallet")}
          >
            {busy ?? `Claim ${payout}`}
          </Button>
          <TxNote msg={msg} />
        </Panel>

        <Panel className="overflow-hidden">
          <p className="border-b border-line px-5 py-3 text-[15px] text-fg">Runes you launched</p>
          {a?.launches.length ? (
            <ul className="divide-y divide-line">
              {a.launches.map((l) => (
                <li key={l.id}>
                  <Link href={l.tokenAddress ? `/markets/${l.tokenAddress}` : `/launch/${l.id}`} className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-raised/50">
                    <span className="truncate font-mono text-xs text-fg">{l.spacedRune}</span>
                    <span className={cx("shrink-0 font-mono text-xs", l.status === "LIVE" ? "text-rh-ink" : "text-fg-3")}>{STATUS_COPY[l.status].short}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="space-y-3 px-5 py-5">
              <p className="text-sm text-fg-3">Etch a Rune on Bitcoin and earn {((DEPLOYMENT?.feeBps ?? 100) * (DEPLOYMENT?.creatorShareBps ?? 2500)) / 1_000_000}% of every trade on its market.</p>
              <ButtonLink href="/launch" variant="primary">Launch a Rune</ButtonLink>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
