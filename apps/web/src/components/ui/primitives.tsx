import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

type Variant = "primary" | "secondary" | "ghost" | "buy" | "sell";
const variants: Record<Variant, string> = {
  primary: "sheen bg-ivory text-on-ivory hover:bg-ivory-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]",
  secondary: "bg-raised text-fg border border-line hover:bg-raised-2 hover:border-line-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]",
  ghost: "text-fg-2 hover:text-fg hover:bg-raised",
  buy: "bg-rh text-[#10140a] hover:brightness-110 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]",
  sell: "bg-neg text-white hover:brightness-110 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]",
};
const sizes = { sm: "h-8 px-3 text-[13px] rounded-lg gap-1.5", md: "h-10 px-4 text-sm rounded-[10px] gap-2", lg: "h-12 px-5 text-[15px] rounded-[10px] gap-2" };
const base =
  "inline-flex items-center justify-center font-medium select-none whitespace-nowrap transition-[background-color,border-color,color,filter,transform] duration-150 ease-out-soft active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none";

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

export function Panel({ className, ticks, spot, ...p }: ComponentProps<"div"> & { ticks?: boolean; spot?: boolean }) {
  return <div className={cx("rounded-2xl border border-line bg-surface", ticks && "ticks", spot && "spot", className)} {...p} />;
}

/** Mono meta label: the instrument-panel voice of the UI. */
export function Meta({ className, ...p }: ComponentProps<"span">) {
  return <span className={cx("font-mono text-xs text-fg-3", className)} {...p} />;
}

/** Section opener. `notes` fills the empty right side on wide screens with the section's technical spec, HUD style. */
export function SectionHead({ index, kicker, title, children, className, notes }: { index: string; kicker: string; title: ReactNode; children?: ReactNode; className?: string; notes?: [string, string][] }) {
  return (
    <div className={cx("flex flex-col justify-between gap-8 xl:flex-row xl:items-end", className)}>
      <div className="max-w-2xl">
        <div className="flex items-center gap-3 font-mono text-xs text-fg-3">
          <span className="text-btc-ink">{index}</span>
          <span className="h-px w-8 bg-line-2" />
          <span>{kicker}</span>
        </div>
        <h2 className="font-display mt-4 text-[32px] leading-[1.06] font-medium tracking-[-0.025em] text-fg sm:text-[44px]">{title}</h2>
        {children && <div className="mt-4 text-[15px] leading-[1.6] text-fg-2 sm:text-base">{children}</div>}
      </div>
      {notes && <HudNotes notes={notes} className="hidden xl:grid" />}
    </div>
  );
}

/** Bracketed key/value spec block: the instrument-panel annotations that sit beside a section. */
export function HudNotes({ notes, className }: { notes: [string, string][]; className?: string }) {
  return (
    <dl className={cx("relative min-w-[300px] grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-l border-line-2 py-1 pl-5 font-mono text-xs", className)}>
      <span className="absolute top-0 -left-px h-2 w-2 border-t border-l border-fg-3" aria-hidden />
      <span className="absolute bottom-0 -left-px h-2 w-2 border-b border-l border-fg-3" aria-hidden />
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
  Live: "bg-rh",
  "In Development": "bg-btc",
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
    <a href={href} target="_blank" rel="noreferrer" className={cx("inline-flex items-center gap-1 text-fg-2 underline decoration-line-2 underline-offset-4 transition-colors duration-150 hover:text-fg hover:decoration-fg-3", className)}>
      {children}
      <ArrowUpRight className="size-3.5 shrink-0" strokeWidth={1.5} />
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
          <span key={i} className={cx("h-2.5 w-1 rounded-[1px]", i < confs ? "bg-btc" : "bg-raised-2")} />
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
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-raised-2", className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cx("h-full w-full origin-left rounded-full transition-transform duration-500 ease-out-soft", tone === "rh" ? "bg-rh" : "bg-btc")} style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}
