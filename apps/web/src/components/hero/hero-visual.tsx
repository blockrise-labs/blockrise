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

/** CSS stand-in for the 3D world: the ringed planet lit from the upper left. Shows until WebGL is ready. */
export function PlasmaFallback({ className = "" }: { className?: string }) {
  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      <div className="absolute top-[78%] left-[78%] aspect-square w-[190vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_32%_30%,#7a4424_0%,#4a2512_28%,#1c0f08_58%,#0d0806_72%)] shadow-[-10px_-8px_40px_rgba(244,104,6,0.35)] lg:top-[60%] lg:left-[80%] lg:w-[min(124vh,80vw)]" />
      <div className="absolute top-[60%] left-[80%] hidden h-[22vh] w-[min(250vh,150vw)] -translate-x-1/2 -translate-y-1/2 -rotate-[17deg] rounded-[50%] border-[10px] border-[#c9a77f]/10 lg:block" />
    </div>
  );
}
