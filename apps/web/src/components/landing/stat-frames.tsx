"use client";
import type { ReactNode } from "react";
import { LiveNumber, usePulse, type Pulse } from "../live";
import { cx } from "../ui/primitives";

type Stat = { k: string; v: ReactNode; sub: string; tone?: "btc" | "rh" };

/** The Evmos stat row: framed cards, a glowing dot, one big number. Chain heads tick live. */
export function StatFrames({ initial, btcLabel, rhLabel, cells }: { initial: Pulse; btcLabel: string; rhLabel: string; cells: { k: string; v: string; sub: string }[] }) {
  const p = usePulse(initial);
  const stats: Stat[] = [
    { k: "Bitcoin tip", v: p.btc ? <LiveNumber value={p.btc} /> : "syncing", sub: btcLabel, tone: "btc" },
    { k: "Robinhood head", v: p.rh ? <LiveNumber value={p.rh} /> : "syncing", sub: rhLabel, tone: "rh" },
    ...cells.map((c) => ({ ...c, tone: "btc" as const })),
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((s) => (
        <div key={s.k} className="frame group relative flex h-40 flex-col justify-between rounded-xl bg-bg/40 px-6 py-5 backdrop-blur-[2px] sm:h-48">
          <p className="label text-fg-3">{s.k}</p>
          <div className="flex items-center gap-5">
            <span
              className={cx(
                "size-3 shrink-0 rounded-full transition-[transform,box-shadow] duration-500 ease-out-soft group-hover:scale-125",
                s.tone === "rh" ? "bg-rh shadow-[0_0_16px_3px_rgba(164,201,36,0.55)]" : "bg-btc shadow-[0_0_16px_3px_rgba(244,104,6,0.6)]",
              )}
            />
            <p className="num min-w-0 flex-1 truncate text-center text-[clamp(30px,2.6vw,46px)] leading-none font-medium tracking-[-0.03em] text-fg">{s.v}</p>
          </div>
          <p className="truncate font-mono text-[11px] text-fg-3">{s.sub}</p>
        </div>
      ))}
    </div>
  );
}
