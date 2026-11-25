import type { Metadata } from "next";
import Link from "next/link";
import { LaunchForm } from "@/components/launch/launch-form";
import { PageHead, Shell } from "@/components/page-head";
import { Meta, Panel } from "@/components/ui/primitives";
import { recentLaunches } from "@/lib/data";
import { timeAgo } from "@/lib/format";
import { DEPLOYMENT, NET } from "@/lib/network";
import { fmtEth } from "@/lib/format";
import { STATUS_COPY } from "@/lib/launch-status";
import { finalRuneName } from "@/lib/rune-name";

export const metadata: Metadata = { title: "Launch a Rune" };
export const dynamic = "force-dynamic";

export default async function LaunchPage({ searchParams }: { searchParams: Promise<{ name?: string | string[] }> }) {
  const [launches, sp] = await Promise.all([recentLaunches(6).catch(() => []), searchParams]);
  const initialName = finalRuneName(typeof sp.name === "string" ? sp.name : "");
  return (
    <Shell>
      <PageHead crumb={`Launch · Bitcoin ${NET.btcNetwork} → ${NET.chain.name}`} title="Launch a Rune">
        Etch it on Bitcoin, then trade it on Robinhood Chain. Blockrise runs the commit, reveal, reserve check and activation, and shows every txid as it lands.
      </PageHead>
      <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_400px]">
        <Panel ticks className="p-6 sm:p-8">
          <LaunchForm initialName={initialName} />
        </Panel>
        <div className="space-y-4">
          <Panel className="p-5">
            <p className="text-[15px] text-fg">What happens after you submit</p>
            <ol className="mt-4 space-y-3">
              {[
                ["Commit", "Pay the one-time commit address. The name is committed on Bitcoin."],
                ["Wait 6 blocks", "The Runes protocol requires six confirmations on the commit, about an hour."],
                ["Reveal", "Blockrise broadcasts the reveal. The full premine lands in custody."],
                ["Verify", "The Runes index must show the premine before anything mints."],
                ["Market opens", `Token minted on ${NET.chain.name}, curve live at its starting price.`],
              ].map(([k, d], i) => (
                <li key={k} className="flex gap-3">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-line font-mono text-[11px] text-fg-3">{i + 1}</span>
                  <div>
                    <p className="text-sm text-fg">{k}</p>
                    <p className="text-xs leading-5 text-fg-3">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel className="p-5">
            <Meta>Curve every Rune starts on</Meta>
            <dl className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs">
              <div><dt className="text-fg-3">On curve</dt><dd className="mt-1 text-fg">80% of supply</dd></div>
              <div><dt className="text-fg-3">To Uniswap V2</dt><dd className="mt-1 text-fg">20% + raised WETH</dd></div>
              <div><dt className="text-fg-3">Graduation</dt><dd className="mt-1 text-fg">{DEPLOYMENT ? `${fmtEth(DEPLOYMENT.graduationTarget)} WETH` : "Per network"}</dd></div>
              <div><dt className="text-fg-3">Fee</dt><dd className="mt-1 text-fg">{(DEPLOYMENT?.feeBps ?? 100) / 100}% per trade</dd></div>
            </dl>
          </Panel>
          {launches.length > 0 && (
            <Panel className="overflow-hidden">
              <p className="border-b border-line px-5 py-3 font-mono text-xs text-fg-3">Recent launches</p>
              <ul className="divide-y divide-line">
                {launches.map((l) => (
                  <li key={l.id}>
                    <Link href={`/launch/${l.id}`} className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-raised/50">
                      <span className="truncate font-mono text-xs text-fg">{l.spacedRune}</span>
                      <span className="shrink-0 font-mono text-xs text-fg-3">{STATUS_COPY[l.status].short} · {timeAgo(l.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </Shell>
  );
}
