import Link from "next/link";
import { ArrowRight, Bitcoin, Check, CircleDashed, Flame, Link2, Lock } from "lucide-react";
import { FEATURES, custodyAddress, formatRuneAmount, type FeatureStatus } from "@blockrise/shared";
import { HeroStage } from "@/components/hero/hero-stage";
import { CurvePlayground } from "@/components/landing/curve-playground";
import { FourPieces } from "@/components/landing/four-pieces";
import { HeroTelemetry } from "@/components/landing/hero-telemetry";
import { LiveHead, type Pulse } from "@/components/live";
import { Reveal } from "@/components/reveal";
import { AddressChip } from "@/components/ui/address";
import { leaf } from "@/components/ui/mark";
import { ButtonLink, ExtLink, HudNotes, Meta, Panel, Progress, SectionHead, StatusDot, cx } from "@/components/ui/primitives";
import { bitcoinTip, contractRows, robinhoodBlock, type ContractRow } from "@/lib/chain-status";
import { latestReserveChecks, listMarkets, recentLaunches, type MarketRow } from "@/lib/data";
import { env } from "@/lib/env";
import { fmtEth, fmtPrice, shortHash, timeAgo, toBig } from "@/lib/format";
import { DEPLOYMENT, NET, NETWORK_KEY, TOKEN_CA } from "@/lib/network";

export const dynamic = "force-dynamic";

async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch (e) {
    console.error("landing data", e);
    return fallback;
  }
}

const FEE = `${(DEPLOYMENT?.feeBps ?? 100) / 100}%`;
const TARGET = DEPLOYMENT ? `${fmtEth(DEPLOYMENT.graduationTarget)} WETH` : "set per network";
const VERSIONS = ["V1.0 Genesis", "V2.0 Curve", "V3.0 Rise"] as const;

export default async function Home() {
  const [markets, contracts, btcHeight, rhBlock, launches, checks] = await Promise.all([
    safe(listMarkets(), [] as MarketRow[]),
    safe(contractRows(), [] as ContractRow[]),
    bitcoinTip(),
    robinhoodBlock(),
    safe(recentLaunches(1), []),
    safe(latestReserveChecks(), []),
  ]);
  const custody = custodyAddress(NET.btcNetwork, env().CUSTODY_PUBKEY);
  const verified = contracts.filter((c) => c.verified).length;
  const lead = markets.find((m) => m.status === "TRADING") ?? markets[0];
  const latest = launches[0];
  const pulse: Pulse = { btc: btcHeight, rh: rhBlock };
  const live = FEATURES.filter((f) => f.status[NETWORK_KEY] === "Live").length;

  const ticker = [
    `${NET.chain.name} · chain ${NET.chain.id}`,
    `Bitcoin ${NET.btcNetwork} · Runes protocol`,
    ...contracts.map((c) => `${c.name} · ${c.kind}${c.verified ? " · verified" : ""}`),
    "Curve · 80% of supply · 1× → 16×",
    `Graduation · ${TARGET} → Uniswap V2`,
    `Fee · ${FEE} per trade`,
    "Commit · 6 Bitcoin confirmations",
    "Mint cap · supply ≤ attested reserve",
    ...VERSIONS.map((v) => {
      const fs = FEATURES.filter((f) => f.version === v);
      return `${v} · ${fs.filter((f) => f.status[NETWORK_KEY] === "Live").length}/${fs.length} live`;
    }),
  ];

  return (
    <>
      {/* 01 Hero */}
      <section id="etch" data-theme="dark" className="relative -mt-16 flex min-h-[100svh] flex-col overflow-hidden bg-[#020306] pt-16 text-fg">
        <HeroStage
          footer={
            <>
              {TOKEN_CA && (
                <div className="mb-3 flex flex-wrap items-center justify-center gap-3">
                  <Meta>$BLOCKRISE · CA</Meta>
                  <AddressChip value={TOKEN_CA} href={`${NET.explorer}/token/${TOKEN_CA}`} full />
                </div>
              )}
              <HeroTelemetry
                initial={pulse}
                btcLabel={`Bitcoin ${NET.btcNetwork}`}
                rhLabel={NET.chain.name}
                cells={[
                  { k: "Contracts", v: contracts.length ? `${verified}/${contracts.length} verified` : "deploying" },
                  lead ? { k: `${lead.ticker} · ${lead.spacedRune}`, v: `${fmtPrice(lead.lastPrice)} WETH` } : { k: "Curve", v: `${FEE} fee · 80/20 split · 16×` },
                ]}
              />
            </>
          }
        />
        <div className="pointer-events-auto relative overflow-hidden border-t border-line bg-[#05060a]/80 py-2.5" aria-label="Protocol facts">
          <div className="marquee flex w-max gap-10 font-mono text-xs whitespace-nowrap text-fg-3">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex gap-10" aria-hidden={dup === 1}>
                {ticker.map((t, i) => (
                  <span key={t} className="flex items-center gap-2.5">
                    <span className={cx("size-1.5 rounded-[2px]", ["bg-btc", "bg-ivory", "bg-ivory-2", "bg-rh"][i % 4])} />
                    {t}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 02 Four pieces */}
      <section className="mx-auto max-w-[2560px] px-4 pt-24 sm:px-8 lg:pt-32">
        <Reveal>
          <SectionHead
            index="02"
            kicker="The thesis"
            title={<>The asset begins on Bitcoin.<br className="hidden sm:block" /> Its market moves on Robinhood Chain.</>}
            notes={[
              ["Asset layer", `Bitcoin ${NET.btcNetwork}`],
              ["Market layer", `${NET.chain.name}`],
              ["Link", "Attested reserve"],
              ["Quote asset", "WETH"],
            ]}
          >
            Four pieces make every Blockrise asset, and they are the four pieces of the mark. Scroll and watch them lock in.
          </SectionHead>
        </Reveal>
        <div className="mt-12 lg:mt-4">
          <FourPieces />
        </div>
      </section>

      {/* 03 Two chains */}
      <section className="mt-24 border-y border-line bg-bg-deep/60 blueprint lg:mt-8">
        <div className="mx-auto max-w-[2560px] px-4 py-24 sm:px-8">
          <Reveal>
            <SectionHead
              index="03"
              kicker="Two chains, one asset"
              title="Bitcoin keeps the asset. Robinhood Chain runs the market."
              notes={[
                ["Price unit", "WETH per Rune"],
                ["Price source", "That Rune's own curve"],
                ["Mint gate", "Runes index + attester"],
              ]}
            >
              A Rune&apos;s price on Blockrise is the price of that Rune in WETH, set by its own curve. It is not the price of BTC.
            </SectionHead>
          </Reveal>
          <div className="mt-12 grid gap-4 lg:grid-cols-[1fr_auto_1fr]">
            <ChainPanel
              tone="btc"
              name={`Bitcoin ${NET.btcNetwork}`}
              rows={[
                ["Etching", "Commit + reveal transactions"],
                ["Rune ID", "block:tx of the reveal"],
                ["Supply", "100% premined into custody"],
                ["Reserve", "Public custody UTXOs"],
              ]}
              live={<LiveHead chain="btc" initial={pulse} label="Tip" />}
              footer={<AddressChip value={custody} href={`${NET.btcExplorer}/address/${custody}`} />}
              footerLabel="Custody address"
            />
            <div className="relative flex items-center justify-center">
              <span className="absolute inset-x-0 top-1/2 hidden h-px bg-line-2 lg:block" aria-hidden />
              <div className="spot relative flex flex-col items-center gap-3 rounded-xl border border-line bg-surface px-5 py-6 text-center lg:w-60">
                <Lock className="size-[18px] text-fg-2" strokeWidth={1.5} />
                <p className="text-sm text-fg">Reserve check</p>
                <p className="rounded-md border border-line bg-bg px-2.5 py-1 font-mono text-xs text-fg-2">supply ≤ custody</p>
                <p className="text-xs leading-5 text-fg-3">The Runes index must show the full amount in custody before a single token is minted</p>
              </div>
            </div>
            <ChainPanel
              tone="rh"
              name={NET.chain.name}
              rows={[
                ["Token", "Reserve-capped ERC-20"],
                ["Trading", "WETH bonding curve"],
                ["Fee", `${FEE} per trade, on the WETH side`],
                ["DEX", "Uniswap V2 at graduation"],
              ]}
              live={<LiveHead chain="rh" initial={pulse} label="Head" />}
              footer={DEPLOYMENT ? <AddressChip value={DEPLOYMENT.contracts.BlockriseLaunchpad.proxy} href={`${NET.explorer}/address/${DEPLOYMENT.contracts.BlockriseLaunchpad.proxy}`} /> : null}
              footerLabel="BlockriseLaunchpad"
            />
          </div>
        </div>
      </section>

      {/* 04 Launch pipeline */}
      <section className="mx-auto max-w-[2560px] px-4 py-24 sm:px-8">
        <Reveal>
          <SectionHead
            index="04"
            kicker="Launch pipeline"
            title="Seven steps from name to DEX, each with a receipt"
            notes={[
              ["Bitcoin", "Commit + reveal"],
              ["Gate", "Reserve check"],
              ["Mint", "BlockriseLaunchpad"],
              ["Exit", "Uniswap V2"],
            ]}
          >
            Every stage leaves a transaction you can open, from the commit on Bitcoin to the pool on Uniswap V2.
          </SectionHead>
        </Reveal>
        <Pipeline latest={latest} />
      </section>

      {/* 05 Curve playground */}
      <section className="border-y border-line bg-bg-deep/60">
        <div className="mx-auto grid max-w-[2560px] gap-12 px-4 py-24 sm:px-8 lg:grid-cols-[0.75fr_1.25fr] lg:items-center">
          <Reveal>
            <SectionHead index="05" kicker="Curve playground" title="Price it before you sign">
              Every Rune trades on the same curve shape. Drag the amount and see what it gets you, how far it moves the price and how close it takes the curve to its DEX pool.
            </SectionHead>
            <HudNotes
              className="mt-10 grid max-w-sm"
              notes={[
                ["On the curve", "80% of supply"],
                ["Price range", "1× → 16× open"],
                ["Graduation", TARGET],
                ["Fee", `${FEE} per trade`],
                ["To the pool", "20% + all WETH raised"],
              ]}
            />
            <div className="mt-10 flex flex-wrap gap-3">
              <ButtonLink href="/markets" variant="primary">
                Explore Markets
              </ButtonLink>
              {lead && <ButtonLink href={`/markets/${lead.token}`}>Open {lead.ticker}</ButtonLink>}
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            {DEPLOYMENT && (
              <CurvePlayground
                target={DEPLOYMENT.graduationTarget}
                feeBps={DEPLOYMENT.feeBps}
                live={lead && lead.status === "TRADING" ? { ticker: lead.ticker, href: `/markets/${lead.token}`, row: lead } : undefined}
              />
            )}
          </Reveal>
        </div>
      </section>

      {/* 06 Proof of reserves */}
      <section className="mx-auto max-w-[2560px] px-4 py-24 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[0.75fr_1.25fr] lg:items-center">
          <Reveal>
            <SectionHead index="06" kicker="Proof of reserves" title="Proof or it didn't happen">
              The contract refuses mints above the attested reserve. The dashboard recounts custody against supply plus pending releases every few minutes and flags any gap.
            </SectionHead>
            <div className="mt-8">
              <ButtonLink href="/reserves">Open the dashboard</ButtonLink>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <Panel ticks spot className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
                <Meta>{checks.length ? "Latest reserve checks" : "The rule every check enforces"}</Meta>
                <Meta className="num">
                  <LiveHead chain="btc" initial={pulse} label={`Bitcoin ${NET.btcNetwork}`} />
                </Meta>
              </div>
              {checks.length ? (
                <div className="divide-y divide-line">
                  {checks.slice(0, 4).map((c) => {
                    const m = markets.find((x) => x.token === c.token);
                    return (
                      <div key={c.id} className="grid grid-cols-[1fr_auto] items-center gap-4 px-5 py-4 sm:grid-cols-[1.2fr_1fr_1fr_auto]">
                        <div>
                          <p className="text-sm text-fg">{m?.spacedRune ?? c.runeId}</p>
                          <Meta>{c.runeId}</Meta>
                        </div>
                        <div className="hidden sm:block">
                          <Meta>In custody</Meta>
                          <p className="num font-mono text-sm text-fg">{formatRuneAmount(toBig(c.custodyAmount), m?.divisibility ?? 0)}</p>
                        </div>
                        <div className="hidden sm:block">
                          <Meta>Owed to holders</Meta>
                          <p className="num font-mono text-sm text-fg">{formatRuneAmount(toBig(c.supplyRune), m?.divisibility ?? 0)}</p>
                        </div>
                        <span className={cx("inline-flex items-center gap-1.5 font-mono text-xs", c.ok ? "text-rh-ink" : "text-warn")}>
                          {c.ok ? <Check className="size-3.5" strokeWidth={1.5} /> : <CircleDashed className="size-3.5" strokeWidth={1.5} />}
                          {c.ok ? "Covered" : "Gap flagged"} · {timeAgo(c.checkedAt)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <ReserveRule />
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
                <Meta>Custody · {shortHash(custody, 6)}</Meta>
                <AddressChip value={custody} href={`${NET.btcExplorer}/address/${custody}`} chars={8} />
              </div>
            </Panel>
          </Reveal>
        </div>
      </section>

      {/* 07 Bridge */}
      <section className="border-y border-line bg-bg-deep/60 blueprint">
        <div className="mx-auto max-w-[2560px] px-4 py-24 sm:px-8">
          <Reveal>
            <SectionHead
              index="07"
              kicker="Bridge"
              title="Runes in. Runes out."
              notes={[
                ["In", "Deposit → 3 conf → mint"],
                ["Out", "Burn → custody sends"],
                ["Duplicates", "Each UTXO mints once"],
                ["Bad address", "Refunded on-chain"],
              ]}
            >
              Bring Runes in from any Bitcoin wallet, or burn the token and take the Runes back to Bitcoin. Every txid stays on screen.
            </SectionHead>
          </Reveal>
          <div className="mt-12 grid gap-4 md:grid-cols-2">
            <BridgeCard
              icon={<Bitcoin className="size-[18px] text-btc-ink" strokeWidth={1.5} />}
              title="Bitcoin → Robinhood Chain"
              steps={["Request a one-time deposit address", "Send the Runes from any Bitcoin wallet", "3 confirmations, then the Runes index", "Token minted to your wallet, txid attached"]}
              note="Two transfers to the same address are two separate credits. Each Bitcoin output can mint exactly once, enforced on-chain."
            />
            <BridgeCard
              icon={<Flame className="size-[18px] text-rh-ink" strokeWidth={1.5} />}
              title="Robinhood Chain → Bitcoin"
              steps={["Enter a Bitcoin address and amount", "Burn the tokens in one transaction", "Custody sends the Runes on Bitcoin", "Release confirmed on-chain with the Bitcoin txid"]}
              note="A release to an invalid address is refunded on-chain: the burned tokens are minted back to you."
            />
          </div>
          <Panel id="custody" className="mt-4 grid gap-6 p-6 md:grid-cols-[auto_1fr]">
            <Link2 className="size-[18px] text-fg-2" strokeWidth={1.5} />
            <div>
              <p className="text-[15px] text-fg">Custody and signing, in plain words</p>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-fg-2">
                One Blockrise key controls the custody addresses on Bitcoin and holds the attester role on Robinhood Chain. It signs etching reveals, releases and reserve attestations. It cannot mint past the reserve, and every action it takes is a public transaction listed on the reserves dashboard. Moving custody to a multi-signer set is on the roadmap.
              </p>
            </div>
          </Panel>
        </div>
      </section>

      {/* 08 Contracts */}
      <section id="contracts" className="mx-auto max-w-[2560px] scroll-mt-16 px-4 py-24 sm:px-8">
        <Reveal>
          <SectionHead
            index="08"
            kicker="Contracts"
            title="Every contract, on the record"
            notes={[
              ["Network", `${NET.chain.name}`],
              ["Chain ID", String(NET.chain.id)],
              ["Upgrades", "UUPS + beacon proxies"],
              ["Verified", contracts.length ? `${verified}/${contracts.length}` : "checking"],
            ]}
          >
            Proxies keep their address through upgrades. Verification status is read live from the {NET.chain.name} explorer.
          </SectionHead>
        </Reveal>
        <Reveal delay={0.06} className="mt-12">
          <ContractsTable rows={contracts} verified={verified} />
        </Reveal>
        {TOKEN_CA && (
          <Panel className="mt-4 flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <Meta>$BLOCKRISE token</Meta>
              <p className="mt-1 text-sm text-fg-2">Contract address</p>
            </div>
            <AddressChip value={TOKEN_CA} href={`${NET.explorer}/token/${TOKEN_CA}`} full />
          </Panel>
        )}
      </section>

      {/* 09 Roadmap */}
      <section className="border-t border-line bg-bg-deep/60">
        <div className="mx-auto max-w-[2560px] px-4 py-24 sm:px-8">
          <Reveal>
            <SectionHead
              index="09"
              kicker="Roadmap"
              title={`Three releases. ${live} features live on ${NETWORK_KEY}.`}
              notes={VERSIONS.map((v) => {
                const fs = FEATURES.filter((f) => f.version === v);
                return [v, `${fs.filter((f) => f.status[NETWORK_KEY] === "Live").length}/${fs.length} live`] as [string, string];
              })}
            >
              Status comes from the same source the app uses. Live means the contracts, pages and worker for it are deployed and running on this network.
            </SectionHead>
          </Reveal>
          <div className="mt-12 grid gap-4 lg:grid-cols-3">
            {VERSIONS.map((v, vi) => {
              const fs = FEATURES.filter((f) => f.version === v);
              const done = fs.filter((f) => f.status[NETWORK_KEY] === "Live").length;
              return (
                <Panel key={v} spot className="p-5">
                  <div className="flex items-baseline justify-between">
                    <p className="font-display text-xl text-fg">{v}</p>
                    <Meta>{vi === 0 ? "Launch & verify" : vi === 1 ? "Trade & prove" : "Bridge & graduate"}</Meta>
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <Progress value={(done / fs.length) * 100} tone={vi === 2 ? "rh" : "btc"} label={`${v} progress`} />
                    <span className="num shrink-0 font-mono text-xs text-fg-2">
                      {done}/{fs.length}
                    </span>
                  </div>
                  <ul className="mt-4 divide-y divide-line">
                    {fs.map((f) => (
                      <li key={f.id} className="flex items-start justify-between gap-4 py-3">
                        <div>
                          {f.href ? (
                            <Link href={f.href} className="text-sm text-fg transition-colors hover:text-fg-2">
                              {f.title}
                            </Link>
                          ) : (
                            <p className="text-sm text-fg">{f.title}</p>
                          )}
                          <p className="mt-1 text-xs leading-5 text-fg-3">{f.detail}</p>
                        </div>
                        <StatusDot status={f.status[NETWORK_KEY] as FeatureStatus} className="shrink-0 pt-0.5" />
                      </li>
                    ))}
                  </ul>
                </Panel>
              );
            })}
          </div>
          <div className="mt-24 grid items-center gap-10 border-t border-line pt-12 md:grid-cols-[1fr_auto]">
            <div className="flex items-center gap-8">
              <svg viewBox="0 0 96 96" className="hidden size-24 shrink-0 sm:block" aria-hidden>
                {(
                  [
                    [0, 0, false, "#F46806"],
                    [50, 0, true, "#D5C6B3"],
                    [0, 50, true, "#B7A797"],
                    [50, 50, false, "#A4C924"],
                  ] as const
                ).map(([x, y, flip, fill]) => (
                  <path key={fill} d={leaf(x, y, 46, 22, 3, flip)} fill={fill} />
                ))}
              </svg>
              <div>
                <h2 className="font-display text-[36px] leading-[1.04] font-medium tracking-[-0.03em] text-fg sm:text-[56px]">Etch the next one.</h2>
                <p className="mt-3 text-fg-2">Name it on Bitcoin. Let Robinhood Chain price it.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/launch" variant="primary" size="lg">
                Launch a Rune
              </ButtonLink>
              <ButtonLink href="/docs" size="lg">
                Read the docs
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function ChainPanel({ tone, name, rows, live, footer, footerLabel }: { tone: "btc" | "rh"; name: string; rows: [string, string][]; live: React.ReactNode; footer: React.ReactNode; footerLabel: string }) {
  return (
    <Panel ticks spot className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <p className="flex items-center gap-2 text-[15px] text-fg">
          <span className={cx("size-2 rounded-full", tone === "btc" ? "bg-btc" : "bg-rh")} />
          {name}
        </p>
        <Meta className="num">{live}</Meta>
      </div>
      <dl className="flex-1 divide-y divide-line px-5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-3">
            <dt className="text-sm text-fg-3">{k}</dt>
            <dd className="text-right text-sm text-fg-2">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-4">
        <Meta>{footerLabel}</Meta>
        {footer}
      </div>
    </Panel>
  );
}

/** Shown until the first reserve check exists: the invariant itself, drawn as the two quantities it compares. */
function ReserveRule() {
  return (
    <div className="grid gap-6 px-5 py-6">
      {[
        ["In custody", "Summed from custody UTXOs on Bitcoin", "bg-btc", "100%"],
        ["Owed to holders", "Token supply + pending releases", "bg-rh", "100%"],
      ].map(([k, d, tone, w], i) => (
        <div key={k}>
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-sm text-fg">{k}</p>
            <Meta className="hidden sm:inline">{d}</Meta>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-raised-2">
            <div className={cx("h-full rounded-full", tone)} style={{ width: w, opacity: i ? 0.85 : 1 }} />
          </div>
        </div>
      ))}
      <div className="grid gap-3 border-t border-line pt-5 font-mono text-xs sm:grid-cols-3">
        <p className="text-fg-2">owed ≤ custody → mint allowed</p>
        <p className="text-fg-2">owed &gt; custody → gap flagged</p>
        <p className="text-fg-3">First check runs with the first etching</p>
      </div>
    </div>
  );
}

const STEPS = [
  { t: "Fill in the Rune", d: "Name, ticker, supply, divisibility, symbol", chain: "app" },
  { t: "Commit on Bitcoin", d: "Pay the commit address, wait 6 blocks", chain: "btc" },
  { t: "Reveal and etch", d: "Runestone etches the full premine to custody", chain: "btc" },
  { t: "Reserve verified", d: "Runes index shows the premine in custody", chain: "btc" },
  { t: "Token live", d: "BlockriseLaunchpad mints against the reserve", chain: "rh" },
  { t: "Trade the curve", d: "WETH in, Rune tokens out, and back", chain: "rh" },
  { t: "Graduate", d: "Curve completes, Uniswap V2 pool seeded", chain: "rh" },
] as const;

const STAGE: Record<string, number> = { AWAITING_FUNDS: 1, COMMIT_CONFIRMING: 1, REVEAL_BROADCAST: 2, VERIFYING_RESERVE: 3, ACTIVATING: 4, LIVE: 5 };

function Pipeline({ latest }: { latest?: Awaited<ReturnType<typeof recentLaunches>>[number] }) {
  const reached = latest ? (STAGE[latest.status] ?? 0) : -1;
  return (
    <div className="mt-6">
      <ol className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-7">
        {STEPS.map((s, i) => (
          <li key={s.t} className="spot flex flex-col justify-between bg-surface p-4 sm:min-h-36">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-fg-3">0{i + 1}</span>
              <span className={cx("size-1.5 rounded-full", s.chain === "btc" ? "bg-btc" : s.chain === "rh" ? "bg-rh" : "bg-ivory")} />
            </div>
            <div className="mt-3 sm:mt-6">
              <p className="text-sm text-fg">{s.t}</p>
              <p className="mt-1 text-xs leading-5 text-fg-3">{s.d}</p>
            </div>
            {latest && i <= reached && <span className="mt-3 h-px w-full bg-btc/60" />}
          </li>
        ))}
      </ol>
      {latest && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-5 py-3">
          <p className="text-sm text-fg-2">
            Latest launch: <span className="text-fg">{latest.spacedRune}</span> · {latest.statusNote ?? latest.status}
          </p>
          <Link href={`/launch/${latest.id}`} className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg">
            Open tracker <ArrowRight className="size-3.5" strokeWidth={1.5} />
          </Link>
        </div>
      )}
    </div>
  );
}

function BridgeCard({ icon, title, steps, note }: { icon: React.ReactNode; title: string; steps: string[]; note: string }) {
  return (
    <Panel ticks spot className="p-6">
      <div className="flex items-center gap-3">
        {icon}
        <p className="text-[15px] text-fg">{title}</p>
      </div>
      <ol className="mt-6 space-y-3">
        {steps.map((s, i) => (
          <li key={s} className="flex items-start gap-3">
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-line font-mono text-[11px] text-fg-3">{i + 1}</span>
            <span className="text-sm text-fg-2">{s}</span>
          </li>
        ))}
      </ol>
      <p className="mt-6 border-t border-line pt-4 text-xs leading-5 text-fg-3">{note}</p>
      <div className="mt-4">
        <ExtLink href="/bridge">Open bridge</ExtLink>
      </div>
    </Panel>
  );
}

function ContractsTable({ rows, verified }: { rows: ContractRow[]; verified: number }) {
  return (
    <Panel className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <Meta>
          {NET.chain.name} · chain {NET.chain.id}
        </Meta>
        <Meta>
          {verified}/{rows.length} verified
        </Meta>
      </div>
      <div className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.address} className="grid gap-3 px-5 py-4 transition-colors duration-150 hover:bg-raised/40 lg:grid-cols-[220px_1fr_auto] lg:items-center lg:gap-6">
            <div>
              <p className="font-mono text-sm text-fg">{r.name}</p>
              <Meta>{r.kind}</Meta>
            </div>
            <p className="text-sm leading-5 text-fg-2">{r.role}</p>
            <div className="flex flex-col items-start gap-1.5 lg:items-end">
              <div className="flex items-center gap-2">
                <span className={cx("font-mono text-xs", r.verified ? "text-rh-ink" : "text-fg-3")}>{r.verified ? "Verified" : r.verified === null ? "Checking" : "Pending verification"}</span>
                <AddressChip value={r.address} href={`${NET.explorer}/address/${r.address}${r.verified ? "?tab=contract" : ""}`} />
              </div>
              {r.implementation && (
                <span className="flex items-center gap-2">
                  <Meta>Implementation</Meta>
                  <AddressChip value={r.implementation} href={`${NET.explorer}/address/${r.implementation}?tab=contract`} chars={4} />
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
