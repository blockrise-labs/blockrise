"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";

export const HeroScene = dynamic(() => import("./scene"), { ssr: false });

function webglOk() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Live 3D wherever WebGL runs smoothly; the DOM stage stays for reduced motion, no WebGL or slow devices. */
export function useHeroMode() {
  const [mode, setMode] = useState<"static" | "3d">("static");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cores = navigator.hardwareConcurrency ?? 4;
    if (!calm && cores >= 4 && webglOk()) {
      const id = (window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 200)))(() => setMode("3d"));
      return () => (window.cancelIdleCallback ?? clearTimeout)(id as number);
    }
  }, []);
  const onReady = useCallback(() => setReady(true), []);
  const onFallback = useCallback(() => {
    setMode("static");
    setReady(false);
  }, []);
  return { mode, live: mode === "3d" && ready, onReady, onFallback };
}

/** Star field behind the DOM stage; the 3D scene paints its own. */
export function StarField({ className = "" }: { className?: string }) {
  return (
    <svg className={`absolute inset-0 h-full w-full ${className}`} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <g fill="#e9edf7">
        {Array.from({ length: 90 }, (_, i) => (
          <circle key={i} cx={(i * 977) % 1440} cy={(i * 613) % 900} r={i % 13 === 0 ? 1.4 : 0.7} opacity={0.25 + ((i * 37) % 60) / 100} />
        ))}
      </g>
    </svg>
  );
}
