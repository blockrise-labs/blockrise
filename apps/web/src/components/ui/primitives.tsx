import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { Scramble } from "./scramble";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

type Variant = "primary" | "accent" | "secondary" | "ghost" | "buy" | "sell";
const variants: Record<Variant, string> = {
  primary: "sheen bg-ivory text-on-ivory hover:bg-ivory-2",
  accent: "sheen bg-btc text-[#150a02] hover:shadow-[0_0_28px_-6px_rgba(244,104,6,0.85)] hover:brightness-[1.06]",
  secondary: "border border-line-2 text-fg hover:border-fg/55 hover:bg-fg/[0.04]",
  ghost: "text-fg-2 hover:text-fg hover:bg-fg/[0.05]",
  buy: "bg-rh text-[#10140a] hover:brightness-110 hover:shadow-[0_0_24px_-6px_rgba(164,201,36,0.8)]",
  sell: "bg-neg text-white hover:brightness-110",
};
const sizes = { sm: "h-8 px-3 text-[13px] rounded-[5px] gap-1.5", md: "h-10 px-4 text-sm rounded-md gap-2", lg: "h-12 px-5 text-[15px] rounded-md gap-2" };
const base =
  "group/btn inline-flex items-center justify-center font-medium select-none whitespace-nowrap transition-[background-color,border-color,color,filter,box-shadow,transform] duration-200 ease-out-soft active:translate-y-px disabled:opacity-45 disabled:pointer-events-none";

export function Button({ variant = "secondary", size = "md", className, ...p }: ComponentProps<"button"> & { variant?: Variant; size?: keyof typeof sizes }) {
  return <button className={cx(base, variants[variant], sizes[size], className)} {...p} />;
}

export function ButtonLink({ href, variant = "secondary", size = "md", className, children, external }: { href: string; variant?: Variant; size?: keyof typeof sizes; className?: string; children: ReactNode; external?: boolean }) {
  const cls = cx(base, variants[variant], sizes[size], className);
  return external ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>
      {children}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

/** Surface card. `ticks` draws the Evmos frame: broken sides and corner registration dots. */
export function Panel({ className, ticks, spot, ...p }: ComponentProps<"div"> & { ticks?: boolean; spot?: boolean }) {
  return <div className={cx("rounded-xl bg-surface", ticks ? "frame" : "border border-line", spot && "spot", className)} {...p} />;
}

/** Mono meta text for data rows. */
export function Meta({ className, ...p }: ComponentProps<"span">) {
  return <span className={cx("font-mono text-xs text-fg-3", className)} {...p} />;
}

/** The corner-and-arrow glyph that leads a statement paragraph. */
export function CornerArrow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 22" className={cx("h-[22px] w-7 text-fg-3", className)} fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
      <path d="M1 0v15h24" />
      <path d="M20 10l5 5-5 5" />
    </svg>
  );
}

/** "002 ── KICKER": the index line above every section title. */
export function IndexLine({ index, kicker, className }: { index: string; kicker: string; className?: string }) {
  return (
    <p className={cx("label flex items-center gap-3", className)}>
      <span className="text-btc-ink">{index}</span>
      <span className="h-px w-10 bg-line-2" />
      <span className="text-fg-3">{kicker}</span>
    </p>
  );
}

/** Section opener: giant chamfered title, then the lead statement set large beside a corner arrow. */
export function SectionHead({ index, kicker, title, children, className, notes, align = "left", size = "xl" }: { index: string; kicker: string; title: string; children?: ReactNode; className?: string; notes?: [string, string][]; align?: "left" | "right"; size?: "xl" | "lg" }) {
  return (
    <div className={className}>
      <IndexLine index={index} kicker={kicker} />
      <h2
        className={cx(
          "font-display mt-6 leading-[0.94] text-fg",
          size === "xl" ? "text-[clamp(40px,7.2vw,124px)]" : "text-[clamp(34px,4.6vw,76px)]",
          align === "right" && "text-right",
        )}
      >
        <Scramble text={title} />
      </h2>
      {(children || notes) && (
        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,0.42fr)_minmax(0,1fr)] lg:items-start">
          <div className="flex items-start gap-4">
            <CornerArrow className="mt-1 hidden lg:block" />
            {notes && <HudNotes notes={notes} className="hidden w-full max-w-sm xl:grid" />}
          </div>
          {children && <div className="max-w-[58rem] text-[clamp(19px,1.9vw,30px)] leading-[1.28] font-medium tracking-[-0.015em] text-fg">{children}</div>}
        </div>
      )}
    </div>
  );
}

/** Bracketed key/value spec block: the instrument annotations that sit beside a section. */
export function HudNotes({ notes, className }: { notes: [string, string][]; className?: string }) {
  return (
    <dl className={cx("relative min-w-[260px] grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-l border-line-2 py-1 pl-5 font-mono text-xs", className)}>
      <span className="absolute -top-px -left-[2px] size-[3px] bg-fg-3" aria-hidden />
      <span className="absolute -bottom-px -left-[2px] size-[3px] bg-fg-3" aria-hidden />
      {notes.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-fg-3">{k}</dt>
          <dd className="text-right text-fg-2">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const statusTone = {
  Live: "bg-rh shadow-[0_0_10px_1px_rgba(164,201,36,0.6)]",
  "In Development": "bg-btc shadow-[0_0_10px_1px_rgba(244,104,6,0.6)]",
  Planned: "bg-fg-3",
} as const;

export function StatusDot({ status, className }: { status: keyof typeof statusTone; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2 font-mono text-xs text-fg-2", className)}>
      <span className={cx("size-1.5 rounded-full", statusTone[status])} />
      {status}
    </span>
  );
}

export function ExtLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cx("group/x inline-flex items-center gap-1 text-fg-2 underline decoration-line-2 underline-offset-4 transition-colors duration-150 hover:text-fg hover:decoration-btc", className)}>
      {children}
      <ArrowUpRight className="size-3.5 shrink-0 transition-transform duration-200 ease-out-soft group-hover/x:translate-x-0.5 group-hover/x:-translate-y-0.5" strokeWidth={1.5} />
    </a>
  );
}

/** Signature detail: Bitcoin confirmation counter, shown wherever a Bitcoin tx is referenced. */
export function ConfTicker({ confs, target, height }: { confs: number; target: number; height?: number | null }) {
  const done = confs >= target;
  return (
    <span className="inline-flex items-center gap-2 font-mono text-xs text-fg-2 num">
      <span className="flex gap-[3px]" aria-hidden>
        {Array.from({ length: target }, (_, i) => (
          <span key={i} className={cx("h-2.5 w-1 rounded-[1px]", i < confs ? "bg-btc shadow-[0_0_6px_rgba(244,104,6,0.7)]" : "bg-raised-2")} />
        ))}
      </span>
      <span>
        {Math.min(confs, target)}/{target} conf{height ? ` · blk ${height.toLocaleString("en-US")}` : ""}
      </span>
      {done && <span className="sr-only">confirmed</span>}
    </span>
  );
}

export function Progress({ value, tone = "rh", className, label }: { value: number; tone?: "rh" | "btc"; className?: string; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={cx("relative h-1 w-full rounded-full bg-line", className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div
        className={cx(
          "h-full w-full origin-left rounded-full transition-transform duration-700 ease-out-soft",
          tone === "rh" ? "bg-rh shadow-[0_0_10px_rgba(164,201,36,0.55)]" : "bg-btc shadow-[0_0_10px_rgba(244,104,6,0.6)]",
        )}
        style={{ transform: `scaleX(${pct / 100})` }}
      />
    </div>
  );
}

/** Evmos-style call to action: a framed outer ring around a full-width filled bar. */
export function WideCta({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cx("group block rounded-xl border border-line-2 p-2.5 transition-colors duration-300 hover:border-fg/50", className)}>
      <span className="relative flex h-16 items-center justify-center overflow-hidden rounded-md bg-fg/[0.07] text-[15px] font-medium text-fg sm:h-20 sm:text-base">
        <span className="absolute inset-0 origin-left scale-x-0 bg-btc transition-transform duration-500 ease-out-soft group-hover:scale-x-100" aria-hidden />
        <span className="relative flex items-center gap-3 transition-colors duration-300 group-hover:text-[#150a02]">
          {children}
          <span className="inline-block transition-transform duration-300 ease-out-soft group-hover:translate-x-1" aria-hidden>
            →
          </span>
        </span>
      </span>
    </Link>
  );
}

/**
 * The chamfered folder-tab edge between sections: a flat run, then a 45° step.
 * `fill` is a CSS color, usually var(--page-bg) so the tab matches the section that follows.
 */
export function TabEdge({ at = "bottom", side = "left", run = "min(34vw, 460px)", h = 64, fill = "var(--page-bg)", className }: { at?: "top" | "bottom"; side?: "left" | "right"; run?: string; h?: number; fill?: string; className?: string }) {
  const flip = `${side === "right" ? "scaleX(-1)" : ""} ${at === "top" ? "scaleY(-1)" : ""}`.trim();
  return (
    <div className={cx("pointer-events-none absolute z-10 flex", at === "bottom" ? "bottom-0" : "top-0", side === "left" ? "left-0" : "right-0", className)} style={{ height: h, transform: flip || undefined }} aria-hidden>
      <div className="h-full rounded-tr-[2px]" style={{ width: run, background: fill }} />
      <svg width={h * 1.15} height={h} viewBox={`0 0 ${h * 1.15} ${h}`} className="-ml-px block" style={{ fill }}>
        <path d={`M0 0 L${h * 0.12} 0 Q${h * 0.2} 0 ${h * 0.26} ${h * 0.07} L${h * 1.06} ${h * 0.93} Q${h * 1.1} ${h} ${h * 1.15} ${h} L0 ${h} Z`} />
      </svg>
    </div>
  );
}
