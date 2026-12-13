import { ArrowDown, Check, CircleDashed, Link2 } from "lucide-react";
import { FEATURES, custodyAddress, formatRuneAmount, type FeatureStatus } from "@blockrise/shared";
import { BridgeSteps } from "@/components/bridge/bridge-steps";
import { ShaderCanvas } from "@/components/fx/shader-canvas";
import { BLACK_HOLE, HORIZON } from "@/components/fx/shaders";
import { HeroStage } from "@/components/hero/hero-stage";
import { CurvePlayground } from "@/components/landing/curve-playground";
import { Doors } from "@/components/landing/doors";
import { FourPieces } from "@/components/landing/four-pieces";
import { OrbitMap } from "@/components/landing/orbit-map";
import { ReceiptRail, type Step } from "@/components/landing/receipt-rail";
import { RoadmapRail, type Release } from "@/components/landing/roadmap-rail";
import { StatFrames } from "@/components/landing/stat-frames";
import { ReserveRule } from "@/components/reserve-rule";
import { LiveHead, type Pulse } from "@/components/live";
import { AddressChip } from "@/components/ui/address";
import { ButtonLink, CornerArrow, HudNotes, IndexLine, Meta, Panel, SectionHead, TabEdge, WideCta, cx } from "@/components/ui/primitives";
import { Scramble } from "@/components/ui/scramble";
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
const VERSIONS = ["V1.0 Genesis", "V2.0 Curve", "V3.0 Rise", "V4.0 Orbit"] as const;
const THEMES = ["Launch & verify", "Trade & prove", "Bridge & graduate", "Creators & data"];

const STEPS: Step[] = [
  { t: "Fill in the Rune", d: "Name, ticker, supply, divisibility, symbol", chain: "app" },
  { t: "Commit on Bitcoin", d: "Pay the commit address, wait 6 blocks", chain: "btc" },
  { t: "Reveal and etch", d: "Runestone etches the full premine to custody", chain: "btc" },
  { t: "Reserve verified", d: "Runes index shows the premine in custody", chain: "btc" },
  { t: "Token live", d: "BlockriseLaunchpad mints against the reserve", chain: "rh" },
  { t: "Trade the curve", d: "WETH in, Rune tokens out, and back", chain: "rh" },
  { t: "Graduate", d: "Curve completes, Uniswap V2 pool seeded", chain: "rh" },
];
const STAGE: Record<string, number> = { AWAITING_FUNDS: 1, COMMIT_CONFIRMING: 1, REVEAL_BROADCAST: 2, VERIFYING_RESERVE: 3, ACTIVATING: 4, LIVE: 5 };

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

  const releases: Release[] = VERSIONS.map((v, i) => {
    const fs = FEATURES.filter((f) => f.version === v);
    return {
      version: v,
      theme: THEMES[i]!,
      done: fs.filter((f) => f.status[NETWORK_KEY] === "Live").length,
      total: fs.length,
      features: fs.map((f) => ({ id: f.id, title: f.title, detail: f.detail, href: f.href, status: f.status[NETWORK_KEY] as FeatureStatus })),
    };
  });

  return (
    <>
      {/* 01 Hero: the Blockrise sigil inside its rune rings */}
      <section id="etch" data-theme="dark" className="hero-space relative -mt-16 overflow-hidden bg-bg pt-16 lg:-mt-[72px] lg:pt-[72px]">
        <HeroStage
          runes={markets.map((m) => m.spacedRune)}
          footer={
            TOKEN_CA ? (
              <div className="flex flex-wrap items-center gap-3">
                <Meta>$BLOCKRISE · CA</Meta>
                <AddressChip value={TOKEN_CA} href={`${NET.explorer}/token/${TOKEN_CA}`} full />
              </div>
            ) : undefined
          }
        />
      </section>

      {/* 02 Live stats */}
      <section className="relative mx-auto max-w-[2560px] px-4 pt-4 sm:px-8">
        <div className="plasma-blob -top-24 -left-[10%] h-[620px] w-[38%]" aria-hidden />
        <StatFrames
          initial={pulse}
          btcLabel={`Bitcoin ${NET.btcNetwork} · Runes`}
          rhLabel={`${NET.chain.name} · chain ${NET.chain.id}`}
          cells={[
            { k: "Contracts verified", v: contracts.length ? `${verified}/${contracts.length}` : "5 deployed", sub: "UUPS + beacon proxies · Blockscout" },
            lead ? { k: `${lead.ticker} · last`, v: `${fmtPrice(lead.lastPrice)}`, sub: `WETH per ${lead.spacedRune}` } : { k: "Curve range", v: "1× → 16×", sub: `${FEE} fee · graduates at ${TARGET}` },
          ]}
        />
      </section>
      <div className="relative mt-10 overflow-hidden border-y border-line py-3" aria-label="Protocol facts">
        <div className="marquee flex w-max gap-12 font-mono text-xs whitespace-nowrap text-fg-3">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex gap-12" aria-hidden={dup === 1}>
              {ticker.map((t, i) => (
                <span key={t} className="flex items-center gap-3">
                  <span className={cx("size-1.5", ["bg-btc", "bg-ivory", "bg-fg-3", "bg-rh"][i % 4])} />
                  {t}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* 03 Thesis: four pieces, one asset */}
      <section className="relative">
        <div className="plasma-blob top-[8%] -right-[18%] h-[900px] w-[48%]" aria-hidden />
        <div className="plasma-blob ember top-[55%] -left-[20%] h-[700px] w-[40%]" aria-hidden />
        <div className="relative mx-auto max-w-[2560px] px-4 py-28 sm:px-8 lg:py-36">
          <SectionHead index="002" kicker="The thesis" title={"One asset.\nTwo chains."} notes={[["Asset layer", `Bitcoin ${NET.btcNetwork}`], ["Market layer", NET.chain.name.replace(/ Testnet$/, "")], ["Link", "Attested reserve"], ["Quote asset", "WETH"]]}>
            Blockrise etches your Rune on Bitcoin and opens its market on Robinhood Chain. Bitcoin keeps the supply final. Robinhood Chain gives it a WETH curve, fast blocks and a straight line to Uniswap.
          </SectionHead>
          <div className="mt-16 lg:mt-24">
            <FourPieces feeLabel={FEE} />
          </div>
          <WideCta href="/docs" className="mt-4">
            Read how Blockrise works
          </WideCta>
        </div>
      </section>

      {/* 04 Launch pipeline: seven receipts */}
      <section className="mx-auto max-w-[2560px] px-4 py-24 sm:px-8 lg:py-32">
        <IndexLine index="003" kicker="Launch pipeline" />
        <h2 className="font-display mt-6 text-[clamp(40px,7.6vw,132px)] leading-[0.92] text-fg">
          <span className="block">
            <Scramble text="From a name" />
          </span>
          <span className="block">
            <Scramble text="to a DEX pool" />
          </span>
          <span className="block">
            <Scramble text="in seven" />
          </span>
          <span className="block text-right">
            <Scramble text="receipts" />
          </span>
        </h2>
        <div className="mt-16">
          <ReceiptRail
            steps={STEPS}
            reached={latest ? (STAGE[latest.status] ?? 0) : -1}
            latest={latest ? { name: latest.spacedRune, note: latest.statusNote ?? latest.status, href: `/launch/${latest.id}` } : undefined}
          />
        </div>
      </section>

      {/* 05 Proof of reserves: custody as a black hole */}
      <section className="pt-12">
        <div className="mx-auto max-w-[2560px] px-4 sm:px-8">
          <SectionHead index="004" kicker="Proof of reserves" title={"Proof or it\ndidn't happen"} size="lg">
            The contract refuses any mint above the attested reserve. A worker recounts custody against supply plus pending releases every few minutes and flags any gap, out loud.
          </SectionHead>
        </div>
        <div className="relative mt-16 min-h-[640px] overflow-hidden lg:h-[86svh]" data-theme="dark">
          <ShaderCanvas frag={BLACK_HOLE} scale={0.55} className="bg-[radial-gradient(40%_50%_at_50%_50%,#0b0a09_0%,#0b0a09_44%,#fff1dc_46%,#f46806_50%,rgba(120,30,0,0.6)_60%,#0b0a09_80%)]" />
          <TabEdge at="top" side="right" run="min(38vw, 560px)" h={64} />
          <TabEdge at="bottom" side="left" run="min(30vw, 420px)" h={64} />
          <p className="label absolute top-6 left-4 text-fg/70 sm:left-8">[ custody · {shortHash(custody, 6)} ]</p>
          <p className="label absolute right-4 bottom-6 hidden text-right text-fg/70 sm:right-8 lg:block">
            nothing leaves
            <br />
            uncounted
          </p>
          <div className="absolute inset-x-4 bottom-20 sm:inset-x-auto sm:right-8 sm:w-[min(540px,calc(100%-4rem))] lg:top-1/2 lg:bottom-auto lg:-translate-y-1/2">
            <Panel ticks className="overflow-hidden bg-bg/85">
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
                      <div key={c.id} className="grid grid-cols-[1fr_auto] items-center gap-4 px-5 py-4">
                        <div>
                          <p className="text-sm text-fg">{m?.spacedRune ?? c.runeId}</p>
                          <Meta className="num">
                            {formatRuneAmount(toBig(c.custodyAmount), m?.divisibility ?? 0)} held · {formatRuneAmount(toBig(c.supplyRune), m?.divisibility ?? 0)} owed
                          </Meta>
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
                <Meta>Custody address</Meta>
                <AddressChip value={custody} href={`${NET.btcExplorer}/address/${custody}`} chars={8} />
              </div>
            </Panel>
            <div className="mt-3 flex justify-end">
              <ButtonLink href="/reserves" variant="primary">
                Open the dashboard
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      {/* 06 Two chains, one asset */}
      <section className="mx-auto max-w-[2560px] px-4 py-24 sm:px-8 lg:py-36">
        <IndexLine index="005" kicker="Two chains, one asset" />
        <p className="mt-8 max-w-[82rem] text-[clamp(28px,3.6vw,60px)] leading-[1.08] font-medium tracking-[-0.03em] text-fg">
          Bitcoin finality. Robinhood Chain speed. <span className="text-fg-3">A Rune keeps its supply on the hardest chain there is, while its price clears in WETH on its own curve. Not the price of BTC: the price of that Rune.</span>
        </p>
        <div className="mt-20 grid gap-12 lg:grid-cols-[minmax(0,0.42fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
          <CornerArrow className="hidden lg:block" />
          <ChainCol
            tone="btc"
            name={`Bitcoin ${NET.btcNetwork}`}
            live={<LiveHead chain="btc" initial={pulse} label="Tip" />}
            rows={[
              ["Etching", "Commit + reveal"],
              ["Rune ID", "block:tx of the reveal"],
              ["Supply", "100% premined to custody"],
            ]}
            footer={<AddressChip value={custody} href={`${NET.btcExplorer}/address/${custody}`} />}
          />
          <ChainCol
            tone="ivory"
            name="Reserve check"
            live="supply ≤ custody"
            rows={[
              ["Reads", "Runes index + custody UTXOs"],
              ["Writes", "Attestation on-chain"],
              ["Blocks", "Any mint past the reserve"],
            ]}
            footer={<span className="font-mono text-xs text-fg-3">Checked before a single token mints</span>}
          />
          <ChainCol
            tone="rh"
            name={NET.chain.name}
            live={<LiveHead chain="rh" initial={pulse} label="Head" />}
            rows={[
              ["Token", "Reserve-capped ERC-20"],
              ["Trading", `WETH curve · ${FEE} fee`],
              ["DEX", "Uniswap V2 at graduation"],
            ]}
            footer={DEPLOYMENT ? <AddressChip value={DEPLOYMENT.contracts.BlockriseLaunchpad.proxy} href={`${NET.explorer}/address/${DEPLOYMENT.contracts.BlockriseLaunchpad.proxy}`} /> : null}
          />
        </div>
      </section>

      {/* 07 Curve playground */}
      <section className="relative">
        <div className="plasma-blob lime top-[10%] -left-[16%] h-[700px] w-[40%]" aria-hidden />
        <div className="relative mx-auto grid max-w-[2560px] gap-14 px-4 py-24 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:py-32">
          <div>
            <SectionHead index="006" kicker="Curve playground" title={"Price it\nbefore\nyou sign"} size="lg" />
            <p className="mt-8 max-w-xl text-[17px] leading-7 text-fg-2">
              Every Rune trades on the same curve shape. Drag the amount and see what it gets you, how far it moves the price and how close it takes the curve to its DEX pool.
            </p>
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
              <ButtonLink href="/markets" variant="primary" size="lg">
                Explore Markets
              </ButtonLink>
              {lead && (
                <ButtonLink href={`/markets/${lead.token}`} size="lg">
                  Open {lead.ticker}
                </ButtonLink>
              )}
            </div>
          </div>
          {DEPLOYMENT && (
            <CurvePlayground target={DEPLOYMENT.graduationTarget} feeBps={DEPLOYMENT.feeBps} live={lead && lead.status === "TRADING" ? { ticker: lead.ticker, href: `/markets/${lead.token}`, row: lead } : undefined} />
          )}
        </div>
      </section>

      {/* 08 Contracts as an orbit */}
      <section id="contracts" className="relative mx-auto max-w-[2560px] scroll-mt-20 px-4 py-24 sm:px-8 lg:py-32">
        <SectionHead
          index="007"
          kicker="Contracts"
          title={"Every contract\non the record"}
          size="lg"
          notes={[
            ["Network", NET.chain.name],
            ["Chain ID", String(NET.chain.id)],
            ["Upgrades", "UUPS + beacon proxies"],
            ["Verified", contracts.length ? `${verified}/${contracts.length}` : "checking"],
          ]}
        >
          Proxies keep their address through every upgrade. Verification status is read live from the {NET.chain.name} explorer, not typed in by hand.
        </SectionHead>
        {contracts.length > 0 && (
          <div className="mt-16">
            <OrbitMap nodes={contracts.map((c) => ({ name: c.name, kind: c.kind, role: c.role, address: c.address, verified: c.verified, href: `${NET.explorer}/address/${c.address}${c.verified ? "?tab=contract" : ""}` }))} />
          </div>
        )}
        <div className="mt-3">
          <ContractsTable rows={contracts} verified={verified} />
        </div>
        {TOKEN_CA && (
          <Panel className="mt-3 flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <Meta>$BLOCKRISE token</Meta>
              <p className="mt-1 text-sm text-fg-2">Contract address</p>
            </div>
            <AddressChip value={TOKEN_CA} href={`${NET.explorer}/token/${TOKEN_CA}`} full />
          </Panel>
        )}
      </section>

      {/* 09 Bridge */}
      <section className="mx-auto max-w-[2560px] px-4 py-24 sm:px-8 lg:py-28">
        <SectionHead
          index="008"
          kicker="Bridge"
          title={"Runes in.\nRunes out."}
          size="lg"
          notes={[
            ["In", "Deposit → 3 conf → mint"],
            ["Out", "Burn → custody sends"],
            ["Duplicates", "Each UTXO mints once"],
            ["Bad address", "Refunded on-chain"],
          ]}
        >
          Bring Runes in from any Bitcoin wallet, or burn the token and take the Runes home to Bitcoin. Every txid stays on screen.
        </SectionHead>
        <div className="mt-16">
          <BridgeSteps />
        </div>
        <Panel id="custody" className="mt-3 grid gap-6 p-6 md:grid-cols-[auto_1fr]">
          <Link2 className="size-[18px] text-fg-2" strokeWidth={1.5} />
          <div>
            <p className="text-[15px] text-fg">Custody and signing, in plain words</p>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-fg-2">
              Two keys, split by power. The operator key controls the custody addresses on Bitcoin and holds the attester role on Robinhood Chain: it signs etching reveals, releases and reserve attestations, and the contract stops it from minting past the reserve. The Blockrise Safe holds everything that changes the rules: contract upgrades, pause, fee parameters and the protocol fee stream. Every action either key takes is a public transaction listed on the reserves dashboard. Moving Bitcoin custody to a multi-signer set is on the roadmap.
            </p>
          </div>
        </Panel>
      </section>

      {/* 10 Horizon: the market layer rising */}
      <section className="relative h-[62svh] min-h-[420px] overflow-hidden" data-theme="dark">
        <ShaderCanvas frag={HORIZON} scale={0.6} className="bg-[radial-gradient(120%_70%_at_50%_118%,#0b0a09_0%,#0b0a09_62%,#b8dc3a_64%,rgba(164,201,36,0.25)_70%,#0b0a09_86%)]" />
        <TabEdge at="top" side="left" run="min(36vw, 520px)" h={56} />
        <TabEdge at="bottom" side="right" run="min(30vw, 420px)" h={56} />
        <p className="font-display absolute inset-x-0 top-[18%] bg-gradient-to-b from-fg via-fg/80 to-fg/0 bg-clip-text text-center text-[clamp(40px,9vw,170px)] leading-none text-transparent">Built to rise</p>
        <p className="label absolute bottom-6 left-4 text-fg/70 sm:left-8">[ {NET.chain.name} · market layer ]</p>
      </section>

      {/* 11 Doors */}
      <section className="relative">
        <div className="plasma-blob -top-[10%] right-[5%] h-[700px] w-[44%]" aria-hidden />
        <div className="relative mx-auto max-w-[2560px] px-4 py-24 sm:px-8 lg:py-32">
          <div className="flex items-end justify-between gap-6">
            <div>
              <IndexLine index="009" kicker="Start here" />
              <h2 className="font-display mt-6 text-[clamp(40px,7.2vw,124px)] leading-[0.92] text-fg">
                <Scramble text={"Pick your\ndoor"} />
              </h2>
            </div>
            <ArrowDown className="mb-3 size-12 shrink-0 text-fg sm:size-16" strokeWidth={1.25} />
          </div>
          <div className="mt-14">
            <Doors />
          </div>
        </div>
      </section>

      {/* 12 Release log on paper: Evmos's news, as the roadmap */}
      <section className="inverse relative mt-16 -mb-24 pb-8">
        <TabEdge at="bottom" side="right" fill="var(--bg)" className="bottom-full!" run="min(42vw, 620px)" h={56} />
        <div className="mx-auto max-w-[2560px] px-4 pt-16 sm:px-8 sm:pt-24">
          <h2 className="font-display flex flex-wrap justify-between gap-x-[0.3em] text-[clamp(52px,12.4vw,240px)] leading-[0.86] text-fg">
            <Scramble text="Release" />
            <Scramble text="log" />
          </h2>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <IndexLine index="010" kicker="Roadmap" />
            <p className="label text-fg-2">
              {live} features live on {NETWORK_KEY} · status from the same source the app reads
            </p>
          </div>
          <div className="mt-10">
            <RoadmapRail releases={releases} />
          </div>
        </div>
      </section>
    </>
  );
}

function ChainCol({ tone, name, live, rows, footer }: { tone: "btc" | "rh" | "ivory"; name: string; live: React.ReactNode; rows: [string, string][]; footer: React.ReactNode }) {
  return (
    <div>
      <p className={cx("text-[15px] font-semibold", tone === "btc" ? "text-btc-ink" : tone === "rh" ? "text-rh-ink" : "text-fg")}>[ {name} ]</p>
      <p className="num mt-2 font-mono text-xs text-fg-2">{live}</p>
      <dl className="mt-5 divide-y divide-line border-y border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-sm text-fg-3">{k}</dt>
            <dd className="text-right text-sm text-fg-2">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4">{footer}</div>
    </div>
  );
}

function ContractsTable({ rows, verified }: { rows: ContractRow[]; verified: number }) {
  return (
    <Panel className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <Meta>
          {NET.chain.name} · chain {NET.chain.id}
        </Meta>
        <Meta>{rows.length ? `${verified}/${rows.length} verified` : "reading the explorer"}</Meta>
      </div>
      <div className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.address} className="grid gap-3 px-5 py-4 transition-colors duration-150 hover:bg-fg/[0.03] lg:grid-cols-[220px_1fr_auto] lg:items-center lg:gap-6">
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
