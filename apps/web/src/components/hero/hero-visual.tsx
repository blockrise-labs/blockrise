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

/** CSS stand-in for the 3D world: dim nebula, a dark core with its corona, one orbit. Shows until WebGL is ready. */
export function PlasmaFallback({ className = "" }: { className?: string }) {
  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      <div className="absolute inset-0 bg-[radial-gradient(60%_55%_at_55%_50%,rgba(110,26,0,0.28),transparent_70%),radial-gradient(30%_30%_at_85%_80%,rgba(120,150,20,0.08),transparent_70%)]" />
      <div className="absolute top-[52%] left-1/2 aspect-square w-[min(78vw,560px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,#140d0a_0%,#120b08_60%,#3a1404_66%,rgba(244,104,6,0.55)_68.5%,rgba(244,104,6,0.16)_71%,transparent_75%)] lg:left-[54%]" />
      <div className="absolute top-[52%] left-1/2 h-[min(16vw,120px)] w-[min(96vw,760px)] -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-[50%] border border-fg/15 lg:left-[54%]" />
    </div>
  );
}
