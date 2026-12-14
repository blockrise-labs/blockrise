import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Check } from "lucide-react";
import { formatUnits, type Address } from "viem";
import { formatRuneAmount, progressBps, spotPrice } from "@blockrise/shared";
import { PriceChart, type PricePoint } from "@/components/market/price-chart";
import { SwapPanel } from "@/components/market/swap-panel";
import { TradePanel } from "@/components/market/trade-panel";
import { XLogo } from "@/components/ui/x-logo";
import { Shell } from "@/components/page-head";
import { AddressChip } from "@/components/ui/address";
import { Meta, Panel, Progress, cx } from "@/components/ui/primitives";
import { attestations, getMarket, getTrades, launchForToken, latestReserveChecks } from "@/lib/data";
import { fmtEth, fmtInt, fmtPrice, fmtTokens, fmtUsd, marketCapWei, shortHash, timeAgo, toBig } from "@/lib/format";
import { marketState } from "@/lib/market-state";
import { logoUrl } from "@/lib/media";
import { DEPLOYMENT, NET } from "@/lib/network";
import { isProjectWallet } from "@/lib/env";
import { btcPerEth, ethUsd, satsPerToken } from "@/lib/price";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const m = /^0x[0-9a-fA-F]{40}$/.test(token) ? await getMarket(token) : null;
  return { title: m ? `${m.ticker} · ${m.spacedRune}` : "Market" };
}

export default async function TokenPage({ params }: Props) {
  const { token } = await params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(token)) notFound();
  const m = await getMarket(token);
  if (!m) notFound();
  const [trades, atts, launch, checks, rate] = await Promise.all([getTrades(m.token, 500), attestations(m.token, 10), launchForToken(m.token), latestReserveChecks(), btcPerEth()]);
  const usd = await ethUsd(); // same cached feed as btcPerEth, no extra request
  const sats = satsPerToken(m.lastPrice, rate);
  const mcap = marketCapWei(m.lastPrice, m.totalSupply);
  const logo = logoUrl(launch?.logo);
  const lifecycle: { label: string; at: string | Date; href?: string }[] = [
    ...(launch?.events ?? []).map((e) => ({ label: e.note, at: e.createdAt, href: e.ref && /^[0-9a-f]{64}$/i.test(e.ref) ? `${NET.btcExplorer}/tx/${e.ref}` : e.ref?.startsWith("0x") ? `${NET.explorer}/tx/${e.ref}` : undefined })),
    ...(!launch ? [{ label: `Market opened on ${NET.chain.name}`, at: m.createdAt, href: `${NET.explorer}/tx/${m.createdTx}` }] : []),
    ...(m.graduatedTx && m.graduatedAt ? [{ label: "Graduated to Uniswap V2, LP burned", at: m.graduatedAt, href: `${NET.explorer}/tx/${m.graduatedTx}` }] : []),
  ];
  const check = checks.find((c) => c.token === m.token);

  const st = marketState(m);
  const pct = m.status === "GRADUATED" ? 100 : Number(progressBps(st)) / 100;
  const opening = { ...st, realWeth: 0n, tokensLeft: st.lpTokens * 4n };
  const toNum = (wei: string | bigint) => Number(formatUnits(toBig(wei), 18));
  const points: PricePoint[] = [
    { time: new Date(m.createdAt).getTime() / 1000, price: toNum(spotPrice(opening)) },
    ...[...trades].reverse().map((t) => ({ time: new Date(t.timestamp).getTime() / 1000, price: toNum(t.priceAfter) })),
  ];
  const scale = 10n ** BigInt(18 - m.divisibility);
  const runesHeld = check ? toBig(check.custodyAmount) : null;

  return (
    <Shell>
      <Link href="/markets" className="inline-flex items-center gap-1.5 font-mono text-xs text-fg-3 transition-colors hover:text-fg">
        <ArrowLeft className="size-3.5" strokeWidth={1.5} /> Markets
      </Link>
      <div className="mt-4 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="flex items-center gap-4">
          {logo ? (
            <img src={logo} alt={`${m.ticker} logo`} className="size-14 rounded-xl border border-line object-cover" />
          ) : (
            <span className="grid size-14 place-items-center rounded-xl border border-line bg-raised font-mono text-sm text-btc-ink">{m.ticker.slice(0, 3)}</span>
          )}
          <div className="min-w-0">
            <h1 className="text-[28px] leading-tight font-medium tracking-[-0.02em] text-fg sm:text-[34px]">{m.spacedRune}</h1>
            <Meta>
              {m.ticker} · Rune {m.runeId} · opened {timeAgo(m.createdAt)}
            </Meta>
            {launch?.description && <p className="mt-2 max-w-xl text-sm leading-6 text-fg-2">{launch.description}</p>}
            {(launch?.website || launch?.xUrl) && (
              <div className="mt-2 flex gap-3 font-mono text-xs">
                {launch.website && <a href={launch.website} target="_blank" rel="noreferrer nofollow" className="inline-flex items-center gap-1 text-fg-2 hover:text-fg">{new URL(launch.website).host}<ArrowUpRight className="size-3" strokeWidth={1.5} /></a>}
                {launch.xUrl && <a href={launch.xUrl} target="_blank" rel="noreferrer nofollow" className="inline-flex items-center gap-1.5 text-fg-2 hover:text-fg"><XLogo className="size-3" />{launch.xUrl.split("/").filter(Boolean).pop()}</a>}
              </div>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3 xl:grid-cols-5">
          {[
            ["Price · WETH", sats ? `${fmtPrice(m.lastPrice)} · ≈${sats} sats` : fmtPrice(m.lastPrice)],
            ["Market cap · WETH", usd ? `${fmtEth(mcap)} · ≈${fmtUsd(toNum(mcap) * usd)}` : fmtEth(mcap)],
            ["Volume · WETH", BigInt(m.volumeWeth) > 0n ? fmtEth(m.volumeWeth) : "Opening"],
            ["Trades", m.tradeCount ? fmtInt(m.tradeCount) : "First pending"],
            ["Supply", fmtTokens(m.totalSupply)],
          ].map(([k, v]) => (
            <div key={k}>
              <Meta>{k}</Meta>
              <dd className="num mt-1 font-mono text-[15px] text-fg">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-4">
          <PriceChart points={points} ticker={m.ticker} />
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[15px] text-fg">Bonding curve</p>
              <Meta className={m.status === "GRADUATED" ? "text-rh-ink" : ""}>{m.status === "GRADUATED" ? "Graduated to Uniswap V2" : m.status === "GRADUATING" ? "Target reached · graduation pending" : "On curve"}</Meta>
            </div>
            <div className="mt-4 mb-2 flex justify-between">
              <Meta className="num">{m.status === "GRADUATED" ? `${fmtEth(m.target)} WETH raised` : `${fmtTokens(toBig(m.curveTokens) - toBig(m.tokensLeft))} of ${fmtTokens(m.curveTokens)} ${m.ticker} sold`}</Meta>
              <Meta className="num">{pct.toFixed(2)}%</Meta>
            </div>
            <Progress value={pct} label="Curve progress" />
            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-4">
              <Stat k="WETH raised" v={m.status === "GRADUATED" ? fmtEth(m.target) : `${fmtEth(m.realWeth)} of ${fmtEth(m.target)}`} />
              <Stat k="Left to sell" v={m.status === "GRADUATED" ? "Sold out" : `${fmtTokens(m.tokensLeft)}`} />
              <Stat k="Reserved for LP" v={`${fmtTokens(m.lpTokens)}`} />
              <Stat k="Fee" v={`${(DEPLOYMENT?.feeBps ?? 100) / 100}% per trade`} />
            </div>
            {m.status === "GRADUATED" && (
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
                <Meta>Uniswap V2 pool</Meta>
                <AddressChip value={m.pool} href={`${NET.explorer}/address/${m.pool}`} />
                {m.graduatedTx && <AddressChip value={m.graduatedTx} href={`${NET.explorer}/tx/${m.graduatedTx}`} chars={5} />}
                <Meta>LP tokens burned</Meta>
                {NET.key === "mainnet" && (
                  <a href={`https://dexscreener.com/robinhood/${m.pool}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-fg-2 hover:text-fg sm:ml-auto">
                    DexScreener<ArrowUpRight className="size-3" strokeWidth={1.5} />
                  </a>
                )}
              </div>
            )}
          </Panel>

          <Panel className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <p className="text-[15px] text-fg">Trades</p>
              <Meta>From BlockriseCurve Trade events</Meta>
            </div>
            {trades.length ? (
              <div className="max-h-[420px] overflow-y-auto">
                <table className="w-full text-left">
                  <thead className="sticky top-0 bg-surface">
                    <tr className="font-mono text-xs text-fg-3">
                      <th className="px-5 py-2 font-normal">Side</th>
                      <th className="px-2 py-2 text-right font-normal">WETH</th>
                      <th className="hidden px-2 py-2 text-right font-normal sm:table-cell">{m.ticker}</th>
                      <th className="hidden px-2 py-2 font-normal md:table-cell">Trader</th>
                      <th className="px-5 py-2 text-right font-normal">Tx</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {trades.map((t) => (
                      <tr key={t.id} className="font-mono text-xs">
                        <td className={cx("px-5 py-2.5", t.isBuy ? "text-pos" : "text-neg")}>{t.isBuy ? "Buy" : "Sell"}</td>
                        <td className="num px-2 py-2.5 text-right text-fg">{fmtEth(t.wethAmount)}</td>
                        <td className="num hidden px-2 py-2.5 text-right text-fg-2 sm:table-cell">{fmtTokens(t.tokenAmount)}</td>
                        <td className="hidden px-2 py-2.5 text-fg-3 md:table-cell">{isProjectWallet(t.trader) ? "Blockrise" : shortHash(t.trader, 4)}</td>
                        <td className="px-5 py-2.5 text-right">
                          <a href={`${NET.explorer}/tx/${t.txHash}`} target="_blank" rel="noreferrer" className="text-fg-3 hover:text-fg">
                            {timeAgo(t.timestamp)}
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-5 py-8 text-sm text-fg-3">The curve is open at its starting price. The first buy shows up here within seconds.</p>
            )}
          </Panel>
        </div>

        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          {m.status === "GRADUATED" ? <SwapPanel token={m.token as Address} ticker={m.ticker} /> : <TradePanel token={m.token as Address} ticker={m.ticker} feeBps={DEPLOYMENT?.feeBps ?? 100} />}
          {m.creator && (
            <Panel className="p-5">
              <Meta>Creator</Meta>
              <div className="mt-3 flex items-center justify-between gap-3">
                {isProjectWallet(m.creator) ? <span className="font-mono text-xs text-fg-2">Blockrise</span> : <AddressChip value={m.creator} href={`${NET.explorer}/address/${m.creator}`} />}
                <Meta>{(DEPLOYMENT?.creatorShareBps ?? 2500) / 100}% of every fee</Meta>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <Stat k="Creator fees · WETH" v={BigInt(m.creatorFees) > 0n ? fmtEth(m.creatorFees) : "Accrue per trade"} />
                <Stat k="First buy · WETH" v={BigInt(m.devBuyWeth) > 0n ? fmtEth(m.devBuyWeth) : "Open launch"} />
              </dl>
            </Panel>
          )}
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[15px] text-fg">Proof</p>
              {check && (
                <span className={cx("inline-flex items-center gap-1.5 font-mono text-xs", check.ok ? "text-rh-ink" : "text-warn")}>
                  {check.ok && <Check className="size-3.5" strokeWidth={1.5} />}
                  {check.ok ? "Reserve covers supply" : "Gap under review"}
                </span>
              )}
            </div>
            <dl className="mt-4 space-y-3">
              <Proof k="Etching · Bitcoin" v={<AddressChip value={m.etchTxid} href={`${NET.btcExplorer}/tx/${m.etchTxid}`} chars={5} />} />
              {launch?.commitTxid && <Proof k="Commit · Bitcoin" v={<AddressChip value={launch.commitTxid} href={`${NET.btcExplorer}/tx/${launch.commitTxid}`} chars={5} />} />}
              <Proof k="Token · ERC-20" v={<AddressChip value={m.token} href={`${NET.explorer}/token/${m.token}`} chars={5} />} />
              <Proof k="Activation" v={<AddressChip value={m.createdTx} href={`${NET.explorer}/tx/${m.createdTx}`} chars={5} />} />
              <Proof k="Attested reserve" v={<span className="num font-mono text-xs text-fg">{formatRuneAmount(toBig(m.reserve) / scale, m.divisibility)} {launch?.symbol ?? m.ticker}</span>} />
              {runesHeld !== null && <Proof k="Runes in custody" v={<span className="num font-mono text-xs text-fg">{formatRuneAmount(runesHeld, m.divisibility)} {launch?.symbol ?? m.ticker}</span>} />}
              {atts[0] && <Proof k="Last attestation" v={<a className="font-mono text-xs text-fg-2 hover:text-fg" href={`${NET.explorer}/tx/${atts[0].txHash}`} target="_blank" rel="noreferrer">{timeAgo(atts[0].timestamp)}</a>} />}
            </dl>
            <Link href="/reserves" className="mt-4 inline-block text-sm text-fg-2 underline decoration-line-2 underline-offset-4 hover:text-fg">
              Full reserve ledger
            </Link>
          </Panel>
          {lifecycle.length > 0 && (
            <Panel className="p-5">
              <Meta>Lifecycle · Bitcoin to {NET.chain.name}</Meta>
              <ol className="mt-3 space-y-3 border-l border-line pl-4">
                {lifecycle.map((e, i) => (
                  <li key={i} className="relative text-xs leading-5">
                    <span className="absolute top-1.5 -left-[19px] size-1.5 rounded-full bg-btc" />
                    <p className="text-fg-2">{e.label}</p>
                    <p className="font-mono text-fg-3">
                      {timeAgo(e.at)}
                      {e.href && (
                        <a href={e.href} target="_blank" rel="noreferrer" className="ml-2 text-fg-2 hover:text-fg hover:underline">
                          tx
                        </a>
                      )}
                    </p>
                  </li>
                ))}
              </ol>
            </Panel>
          )}
          {launch && (
            <Panel className="p-5">
              <Meta>Rune parameters</Meta>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <Stat k="Symbol" v={launch.symbol} />
                <Stat k="Divisibility" v={String(launch.divisibility)} />
                <Stat k="Premine" v="100% to custody" />
                <Stat k="Etched at" v={launch.revealHeight ? `blk ${fmtInt(launch.revealHeight)}` : "confirming"} />
              </dl>
            </Panel>
          )}
        </div>
      </div>
    </Shell>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <Meta>{k}</Meta>
      <p className="num mt-1 font-mono text-sm text-fg">{v}</p>
    </div>
  );
}

function Proof({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-xs text-fg-3">{k}</dt>
      <dd className="min-w-0">{v}</dd>
    </div>
  );
}
