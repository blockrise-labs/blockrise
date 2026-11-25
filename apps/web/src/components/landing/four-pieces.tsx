"use client";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useRef, useState } from "react";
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
    body: "The full premine is etched straight into a published custody address. Anyone can count it on a Bitcoin explorer. No IOU, no off-chain ledger.",
    spec: [["Premine", "100% of supply"], ["Where", "Public custody UTXOs"], ["Gate", "Index-checked before mint"]],
    fill: ["#efe4d6", "#d5c6b3", "#b9a893"],
    from: { x: 90, y: -75, r: 24 },
    callout: "UTXO · custody",
  },
  {
    chain: "Robinhood Chain",
    title: "ERC-20 against the reserve",
    body: "BlockriseLaunchpad mints the token only after the Runes index shows the premine in custody, and rejects any mint that would push supply past the attested reserve.",
    spec: [["Units", "1 Rune unit = 10^(18−d)"], ["Cap", "Supply ≤ attested reserve"], ["Upgrades", "One beacon for every token"]],
    fill: ["#d9cbb9", "#b7a797", "#978672"],
    from: { x: -95, y: 75, r: 22 },
    callout: "ERC-20 · beacon proxy",
  },
  {
    chain: "Robinhood Chain",
    title: "A live WETH market",
    body: "80% of supply trades on a WETH bonding curve. When the curve fills, the other 20% and every bit of WETH it raised seed a Uniswap V2 pool at the closing price.",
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

export function FourPieces() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [active, setActive] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => setActive(Math.min(3, Math.max(0, Math.floor(v * 4.6)))));
  const done = useTransform(scrollYProgress, [0.78, 0.9], [0, 1]);

  return (
    <>
      {/* Desktop: pinned assembly driven by scroll */}
      <div ref={ref} className="relative hidden h-[320vh] lg:block">
        <div className="sticky top-16 grid h-[calc(100svh-4rem)] grid-cols-[1fr_1.1fr] items-center gap-12 overflow-hidden">
          <div>
            <ol className="flex gap-2" aria-label="Pieces">
              {PIECES.map((p, i) => (
                <li key={p.title}>
                  <button
                    type="button"
                    onClick={() => {
                      const el = ref.current;
                      if (!el) return;
                      const start = el.getBoundingClientRect().top + window.scrollY;
                      window.scrollTo({ top: start + ((i + 0.5) / 4.6) * (el.offsetHeight - window.innerHeight), behavior: "smooth" });
                    }}
                    className={cx("h-8 rounded-lg border px-3 font-mono text-xs transition-colors duration-150", i === active ? "border-line-2 bg-raised text-fg" : "border-line text-fg-3 hover:text-fg-2")}
                  >
                    0{i + 1}
                  </button>
                </li>
              ))}
            </ol>
            <AnimatePresence mode="wait">
              <motion.div key={active} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="mt-10 max-w-xl">
                <Piece i={active} />
              </motion.div>
            </AnimatePresence>
          </div>
          <Assembly progress={scrollYProgress} done={done} active={active} />
        </div>
      </div>

      {/* Mobile and tablet: the same four pieces, stacked */}
      <ol className="grid gap-4 md:grid-cols-2 lg:hidden">
        {PIECES.map((p, i) => (
          <li key={p.title} className="spot rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-start justify-between">
              <MiniMark highlight={i} />
              <span className="font-mono text-xs text-fg-3">0{i + 1}</span>
            </div>
            <div className="mt-5">
              <Piece i={i} compact />
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function Piece({ i, compact }: { i: number; compact?: boolean }) {
  const p = PIECES[i]!;
  const btc = p.chain === "Bitcoin";
  return (
    <>
      <p className={cx("font-mono text-xs", btc ? "text-btc-ink" : "text-rh-ink")}>
        Piece 0{i + 1} · {p.chain}
      </p>
      <h3 className={cx("font-display mt-3 font-medium tracking-[-0.02em] text-fg", compact ? "text-2xl" : "text-[40px] leading-[1.05]")}>{p.title}</h3>
      <p className={cx("mt-4 text-fg-2", compact ? "text-sm leading-6" : "text-[17px] leading-7")}>{p.body}</p>
      <dl className="mt-6 grid gap-2 border-t border-line pt-4 font-mono text-xs">
        {p.spec.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-fg-3">{k}</dt>
            <dd className="text-right text-fg-2">{v}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Assembly({ progress, done, active }: { progress: MotionValue<number>; done: MotionValue<number>; active: number }) {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(68vh,640px)]">
      {/* Instrument rings and crosshair behind the mark */}
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full text-line-2" aria-hidden>
        <circle cx="200" cy="200" r="190" fill="none" stroke="currentColor" strokeDasharray="2 6" />
        <circle cx="200" cy="200" r="150" fill="none" stroke="currentColor" />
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
            <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#000" floodOpacity="0.35" />
          </filter>
        </defs>
        {PIECES.map((p, i) => (
          <Petal key={p.title} i={i} progress={progress} lit={i <= active} />
        ))}
      </svg>
      {/* Callouts lock in next to each piece */}
      {PIECES.map((p, i) => (
        <span
          key={p.callout}
          className={cx(
            "absolute font-mono text-[11px] whitespace-nowrap transition-[opacity,transform] duration-300 ease-out-soft",
            i <= active ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
            i === 0 && "top-[14%] left-0",
            i === 1 && "top-[14%] right-0",
            i === 2 && "bottom-[14%] left-0",
            i === 3 && "right-0 bottom-[14%]",
            i === active ? "text-fg" : "text-fg-3",
          )}
        >
          [ {p.callout} ]
        </span>
      ))}
      <motion.p style={{ opacity: done }} className="font-display absolute inset-x-0 -bottom-2 text-center text-xl text-fg">
        Four pieces. One asset.
      </motion.p>
    </div>
  );
}

function Petal({ i, progress, lit }: { i: number; progress: MotionValue<number>; lit: boolean }) {
  const b = BOXES[i]!;
  const from = PIECES[i]!.from;
  const start = i * 0.19;
  const k = useTransform(progress, [start, start + 0.17], [0, 1], { clamp: true });
  const x = useTransform(k, (v) => from.x * (1 - easeOut(v)));
  const y = useTransform(k, (v) => from.y * (1 - easeOut(v)));
  const rotate = useTransform(k, (v) => from.r * (1 - easeOut(v)));
  const opacity = useTransform(k, [0, 1], [0.18, 1]);
  return (
    <motion.path
      d={leaf(b.x, b.y, S, 22, 3, b.flip)}
      fill={`url(#petal-${i})`}
      filter="url(#petal-shadow)"
      style={{ x, y, rotate, opacity, transformBox: "fill-box", transformOrigin: "center" }}
      className={cx("transition-[filter] duration-300", !lit && "saturate-50")}
    />
  );
}

const easeOut = (v: number) => 1 - Math.pow(1 - v, 3);

function MiniMark({ highlight }: { highlight: number }) {
  return (
    <svg width="40" height="40" viewBox="0 0 96 96" aria-hidden>
      {BOXES.map((b, i) => (
        <path key={i} d={leaf(b.x, b.y, S, 22, 3, b.flip)} fill={i === highlight ? PIECES[i]!.fill[1] : "currentColor"} className={i === highlight ? "" : "text-raised-2"} />
      ))}
    </svg>
  );
}
