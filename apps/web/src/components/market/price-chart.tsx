"use client";
import { useEffect, useRef, useState } from "react";
import { AreaSeries, ColorType, LineStyle, createChart, type UTCTimestamp } from "lightweight-charts";
import { cx } from "../ui/primitives";

export type PricePoint = { time: number; price: number };

const RANGES = { "1H": 3600, "1D": 86400, "1W": 604800, All: Infinity } as const;

const alpha = (c: string, a: number) => {
  const h = c.replace("#", "");
  if (h.length !== 6) return c;
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
};

function palette() {
  const dark = document.documentElement.dataset.theme !== "light";
  return dark
    ? { fg3: "#7a8296", line: "rgba(238,240,245,0.06)", rh: "#a4c924" }
    : { fg3: "#687083", line: "rgba(16,19,28,0.07)", rh: "#6f8c10" };
}

/** Price after every indexed trade, plus the opening price; no interpolated or synthetic points. */
export function PriceChart({ points, ticker }: { points: PricePoint[]; ticker: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<keyof typeof RANGES>("All");
  const [theme, setTheme] = useState(0);
  const [hover, setHover] = useState<PricePoint | null>(null);

  useEffect(() => {
    const on = () => setTheme((t) => t + 1);
    window.addEventListener("br-theme", on);
    return () => window.removeEventListener("br-theme", on);
  }, []);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const c = palette();
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: c.fg3, fontFamily: "var(--font-geist-mono), ui-monospace", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: c.line, style: LineStyle.Solid } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { vertLine: { color: c.fg3, width: 1, style: LineStyle.Dashed, labelVisible: false }, horzLine: { color: c.fg3, width: 1, style: LineStyle.Dashed } },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    });
    const series = chart.addSeries(AreaSeries, {
      lineColor: c.rh,
      lineWidth: 2,
      topColor: alpha(c.rh, 0.22),
      bottomColor: alpha(c.rh, 0),
      priceFormat: { type: "custom", minMove: 1e-12, formatter: (p: number) => (p < 1e-6 ? p.toExponential(2) : p.toPrecision(4)) },
      lastValueVisible: true,
      priceLineVisible: true,
      priceLineColor: c.fg3,
      priceLineStyle: LineStyle.Dotted,
    });
    const cutoff = RANGES[range] === Infinity ? 0 : Date.now() / 1000 - RANGES[range];
    const byTime = new Map<number, number>();
    for (const p of points) if (p.time >= cutoff) byTime.set(Math.floor(p.time), p.price);
    // Keep the last known price at the range start so short ranges still draw a line.
    const before = points.filter((p) => p.time < cutoff).at(-1);
    if (before && cutoff > 0) byTime.set(Math.floor(cutoff), before.price);
    const data = [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([time, value]) => ({ time: time as UTCTimestamp, value }));
    series.setData(data);
    chart.timeScale().fitContent();
    chart.subscribeCrosshairMove((p) => {
      const d = p.seriesData.get(series) as { value?: number } | undefined;
      setHover(p.time && d?.value !== undefined ? { time: Number(p.time), price: d.value } : null);
    });
    return () => chart.remove();
  }, [points, range, theme]);

  const last = points.at(-1);
  const first = points[0];
  const shown = hover ?? last;
  const change = first && last && first.price > 0 ? ((last.price - first.price) / first.price) * 100 : null;
  return (
    <div className="rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5">
        <div>
          <p className="font-mono text-xs text-fg-3">{ticker} / WETH{hover ? ` · ${new Date(hover.time * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}` : ""}</p>
          <p className="num mt-1 font-mono text-[28px] leading-none text-fg">{shown ? (shown.price < 1e-6 ? shown.price.toExponential(3) : shown.price.toPrecision(5)) : "Opening"}</p>
          {change !== null && !hover && (
            <p className={cx("num mt-2 font-mono text-xs", change >= 0 ? "text-pos" : "text-neg")}>
              {change >= 0 ? "+" : ""}
              {change.toFixed(2)}% vs opening price
            </p>
          )}
        </div>
        <div className="flex gap-1 rounded-lg border border-line p-0.5">
          {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((r) => (
            <button key={r} onClick={() => setRange(r)} className={cx("rounded-md px-2.5 py-1 font-mono text-xs transition-colors", range === r ? "bg-raised text-fg" : "text-fg-3 hover:text-fg")}>
              {r}
            </button>
          ))}
        </div>
      </div>
      <div ref={host} className="h-[320px] w-full px-2 pb-2 sm:h-[380px]" />
    </div>
  );
}
