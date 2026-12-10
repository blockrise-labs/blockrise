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
  ["parameters", "Curve parameters"],
  ["trading", "Trading"],
  ["graduation", "Graduation"],
  ["bridge", "Bridge"],
  ["custody", "Custody model"],
  ["contracts", "Contracts"],
] as const;

export default async function DocsPage() {
  const contracts = await contractRows().catch(() => []);
  const target = DEPLOYMENT ? fmtEth(DEPLOYMENT.graduationTarget) : "per network";
  return (
    <Shell>
      <PageHead crumb="Docs" title="How Blockrise works">
        A Rune is born on Bitcoin. A reserve-backed ERC-20 of it trades on {NET.chain.name}. This page covers each step, its parameters and the contracts behind it.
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
            <p className="mt-4">Name rules follow the live unlock schedule: the minimum length shrinks every 17,500 blocks. The launch form checks the name against the current Bitcoin height and the Runes index before you pay.</p>
          </section>
          <section>
            <h2 id="reserve">Reserve and minting</h2>
            <p className="mt-3">After the reveal has three confirmations, the worker reads the Runes index and checks the etching txid, the premine, the divisibility and the custody balance. Only then does it call <code>activateRune</code>, which deploys the token behind a beacon proxy, records the reserve and mints the full supply into the curve.</p>
            <p className="mt-3">One Rune base unit equals <code>10^(18 − divisibility)</code> token units, so every token has 18 decimals. <code>bridgeMint</code> reverts if supply would exceed the attested reserve, and each Bitcoin output can be credited exactly once.</p>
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
            <h2 id="trading">Trading</h2>
            <p className="mt-3">Buy with ETH or WETH, sell to WETH or ETH. Every trade carries a minimum output and a deadline. The trade panel shows the quote from the contract, the price impact, the fee and a 30-second quote window. An expired quote has to be refreshed before signing. A buy that would overshoot the curve fills it exactly and refunds the rest.</p>
            <p className="mt-3">Until graduation, the token cannot be sent to its future pool address, so nobody can pre-seed the pool at a different price.</p>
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
            <p className="mt-3">A single Blockrise key controls Bitcoin custody and holds the attester role. It signs reveals, releases and attestations. The contract keeps it honest where it can: no mint above the reserve, no double credit of an output, and every release on the public ledger. The Proof of Reserves page recounts custody against supply every five minutes. Multi-signer custody is the next step on the roadmap.</p>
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
