"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, CircleAlert } from "lucide-react";
import { COMMIT_CONFIRMATIONS, ethLaunchSats } from "@blockrise/shared";
import { AddressChip } from "../ui/address";
import { ButtonLink, ConfTicker, Meta, Panel, cx } from "../ui/primitives";
import { Qr } from "../ui/qr";
import { DevBuy } from "./dev-buy";
import { WalletPay } from "./wallet-pay";
import { EthPay } from "./eth-pay";
import { STATUS_COPY, type LaunchStatus } from "@/lib/launch-status";
import type { LaunchView } from "@/lib/data";
import { NET } from "@/lib/network";
import { timeAgo } from "@/lib/format";

const REVEAL_CONFS = 3;

type Launch = LaunchView;

const ORDER: LaunchStatus[] = ["AWAITING_FUNDS", "COMMIT_CONFIRMING", "REVEAL_BROADCAST", "VERIFYING_RESERVE", "ACTIVATING", "LIVE"];

export function LaunchTracker({ id, initial }: { id: string; initial: { launch: Launch; btcTip: number | null } }) {
  const { data } = useQuery({
    queryKey: ["launch", id],
    queryFn: async () => (await (await fetch(`/api/launches/${id}`, { cache: "no-store" })).json()) as { launch: Launch; btcTip: number | null },
    initialData: initial,
    refetchInterval: (q) => (q.state.data?.launch.status === "LIVE" || ["FAILED", "REFUNDED", "EXPIRED"].includes(q.state.data?.launch.status ?? "") ? 30_000 : 5_000),
  });
  const l = data.launch;
  const tip = data.btcTip;
  const confs = (h: number | null) => (h && tip ? Math.max(0, tip - h + 1) : 0);
  const stage = ORDER.indexOf(l.status);
  const ended = ["FAILED", "REFUNDED", "EXPIRED"].includes(l.status);
  const sats = BigInt(l.commitAmountSats);
  const btc = `${sats / 100_000_000n}.${(sats % 100_000_000n).toString().padStart(8, "0")}`.replace(/\.?0+$/, "");
  const uri = `bitcoin:${l.commitAddress}?amount=${btc}`;
  const eth = l.payWith === "ETH";

  const steps: { title: string; done: boolean; active: boolean; body: React.ReactNode }[] = [
    {
      title: eth ? "ETH paid, commit sent from the float" : "Commit payment",
      done: Boolean(l.commitTxid),
      active: l.status === "AWAITING_FUNDS",
      body: eth ? (
        <div className="flex flex-wrap items-center gap-3">
          {l.payTx ? <AddressChip value={l.payTx} href={`${NET.explorer}/tx/${l.payTx}`} chars={6} /> : <Meta>Waiting for the ETH payment</Meta>}
          {l.fundTxid && <AddressChip value={l.fundTxid} href={`${NET.btcExplorer}/tx/${l.fundTxid}`} chars={8} />}
        </div>
      ) : l.commitTxid ? (
        <AddressChip value={l.commitTxid} href={`${NET.btcExplorer}/tx/${l.commitTxid}`} chars={8} />
      ) : (
        <Meta>Send exactly {Number(sats).toLocaleString("en-US")} sats · window closes {new Date(l.expiresAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</Meta>
      ),
    },
    {
      title: "Name commitment matures",
      done: stage > 1,
      active: l.status === "COMMIT_CONFIRMING",
      body: <ConfTicker confs={confs(l.commitHeight)} target={COMMIT_CONFIRMATIONS} height={l.commitHeight} />,
    },
    {
      title: "Reveal etches the Rune",
      done: stage > 2,
      active: l.status === "REVEAL_BROADCAST",
      body: l.revealTxid ? (
        <div className="flex flex-wrap items-center gap-3">
          <AddressChip value={l.revealTxid} href={`${NET.btcExplorer}/tx/${l.revealTxid}`} chars={8} />
          <ConfTicker confs={confs(l.revealHeight)} target={REVEAL_CONFS} height={l.revealHeight} />
        </div>
      ) : (
        <Meta>Broadcast right after the sixth commit confirmation</Meta>
      ),
    },
    {
      title: "Reserve verified in custody",
      done: stage > 3,
      active: l.status === "VERIFYING_RESERVE",
      body: l.runeId ? <Meta>Rune {l.runeId} · full premine indexed at the custody address</Meta> : <Meta>Waiting for the Runes index to include the reveal block</Meta>,
    },
    {
      title: `Token activated on ${NET.chain.name}`,
      done: l.status === "LIVE",
      active: l.status === "ACTIVATING",
      body:
        l.tokenAddress && l.activationTx ? (
          <div className="flex flex-wrap items-center gap-3">
            <AddressChip value={l.tokenAddress} href={`${NET.explorer}/token/${l.tokenAddress}`} />
            <AddressChip value={l.activationTx} href={`${NET.explorer}/tx/${l.activationTx}`} chars={5} />
          </div>
        ) : (
          <Meta>BlockriseLaunchpad mints the supply against the attested reserve</Meta>
        ),
    },
  ];

  return (
    <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_360px]">
      <Panel ticks className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] text-fg">Etching progress</p>
          <span className={cx("inline-flex items-center gap-2 font-mono text-xs", STATUS_COPY[l.status].tone === "rh" ? "text-rh-ink" : STATUS_COPY[l.status].tone === "warn" ? "text-warn" : STATUS_COPY[l.status].tone === "btc" ? "text-btc-ink" : "text-fg-3")}>
            <span className={cx("size-1.5 rounded-full", ended ? "bg-fg-3" : l.status === "LIVE" ? "bg-rh" : "bg-btc")} />
            {STATUS_COPY[l.status].short}
            {tip ? ` · blk ${tip.toLocaleString("en-US")}` : ""}
          </span>
        </div>
        <ol className="mt-6">
          {steps.map((s, i) => (
            <li key={s.title} className="relative flex gap-4 pb-6 last:pb-0">
              {i < steps.length - 1 && <span className={cx("absolute top-6 bottom-0 left-[11px] w-px", s.done ? "bg-btc/60" : "bg-line")} />}
              <span className={cx("relative z-10 grid size-6 shrink-0 place-items-center rounded-full border", s.done ? "border-btc bg-btc text-[#140800]" : s.active ? "border-btc text-btc-ink" : "border-line text-fg-3")}>
                {s.done ? <Check className="size-3.5" strokeWidth={2} /> : <span className="font-mono text-[11px]">{i + 1}</span>}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className={cx("text-sm", s.done || s.active ? "text-fg" : "text-fg-3")}>{s.title}</p>
                <div className="mt-2">{s.body}</div>
              </div>
            </li>
          ))}
        </ol>
        {ended && (
          <div className="mt-6 flex gap-3 rounded-xl border border-line bg-bg p-4">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-warn" strokeWidth={1.5} />
            <div>
              <p className="text-sm text-fg">{l.statusNote ?? STATUS_COPY[l.status].short}</p>
              {eth && l.payoutTx && (
                <div className="mt-2 flex items-center gap-2">
                  <Meta>ETH refund</Meta>
                  <AddressChip value={l.payoutTx} href={`${NET.explorer}/tx/${l.payoutTx}`} chars={8} />
                </div>
              )}
              {!eth && l.refundTxid && (
                <div className="mt-2 flex items-center gap-2">
                  <Meta>Refund</Meta>
                  <AddressChip value={l.refundTxid} href={`${NET.btcExplorer}/tx/${l.refundTxid}`} chars={8} />
                </div>
              )}
            </div>
          </div>
        )}
        {l.status === "LIVE" && l.tokenAddress && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg p-4">
            <p className="text-sm text-fg">{l.spacedRune} is trading</p>
            <ButtonLink href={`/markets/${l.tokenAddress}`} variant="primary">
              Open market <ArrowRight className="size-4" strokeWidth={1.5} />
            </ButtonLink>
          </div>
        )}
      </Panel>

      <div className="space-y-4">
        {eth && l.status === "AWAITING_FUNDS" && !l.fundTxid && l.quoteWei && l.quoteExpiresAt && (
          <EthPay id={l.id} quoteWei={String(l.quoteWei)} quoteExpiresAt={String(l.quoteExpiresAt)} sats={ethLaunchSats(Number(sats), l.feeRate)} payTx={l.payTx} />
        )}
        {!eth && l.status === "AWAITING_FUNDS" && (
          <Panel className="p-5">
            <p className="text-[15px] text-fg">Pay the commit address</p>
            <div className="mt-4 flex justify-center">
              <Qr value={uri} />
            </div>
            <div className="mt-4 space-y-2">
              <Meta>Address · Bitcoin {NET.btcNetwork}</Meta>
              <AddressChip value={l.commitAddress} full className="w-full justify-between" />
              <Meta className="block pt-2">Amount</Meta>
              <AddressChip value={btc} full className="w-full justify-between" />
            </div>
            <WalletPay address={l.commitAddress} sats={Number(sats)} feeRate={l.feeRate} />
            <p className="mt-4 text-xs leading-5 text-fg-3">One payment, one output. The address is tied to this Rune name, so it only works for this launch.</p>
          </Panel>
        )}
        {!ended && <DevBuy spacedRune={l.spacedRune} creator={l.creatorEvm} live={l.status === "LIVE"} />}
        {l.inscription && (
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <Meta>Launch record · inscribed with the etching</Meta>
              {l.revealTxid && <a className="font-mono text-xs text-btc-ink hover:underline" href={`${NET.btcExplorer}/tx/${l.revealTxid}`} target="_blank" rel="noreferrer">{l.revealTxid.slice(0, 8)}…i0</a>}
            </div>
            <dl className="mt-3 space-y-2 font-mono text-xs">
              {Object.entries(JSON.parse(l.inscription) as Record<string, string>)
                .filter(([k]) => k !== "p" && k !== "op")
                .map(([k, val]) => (
                  <div key={k} className="grid grid-cols-[56px_1fr] gap-2">
                    <dt className="text-fg-3">{k}</dt>
                    <dd className="break-all text-fg-2">{val}</dd>
                  </div>
                ))}
            </dl>
          </Panel>
        )}
        <Panel className="p-5">
          <Meta>Rune</Meta>
          <dl className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs">
            <div className="col-span-2"><dt className="text-fg-3">Name</dt><dd className="mt-1 break-all text-fg">{l.spacedRune}</dd></div>
            <div><dt className="text-fg-3">Ticker</dt><dd className="mt-1 text-fg">{l.ticker}</dd></div>
            <div><dt className="text-fg-3">Symbol</dt><dd className="mt-1 text-fg">{l.symbol}</dd></div>
            <div><dt className="text-fg-3">Divisibility</dt><dd className="mt-1 text-fg">{l.divisibility}</dd></div>
            <div><dt className="text-fg-3">Fee rate</dt><dd className="mt-1 text-fg">{l.feeRate} sat/vB</dd></div>
          </dl>
        </Panel>
        <Panel className="p-5">
          <Meta>Event log</Meta>
          <ul className="mt-3 space-y-3">
            {[...l.events].reverse().map((e) => (
              <li key={e.id} className="text-xs leading-5">
                <p className="text-fg-2">{e.note}</p>
                <p className="font-mono text-fg-3">
                  {STATUS_COPY[e.status].short} · {timeAgo(e.createdAt)}
                  {e.ref && refHref(e.ref) && (
                    <>
                      {" · "}
                      <a className="text-fg-2 hover:text-fg hover:underline" href={refHref(e.ref)!} target="_blank" rel="noreferrer">{e.ref.slice(0, 10)}…</a>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
          <Link href="/launch" className="mt-4 inline-block text-xs text-fg-3 hover:text-fg">
            Start another launch
          </Link>
        </Panel>
      </div>
    </div>
  );
}

/** Event refs are Bitcoin txids (64 hex), EVM tx hashes (0x + 64 hex) or Rune ids. */
function refHref(ref: string) {
  if (/^0x[0-9a-f]{64}$/i.test(ref)) return `${NET.explorer}/tx/${ref}`;
  if (/^[0-9a-f]{64}$/i.test(ref)) return `${NET.btcExplorer}/tx/${ref}`;
  return null;
}
