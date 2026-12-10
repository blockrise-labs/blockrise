"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { AddressChip } from "../ui/address";
import { leaf } from "../ui/mark";
import { cx } from "../ui/primitives";

export type OrbitNode = { name: string; kind: string; role: string; address: string; verified: boolean | null; href: string };

// Orbits as tilted ellipses around the mark at (500, 230). Each node rides one.
const ORBITS = [
  { rx: 150, ry: 46, rot: -14, dash: "" },
  { rx: 260, ry: 82, rot: -14, dash: "2 5" },
  { rx: 370, ry: 118, rot: -14, dash: "" },
  { rx: 470, ry: 150, rot: -14, dash: "6 6" },
];
const SHORT: Record<string, string> = { BlockriseLaunchpad: "LP", BlockriseCurve: "CV", BlockriseRune: "RN", WETH: "Ξ", UniswapV2Factory: "U2" };
const LABEL: Record<string, string> = { BlockriseLaunchpad: "Launchpad", BlockriseCurve: "Curve", BlockriseRune: "Rune beacon", WETH: "Wrapped ether", UniswapV2Factory: "Uniswap V2" };
const CX = 500;
const CY = 230;

const point = (o: (typeof ORBITS)[number], t: number) => {
  const a = t * Math.PI * 2;
  const x = Math.cos(a) * o.rx;
  const y = Math.sin(a) * o.ry;
  const r = (o.rot * Math.PI) / 180;
  return { x: CX + x * Math.cos(r) - y * Math.sin(r), y: CY + x * Math.sin(r) + y * Math.cos(r), front: Math.sin(a) > 0 };
};

/** The contract system as an orbit diagram: the mark at the center, every contract on its own track. Hover pauses, click pins. */
export function OrbitMap({ nodes }: { nodes: OrbitNode[] }) {
  const [sel, setSel] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const refs = useRef<(SVGGElement | null)[]>([]);
  const paused = useRef(false);
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const phase = nodes.map((_, i) => 0.12 + i * 0.37);
    const speed = nodes.map((_, i) => 0.018 / (1 + (i % ORBITS.length) * 0.55));
    let raf = 0;
    let last = performance.now();
    const place = () =>
      nodes.forEach((_, i) => {
        const g = refs.current[i];
        if (!g) return;
        const p = point(ORBITS[i % ORBITS.length]!, phase[i]!);
        g.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.front ? 1 : 0.86})`);
        g.style.opacity = p.front ? "1" : "0.72";
      });
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (paused.current || document.hidden || !seen) return;
      for (let i = 0; i < phase.length; i++) phase[i] = (phase[i]! + speed[i]! * dt) % 1;
      place();
    };
    // Off screen the orbits stop, so the diagram costs nothing while the page scrolls past it.
    let seen = false;
    const io = new IntersectionObserver(([e]) => (seen = Boolean(e?.isIntersecting)));
    const svg = refs.current.find(Boolean)?.ownerSVGElement;
    if (svg) io.observe(svg);
    place();
    if (!calm) raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [nodes]);
  const shown = nodes[hover ?? sel];
  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="frame relative overflow-hidden rounded-xl" onPointerLeave={() => ((paused.current = false), setHover(null))}>
        <div className="plasma-blob top-[10%] right-[8%] size-[46%] opacity-70" aria-hidden />
        <svg viewBox="0 0 1000 460" className="relative block w-full text-fg/30" role="img" aria-label="Blockrise contract system">
          <g fill="none" stroke="currentColor" strokeWidth="1">
            {ORBITS.map((o, i) => (
              <ellipse key={i} cx={CX} cy={CY} rx={o.rx} ry={o.ry} transform={`rotate(${o.rot} ${CX} ${CY})`} strokeDasharray={o.dash || undefined} />
            ))}
            <path d={`M${CX - 480} ${CY + 140}L${CX + 480} ${CY - 140}`} strokeDasharray="1 6" />
            <path d={`M${CX} 10V450`} strokeDasharray="1 6" />
          </g>
          <g transform={`translate(${CX - 24} ${CY - 24}) scale(0.5)`}>
            <path d={leaf(0, 0, 46, 22, 3, false)} fill="#F46806" />
            <path d={leaf(50, 0, 46, 22, 3, true)} fill="#D5C6B3" />
            <path d={leaf(0, 50, 46, 22, 3, true)} fill="#B7A797" />
            <path d={leaf(50, 50, 46, 22, 3, false)} fill="#A4C924" />
          </g>
          {nodes.map((n, i) => {
            const on = (hover ?? sel) === i;
            return (
              <g
                key={n.address}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                className="cursor-pointer"
                style={{ transition: "opacity .4s" }}
                tabIndex={0}
                role="button"
                aria-label={`${LABEL[n.name] ?? n.name}, ${n.verified ? "verified" : "pending verification"}`}
                onPointerEnter={() => ((paused.current = true), setHover(i))}
                onFocus={() => setSel(i)}
                onClick={() => setSel(i)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSel(i)}
              >
                <circle r="30" fill="transparent" />
                <circle r={on ? 21 : 18} className={cx("transition-[r,fill,stroke] duration-300 ease-out-soft", on ? "fill-btc stroke-btc" : "fill-bg stroke-fg/60")} strokeWidth="1.2" style={on ? { filter: "drop-shadow(0 0 10px rgba(244,104,6,0.8))" } : undefined} />
                <text textAnchor="middle" dy="4" className={cx("font-mono text-[12px] transition-colors", on ? "fill-[#150a02]" : "fill-fg")}>
                  {SHORT[n.name] ?? n.name.slice(0, 2).toUpperCase()}
                </text>
                <text textAnchor="middle" y="40" className={cx("font-mono text-[12px] tracking-[0.06em] uppercase", on ? "fill-fg" : "fill-fg-3")}>
                  {LABEL[n.name] ?? n.name}
                </text>
              </g>
            );
          })}
        </svg>
        <p className="label absolute bottom-4 left-5 text-fg-3">[ hover to hold · click to pin ]</p>
      </div>
      {shown && (
        <div className="frame flex flex-col rounded-xl p-6">
          <p className="label text-fg-3">{shown.kind}</p>
          <p className="mt-3 font-mono text-xl text-fg">{LABEL[shown.name] ?? shown.name}</p>
          <p className="mt-3 text-sm leading-6 text-fg-2">{shown.role}</p>
          <div className="mt-auto space-y-3 pt-6">
            <div className="flex items-center justify-between gap-3">
              <span className={cx("label", shown.verified ? "text-rh-ink" : "text-fg-3")}>{shown.verified ? "● Verified source" : shown.verified === null ? "Checking" : "Pending verification"}</span>
              <a href={shown.href} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg">
                Explorer
                <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" strokeWidth={1.5} />
              </a>
            </div>
            <AddressChip value={shown.address} href={shown.href} chars={10} className="w-full justify-between" />
          </div>
        </div>
      )}
    </div>
  );
}
