"use client";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatUnits } from "viem";
import { genesisState, quoteBuy, type CurveState } from "@blockrise/shared";
import { Progress, cx } from "../ui/primitives";
import { marketState } from "@/lib/market-state";

const WAD = 10n ** 18n;
const SUPPLY = 1_000_000_000n * WAD; // shape is supply-independent; any supply gives the same percentages
type Row = Parameters<typeof marketState>[0];
export type LiveCurve = { ticker: string; href: string; row: Row };

const sig = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3 });
const weth = (wei: bigint) => sig.format(Number(formatUnits(wei, 18)));
/** Price multiple over the open at fraction f of the curve sold: every Blockrise curve runs 1× → 16×. */
const mult = (f: number) => (4 / (4 - 3 * f)) ** 2;
/** WETH raised at fraction f, as a share of the graduation target. */
const raisedShare = (f: number) => f / (4 - 3 * f);

const PAD = { l: 44, r: 20, t: 18, b: 30 };
/** Chart scales for a W×H drawing; the chart is drawn at its real pixel width so labels stay legible on phones. */
const geom = (W: number, H: number) => {
  const px = (f: number) => PAD.l + f * (W - PAD.l - PAD.r);
  const py = (m: number) => PAD.t + (1 - (m - 1) / 15) * (H - PAD.t - PAD.b);
  const path = (a: number, b: number) =>
    Array.from({ length: 49 }, (_, i) => {
      const f = a + ((b - a) * i) / 48;
      return `${i ? "L" : "M"}${px(f).toFixed(1)} ${py(mult(f)).toFixed(1)}`;
    }).join("");
  return { px, py, path };
};

export function CurvePlayground({ target, feeBps, live }: { target: string; feeBps: number; live?: LiveCurve }) {
  const [mode, setMode] = useState<"fresh" | "live">(live ? "live" : "fresh");
  const s: CurveState = useMemo(() => (mode === "live" && live ? marketState(live.row) : genesisState(SUPPLY, BigInt(target), BigInt(feeBps))), [mode, live, target, feeBps]);
  const T = BigInt(target);
  const min = T / 10_000n || 1n;
  const max = (T * 5n) / 4n;
  const [pos, setPos] = useState(585); // about 2% of the graduation target
  const amount = useMemo(() => {
    const v = Number(min) * Math.pow(Number(max) / Number(min), pos / 1000);
    return BigInt(Math.max(1, Math.round(v)));
  }, [pos, min, max]);

  const q = quoteBuy(s, amount);
  const curveTotal = s.lpTokens * 4n;
  const f0 = curveTotal > 0n ? 1 - Number((s.tokensLeft * 10_000n) / curveTotal) / 10_000 : 0;
  const f1 = curveTotal > 0n ? 1 - Number(((s.tokensLeft - q.tokensOut) * 10_000n) / curveTotal) / 10_000 : 0;
  const openPrice = (s.virtualWeth * WAD) / (s.virtualToken + curveTotal);
  const exec = q.tokensOut > 0n ? ((q.used - q.fee) * WAD) / q.tokensOut : 0n;
  const entry = openPrice > 0n ? Number((exec * 1000n) / openPrice) / 1000 : 1;
  const share = Number((q.tokensOut * 1_000_000n) / (s.lpTokens * 5n)) / 10_000;

  const wasCapped = useRef(q.capped);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (q.capped && !wasCapped.current) setBurst((b) => b + 1);
    wasCapped.current = q.capped;
  }, [q.capped]);

  const presets: [string, number][] = [
    ["0.5%", 0.005],
    ["5%", 0.05],
    ["25%", 0.25],
    ["Fill it", 1.25],
  ];
  const setAmount = (frac: number) => setPos(Math.round((1000 * Math.log((Number(T) * frac) / Number(min))) / Math.log(Number(max) / Number(min))));

  return (
    <div className="spot overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <p className="font-mono text-xs text-fg-3">Curve price vs supply sold</p>
        {live && (
          <div className="flex rounded-lg border border-line p-0.5 font-mono text-xs" role="tablist" aria-label="Curve to price">
            {(["live", "fresh"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={cx("h-7 rounded-md px-2.5 transition-colors duration-150", mode === m ? "bg-raised text-fg" : "text-fg-3 hover:text-fg-2")}>
                {m === "live" ? `${live.ticker} live` : "Fresh curve"}
              </button>
            ))}
          </div>
        )}
      </div>

      <Chart f0={f0} f1={Math.min(1, f1)} capped={q.capped} burst={burst} targetWei={T} />

      <div className="border-t border-line px-5 pt-5 pb-6">
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="curve-amount" className="text-sm text-fg-2">
            You pay
          </label>
          <p className="num font-mono text-lg text-fg">
            {weth(amount)} <span className="text-sm text-fg-3">WETH</span>
          </p>
        </div>
        <input
          id="curve-amount"
          type="range"
          min={0}
          max={1000}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          className="mt-3 w-full accent-[var(--btc)]"
          aria-valuetext={`${weth(amount)} WETH`}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map(([label, frac]) => (
            <button key={label} type="button" onClick={() => setAmount(frac)} className="h-8 rounded-lg border border-line px-3 font-mono text-xs text-fg-2 transition-colors duration-150 hover:border-line-2 hover:text-fg">
              {label === "Fill it" ? label : `${label} of target`}
            </button>
          ))}
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
          <Stat k="You receive" v={`${share < 0.01 ? share.toFixed(4) : share.toFixed(2)}%`} sub="of total supply" />
          <Stat k="Average entry" v={`${entry.toFixed(2)}×`} sub="the opening price" />
          <Stat k="Price impact" v={`${(Number(q.impactBps) / 100).toFixed(2)}%`} sub={`fee ${weth(q.fee)} WETH`} />
          <div>
            <dt className="font-mono text-xs text-fg-3">{q.capped ? "Graduates" : "Curve after"}</dt>
            <dd className={cx("num mt-1 font-mono text-xl", q.capped ? "text-rh-ink" : "text-fg")}>{q.capped ? "Uniswap V2" : `${(f1 * 100).toFixed(1)}%`}</dd>
            <Progress value={Math.min(100, f1 * 100)} className="mt-2" label="Curve progress after this buy" />
          </div>
        </dl>
        {q.capped && <p className="mt-4 font-mono text-xs text-fg-3">This buy fills the curve: {weth(q.used)} WETH is used, the rest stays in your wallet, and the pool opens at the closing price.</p>}
        {mode === "live" && live && (
          <Link href={live.href} className="mt-5 inline-flex text-sm text-fg-2 underline decoration-line-2 underline-offset-4 hover:text-fg">
            Trade {live.ticker} for real
          </Link>
        )}
      </div>
    </div>
  );
}

function Stat({ k, v, sub }: { k: string; v: string; sub: string }) {
  return (
    <div>
      <dt className="font-mono text-xs text-fg-3">{k}</dt>
      <dd className="num mt-1 font-mono text-xl text-fg">{v}</dd>
      <p className="mt-1 text-xs text-fg-3">{sub}</p>
    </div>
  );
}

function Chart({ f0, f1, capped, burst, targetWei }: { f0: number; f1: number; capped: boolean; burst: number; targetWei: bigint }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 520 ? 230 : 300;
  const { px, py, path } = useMemo(() => geom(W, H), [W, H]);
  const area = `${path(f0, f1)}L${px(f1).toFixed(1)} ${py(1)}L${px(f0).toFixed(1)} ${py(1)}Z`;
  const hf = hover ?? f1;
  return (
    <div ref={box} className="relative pt-4">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none select-none"
        onPointerMove={(e) => {
          const r = ref.current!.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.min(1, Math.max(0, (x - PAD.l) / (W - PAD.l - PAD.r))));
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Bonding curve: price rises from 1× to 16× the opening price as the curve sells out. This buy moves it from ${(f0 * 100).toFixed(1)}% to ${(f1 * 100).toFixed(1)}%.`}
      >
        <defs>
          <linearGradient id="buy-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--btc)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--btc)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[1, 4, 8, 12, 16].map((m) => (
          <g key={m}>
            <line x1={PAD.l} x2={W - PAD.r} y1={py(m)} y2={py(m)} stroke="var(--line)" />
            <text x={PAD.l - 8} y={py(m) + 3} textAnchor="end" className="fill-fg-3 font-mono text-[10px]">
              {m}×
            </text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <text key={f} x={px(f)} y={H - 10} textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"} className="fill-fg-3 font-mono text-[10px]">
            {f * 100}% sold
          </text>
        ))}
        <line x1={px(1)} x2={px(1)} y1={PAD.t} y2={py(1)} stroke="var(--rh)" strokeDasharray="3 4" opacity={capped ? 1 : 0.5} />
        <text x={px(1) - 6} y={PAD.t + 10} textAnchor="end" className="fill-rh-ink font-mono text-[10px]">
          Uniswap V2
        </text>
        <path d={path(0, 1)} fill="none" stroke="var(--fg-3)" strokeWidth="1.5" opacity="0.55" />
        {f0 > 0 && <path d={path(0, f0)} fill="none" stroke="var(--fg-2)" strokeWidth="2" />}
        {f1 > f0 && <path d={area} fill="url(#buy-fill)" />}
        {f1 > f0 && <path d={path(f0, f1)} fill="none" stroke="var(--btc)" strokeWidth="2.5" strokeLinecap="round" />}
        <circle cx={px(f0)} cy={py(mult(f0))} r="4" fill="var(--bg)" stroke="var(--fg-2)" strokeWidth="1.5" />
        <circle cx={px(f1)} cy={py(mult(f1))} r="5" fill="var(--btc)" stroke="var(--bg)" strokeWidth="2" />
        {hover !== null && (
          <g>
            <line x1={px(hover)} x2={px(hover)} y1={PAD.t} y2={py(1)} stroke="var(--line-2)" />
            <circle cx={px(hover)} cy={py(mult(hover))} r="3.5" fill="var(--fg)" />
          </g>
        )}
        <AnimatePresence>
          {burst > 0 && capped && (
            <g key={burst}>
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * Math.PI * 2;
                const c = ["#F46806", "#D5C6B3", "#A4C924"][i % 3];
                return <motion.rect key={i} width="6" height="6" rx="1.5" fill={c} initial={{ x: px(1) - 3, y: py(16) - 3, opacity: 1 }} animate={{ x: px(1) - 3 + Math.cos(a) * 46, y: py(16) - 3 + Math.sin(a) * 46, opacity: 0, rotate: 90 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />;
              })}
            </g>
          )}
        </AnimatePresence>
      </svg>
      <div className="pointer-events-none absolute top-4 right-4 rounded-lg border border-line bg-bg/90 px-3 py-2 font-mono text-[11px] backdrop-blur-sm">
        <p className="text-fg">
          {(hf * 100).toFixed(1)}% sold · {mult(hf).toFixed(2)}×
        </p>
        <p className="mt-0.5 text-fg-3">{sig.format(Number(formatUnits((targetWei * BigInt(Math.round(raisedShare(hf) * 10_000))) / 10_000n, 18)))} WETH raised</p>
      </div>
    </div>
  );
}
