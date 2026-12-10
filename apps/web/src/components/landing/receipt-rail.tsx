"use client";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { cx } from "../ui/primitives";

export type Step = { t: string; d: string; chain: "app" | "btc" | "rh" };

/** Line drawings, one per pipeline stage. Thin strokes in the current color; motion only on the accent parts. */
const ART: ReactNode[] = [
  // 01 name: a form field with a blinking caret
  <g key="0">
    <rect x="18" y="40" width="84" height="22" rx="3" />
    <path d="M26 51h30" className="text-btc" stroke="currentColor" />
    <path d="M60 45v12" className="caret text-btc" stroke="currentColor" />
    <path d="M18 74h52M18 84h34" strokeDasharray="2 3" />
  </g>,
  // 02 commit: a wireframe globe with a pinned block
  <g key="1" style={{ transformOrigin: "60px 60px", animation: "spin-slow 40s linear infinite" }}>
    <circle cx="60" cy="60" r="38" />
    <ellipse cx="60" cy="60" rx="38" ry="13" />
    <ellipse cx="60" cy="60" rx="38" ry="27" strokeDasharray="2 3" />
    <ellipse cx="60" cy="60" rx="13" ry="38" />
    <ellipse cx="60" cy="60" rx="27" ry="38" strokeDasharray="2 3" />
    <circle cx="86" cy="36" r="3" className="text-btc" fill="currentColor" stroke="none" />
  </g>,
  // 03 reveal: an isometric block being cut
  <g key="2">
    <path d="M60 22l34 18v40L60 98 26 80V40z" />
    <path d="M26 40l34 18 34-18M60 58v40" />
    <path d="M34 50l20 10" className="flow text-btc" stroke="currentColor" strokeDasharray="3 3" />
  </g>,
  // 04 reserve: vault rings with a check
  <g key="3">
    <circle cx="60" cy="60" r="40" strokeDasharray="1 4" />
    <circle cx="60" cy="60" r="30" />
    <circle cx="60" cy="60" r="18" className="text-btc" stroke="currentColor" style={{ transformOrigin: "60px 60px", animation: "spin-slow 12s linear infinite" }} strokeDasharray="10 6" />
    <path d="M53 60l5 5 9-10" />
  </g>,
  // 05 token: a coin stack
  <g key="4">
    {[0, 1, 2, 3].map((i) => (
      <ellipse key={i} cx="60" cy={78 - i * 12} rx="30" ry="9" className={i === 3 ? "text-rh" : ""} stroke="currentColor" />
    ))}
    <path d="M30 42v36M90 42v36" />
  </g>,
  // 06 curve: price curve with a moving trade
  <g key="5">
    <path d="M16 96h90M16 96V18" strokeDasharray="2 3" />
    <path d="M18 92C48 90 70 80 86 56S100 24 104 20" />
    <circle r="3" className="text-rh" fill="currentColor" stroke="none">
      <animateMotion dur="4s" repeatCount="indefinite" path="M18 92C48 90 70 80 86 56S100 24 104 20" />
    </circle>
  </g>,
  // 07 graduate: two pools joining, arrow up
  <g key="6">
    <circle cx="48" cy="66" r="24" />
    <circle cx="72" cy="66" r="24" className="text-rh" stroke="currentColor" />
    <path d="M60 18v26M52 26l8-8 8 8" />
  </g>,
];

/** The launch pipeline as a horizontal rail of framed receipts. Drag, scroll or use the arrows. */
export function ReceiptRail({ steps, reached, latest }: { steps: readonly Step[]; reached: number; latest?: { name: string; note: string; href: string } }) {
  const rail = useRef<HTMLOListElement>(null);
  const drag = useRef<{ x: number; left: number; moved: number } | null>(null);
  const nudge = (dir: number) => rail.current?.scrollBy({ left: dir * Math.min(420, rail.current.clientWidth * 0.8), behavior: "smooth" });
  return (
    <div>
      <div className="flex items-center justify-between gap-4 border-t border-line-2 pt-8">
        <p className="text-[clamp(20px,2vw,30px)] font-medium tracking-[-0.015em] text-fg">Every stage leaves a transaction you can open.</p>
        <div className="flex shrink-0 gap-2">
          <button type="button" aria-label="Previous step" onClick={() => nudge(-1)} className="grid size-10 place-items-center rounded-md border border-line-2 text-fg-2 transition-colors hover:border-fg/60 hover:text-fg">
            <ArrowLeft className="size-4" strokeWidth={1.5} />
          </button>
          <button type="button" aria-label="Next step" onClick={() => nudge(1)} className="grid size-10 place-items-center rounded-md border border-fg/60 text-fg transition-colors hover:bg-fg hover:text-bg">
            <ArrowRight className="size-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>
      <ol
        ref={rail}
        className="rail -mx-4 mt-8 flex cursor-grab gap-3 overflow-x-auto px-4 pb-2 select-none active:cursor-grabbing sm:-mx-8 sm:px-8"
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || !rail.current) return;
          drag.current = { x: e.clientX, left: rail.current.scrollLeft, moved: 0 };
          rail.current.style.scrollSnapType = "none";
        }}
        onPointerMove={(e) => {
          if (!drag.current || !rail.current) return;
          const dx = e.clientX - drag.current.x;
          drag.current.moved = Math.abs(dx);
          rail.current.scrollLeft = drag.current.left - dx;
        }}
        onPointerUp={() => {
          if (rail.current) rail.current.style.scrollSnapType = "";
          drag.current = null;
        }}
        onPointerLeave={() => {
          if (rail.current) rail.current.style.scrollSnapType = "";
          drag.current = null;
        }}
      >
        {steps.map((s, i) => {
          const done = i <= reached;
          return (
            <li key={s.t} className="w-[78vw] shrink-0 sm:w-[340px] 2xl:w-[380px]">
              <div className="frame group relative aspect-[4/3] rounded-xl">
                <span className="label absolute top-4 left-5 text-fg-3">{String(i + 1).padStart(3, "0")}</span>
                <span className={cx("absolute top-4 right-5 size-1.5 rounded-full", s.chain === "btc" ? "bg-btc shadow-[0_0_8px_rgba(244,104,6,0.8)]" : s.chain === "rh" ? "bg-rh shadow-[0_0_8px_rgba(164,201,36,0.8)]" : "bg-fg-3")} />
                <svg viewBox="0 0 120 120" className="absolute inset-0 m-auto h-[62%] text-fg/70 transition-[transform,color] duration-700 ease-out-soft group-hover:scale-110 group-hover:text-fg" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden>
                  {ART[i]}
                </svg>
                {done && (
                  <span className="label absolute bottom-4 left-5 inline-flex items-center gap-1.5 text-btc-ink">
                    <Check className="size-3.5" strokeWidth={1.5} />
                    Reached
                  </span>
                )}
              </div>
              <div className="mt-4 grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] gap-4 px-1">
                <p className="text-[15px] leading-5 font-medium text-fg">{s.t}</p>
                <p className="text-[13px] leading-5 text-fg-3">{s.d}</p>
              </div>
            </li>
          );
        })}
      </ol>
      {latest && (
        <Link href={latest.href} className="group mt-8 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line px-5 py-3 transition-colors hover:border-line-2">
          <span className="text-sm text-fg-2">
            Latest launch: <span className="text-fg">{latest.name}</span> · {latest.note}
          </span>
          <span className="inline-flex items-center gap-1 text-sm text-fg-2 group-hover:text-fg">
            Open tracker <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
          </span>
        </Link>
      )}
    </div>
  );
}
