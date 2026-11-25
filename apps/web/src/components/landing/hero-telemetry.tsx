"use client";
import { BeatDot, LiveNumber, usePulse, type Pulse } from "../live";

type Cell = { k: string; v: string };

/** Hero instrument strip: both chain heads tick live, the rest is protocol state read on the server. */
export function HeroTelemetry({ initial, btcLabel, rhLabel, cells }: { initial: Pulse; btcLabel: string; rhLabel: string; cells: Cell[] }) {
  const p = usePulse(initial);
  const heads: { k: string; v: number | null; dot: string }[] = [
    { k: btcLabel, v: p.btc, dot: "bg-btc" },
    { k: rhLabel, v: p.rh, dot: "bg-rh" },
  ];
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4">
      {heads.map((h) => (
        <div key={h.k} className="bg-[#0a0c12]/90 px-4 py-3 backdrop-blur-sm sm:px-5">
          <p className="flex items-center gap-2 font-mono text-xs text-fg-3">
            <BeatDot beat={h.v} className={h.dot} />
            <span className="truncate sm:hidden">{h.k.replace(/ Testnet$/, "")}</span>
            <span className="hidden truncate sm:inline">{h.k}</span>
          </p>
          <p className="mt-1 truncate font-mono text-sm text-fg">{h.v ? <>block <LiveNumber value={h.v} /></> : "syncing"}</p>
        </div>
      ))}
      {cells.map((c) => (
        <div key={c.k} className="hidden bg-[#0a0c12]/90 px-5 py-3 backdrop-blur-sm sm:block">
          <p className="truncate font-mono text-xs text-fg-3">{c.k}</p>
          <p className="num mt-1 truncate font-mono text-sm text-fg">{c.v}</p>
        </div>
      ))}
    </div>
  );
}
