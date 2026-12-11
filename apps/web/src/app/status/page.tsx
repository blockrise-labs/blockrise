import type { Metadata } from "next";
import { PageHead, Shell } from "@/components/page-head";
import { Meta, Panel, cx } from "@/components/ui/primitives";
import { bitcoinTip, robinhoodBlock } from "@/lib/chain-status";
import { db } from "@/lib/db";
import { fmtInt, timeAgo } from "@/lib/format";
import { LAUNCHPAD } from "@/lib/contracts";
import { NET } from "@/lib/network";

export const metadata: Metadata = { title: "Status" };
export const dynamic = "force-dynamic";

export default async function StatusPage() {
  const [btc, rh, hb, cursor, inFlight, releases, deposits] = await Promise.all([
    bitcoinTip(),
    robinhoodBlock(),
    db().cursor.findUnique({ where: { key: "worker:heartbeat" } }).catch(() => null),
    LAUNCHPAD ? db().cursor.findUnique({ where: { key: `evm:${LAUNCHPAD.toLowerCase()}` } }).catch(() => null) : null,
    db().launch.count({ where: { status: { in: ["AWAITING_FUNDS", "COMMIT_CONFIRMING", "REVEAL_BROADCAST", "VERIFYING_RESERVE", "ACTIVATING"] } } }).catch(() => null),
    db().release.count({ where: { status: { in: ["PENDING", "BROADCAST"] } } }).catch(() => null),
    db().depositCredit.count({ where: { status: { in: ["CONFIRMING", "MINTING"] } } }).catch(() => null),
  ]);
  const hbAge = hb ? Math.floor(Date.now() / 1000) - hb.block : null;
  const lag = rh && cursor ? Math.max(0, rh - cursor.block) : null;
  const rows: { name: string; ok: boolean; value: string; note: string }[] = [
    { name: "Worker", ok: hbAge !== null && hbAge < 300, value: hbAge !== null ? `beat ${timeAgo(new Date(hb!.block * 1000))}` : "starting", note: "Etching state machine, bridge, reserve checks" },
    { name: `${NET.chain.name} RPC`, ok: rh !== null, value: rh ? `block ${fmtInt(rh)}` : "reconnecting", note: `Chain id ${NET.chain.id}` },
    { name: "Event indexer", ok: lag !== null && lag < 500, value: lag !== null ? (lag <= 5 ? "at head" : `${fmtInt(lag)} blocks behind`) : "syncing from deploy block", note: "Launchpad, curve and beacon events into Postgres" },
    { name: `Bitcoin ${NET.btcNetwork}`, ok: btc !== null, value: btc ? `tip ${fmtInt(btc)}` : "reconnecting", note: "Commit, reveal and release confirmations" },
  ];
  const queue: [string, number | null, string][] = [
    ["Etchings in flight", inFlight, "commit → reveal → reserve → market"],
    ["Releases in flight", releases, "burn → Bitcoin transfer → confirm"],
    ["Deposits confirming", deposits, "Bitcoin deposit → mint"],
  ];
  return (
    <Shell>
      <PageHead crumb="Status · live" title="System status">
        Every moving part behind Blockrise, checked on each page load against the chains themselves.
      </PageHead>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {rows.map((r) => (
          <Panel key={r.name} className="flex items-start justify-between gap-4 p-5">
            <div>
              <p className="text-[15px] text-fg">{r.name}</p>
              <p className="mt-1 text-xs text-fg-3">{r.note}</p>
            </div>
            <span className={cx("inline-flex shrink-0 items-center gap-2 font-mono text-xs", r.ok ? "text-rh-ink" : "text-btc-ink")}>
              <span className={cx("size-2 rounded-full", r.ok ? "bg-rh" : "bg-btc animate-pulse")} />
              {r.value}
            </span>
          </Panel>
        ))}
      </div>
      <Panel ticks className="mt-4 grid gap-6 p-5 sm:grid-cols-3">
        {queue.map(([k, n, d]) => (
          <div key={k}>
            <Meta>{k}</Meta>
            <p className="num mt-1 font-mono text-2xl text-fg">{n ? fmtInt(n) : "Clear"}</p>
            <p className="mt-1 font-mono text-xs text-fg-3">{d}</p>
          </div>
        ))}
      </Panel>
    </Shell>
  );
}
