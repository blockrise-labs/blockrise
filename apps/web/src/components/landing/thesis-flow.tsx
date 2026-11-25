"use client";
import { motion } from "framer-motion";
import { Bitcoin, Coins, ShieldCheck, TrendingUp } from "lucide-react";
import { useState } from "react";
import { cx } from "../ui/primitives";

const NODES = [
  {
    icon: Bitcoin,
    chain: "Bitcoin",
    title: "Etched on Bitcoin",
    body: "Name, supply, divisibility and symbol are written into a Bitcoin transaction. The commit waits six blocks, then the reveal etches the Rune. Bitcoin's finality protects the supply from there.",
    spec: ["Commit → reveal", "6-block name commitment", "Runestone in OP_RETURN"],
  },
  {
    icon: ShieldCheck,
    chain: "Bitcoin",
    title: "Reserve in custody",
    body: "The full premine is etched straight into a published custody address. Anyone can count it on a Bitcoin explorer. No IOU, no off-chain ledger.",
    spec: ["Premine = supply", "Public custody UTXOs", "Index-checked before mint"],
  },
  {
    icon: Coins,
    chain: "Robinhood Chain",
    title: "ERC-20 against the reserve",
    body: "BlockriseLaunchpad mints the token only after the Runes index shows the premine in custody, and rejects any mint that would push supply past the attested reserve.",
    spec: ["1 Rune unit = 10^(18−d) token units", "Reserve-capped minting", "Beacon-upgradeable token"],
  },
  {
    icon: TrendingUp,
    chain: "Robinhood Chain",
    title: "A live WETH market",
    body: "80% of supply sells on a WETH bonding curve. When the curve completes, the remaining 20% and the WETH it raised seed a Uniswap V2 pool at the curve's closing price.",
    spec: ["1% curve fee", "Slippage + quote expiry", "LP tokens burned at graduation"],
  },
];

export function ThesisFlow() {
  const [active, setActive] = useState(0);
  const n = NODES[active]!;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="tablist" aria-label="How a Rune becomes a market">
        {NODES.map((node, i) => {
          const Icon = node.icon;
          const on = i === active;
          const btc = node.chain === "Bitcoin";
          return (
            <button
              key={node.title}
              role="tab"
              aria-selected={on}
              onClick={() => setActive(i)}
              onMouseEnter={() => setActive(i)}
              className={cx(
                "group relative flex min-h-40 flex-col justify-between rounded-xl border p-4 text-left transition-[background-color,border-color] duration-150",
                on ? "border-line-2 bg-raised" : "border-line bg-surface hover:bg-raised/60",
              )}
            >
              <div className="flex items-center justify-between">
                <Icon className={cx("size-[18px]", btc ? "text-btc-ink" : "text-rh-ink")} strokeWidth={1.5} />
                <span className="font-mono text-xs text-fg-3">0{i + 1}</span>
              </div>
              <p className="font-mono text-[11px] leading-4 text-fg-3">{node.spec[0]}</p>
              <div>
                <p className="font-mono text-xs text-fg-3">{node.chain}</p>
                <p className="mt-1 text-[15px] leading-5 text-fg">{node.title}</p>
              </div>
              {on && <motion.span layoutId="thesis-bar" className={cx("absolute inset-x-4 -bottom-px h-px", btc ? "bg-btc" : "bg-rh")} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} />}
            </button>
          );
        })}
      </div>
      <motion.div key={active} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="ticks rounded-xl border border-line bg-surface p-6">
        <p className="font-mono text-xs text-fg-3">
          Step 0{active + 1} · {n.chain}
        </p>
        <h3 className="mt-3 text-xl font-medium text-fg">{n.title}</h3>
        <p className="mt-3 text-[15px] leading-6 text-fg-2">{n.body}</p>
        <ul className="mt-5 grid gap-2 border-t border-line pt-4">
          {n.spec.map((s) => (
            <li key={s} className="flex items-center gap-2 font-mono text-xs text-fg-2">
              <span className={cx("size-1 rounded-full", n.chain === "Bitcoin" ? "bg-btc" : "bg-rh")} />
              {s}
            </li>
          ))}
        </ul>
      </motion.div>
    </div>
  );
}
