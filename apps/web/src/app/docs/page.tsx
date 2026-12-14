import type { Metadata } from "next";
import { PageHead, Shell } from "@/components/page-head";
import { AddressChip } from "@/components/ui/address";
import { HudNotes, Meta, Panel } from "@/components/ui/primitives";
import { contractRows } from "@/lib/chain-status";
import { fmtEth } from "@/lib/format";
import { DEPLOYMENT, NET } from "@/lib/network";

export const metadata: Metadata = { title: "How it works" };
export const revalidate = 600;

const TOC = [
  ["overview", "Overview"],
  ["etching", "Etching a Rune"],
  ["reserve", "Reserve and minting"],
  ["identity", "Identity on Bitcoin"],
  ["parameters", "Curve parameters"],
  ["curve-math", "Curve math"],
  ["trading", "Trading"],
  ["creator", "Creator fees and first buy"],
  ["graduation", "Graduation"],
  ["bridge", "Bridge"],
  ["custody", "Custody model"],
  ["threats", "Threat model"],
  ["trust", "Bridge trust"],
  ["api", "Public API"],
  ["contracts", "Contracts"],
] as const;

export default async function DocsPage() {
  const contracts = await contractRows().catch(() => []);
  const target = DEPLOYMENT ? fmtEth(DEPLOYMENT.graduationTarget) : "per network";
  return (
    <Shell>
      <PageHead crumb="Docs" title="How Blockrise works">
        A Rune is born on Bitcoin. An ERC-20 twin of it trades on {NET.chain.name}. This page covers each step, its parameters and the contracts behind it.
      </PageHead>
      <div className="mt-10 grid gap-10 lg:grid-cols-[220px_1fr] xl:grid-cols-[220px_minmax(0,1fr)_340px]">
        <nav className="hidden lg:block" aria-label="On this page">
          <ul className="sticky top-24 space-y-1">
            {TOC.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="group flex items-center gap-3 rounded-md px-3 py-1.5 text-sm text-fg-3 transition-colors hover:bg-fg/[0.05] hover:text-fg">
                  <span className="label text-[11px] text-fg-3 group-hover:text-btc-ink">{String(TOC.findIndex(([x]) => x === id) + 1).padStart(2, "0")}</span>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <article className="max-w-3xl space-y-14 text-[15px] leading-7 text-fg-2 [&_h2]:scroll-mt-24 [&_h2]:text-[22px] [&_h2]:font-medium [&_h2]:tracking-[-0.01em] [&_h2]:text-fg [&_code]:rounded [&_code]:bg-raised [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_code]:text-fg">
          <section>
            <h2 id="overview">Overview</h2>
            <p className="mt-3">Blockrise has two halves. On Bitcoin, Runes are etched with their full supply premined into a custody address. On {NET.chain.name}, BlockriseLaunchpad mints an ERC-20 for each Rune, capped by the reserve the custody actually holds, and BlockriseCurve runs a WETH bonding-curve market for it until it graduates to Uniswap V2.</p>
          </section>
          <section>
            <h2 id="etching">Etching a Rune</h2>
            <p className="mt-3">The Runes protocol makes you commit to a name before revealing it, so nobody can front-run the name from the mempool. Blockrise derives a one-time Taproot commit address whose script contains the name commitment.</p>
            <Steps items={["You pay the commit address. The worker sees the payment and records the commit txid.", "Six confirmations on the commit, as the protocol requires. A reorg that drops the commit rolls the launch back to waiting.", "The worker signs the reveal through the script path. Its runestone etches the Rune with premine equal to supply, sent to custody.", "If the commit window expires, or someone etches the same name first, the commit is refunded to your refund address."]} />
            <p className="mt-4">No BTC in your wallet? Pick ETH at checkout. The quote is the commit plus its funding fee, priced at the live BTC/ETH rate with a 3% spread, and holds for 10 minutes. One <code>payLaunch</code> transaction parks the ETH in BlockriseLaunchpad; the worker sends the exact commit from the Blockrise Bitcoin float, and the etching runs the same six-block path. Once the Rune is live the payment settles to the protocol Safe. If it does not go live, the ETH goes back to the payer, less the Bitcoin fees already spent (capped at a fifth), and after 48 hours unsettled the payer can call <code>reclaimLaunchPayment</code> directly.</p>
            <p className="mt-4">Name rules follow the live unlock schedule: the minimum length shrinks every 17,500 blocks. The launch form checks the name against the current Bitcoin height and the Runes index before you pay.</p>
          </section>
          <section>
            <h2 id="reserve">Reserve and minting</h2>
            <p className="mt-3">After the reveal has three confirmations, the worker reads the Runes index and checks the etching txid, the premine, the divisibility and the custody balance. Only then does it call <code>activateRune</code>, which deploys the token behind a beacon proxy at its CREATE2 address, records the reserve and mints the full supply into the curve.</p>
            <p className="mt-3">One Rune base unit equals <code>10^(18 − divisibility)</code> token units, so every token has 18 decimals. <code>bridgeMint</code> reverts if supply would exceed the attested reserve, and each Bitcoin output can be credited exactly once.</p>
          </section>
          <section>
            <h2 id="identity">Identity on Bitcoin</h2>
            <p className="mt-3">Each token address is fixed before the etching: BlockriseLaunchpad deploys it with CREATE2, salted by the spaced Rune name, and <code>predictToken(name)</code> returns it in advance. The reveal that etches the Rune also carries an ord inscription, <code>application/json</code>, with the name, ticker, story, website and that address. The Rune and its ERC-20 point at each other from both chains.</p>
            <p className="mt-3">The inscription sits in the same tapscript as the Runes commitment (ord tag 13), so the commit address already binds the name and the record. It lands with the premine in custody and stays there: releases pay change back to custody first, keeping that sat home.</p>
          </section>
          <section>
            <h2 id="parameters">Curve parameters</h2>
            <dl className="mt-4 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2">
              {[
                ["On the curve", "80% of supply"],
                ["Reserved for the DEX pool", "20% of supply"],
                ["Graduation target", `${target} WETH raised`],
                ["Fee", `${(DEPLOYMENT?.feeBps ?? 100) / 100}% on the WETH side, capped at 2% in the contract`],
                ["Price range", "Final curve price is 16× the opening price"],
                ["Pricing", "Constant product on virtual reserves"],
                ["Creator share", `${(DEPLOYMENT?.creatorShareBps ?? 2500) / 100}% of every fee, claimable in WETH`],
                ["Creator first buy", "Up to 10% of the target, filled inside activation"],
              ].map(([k, v]) => (
                <div key={k} className="bg-surface px-4 py-3">
                  <Meta>{k}</Meta>
                  <p className="mt-1 text-sm text-fg">{v}</p>
                </div>
              ))}
            </dl>
            <p className="mt-4">Virtual reserves are set so that the last token sold on the curve costs exactly what the first token costs in the Uniswap V2 pool. Graduating never creates a price gap.</p>
          </section>
          <section>
            <h2 id="curve-math">Curve math</h2>
            <p className="mt-3">With <code>C</code> tokens on the curve, <code>L</code> reserved for the pool and target <code>T</code>, the contract sets virtual reserves <code>vW = T·L / (C − L)</code> and <code>vT = C·L / (C − L)</code>. Trades move along <code>(vW + realWeth) · (vT + tokensLeft) = k</code>.</p>
            <HudNotes
              className="mt-4 grid rounded-xl border border-line p-4"
              notes={[
                ["open", "p₀ = T·L / C²"],
                ["close", "p₁ = T / L  (= pool opening price)"],
                ["range", "p₁ / p₀ = (C / L)² = 16"],
                ["buy", "out = y · net / (x + net), net = in − fee"],
                ["sell", "gross = x · in / (y + in), capped at realWeth"],
              ]}
            />
            <p className="mt-4">Sells are paid only from WETH actually deposited, never from the virtual side, so the curve is solvent at every step.</p>
          </section>
          <section>
            <h2 id="trading">Trading</h2>
            <p className="mt-3">Buy with ETH or WETH, sell to WETH or ETH. Every trade carries a minimum output and a deadline. The trade panel shows the quote from the contract, the price impact, the fee and a 30-second quote window. An expired quote has to be refreshed before signing. A buy that would overshoot the curve fills it exactly and refunds the rest.</p>
            <p className="mt-3">Until graduation, the token cannot be sent to its future pool address, so nobody can pre-seed the pool at a different price.</p>
          </section>
          <section>
            <h2 id="creator">Creator fees and first buy</h2>
            <p className="mt-3">Every buy and sell pays a {(DEPLOYMENT?.feeBps ?? 100) / 100}% fee. {(DEPLOYMENT?.creatorShareBps ?? 2500) / 100}% of it accrues to the creator recorded at activation; the rest goes to the Blockrise Safe in the same transaction. Creators pull their share any time with <code>claimCreatorFees</code>, from the Account page.</p>
            <p className="mt-3">Creators can lock ETH for a first buy with <code>fundDevBuy(name)</code> while the Rune is still etching. <code>activateRune</code> opens the market and fills that buy in the same transaction, before any public trade can land. The cap is 10% of the graduation target; anything above stays withdrawable with <code>withdrawDevBuy</code>.</p>
          </section>
          <section>
            <h2 id="graduation">Graduation</h2>
            <p className="mt-3">When raised WETH reaches the target, the market moves to graduating and trading on the curve stops. Anyone can call <code>graduate</code>. It creates or reuses the Uniswap V2 pair, deposits the 20% reserve and the raised WETH at the closing price, and sends the LP tokens to the burn address. The pool is the market from then on.</p>
          </section>
          <section>
            <h2 id="bridge">Bridge</h2>
            <p className="mt-3"><span className="text-fg">In:</span> request a deposit address. It is derived from the custody key with a public tweak, so it is provably custody-owned. Every output carrying the Rune is credited separately after three confirmations and minted with its Bitcoin txid and vout recorded on-chain.</p>
            <p className="mt-3"><span className="text-fg">Out:</span> <code>requestRelease</code> burns your tokens and logs the Bitcoin address. Custody sends the Runes with a runestone edict to that address, then <code>confirmRelease</code> records the Bitcoin txid. An invalid address is refunded with <code>refundRelease</code>, which mints the tokens back.</p>
          </section>
          <section>
            <h2 id="custody">Custody model</h2>
            <p className="mt-3">Two keys with separate powers. The operator key controls Bitcoin custody and holds the attester role: it signs reveals, releases and attestations. The Blockrise Safe owns both UUPS proxies and the Rune beacon, holds the admin role, can pause, sets fees and receives the protocol share. The contract bounds the operator: no mint above the reserve, no double credit of an output, every release on the public ledger. Proof of Reserves recounts custody against supply every five minutes.</p>
          </section>
          <section>
            <h2 id="threats">Threat model</h2>
            <div className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line">
              {[
                ["Bitcoin reorg", "Commit waits 6 blocks, reveal and deposits 3. A dropped commit or reveal rolls the launch back a step and re-broadcasts."],
                ["Double mint", "bridgeMint records keccak(txid, vout) and reverts on reuse; supply can never pass the attested reserve."],
                ["Sandwich", "Every trade carries minOut and a deadline; quotes expire after 30 s; the creator's first buy is atomic with activation."],
                ["Pool pre-seeding", "The token refuses transfers to its future pool until graduation, so the opening price is the curve's closing price."],
                ["Phantom reserve", "Sells settle from real WETH only; quoteSell caps output at realWeth."],
                ["Key compromise", "Upgrades, pause and parameters sit with the Safe, not the hot operator key. The operator cannot mint beyond the reserve."],
                ["Fee abuse", "feeBps is capped at 2% in code; creator share is a pull balance, so no payout can block a trade."],
              ].map(([k, v]) => (
                <div key={k} className="grid gap-1 bg-surface px-4 py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
                  <p className="font-mono text-xs text-btc-ink">{k}</p>
                  <p className="text-sm text-fg-2">{v}</p>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2 id="trust">Bridge trust</h2>
            <p className="mt-3">What you verify yourself: the custody address and every deposit address (derived publicly from the custody key), the Runes balance held there through any indexer, each mint&apos;s Bitcoin txid and vout on {NET.chain.name}, each release&apos;s Bitcoin txid, and the protocol history of upgrades and role changes on the Proof of Reserves page.</p>
            <p className="mt-3">What the operator key does for you: it watches Bitcoin, signs the transfer out of custody and attests reserves. Those actions are bounded by the contract and logged on both chains, so any gap between custody and supply shows up on the reserves page within one check.</p>
          </section>
          <section>
            <h2 id="api">Public API</h2>
            <p className="mt-3">Read-only JSON, open CORS, 120 requests per minute per IP. Amounts are integer strings in base units (wei for WETH, 18-decimal token units).</p>
            <div className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line font-mono text-xs">
              {[
                ["/api/v1/markets", "Every market with curve state, volume and status"],
                ["/api/v1/markets/{token}", "One market plus its latest 50 trades"],
                ["/api/v1/trades?token=&limit=", "Trades for a token, newest first, up to 500"],
                ["/api/v1/launches", "Latest 50 launches with their last event"],
                ["/api/v1/activity?limit=", "Live feed: trades, new markets, graduations"],
                ["/api/v1/accounts/{address}", "Launches, trades, deposits and releases for an address"],
                ["/api/v1/fees", "Fee totals and per-market fee streams"],
                ["/api/v1/stats", "Protocol totals and worker heartbeat"],
              ].map(([k, v]) => (
                <div key={k} className="grid gap-1 bg-surface px-4 py-3 sm:grid-cols-[260px_1fr] sm:gap-4">
                  <code className="text-btc-ink">GET {k}</code>
                  <span className="text-fg-2">{v}</span>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2 id="contracts">Contracts</h2>
            <p className="mt-3">BlockriseLaunchpad and BlockriseCurve are UUPS proxies, and every Rune token is a beacon proxy, so all addresses stay fixed through upgrades.</p>
            <Panel className="mt-4 divide-y divide-line">
              {contracts.map((c) => (
                <div key={c.address} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-mono text-sm text-fg">{c.name}</p>
                    <Meta>{c.kind}{c.verified ? " · verified" : ""}</Meta>
                  </div>
                  <AddressChip value={c.address} href={`${NET.explorer}/address/${c.address}`} />
                </div>
              ))}
            </Panel>
          </section>
        </article>
        <aside className="hidden xl:block" aria-label="Spec sheet">
          <div className="sticky top-24 space-y-3">
            <div className="frame rounded-xl p-5">
              <p className="label text-fg-3">Spec sheet</p>
              <HudNotes
                className="mt-4 grid"
                notes={[
                  ["Market chain", `${NET.chain.id}`],
                  ["Bitcoin", NET.btcNetwork],
                  ["Commit", "6 conf"],
                  ["Bridge in", "3 conf"],
                  ["Curve", "80% · 1× → 16×"],
                  ["Pool", "20% + WETH"],
                  ["Graduation", `${target} WETH`],
                  ["Fee", `${(DEPLOYMENT?.feeBps ?? 100) / 100}% · cap 2%`],
                  ["Upgrades", "UUPS + beacon"],
                ]}
              />
            </div>
            {contracts.length > 0 && (
              <div className="frame rounded-xl p-5">
                <p className="label text-fg-3">Contracts · {NET.chain.name.replace(/ Testnet$/, "")}</p>
                <ul className="mt-4 space-y-3">
                  {contracts.map((c) => (
                    <li key={c.address} className="flex items-center justify-between gap-3">
                      <span className="truncate font-mono text-xs text-fg-2">{c.name}</span>
                      <a href={`${NET.explorer}/address/${c.address}`} target="_blank" rel="noreferrer" className="font-mono text-xs text-fg-3 underline decoration-line-2 underline-offset-4 hover:text-fg">
                        {c.address.slice(0, 6)}…{c.address.slice(-4)}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      </div>
    </Shell>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="mt-4 space-y-3">
      {items.map((s, i) => (
        <li key={s} className="flex gap-3">
          <span className="label mt-1.5 w-7 shrink-0 text-btc-ink">{String(i + 1).padStart(3, "0")}</span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}
