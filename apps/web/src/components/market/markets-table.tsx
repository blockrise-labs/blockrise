"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { progressBps } from "@blockrise/shared";
import type { MarketRow } from "@/lib/data";
import { fmtEth, fmtInt, fmtPrice, fmtTokens, fmtUsd, marketCapWei, timeAgo, toBig } from "@/lib/format";
import { marketState } from "@/lib/market-state";
import { Meta, Progress, cx } from "../ui/primitives";

const SORTS = { progress: "Curve progress", mcap: "Market cap", volume: "Volume", newest: "Newest" } as const;
const STATUS_LABEL = { TRADING: "On curve", GRADUATING: "Graduating", GRADUATED: "Graduated" } as const;

export function MarketsTable({ markets, ethUsd }: { markets: MarketRow[]; ethUsd: number | null }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("progress");
  const [status, setStatus] = useState<"ALL" | MarketRow["status"]>("ALL");
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return markets
      .map((m) => ({ m, pct: m.status === "GRADUATED" ? 100 : Number(progressBps(marketState(m))) / 100, mcap: marketCapWei(m.lastPrice, m.totalSupply) }))
      .filter(({ m }) => (status === "ALL" || m.status === status) && (!term || `${m.spacedRune} ${m.ticker} ${m.runeId} ${m.token}`.toLowerCase().includes(term)))
      .sort((a, b) =>
        sort === "progress" ? b.pct - a.pct : sort === "mcap" ? Number(b.mcap - a.mcap) : sort === "volume" ? Number(BigInt(b.m.volumeWeth) - BigInt(a.m.volumeWeth)) : new Date(b.m.createdAt).getTime() - new Date(a.m.createdAt).getTime(),
      );
  }, [markets, q, sort, status]);

  return (
    <div className="mt-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3" strokeWidth={1.5} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search markets" className="h-10 w-full rounded-[10px] border border-line bg-surface pr-3 pl-9 text-sm text-fg outline-none placeholder:text-fg-3 focus:border-line-2" />
        </label>
        <div className="flex flex-wrap gap-2">
          {(["ALL", "TRADING", "GRADUATED"] as const).map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={cx("h-8 rounded-lg px-3 text-[13px] transition-colors", status === s ? "bg-raised text-fg" : "text-fg-3 hover:text-fg")}>
              {s === "ALL" ? "All" : STATUS_LABEL[s]}
            </button>
          ))}
          <span className="mx-1 w-px self-stretch bg-line" />
          {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((s) => (
            <button key={s} onClick={() => setSort(s)} className={cx("h-8 rounded-lg px-3 text-[13px] transition-colors", sort === s ? "bg-raised text-fg" : "text-fg-3 hover:text-fg")}>
              {SORTS[s]}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-line bg-surface">
        <div className="hidden grid-cols-[1.6fr_1fr_1fr_1fr_1.4fr_0.8fr] gap-4 border-b border-line px-5 py-3 md:grid">
          {["Rune", "Price · WETH", "Market cap · WETH", "Volume · WETH", "Curve progress", "Status"].map((h, i) => (
            <Meta key={h} className={i > 0 && i < 4 ? "text-right" : i === 5 ? "text-right" : ""}>
              {h}
            </Meta>
          ))}
        </div>
        {rows.length === 0 && <p className="px-5 py-10 text-center text-sm text-fg-3">No market matches that filter</p>}
        <ul className="divide-y divide-line">
          {rows.map(({ m, pct, mcap }) => (
            <li key={m.token}>
              <Link href={`/markets/${m.token}`} className="grid grid-cols-2 gap-4 px-5 py-4 transition-colors duration-150 hover:bg-raised/50 md:grid-cols-[1.6fr_1fr_1fr_1fr_1.4fr_0.8fr] md:items-center">
                <div className="col-span-2 flex items-center gap-3 md:col-span-1">
                  {m.logo ? (
                    <img src={m.logo} alt="" className="size-9 shrink-0 rounded-lg border border-line object-cover" />
                  ) : (
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-raised font-mono text-xs text-btc-ink">{m.ticker.slice(0, 3)}</span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm text-fg">{m.spacedRune}</p>
                    <Meta>
                      {m.ticker} · {m.runeId} · {timeAgo(m.createdAt)}
                    </Meta>
                  </div>
                </div>
                <div className="md:text-right">
                  <Meta className="md:hidden">Price</Meta>
                  <p className="num font-mono text-sm text-fg">{fmtPrice(m.lastPrice)}</p>
                </div>
                <div className="text-right">
                  <Meta className="md:hidden">Market cap</Meta>
                  <p className="num font-mono text-sm text-fg">{fmtEth(mcap)}</p>
                  {ethUsd !== null && <Meta className="num">≈{fmtUsd((Number(mcap) / 1e18) * ethUsd)}</Meta>}
                </div>
                <div className="md:text-right">
                  <Meta className="md:hidden">Volume</Meta>
                  <p className="num font-mono text-sm text-fg-2">{BigInt(m.volumeWeth) > 0n ? fmtEth(m.volumeWeth) : "Opening"}</p>
                  <Meta>{m.tradeCount ? `${fmtInt(m.tradeCount)} trades` : "First trade pending"}</Meta>
                </div>
                <div className="col-span-2 md:col-span-1">
                  <div className="mb-1.5 flex justify-between">
                    <Meta>{m.status === "GRADUATED" ? "Migrated to Uniswap V2" : `${fmtTokens(toBig(m.curveTokens) - toBig(m.tokensLeft))} / ${fmtTokens(m.curveTokens)} sold`}</Meta>
                    <Meta className="num">{pct.toFixed(2)}%</Meta>
                  </div>
                  <Progress value={pct} label={`${m.ticker} curve progress`} />
                </div>
                <p className={cx("hidden text-right font-mono text-xs md:block", m.status === "GRADUATED" ? "text-rh-ink" : "text-fg-2")}>{STATUS_LABEL[m.status]}</p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
