import type { Metadata } from "next";
import { Bridge } from "@/components/bridge/bridge";
import { BridgeSteps } from "@/components/bridge/bridge-steps";
import { PageHead, Shell } from "@/components/page-head";
import { ButtonLink, Panel } from "@/components/ui/primitives";
import { listMarkets } from "@/lib/data";
import { NET } from "@/lib/network";

export const metadata: Metadata = { title: "Bridge" };
export const dynamic = "force-dynamic";

export default async function BridgePage() {
  const markets = await listMarkets();
  return (
    <Shell>
      <PageHead crumb={`Bridge · Bitcoin ${NET.btcNetwork} ↔ ${NET.chain.name}`} title="Move Runes between Bitcoin and Robinhood Chain">
        Deposit Runes and mint the token, or burn the token and receive the Runes on Bitcoin. Every step shows its txid.
      </PageHead>
      {markets.length ? (
        <Bridge markets={markets} />
      ) : (
        <div className="mt-8 space-y-3">
          <Panel ticks className="grid gap-6 p-8 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="text-lg text-fg">The bridge opens per Rune</p>
              <p className="mt-2 max-w-xl text-sm leading-6 text-fg-2">Each Rune etched through Blockrise gets both directions the moment its market is live. Here is exactly how each side settles.</p>
            </div>
            <ButtonLink href="/launch" variant="accent">Launch a Rune</ButtonLink>
          </Panel>
          <BridgeSteps link={false} />
        </div>
      )}
    </Shell>
  );
}
