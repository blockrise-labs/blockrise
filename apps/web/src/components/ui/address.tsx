"use client";
import { Check, Copy, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { cx } from "./primitives";

/** Address/hash chip: full value on hover, copy button, explorer link. Sober styling for anything users verify. */
export function AddressChip({ value, href, chars = 6, className, full }: { value: string; href?: string; chars?: number; className?: string; full?: boolean }) {
  const [copied, setCopied] = useState(false);
  const short = full || value.length <= chars * 2 + 3 ? value : `${value.slice(0, chars + (value.startsWith("0x") ? 2 : 0))}…${value.slice(-chars)}`;
  return (
    <span className={cx("inline-flex max-w-full items-center gap-1 rounded-md border border-line bg-raised/60 py-0.5 pr-1 pl-2 font-mono text-xs text-fg-2", className)}>
      <span className="truncate" title={value}>
        {short}
      </span>
      <button
        type="button"
        aria-label="Copy"
        onClick={() => {
          void navigator.clipboard.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          });
        }}
        className="grid size-6 shrink-0 place-items-center rounded text-fg-3 transition-colors duration-150 hover:bg-raised-2 hover:text-fg"
      >
        {copied ? <Check className="size-3.5 text-rh-ink" strokeWidth={1.5} /> : <Copy className="size-3.5" strokeWidth={1.5} />}
      </button>
      {href && (
        <a href={href} target="_blank" rel="noreferrer" aria-label="Open in explorer" className="grid size-6 shrink-0 place-items-center rounded text-fg-3 transition-colors duration-150 hover:bg-raised-2 hover:text-fg">
          <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
        </a>
      )}
    </span>
  );
}
