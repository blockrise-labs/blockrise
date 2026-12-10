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

/** CSS plasma behind the DOM stage: shows before the 3D scene fades in, and stays where WebGL can't run. */
export function PlasmaFallback({ className = "" }: { className?: string }) {
  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      <div className="absolute top-[52%] left-1/2 aspect-square w-[min(120vw,1100px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,#fff1dc_0%,#ffb36b_7%,#f46806_22%,rgba(160,40,0,0.55)_48%,rgba(80,16,0,0.18)_70%,transparent)] lg:left-[52%]" />
      <div
        className="absolute top-[52%] left-1/2 aspect-square w-[min(110vw,980px)] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 mix-blend-screen lg:left-[52%]"
        style={{ background: "repeating-conic-gradient(from 0deg, rgba(255,180,110,0.0) 0deg 9deg, rgba(255,150,70,0.22) 11deg, rgba(255,180,110,0) 14deg)", maskImage: "radial-gradient(closest-side, #000 30%, transparent 75%)", animation: "spin-slow 90s linear infinite" }}
      />
    </div>
  );
}
