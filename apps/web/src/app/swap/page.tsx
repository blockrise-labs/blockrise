import type { Metadata } from "next";
import Link from "next/link";
import type { Address } from "viem";
import { SwapPanel } from "@/components/market/swap-panel";
import { PageHead, Shell } from "@/components/page-head";
import { ButtonLink, Meta, Panel, cx } from "@/components/ui/primitives";
import { listMarkets } from "@/lib/data";
import { fmtEth, fmtPrice } from "@/lib/format";
import { DEPLOYMENT, NET } from "@/lib/network";

export const metadata: Metadata = { title: "Swap" };
export const dynamic = "force-dynamic";

export default async function SwapPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const [markets, sp] = await Promise.all([listMarkets(), searchParams]);
  const grads = markets.filter((m) => m.status === "GRADUATED");
  const sel = grads.find((m) => m.token === sp.token?.toLowerCase()) ?? grads[0];
  return (
    <Shell>
      <PageHead crumb={`Swap · Uniswap V2 on ${NET.chain.name}`} title="Swap graduated Runes">
        When a curve fills, its WETH and the reserved 20% seed a Uniswap V2 pool and the LP tokens are burned. From then on the Rune trades here against ETH.
      </PageHead>
      {sel ? (
        <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_400px]">
          <Panel className="overflow-hidden">
            <p className="border-b border-line px-5 py-3 text-[15px] text-fg">Graduated</p>
            <ul className="divide-y divide-line">
              {grads.map((m) => (
                <li key={m.token}>
                  <Link href={`/swap?token=${m.token}`} className={cx("flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-raised/50", m.token === sel.token && "bg-raised/60")}>
                    <span className="min-w-0">
                      <span className="block font-mono text-sm text-fg">{m.ticker}</span>
                      <span className="block truncate font-mono text-xs text-fg-3">{m.spacedRune}</span>
                    </span>
                    <span className="num text-right font-mono text-xs text-fg-2">
                      {fmtPrice(m.lastPrice)} WETH
                      <span className="block text-fg-3">raised {fmtEth(m.target)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
          <SwapPanel token={sel.token as Address} ticker={sel.ticker} />
        </div>
      ) : (
        <Panel ticks spot className="mt-8 flex flex-col gap-4 p-6 sm:p-8">
          <Meta>Pool #1 · Uniswap V2</Meta>
          <p className="font-display text-[28px] leading-[1.1] tracking-[-0.02em] text-fg">The first pool opens when a curve hits {DEPLOYMENT ? fmtEth(DEPLOYMENT.graduationTarget) : "its target"} WETH</p>
          <p className="max-w-xl text-sm leading-6 text-fg-2">Pick a Rune on its curve and push it over the line. Graduation is one public call; the pool opens at the curve&apos;s closing price.</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/markets" variant="primary" size="lg">Find a curve to fill</ButtonLink>
            <ButtonLink href="/launch" size="lg">Launch a Rune</ButtonLink>
          </div>
        </Panel>
      )}
    </Shell>
  );
}
