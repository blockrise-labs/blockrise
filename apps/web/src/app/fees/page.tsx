import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, Shell } from "@/components/page-head";
import { HudNotes, Meta, Panel } from "@/components/ui/primitives";
import { feeTotals } from "@/lib/data";
import { fmtEth, fmtInt } from "@/lib/format";
import { DEPLOYMENT, NET } from "@/lib/network";

export const metadata: Metadata = { title: "Fees" };
export const dynamic = "force-dynamic";

export default async function FeesPage() {
  const f = await feeTotals();
  const feeBps = DEPLOYMENT?.feeBps ?? 100;
  const share = DEPLOYMENT?.creatorShareBps ?? 2500;
  const creatorPct = (feeBps * share) / 1_000_000;
  const protocolPct = feeBps / 100 - creatorPct;
  const live = BigInt(f.total) > 0n;
  const split: [string, string, string][] = [
    ["Creator", `${creatorPct}%`, "Accrues to the Rune's creator on every buy and sell. Claimed as ETH or WETH from /account."],
    ["Protocol", `${protocolPct}%`, "Sent in the same transaction to the Blockrise Safe that owns upgrades and parameters."],
  ];
  return (
    <Shell>
      <PageHead crumb={`Fees · BlockriseCurve on ${NET.chain.name}`} title="Where every fee goes">
        One flat {feeBps / 100}% on each curve trade, split on-chain the moment the trade settles. Totals below are summed from indexed Trade and CreatorFeeAccrued events.
      </PageHead>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        {[
          ["Fees collected · WETH", live ? fmtEth(f.total) : "Starts with the first trade"],
          ["Paid to creators · WETH", BigInt(f.creator) > 0n ? fmtEth(f.creator) : `${creatorPct}% of every trade`],
          ["To the protocol Safe · WETH", BigInt(f.protocol) > 0n ? fmtEth(f.protocol) : `${protocolPct}% of every trade`],
        ].map(([k, v]) => (
          <Panel key={k} ticks className="p-5">
            <Meta>{k}</Meta>
            <p className="num mt-2 font-mono text-2xl text-fg">{v}</p>
          </Panel>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <p className="text-[15px] text-fg">By market</p>
            {f.trades > 0 && <Meta className="num">{fmtInt(f.trades)} trades · {fmtEth(f.volume)} WETH volume</Meta>}
          </div>
          {f.markets.length ? (
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="text-fg-3">
                  <th className="px-5 py-2 font-normal">Rune</th>
                  <th className="px-2 py-2 text-right font-normal">Volume</th>
                  <th className="px-2 py-2 text-right font-normal">Fees</th>
                  <th className="px-5 py-2 text-right font-normal">To creator</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {f.markets.map((m) => (
                  <tr key={m.token}>
                    <td className="px-5 py-2.5"><Link href={`/markets/${m.token}`} className="text-fg hover:underline">{m.ticker}</Link></td>
                    <td className="num px-2 py-2.5 text-right text-fg-2">{BigInt(m.volumeWeth) > 0n ? fmtEth(m.volumeWeth) : "opening"}</td>
                    <td className="num px-2 py-2.5 text-right text-fg">{BigInt(m.fees) > 0n ? fmtEth(m.fees) : "first trade"}</td>
                    <td className="num px-5 py-2.5 text-right text-btc-ink">{BigInt(m.creatorFees) > 0n ? fmtEth(m.creatorFees) : `${creatorPct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-5 py-8 text-sm text-fg-3">Every new market lists its fee stream here from its first trade. <Link className="underline underline-offset-4" href="/launch">Launch one</Link>.</p>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel className="p-5">
            <Meta>Split per trade</Meta>
            <ul className="mt-3 space-y-4">
              {split.map(([k, pct, d]) => (
                <li key={k}>
                  <div className="flex items-baseline justify-between">
                    <p className="text-sm text-fg">{k}</p>
                    <p className="num font-mono text-lg text-fg">{pct}</p>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-fg-3">{d}</p>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-raised">
              <span className="bg-btc" style={{ width: `${(creatorPct / (feeBps / 100)) * 100}%` }} />
              <span className="flex-1 bg-rh" />
            </div>
          </Panel>
          <Panel className="p-5">
            <HudNotes
              notes={[
                ["fn", "BlockriseCurve._payFee(token, fee)"],
                ["creator", "creatorFeesOwed[creator] += fee × creatorShareBps / 10 000"],
                ["claim", "claimCreatorFees() → WETH · claimCreatorFeesEth() → ETH"],
                ["etching", "Paid in ETH: sats × BTC/ETH + 3%, held in BlockriseLaunchpad until the Rune is live"],
                ["cap", "feeBps ≤ 200 enforced by the contract"],
                ["events", "Trade · CreatorFeeAccrued · CreatorFeesClaimed"],
              ]}
            />
          </Panel>
        </div>
      </div>
    </Shell>
  );
}
