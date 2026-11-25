import Link from "next/link";
import { ArrowRight, ArrowDownUp, Bitcoin, Check, CircleDashed, Flame, Link2, Lock } from "lucide-react";
import { FEATURES, custodyAddress, formatRuneAmount, progressBps, type FeatureStatus } from "@blockrise/shared";
import { HeroVisual } from "@/components/hero/hero-visual";
import { ThesisFlow } from "@/components/landing/thesis-flow";
import { Reveal } from "@/components/reveal";
import { AddressChip } from "@/components/ui/address";
import { ButtonLink, ExtLink, Meta, Panel, Progress, SectionHead, StatusDot, cx } from "@/components/ui/primitives";
import { bitcoinTip, contractRows, robinhoodBlock, type ContractRow } from "@/lib/chain-status";
import { latestReserveChecks, listMarkets, recentLaunches, type MarketRow } from "@/lib/data";
import { env } from "@/lib/env";
import { fmtEth, fmtInt, fmtPrice, shortHash, timeAgo, toBig } from "@/lib/format";
import { DEPLOYMENT, NET, NETWORK_KEY, TOKEN_CA } from "@/lib/network";
import { marketState } from "@/lib/market-state";

export const dynamic = "force-dynamic";

async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch (e) {
    console.error("landing data", e);
    return fallback;
  }
}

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
  const lead = markets[0];
  const latest = launches[0];

  return (
    <>
      {/* 01 Hero */}
      <section data-theme="dark" className="relative -mt-16 flex min-h-[100svh] flex-col overflow-hidden bg-[#020306] pt-16 text-fg">
        <HeroVisual />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#020306] to-transparent" />
        <div className="relative mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 sm:px-8">
          <div className="flex flex-1 items-center py-16">
            <div className="max-w-[640px]">
              <Reveal>
                <p className="flex items-center gap-3 font-mono text-xs text-fg-3">
                  <span className="text-btc-ink">Bitcoin Runes</span>
                  <span className="h-px w-6 bg-line-2" />
                  <span className="text-rh-ink">Robinhood Chain</span>
                </p>
                <h1 className="mt-6 text-[44px] leading-[1.02] font-medium tracking-[-0.03em] text-fg sm:text-[64px] lg:text-[76px]">
                  Born on Bitcoin.
                  <br />
                  Built to rise.
                </h1>
                <p className="mt-6 max-w-[34rem] text-lg leading-7 text-fg-2 sm:text-xl sm:leading-8">Launch Bitcoin Runes. Trade reserve-backed markets on Robinhood Chain.</p>
                <div className="mt-10 flex flex-wrap items-center gap-3">
                  <ButtonLink href="/markets" variant="primary" size="lg">
                    Explore Markets
                    <ArrowRight className="size-4" strokeWidth={1.5} />
                  </ButtonLink>
                  <ButtonLink href="/launch" size="lg">
                    Launch a Rune
                  </ButtonLink>
                </div>
              </Reveal>
            </div>
          </div>
          <Reveal delay={0.15}>
            <Telemetry btcHeight={btcHeight} rhBlock={rhBlock} verified={verified} total={contracts.length} lead={lead} />
          </Reveal>
        </div>
      </section>

      {/* 02 Thesis */}
      <section className="mx-auto max-w-[1440px] px-4 py-24 sm:px-8">
        <Reveal>
          <SectionHead index="02" kicker="The thesis" title={<>The asset begins on Bitcoin.<br className="hidden sm:block" /> Its market moves on Robinhood Chain.</>}>
            Bitcoin is where a Rune is born and where its supply lives. Robinhood Chain is where it trades, with fast blocks, cheap gas and WETH liquidity. Blockrise joins the two with a reserve anyone can count.
          </SectionHead>
        </Reveal>
        <Reveal delay={0.08} className="mt-12">
          <ThesisFlow />
        </Reveal>
        <p className="mt-6 text-sm text-fg-3">
          Full mechanics, parameters and contract code live in the <Link href="/docs" className="text-fg-2 underline decoration-line-2 underline-offset-4 hover:text-fg">docs</Link>.
        </p>
      </section>

      {/* 03 Two chains */}
      <section className="border-y border-line bg-bg-deep/60 blueprint">
        <div className="mx-auto max-w-[1440px] px-4 py-24 sm:px-8">
          <Reveal>
            <SectionHead index="03" kicker="Two chains, one asset" title="Bitcoin keeps the asset. Robinhood Chain runs the market.">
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
              live={btcHeight ? `Tip · block ${fmtInt(btcHeight)}` : "Tip · syncing"}
              footer={<AddressChip value={custody} href={`${NET.btcExplorer}/address/${custody}`} />}
              footerLabel="Custody address"
            />
            <div className="flex items-center justify-center lg:flex-col">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-surface px-5 py-6 text-center lg:w-56">
                <Lock className="size-[18px] text-fg-2" strokeWidth={1.5} />
                <p className="text-sm text-fg">Reserve check</p>
                <p className="text-xs leading-5 text-fg-3">Runes index must show the full amount in custody before a single token is minted</p>
              </div>
            </div>
            <ChainPanel
              tone="rh"
              name={NET.chain.name}
              rows={[
                ["Token", "Reserve-capped ERC-20"],
                ["Trading", "WETH bonding curve"],
                ["Fee", `${(DEPLOYMENT?.feeBps ?? 100) / 100}% per trade, on the WETH side`],
                ["DEX", "Uniswap V2 at graduation"],
              ]}
              live={rhBlock ? `Head · block ${fmtInt(rhBlock)}` : "Head · syncing"}
              footer={DEPLOYMENT ? <AddressChip value={DEPLOYMENT.contracts.BlockriseLaunchpad.proxy} href={`${NET.explorer}/address/${DEPLOYMENT.contracts.BlockriseLaunchpad.proxy}`} /> : null}
              footerLabel="BlockriseLaunchpad"
            />
          </div>
        </div>
      </section>

      {/* 04 Launch to DEX */}
      <section className="mx-auto max-w-[1440px] px-4 py-24 sm:px-8">
        <Reveal>
          <SectionHead index="04" kicker="From launch to DEX" title="Seven steps, each one with a receipt">
            Every stage leaves a transaction you can open. The launch tracker shows them as they land.
          </SectionHead>
        </Reveal>
        <Pipeline latest={latest} />
      </section>

      {/* 05 Product preview */}
      <section className="border-y border-line bg-bg-deep/60">
        <div className="mx-auto grid max-w-[1440px] gap-12 px-4 py-24 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <Reveal>
            <SectionHead index="05" kicker="Product" title="Markets that show their work">
              Quote, slippage, price impact and curve progress before you sign. Trades, reserve attestations and both chains&apos; transactions after.
            </SectionHead>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/markets" variant="primary">
                Explore Markets
              </ButtonLink>
              {lead && <ButtonLink href={`/markets/${lead.token}`}>Open {lead.ticker}</ButtonLink>}
            </div>
          </Reveal>
          <Reveal delay={0.08}>{lead ? <MarketPreview m={lead} /> : <PreviewMock />}</Reveal>
        </div>
      </section>

      {/* 06 Proof of reserves */}
      <section className="mx-auto max-w-[1440px] px-4 py-24 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <Reveal>
            <SectionHead index="06" kicker="Proof of reserves" title="Supply can't outrun custody">
              The contract refuses mints above the attested reserve. The dashboard recounts custody against supply plus pending releases every few minutes and flags any gap.
            </SectionHead>
            <div className="mt-8">
              <ButtonLink href="/reserves">Open the dashboard</ButtonLink>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <Panel ticks className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <Meta>Latest reserve checks</Meta>
                <Meta>Custody · {shortHash(custody, 6)}</Meta>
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
                <div className="grid gap-4 px-5 py-6 sm:grid-cols-3">
                  {[
                    ["Rune ID", "From the reveal transaction"],
                    ["In custody", "Summed from custody UTXOs"],
                    ["Owed to holders", "Token supply + pending releases"],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <Meta>{k}</Meta>
                      <p className="mt-1 text-sm text-fg-2">{v}</p>
                    </div>
                  ))}
                  <p className="text-sm text-fg-3 sm:col-span-3">The first check runs as soon as the first etching confirms.</p>
                </div>
              )}
            </Panel>
          </Reveal>
        </div>
      </section>

      {/* 07 Bridge */}
      <section className="border-y border-line bg-bg-deep/60 blueprint">
        <div className="mx-auto max-w-[1440px] px-4 py-24 sm:px-8">
          <Reveal>
            <SectionHead index="07" kicker="Bridge" title="Both directions, every txid on screen">
              Bring Runes in from any Bitcoin wallet, or burn the token and take the Runes back to Bitcoin.
            </SectionHead>
          </Reveal>
          <div className="mt-12 grid gap-4 md:grid-cols-2">
            <BridgeCard
              icon={<Bitcoin className="size-[18px] text-btc-ink" strokeWidth={1.5} />}
              title="Bitcoin → Robinhood Chain"
              steps={["Request a one-time deposit address", "Send the Runes from any Bitcoin wallet", `${3} confirmations, then the Runes index`, "Token minted to your wallet, txid attached"]}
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
              <p className="text-[15px] text-fg">Custody and signing, plainly</p>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-fg-2">
                One Blockrise key controls the custody addresses on Bitcoin and holds the attester role on Robinhood Chain. It signs etching reveals, releases and reserve attestations. It cannot mint past the reserve, and every action it takes is a public transaction listed on the reserves dashboard. Moving custody to a multi-signer set is on the roadmap.
              </p>
            </div>
          </Panel>
        </div>
      </section>

      {/* Contracts */}
      <section id="contracts" className="mx-auto max-w-[1440px] px-4 py-24 sm:px-8">
        <Reveal>
          <SectionHead index="08" kicker="Contracts" title="Every contract behind the app">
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
        <div className="mx-auto max-w-[1440px] px-4 py-24 sm:px-8">
          <Reveal>
            <SectionHead index="09" kicker="Roadmap" title={`What runs on ${NETWORK_KEY} today`}>
              Status comes from the same source the app uses. Live means deployed, wired and tested on this network.
            </SectionHead>
          </Reveal>
          <div className="mt-12 grid gap-4 lg:grid-cols-3">
            {(["V1.0 Genesis", "V2.0 Curve", "V3.0 Rise"] as const).map((v) => (
              <Panel key={v} className="p-5">
                <div className="flex items-baseline justify-between">
                  <p className="text-[15px] text-fg">{v}</p>
                  <Meta>{v === "V1.0 Genesis" ? "Launch & verify" : v === "V2.0 Curve" ? "Trade & prove" : "Bridge & graduate"}</Meta>
                </div>
                <ul className="mt-4 divide-y divide-line">
                  {FEATURES.filter((f) => f.version === v).map((f) => (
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
            ))}
          </div>
          <div className="mt-24 flex flex-col items-start justify-between gap-8 border-t border-line pt-12 md:flex-row md:items-end">
            <div>
              <h2 className="text-[32px] leading-[1.1] font-medium tracking-[-0.02em] text-fg sm:text-[44px]">Etch the next one.</h2>
              <p className="mt-3 text-fg-2">Name it on Bitcoin. Let Robinhood Chain price it.</p>
            </div>
            <div className="flex gap-3">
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

function Telemetry({ btcHeight, rhBlock, verified, total, lead }: { btcHeight: number | null; rhBlock: number | null; verified: number; total: number; lead?: MarketRow }) {
  const cells: { k: string; v: string; tone?: "btc" | "rh" }[] = [
    { k: `Bitcoin ${NET.btcNetwork}`, v: btcHeight ? `block ${fmtInt(btcHeight)}` : "syncing", tone: "btc" },
    { k: NET.chain.name, v: rhBlock ? `block ${fmtInt(rhBlock)}` : "syncing", tone: "rh" },
    { k: "Contracts", v: total ? `${verified}/${total} verified` : "deploying" },
    lead
      ? { k: `${lead.ticker} · ${lead.spacedRune}`, v: `${fmtPrice(lead.lastPrice)} WETH` }
      : { k: "Curve", v: `${(DEPLOYMENT?.feeBps ?? 100) / 100}% fee · 80/20 split` },
  ];
  return (
    <div className="mb-8 grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-[#0a0c12]/80 backdrop-blur-md lg:grid-cols-4">
      {cells.map((c, i) => (
        <div key={c.k} className={cx("px-5 py-4", i % 2 === 1 && "border-l border-line", i >= 2 && "border-t border-line lg:border-t-0", i === 2 && "lg:border-l")}>
          <p className="flex items-center gap-2 font-mono text-xs text-fg-3">
            {c.tone && <span className={cx("size-1.5 rounded-full", c.tone === "btc" ? "bg-btc" : "bg-rh")} />}
            <span className="truncate">{c.k}</span>
          </p>
          <p className="num mt-1.5 truncate font-mono text-sm text-fg sm:text-[15px]">{c.v}</p>
        </div>
      ))}
    </div>
  );
}

function ChainPanel({ tone, name, rows, live, footer, footerLabel }: { tone: "btc" | "rh"; name: string; rows: [string, string][]; live: string; footer: React.ReactNode; footerLabel: string }) {
  return (
    <Panel ticks className="flex flex-col">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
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
    <div className="mt-12">
      <ol className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-7">
        {STEPS.map((s, i) => (
          <li key={s.t} className="flex min-h-36 flex-col justify-between bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-fg-3">0{i + 1}</span>
              <span className={cx("size-1.5 rounded-full", s.chain === "btc" ? "bg-btc" : s.chain === "rh" ? "bg-rh" : "bg-ivory")} />
            </div>
            <div className="mt-6">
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

function MarketPreview({ m }: { m: MarketRow }) {
  const st = marketState(m);
  const pct = Number(progressBps(st)) / 100;
  return (
    <Panel ticks className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-lg text-fg">{m.spacedRune}</p>
          <Meta>
            {m.ticker} · Rune {m.runeId}
          </Meta>
        </div>
        <span className="font-mono text-xs text-fg-2">{m.status === "GRADUATED" ? "Graduated" : m.status === "GRADUATING" ? "Graduating" : "On curve"}</span>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div>
          <Meta>Price</Meta>
          <p className="num font-mono text-xl text-fg">{fmtPrice(m.lastPrice)}</p>
          <Meta>WETH per {m.ticker}</Meta>
        </div>
        <div>
          <Meta>WETH raised</Meta>
          <p className="num font-mono text-xl text-fg">{m.status === "GRADUATED" ? "Migrated" : fmtEth(m.realWeth)}</p>
          <Meta>of {fmtEth(m.target)} target</Meta>
        </div>
        <div className="hidden sm:block">
          <Meta>Trades</Meta>
          <p className="num font-mono text-xl text-fg">{m.tradeCount ? fmtInt(m.tradeCount) : "Opening"}</p>
          <Meta>indexed on-chain</Meta>
        </div>
      </div>
      <div className="mt-6">
        <div className="mb-2 flex justify-between">
          <Meta>Curve progress</Meta>
          <Meta className="num">{m.status === "GRADUATED" ? "100%" : `${pct.toFixed(2)}%`}</Meta>
        </div>
        <Progress value={m.status === "GRADUATED" ? 100 : pct} />
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
        <Meta>Token · {shortHash(m.token, 4)}</Meta>
        <Link href={`/markets/${m.token}`} className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg">
          Trade <ArrowDownUp className="size-3.5" strokeWidth={1.5} />
        </Link>
      </div>
    </Panel>
  );
}

function PreviewMock() {
  return (
    <Panel ticks className="relative p-5">
      <span className="absolute top-4 right-4 rounded-md border border-line px-2 py-0.5 font-mono text-[11px] text-fg-3">Preview</span>
      <p className="text-lg text-fg">Your Rune here</p>
      <Meta>The first etching on {NETWORK_KEY} opens the first market</Meta>
      <div className="mt-6 grid grid-cols-3 gap-4">
        {[
          ["Price range", "16× open → close"],
          ["Graduation", `${DEPLOYMENT ? fmtEth(DEPLOYMENT.graduationTarget) : "Set per network"} WETH`],
          ["Curve fee", `${(DEPLOYMENT?.feeBps ?? 100) / 100}%`],
        ].map(([k, v]) => (
          <div key={k}>
            <Meta>{k}</Meta>
            <p className="num mt-1 font-mono text-[15px] text-fg">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 rounded-xl border border-line bg-bg p-4">
        <div className="flex gap-2">
          <span className="rounded-lg bg-raised px-3 py-1.5 text-sm text-fg">Buy</span>
          <span className="px-3 py-1.5 text-sm text-fg-3">Sell</span>
        </div>
        <div className="mt-3 flex items-center justify-between rounded-lg border border-line px-3 py-3">
          <Meta>You pay</Meta>
          <span className="font-mono text-sm text-fg-2">WETH</span>
        </div>
        <div className="mt-2 flex justify-between font-mono text-xs text-fg-3">
          <span>Slippage 1%</span>
          <span>Quote window 30s</span>
        </div>
      </div>
      <div className="mt-4">
        <ButtonLink href="/launch" variant="primary" className="w-full">
          Launch a Rune
        </ButtonLink>
      </div>
    </Panel>
  );
}

function BridgeCard({ icon, title, steps, note }: { icon: React.ReactNode; title: string; steps: string[]; note: string }) {
  return (
    <Panel ticks className="p-6">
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
          <div key={r.address} className="grid gap-3 px-5 py-4 lg:grid-cols-[220px_1fr_auto] lg:items-center lg:gap-6">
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

