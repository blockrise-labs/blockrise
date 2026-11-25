"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export type Pulse = { btc: number | null; rh: number | null };

// One poll shared by every live counter on the page.
const listeners = new Set<() => void>();
let snap: Pulse | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let inflight = false;

async function poll() {
  if (document.hidden || inflight) return;
  inflight = true;
  try {
    const r = await fetch("/api/pulse", { cache: "no-store" });
    if (!r.ok) return;
    const j = (await r.json()) as Pulse;
    snap = { btc: j.btc ?? snap?.btc ?? null, rh: j.rh ?? snap?.rh ?? null };
    listeners.forEach((l) => l());
  } catch {
  } finally {
    inflight = false;
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (listeners.size === 1) {
    void poll();
    timer = setInterval(poll, 4000);
  }
  return () => {
    listeners.delete(l);
    if (!listeners.size) clearInterval(timer);
  };
}

/** Latest Bitcoin tip and Robinhood Chain head, starting from the server-rendered values. */
export function usePulse(initial: Pulse): Pulse {
  const s = useSyncExternalStore(subscribe, () => snap, () => null);
  return { btc: s?.btc ?? initial.btc, rh: s?.rh ?? initial.rh };
}

const fmt = (n: number) => n.toLocaleString("en-US");

/** Integer that counts up to each new value over one poll interval, so a live head reads as ticking. */
export function LiveNumber({ value, duration = 3800, className }: { value: number; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const [first] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || value <= from || value - from > 50_000) {
      shown.current = value;
      el.textContent = fmt(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      const v = Math.round(from + (value - from) * k);
      if (v !== shown.current) {
        shown.current = v;
        el.textContent = fmt(v);
      }
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <span ref={ref} className={`num ${className ?? ""}`}>
      {fmt(first)}
    </span>
  );
}

/** Status dot that flashes once whenever its value changes: live without looping. */
export function BeatDot({ beat, className }: { beat: unknown; className: string }) {
  const [on, setOn] = useState(false);
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    setOn(true);
    const t = setTimeout(() => setOn(false), 500);
    return () => clearTimeout(t);
  }, [beat]);
  return <span className={`size-1.5 rounded-full transition-[transform,opacity] duration-300 ease-out-soft ${className} ${on ? "scale-[1.8] opacity-100" : "scale-100 opacity-80"}`} />;
}

/** "<label> · block N" for one chain, ticking with the shared pulse. */
export function LiveHead({ chain, initial, label }: { chain: keyof Pulse; initial: Pulse; label: string }) {
  const p = usePulse(initial);
  const v = p[chain];
  return v ? (
    <>
      {label} · block <LiveNumber value={v} />
    </>
  ) : (
    <>{label} · syncing</>
  );
}
