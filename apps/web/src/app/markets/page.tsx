import type { Metadata } from "next";
import Link from "next/link";
import { CurvePlayground } from "@/components/landing/curve-playground";
import { ActivityFeed } from "@/components/market/activity-feed";
import { MarketsTable } from "@/components/market/markets-table";
import { PageHead, Shell } from "@/components/page-head";
import { ButtonLink, Meta, Panel } from "@/components/ui/primitives";
import { activityFeed, listMarkets, recentLaunches } from "@/lib/data";
import { fmtEth, fmtInt, timeAgo } from "@/lib/format";
import { STATUS_COPY } from "@/lib/launch-status";
import { ethUsd } from "@/lib/price";
import { DEPLOYMENT, NET } from "@/lib/network";

export const metadata: Metadata = { title: "Explore Markets" };
export const dynamic = "force-dynamic";

export default async function MarketsPage() {
  const [markets, feed, usd] = await Promise.all([listMarkets(), activityFeed(24).catch(() => []), ethUsd()]);
  const inFlight = markets.length ? [] : (await recentLaunches(6).catch(() => [])).filter((l) => !["EXPIRED", "FAILED", "REFUNDED"].includes(l.status)).slice(0, 4);
  const volume = markets.reduce((a, m) => a + BigInt(m.volumeWeth), 0n);
  const trades = markets.reduce((a, m) => a + m.tradeCount, 0);
  const graduated = markets.filter((m) => m.status === "GRADUATED").length;
  const stats: [string, string][] = [
    ["Markets", fmtInt(markets.length)],
    ["Graduated", graduated ? fmtInt(graduated) : "First one pending"],
    ["Volume · WETH", volume > 0n ? fmtEth(volume) : "Opening"],
    ["Trades", trades ? fmtInt(trades) : "Opening"],
  ];
  return (
    <Shell>
      <PageHead
        crumb={`Markets · ${NET.chain.name}`}
        title="Explore Markets"
        aside={
          markets.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
              {stats.map(([k, v]) => (
                <div key={k}>
                  <Meta>{k}</Meta>
                  <dd className="num mt-1 font-mono text-[15px] text-fg">{v}</dd>
                </div>
              ))}
            </dl>
          )
        }
      >
        Every Rune etched through Blockrise, priced in WETH on its own bonding curve. Data comes straight from indexed chain events.
      </PageHead>
      {markets.length ? (
        <div className="space-y-4">
          <MarketsTable markets={markets} ethUsd={usd} />
          <ActivityFeed initial={feed} />
        </div>
      ) : (
        <div className="mt-8 grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
          <Panel ticks spot className="flex flex-col p-6 sm:p-8">
            <Meta>Market #1 · {NET.chain.name}</Meta>
            <p className="font-display mt-4 text-[28px] leading-[1.1] tracking-[-0.02em] text-fg sm:text-[32px]">The first market opens with the first etching</p>
            <p className="mt-3 max-w-xl text-sm leading-6 text-fg-2">
              Etch a Rune on Bitcoin and its curve goes live here the moment the reserve is verified. Every curve opens at the same price and graduates at {DEPLOYMENT ? fmtEth(DEPLOYMENT.graduationTarget) : "the target"} WETH. Try the math on the right.
            </p>
            {inFlight.length > 0 && (
              <ul className="mt-6 divide-y divide-line rounded-xl border border-line">
                {inFlight.map((l) => (
                  <li key={l.id}>
                    <Link href={`/launch/${l.id}`} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-raised/50">
                      <span className="truncate font-mono text-xs text-fg">{l.spacedRune}</span>
                      <span className="shrink-0 font-mono text-xs text-fg-3">{STATUS_COPY[l.status].short} · {timeAgo(l.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-5 font-mono text-xs">
              {[
                ["On the curve", "80% of supply"],
                ["To Uniswap V2", "20% + WETH raised"],
                ["Price range", "1× → 16× open"],
                ["Fee", `${(DEPLOYMENT?.feeBps ?? 100) / 100}% per trade`],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-fg-3">{k}</dt>
                  <dd className="mt-1 text-fg">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-auto flex flex-wrap gap-3 pt-8">
              <ButtonLink href="/launch" variant="primary" size="lg">
                Launch a Rune
              </ButtonLink>
              <ButtonLink href="/#etch" size="lg">
                Name one first
              </ButtonLink>
            </div>
          </Panel>
          {DEPLOYMENT && <CurvePlayground target={DEPLOYMENT.graduationTarget} feeBps={DEPLOYMENT.feeBps} />}
        </div>
      )}
    </Shell>
  );
}
