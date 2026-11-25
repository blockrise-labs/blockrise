import type { Metadata } from "next";
import { Rocket } from "lucide-react";
import { MarketsTable } from "@/components/market/markets-table";
import { PageHead, Shell } from "@/components/page-head";
import { ButtonLink, Meta, Panel } from "@/components/ui/primitives";
import { listMarkets } from "@/lib/data";
import { fmtEth, fmtInt } from "@/lib/format";
import { DEPLOYMENT, NET } from "@/lib/network";

export const metadata: Metadata = { title: "Explore Markets" };
export const dynamic = "force-dynamic";

export default async function MarketsPage() {
  const markets = await listMarkets();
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
        <MarketsTable markets={markets} />
      ) : (
        <Panel ticks className="mt-8 grid gap-8 p-8 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <Rocket className="size-5 text-btc-ink" strokeWidth={1.5} />
            <p className="mt-4 text-lg text-fg">The first market opens with the first etching</p>
            <p className="mt-2 max-w-xl text-sm leading-6 text-fg-2">
              Etch a Rune on Bitcoin and its curve goes live here the moment the reserve is verified. Every curve starts at the same price and completes at {DEPLOYMENT ? fmtEth(DEPLOYMENT.graduationTarget) : "the target"} WETH.
            </p>
          </div>
          <ButtonLink href="/launch" variant="primary" size="lg">
            Launch a Rune
          </ButtonLink>
        </Panel>
      )}
    </Shell>
  );
}
