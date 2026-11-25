import type { Metadata } from "next";
import Link from "next/link";
import { Check, CircleAlert, KeyRound } from "lucide-react";
import { custodyAddress, formatRuneAmount } from "@blockrise/shared";
import { PageHead, Shell } from "@/components/page-head";
import { AddressChip } from "@/components/ui/address";
import { ButtonLink, Meta, Panel, cx } from "@/components/ui/primitives";
import { attestations, latestReserveChecks, listMarkets } from "@/lib/data";
import { env } from "@/lib/env";
import { fmtTokens, timeAgo, toBig } from "@/lib/format";
import { DEPLOYMENT, NET } from "@/lib/network";

export const metadata: Metadata = { title: "Proof of Reserves" };
export const dynamic = "force-dynamic";

type Utxo = { address: string; txid: string; vout: number; amount: string };

export default async function ReservesPage() {
  const [markets, checks, atts] = await Promise.all([listMarkets(), latestReserveChecks(), attestations(undefined, 20)]);
  const custody = custodyAddress(NET.btcNetwork, env().CUSTODY_PUBKEY);
  const gaps = checks.filter((c) => !c.ok);
  const lastCheck = checks.map((c) => new Date(c.checkedAt).getTime()).sort().at(-1);

  return (
    <Shell>
      <PageHead
        crumb={`Proof of Reserves · Bitcoin ${NET.btcNetwork} ↔ ${NET.chain.name}`}
        title="Every token, counted against Bitcoin"
        aside={
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <Meta>Custody address</Meta>
            <AddressChip value={custody} href={`${NET.btcExplorer}/address/${custody}`} />
          </div>
        }
      >
        Runes in custody on one side, tokens outstanding plus releases still in flight on the other. Rechecked every five minutes from the Runes index.
      </PageHead>

      {checks.length > 0 && (
        <div className={cx("mt-8 flex items-start gap-3 rounded-2xl border p-4", gaps.length ? "border-warn/40 bg-warn/5" : "border-line bg-surface")} role={gaps.length ? "alert" : "status"}>
          {gaps.length ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-warn" strokeWidth={1.5} /> : <Check className="mt-0.5 size-4 shrink-0 text-rh-ink" strokeWidth={1.5} />}
          <div>
            <p className="text-sm text-fg">
              {gaps.length ? `${gaps.length} market${gaps.length > 1 ? "s" : ""} below full coverage` : `All ${checks.length} market${checks.length > 1 ? "s" : ""} fully covered`}
            </p>
            <p className="mt-0.5 font-mono text-xs text-fg-3">
              {gaps.length ? "Bridge mints for these Runes stay blocked on-chain until custody covers supply again" : "Custody ≥ tokens outstanding + pending releases"}
              {lastCheck ? ` · last check ${timeAgo(new Date(lastCheck))}` : ""}
            </p>
          </div>
        </div>
      )}

      <div className="mt-4 space-y-4">
        {markets.length === 0 && (
          <Panel ticks className="grid gap-6 p-8 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="text-lg text-fg">The ledger opens with the first etching</p>
              <p className="mt-2 max-w-xl text-sm leading-6 text-fg-2">
                Each Rune gets its own row: Rune ID, the custody UTXOs holding it, Runes held, tokens outstanding and the attestation transactions on {NET.chain.name}.
              </p>
            </div>
            <ButtonLink href="/launch" variant="primary">Launch a Rune</ButtonLink>
          </Panel>
        )}
        {markets.map((m) => {
          const c = checks.find((x) => x.token === m.token);
          const utxos = (c?.utxos ?? []) as Utxo[];
          const scale = 10n ** BigInt(18 - m.divisibility);
          const custodyAmt = c ? toBig(c.custodyAmount) : null;
          const required = c ? toBig(c.supplyRune) : null;
          const outstanding = toBig(m.totalSupply) / scale;
          const coverage = custodyAmt !== null && required && required > 0n ? Number((custodyAmt * 10_000n) / required) / 100 : null;
          const marketAtts = atts.filter((a) => a.token === m.token).slice(0, 3);
          return (
            <Panel key={m.token} className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                <div>
                  <Link href={`/markets/${m.token}`} className="text-[15px] text-fg hover:text-fg-2">{m.spacedRune}</Link>
                  <Meta className="block">{m.ticker} · Rune {m.runeId}</Meta>
                </div>
                {c ? (
                  <span className={cx("inline-flex items-center gap-1.5 font-mono text-xs", c.ok ? "text-rh-ink" : "text-warn")}>
                    {c.ok ? <Check className="size-3.5" strokeWidth={1.5} /> : <CircleAlert className="size-3.5" strokeWidth={1.5} />}
                    {coverage !== null ? `${coverage.toFixed(2)}% covered` : c.ok ? "Covered" : "Gap flagged"} · {timeAgo(c.checkedAt)}
                  </span>
                ) : (
                  <Meta>First check within five minutes</Meta>
                )}
              </div>
              <div className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
                <Cell k="Runes in custody" v={custodyAmt !== null ? formatRuneAmount(custodyAmt, m.divisibility) : "Counting"} />
                <Cell k="Tokens outstanding" v={`${formatRuneAmount(outstanding, m.divisibility)}`} sub={`${fmtTokens(m.totalSupply)} ERC-20 units`} />
                <Cell k="Owed incl. pending releases" v={required !== null ? formatRuneAmount(required, m.divisibility) : "Counting"} />
                <Cell k="Attested reserve" v={formatRuneAmount(toBig(m.reserve) / scale, m.divisibility)} sub="Hard cap on minting" />
              </div>
              <div className="grid gap-6 p-5 lg:grid-cols-2">
                <div>
                  <Meta>Custody UTXOs · Bitcoin</Meta>
                  {utxos.length ? (
                    <ul className="mt-3 space-y-2">
                      {utxos.slice(0, 6).map((u) => (
                        <li key={`${u.txid}:${u.vout}`} className="flex flex-wrap items-center justify-between gap-2">
                          <AddressChip value={`${u.txid}:${u.vout}`} href={`${NET.btcExplorer}/tx/${u.txid}`} chars={6} />
                          <span className="num font-mono text-xs text-fg-2">{formatRuneAmount(BigInt(u.amount), m.divisibility)}</span>
                        </li>
                      ))}
                      {utxos.length > 6 && <Meta>+{utxos.length - 6} more outputs</Meta>}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-fg-3">Listed once the Runes index includes the etching block</p>
                  )}
                </div>
                <div>
                  <Meta>Attestations · {NET.chain.name}</Meta>
                  <ul className="mt-3 space-y-2">
                    <li className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-fg-3">Etching</span>
                      <AddressChip value={m.etchTxid} href={`${NET.btcExplorer}/tx/${m.etchTxid}`} chars={6} />
                    </li>
                    {marketAtts.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-fg-3">Reserve set · {timeAgo(a.timestamp)}</span>
                        <AddressChip value={a.txHash} href={`${NET.explorer}/tx/${a.txHash}`} chars={6} />
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      <Panel id="custody" ticks className="mt-12 grid gap-6 p-6 sm:p-8 lg:grid-cols-[auto_1fr_1fr]">
        <KeyRound className="size-5 text-fg-2" strokeWidth={1.5} />
        <div>
          <p className="text-lg text-fg">Custody and signing</p>
          <p className="mt-3 text-sm leading-6 text-fg-2">
            A single Blockrise key controls the Bitcoin custody addresses and holds the attester role on BlockriseLaunchpad. Deposit addresses are derived from it publicly, so anyone can recompute that a deposit address belongs to custody.
          </p>
          <p className="mt-3 text-sm leading-6 text-fg-2">
            That key signs etching reveals, release transactions and reserve attestations. It cannot mint above the attested reserve and cannot mint the same Bitcoin output twice. Both rules are enforced in the contract.
          </p>
        </div>
        <dl className="grid content-start gap-3 font-mono text-xs">
          {[
            ["Model", "Single-key custody"],
            ["Bitcoin side", "P2WPKH custody + derived deposit addresses"],
            ["Chain side", "ATTESTER_ROLE on BlockriseLaunchpad"],
            ["Mint guard", "supply ≤ attested reserve, per token"],
            ["Replay guard", "One mint per Bitcoin txid:vout"],
            ["Next step", "Multi-signer custody (roadmap)"],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-line pb-2">
              <dt className="text-fg-3">{k}</dt>
              <dd className="text-right text-fg-2">{v}</dd>
            </div>
          ))}
          {DEPLOYMENT && (
            <div className="flex items-center justify-between gap-4 pt-1">
              <dt className="text-fg-3">Launchpad</dt>
              <dd><AddressChip value={DEPLOYMENT.contracts.BlockriseLaunchpad.proxy} href={`${NET.explorer}/address/${DEPLOYMENT.contracts.BlockriseLaunchpad.proxy}`} chars={4} /></dd>
            </div>
          )}
        </dl>
      </Panel>
    </Shell>
  );
}

function Cell({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="bg-surface px-5 py-4">
      <Meta>{k}</Meta>
      <p className="num mt-1 font-mono text-lg text-fg">{v}</p>
      {sub && <Meta>{sub}</Meta>}
    </div>
  );
}
