"use client";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { leaf } from "../ui/mark";
import { cx } from "../ui/primitives";

/** The four petals of the mark are the four pieces of every Blockrise asset, in the order they come together. */
const PIECES = [
  {
    chain: "Bitcoin",
    title: "Etched on Bitcoin",
    body: "Name, supply, divisibility and symbol go into a Bitcoin transaction. The commit sits for six blocks, then the reveal etches the Rune. From there, Bitcoin finality guards the supply.",
    spec: [["Write", "Commit → reveal"], ["Lock-in", "6-block name commitment"], ["Payload", "Runestone in OP_RETURN"]],
    fill: ["#ff9a4a", "#f46806", "#c24c00"],
    from: { x: -90, y: -70, r: -28 },
    callout: "OP_RETURN · Runestone",
  },
  {
    chain: "Bitcoin",
    title: "Reserve in custody",
    body: "The full premine lands in a published custody address. Anyone can count it on a Bitcoin explorer. No IOU, no off-chain ledger, no trust me bro.",
    spec: [["Premine", "100% of supply"], ["Where", "Public custody UTXOs"], ["Gate", "Index-checked before mint"]],
    fill: ["#f4ead9", "#d5c6b3", "#b9a893"],
    from: { x: 90, y: -75, r: 24 },
    callout: "UTXO · custody",
  },
  {
    chain: "Robinhood Chain",
    title: "ERC-20 against the reserve",
    body: "BlockriseLaunchpad mints the token only after the Runes index shows the premine in custody, and rejects any mint that would push supply past the attested reserve.",
    spec: [["Units", "1 Rune unit = 10^(18−d)"], ["Cap", "Supply ≤ attested reserve"], ["Upgrades", "One beacon for every token"]],
    fill: ["#dcceb9", "#b7a797", "#978672"],
    from: { x: -95, y: 75, r: 22 },
    callout: "ERC-20 · beacon proxy",
  },
  {
    chain: "Robinhood Chain",
    title: "A live WETH market",
    body: "80% of supply trades on a WETH bonding curve. When the curve fills, the other 20% and every wei it raised seed a Uniswap V2 pool at the closing price, LP burned.",
    spec: [["Fee", "1% per trade"], ["Guard", "Slippage + quote expiry"], ["Exit", "LP tokens burned at graduation"]],
    fill: ["#c4e64a", "#a4c924", "#7f9d12"],
    from: { x: 95, y: 80, r: -26 },
    callout: "WETH curve → Uniswap V2",
  },
] as const;

const S = 46;
const G = 4;
const BOXES = [
  { x: 0, y: 0, flip: false },
  { x: S + G, y: 0, flip: true },
  { x: 0, y: S + G, flip: true },
  { x: S + G, y: S + G, flip: false },
];

/** Evmos feature frame: a sticky media panel on the left, the numbered pieces on the right of a hairline. */
export function FourPieces({ feeLabel }: { feeLabel: string }) {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    items.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);
  return (
    <div className="frame grid rounded-xl lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="relative border-b border-line p-3 lg:border-r lg:border-b-0">
        <div className="sticky top-24 overflow-hidden rounded-lg bg-bg-deep" data-theme="dark">
          <div className="plasma-blob -top-1/4 -left-1/4 size-[90%]" aria-hidden />
          <div className="plasma-blob ember -right-1/4 -bottom-1/3 size-[80%]" aria-hidden />
          <div className="relative aspect-square max-h-[calc(100svh-8rem)] w-full sm:aspect-[5/4] lg:aspect-square">
            <Assembly active={active} />
          </div>
          <p className="label absolute top-4 left-4 text-fg-3">Asset · {String(active + 1).padStart(3, "0")}</p>
          <p className="label absolute right-4 bottom-4 text-fg-3">Four pieces · one asset</p>
        </div>
      </div>
      <ol className="relative">
        {PIECES.map((p, i) => (
          <li
            key={p.title}
            ref={(el) => {
              items.current[i] = el;
            }}
            data-i={i}
            className="flex flex-col justify-center border-b border-line px-6 py-14 last:border-0 sm:px-10 lg:min-h-[64vh] lg:px-14"
          >
            <Piece i={i} lit={i === active} fee={feeLabel} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function Piece({ i, lit, fee }: { i: number; lit: boolean; fee: string }) {
  const p = PIECES[i]!;
  const btc = p.chain === "Bitcoin";
  return (
    <div className={cx("grid grid-cols-[1fr_auto] gap-6 transition-opacity duration-500", lit ? "opacity-100" : "lg:opacity-45")}>
      <div>
        <p className={cx("text-[15px] font-medium", btc ? "text-btc-ink" : "text-rh-ink")}>{p.chain}</p>
        <h3 className="mt-2 text-[clamp(28px,2.8vw,44px)] leading-[1.05] font-medium tracking-[-0.025em] text-fg">{p.title}</h3>
        <p className="mt-4 max-w-xl text-[15px] leading-7 text-fg-2">{p.body}</p>
        <dl className="mt-6 grid max-w-xl gap-2 border-t border-line pt-4 font-mono text-xs">
          {p.spec.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-fg-3">{k}</dt>
              <dd className="text-right text-fg-2">{k === "Fee" ? `${fee} per trade` : v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <span className="label flex items-center gap-2 self-center text-fg-3">
        {String(i + 1).padStart(3, "0")}
        <span className={cx("h-px transition-[width,background-color] duration-500", lit ? "w-10 bg-btc" : "w-6 bg-line-2")} />
      </span>
    </div>
  );
}

function Assembly({ active }: { active: number }) {
  return (
    <div className="absolute inset-[8%]">
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full text-fg/20" aria-hidden>
        <circle cx="200" cy="200" r="190" fill="none" stroke="currentColor" strokeDasharray="2 6" />
        <circle cx="200" cy="200" r="150" fill="none" stroke="currentColor" />
        <ellipse cx="200" cy="200" rx="196" ry="70" fill="none" stroke="currentColor" strokeDasharray="1 5" transform="rotate(-18 200 200)" />
        <path d="M200 0v26M200 374v26M0 200h26M374 200h26" stroke="currentColor" />
        {Array.from({ length: 72 }, (_, i) => {
          const a = (i / 72) * Math.PI * 2;
          const r1 = i % 6 === 0 ? 178 : 184;
          const r2 = (v: number) => Math.round(v * 100) / 100; // identical server and client output
          return <line key={i} x1={r2(200 + Math.cos(a) * r1)} y1={r2(200 + Math.sin(a) * r1)} x2={r2(200 + Math.cos(a) * 190)} y2={r2(200 + Math.sin(a) * 190)} stroke="currentColor" />;
        })}
      </svg>
      <svg viewBox="-60 -60 216 216" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label="Blockrise mark assembling from four pieces">
        <defs>
          {PIECES.map((p, i) => (
            <linearGradient key={i} id={`petal-${i}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={p.fill[0]} />
              <stop offset="0.55" stopColor={p.fill[1]} />
              <stop offset="1" stopColor={p.fill[2]} />
            </linearGradient>
          ))}
          <filter id="petal-shadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#000" floodOpacity="0.4" />
          </filter>
        </defs>
        {PIECES.map((p, i) => (
          <Petal key={p.title} i={i} placed={i <= active} />
        ))}
      </svg>
      {PIECES.map((p, i) => (
        <span
          key={p.callout}
          className={cx(
            "label absolute text-[11px] whitespace-nowrap transition-[opacity,transform,color] duration-500 ease-out-soft",
            i <= active ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
            i === 0 && "top-[10%] left-0",
            i === 1 && "top-[10%] right-0",
            i === 2 && "bottom-[10%] left-0",
            i === 3 && "right-0 bottom-[10%]",
            i === active ? "text-fg" : "text-fg-3",
          )}
        >
          [ {p.callout} ]
        </span>
      ))}
    </div>
  );
}

function Petal({ i, placed }: { i: number; placed: boolean }) {
  const reduce = useReducedMotion();
  const b = BOXES[i]!;
  const from = PIECES[i]!.from;
  return (
    <motion.path
      d={leaf(b.x, b.y, S, 22, 3, b.flip)}
      fill={`url(#petal-${i})`}
      filter="url(#petal-shadow)"
      initial={false}
      animate={placed ? { x: 0, y: 0, rotate: 0, opacity: 1, scale: 1 } : { x: from.x, y: from.y, rotate: from.r, opacity: 0.22, scale: 0.92 }}
      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 16, mass: 0.9 }}
      style={{ transformBox: "fill-box", transformOrigin: "center" }}
    />
  );
}
