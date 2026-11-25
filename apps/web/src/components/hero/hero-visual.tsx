"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";

const Scene = dynamic(() => import("./scene"), { ssr: false });

function webglOk() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Live 3D on capable desktops; a static drawing of the same scene on mobile, reduced motion or no WebGL. */
export function HeroVisual() {
  const [mode, setMode] = useState<"static" | "3d">("static");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (wide && !calm && webglOk()) {
      const id = (window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 200)))(() => setMode("3d"));
      return () => (window.cancelIdleCallback ?? clearTimeout)(id as number);
    }
  }, []);
  const onReady = useCallback(() => setReady(true), []);
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden>
      {mode === "static" && (
        <>
          <StaticScene className="hidden md:block" />
          <PortraitScene />
        </>
      )}
      {mode === "3d" && (
        <div className={`absolute inset-0 transition-opacity duration-700 ease-out-soft ${ready ? "opacity-100" : "opacity-0"}`}>
          <Scene onReady={onReady} />
        </div>
      )}
    </div>
  );
}

function StaticScene({ className = "" }: { className?: string }) {
  return (
    <svg className={`absolute inset-0 h-full w-full ${className}`} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <radialGradient id="atm" cx="50%" cy="100%" r="75%">
          <stop offset="0.86" stopColor="#a4c924" stopOpacity="0" />
          <stop offset="0.905" stopColor="#a4c924" stopOpacity="0.55" />
          <stop offset="0.93" stopColor="#a4c924" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="blk" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff9a4a" />
          <stop offset="0.55" stopColor="#f46806" />
          <stop offset="1" stopColor="#b84300" />
        </linearGradient>
        <linearGradient id="side" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c24c00" />
          <stop offset="1" stopColor="#7a2c00" />
        </linearGradient>
      </defs>
      <g fill="#e9edf7">
        {Array.from({ length: 90 }, (_, i) => (
          <circle key={i} cx={(i * 977) % 1440} cy={(i * 613) % 640} r={i % 13 === 0 ? 1.4 : 0.7} opacity={0.25 + ((i * 37) % 60) / 100} />
        ))}
      </g>
      <ellipse cx="720" cy="1760" rx="1500" ry="960" fill="url(#atm)" />
      <ellipse cx="720" cy="1770" rx="1380" ry="930" fill="#05070a" />
      <path d="M-60 880 Q720 780 1500 880" stroke="#a4c924" strokeOpacity="0.85" strokeWidth="2" fill="none" />
      <g transform="translate(1010 470) rotate(-4)">
        <path d="M168 18 l40 -22 v186 l-40 22z" fill="url(#side)" />
        <path d="M0 18 l40 -22 h168 l-40 22z" fill="#ffae6b" />
        <rect x="0" y="18" width="168" height="208" rx="14" fill="url(#blk)" />
        <text x="84" y="150" textAnchor="middle" fontSize="120" fontWeight="600" fill="#ffd2a8" fillOpacity="0.45" fontFamily="ui-sans-serif, system-ui">₿</text>
      </g>
    </svg>
  );
}

/** Phone composition of the same scene: horizon behind the telemetry, block rising top right. */
function PortraitScene() {
  return (
    <svg className="absolute inset-0 h-full w-full md:hidden" viewBox="0 0 400 860" preserveAspectRatio="xMidYMax slice">
      <defs>
        <radialGradient id="atm-p" cx="50%" cy="100%" r="80%">
          <stop offset="0.8" stopColor="#a4c924" stopOpacity="0" />
          <stop offset="0.86" stopColor="#a4c924" stopOpacity="0.45" />
          <stop offset="0.9" stopColor="#a4c924" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="blk-p" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff9a4a" />
          <stop offset="0.55" stopColor="#f46806" />
          <stop offset="1" stopColor="#b84300" />
        </linearGradient>
      </defs>
      <g fill="#e9edf7">
        {Array.from({ length: 40 }, (_, i) => (
          <circle key={i} cx={(i * 211) % 400} cy={(i * 137) % 560} r={i % 9 === 0 ? 1.2 : 0.6} opacity={0.25 + ((i * 37) % 60) / 100} />
        ))}
      </g>
      <ellipse cx="200" cy="1330" rx="760" ry="700" fill="url(#atm-p)" />
      <ellipse cx="200" cy="1340" rx="700" ry="680" fill="#05070a" />
      <path d="M-20 668 Q200 640 420 668" stroke="#a4c924" strokeOpacity="0.8" strokeWidth="1.5" fill="none" />
      <g transform="translate(300 72) rotate(-6)">
        <path d="M64 8 l16 -9 v72 l-16 9z" fill="#8a3300" />
        <path d="M0 8 l16 -9 h64 l-16 9z" fill="#ffae6b" />
        <rect x="0" y="8" width="64" height="80" rx="7" fill="url(#blk-p)" />
        <text x="32" y="60" textAnchor="middle" fontSize="44" fontWeight="600" fill="#ffd2a8" fillOpacity="0.45" fontFamily="ui-sans-serif, system-ui">₿</text>
      </g>
    </svg>
  );
}
