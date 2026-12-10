"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { Progress, StatusDot, cx } from "../ui/primitives";

export type Release = {
  version: string;
  theme: string;
  done: number;
  total: number;
  features: { id: string; title: string; detail: string; href?: string; status: "Live" | "In Development" | "Planned" }[];
};

// Ember prints for each release card: orange heat on cream paper, like Evmos's news art.
const ART = [
  "bg-[radial-gradient(120%_90%_at_20%_100%,#5a1400_0%,#b83a00_28%,#f46806_48%,#ffb36b_66%,#f4e2c8_86%)]",
  "bg-[radial-gradient(110%_100%_at_80%_0%,#3d0d00_0%,#a33100_30%,#f46806_52%,#ffc58c_72%,#f6ead6_92%)]",
  "bg-[conic-gradient(from_210deg_at_60%_80%,#2a0900,#c24c00,#ff9a4a,#ffe0b8,#c24c00,#2a0900)]",
  "bg-[radial-gradient(90%_80%_at_50%_50%,#fff1dc_0%,#ffb36b_20%,#f46806_42%,#7a1d00_70%,#1a0500_100%)]",
];

/** The release log as Evmos's news carousel: big title, arrows on a hairline, framed cards with ember art. */
export function RoadmapRail({ releases }: { releases: Release[] }) {
  const rail = useRef<HTMLUListElement>(null);
  const nudge = (dir: number) => rail.current?.scrollBy({ left: dir * Math.min(520, rail.current.clientWidth * 0.85), behavior: "smooth" });
  return (
    <div>
      <div className="flex items-center gap-6">
        <div className="flex shrink-0 gap-2">
          <button type="button" aria-label="Previous release" onClick={() => nudge(-1)} className="grid size-10 place-items-center rounded-md border border-line-2 text-fg-2 transition-colors hover:border-fg/60 hover:text-fg">
            <ArrowLeft className="size-4" strokeWidth={1.5} />
          </button>
          <button type="button" aria-label="Next release" onClick={() => nudge(1)} className="grid size-10 place-items-center rounded-md border border-fg/60 text-fg transition-colors hover:bg-fg hover:text-bg">
            <ArrowRight className="size-4" strokeWidth={1.5} />
          </button>
        </div>
        <span className="h-px flex-1 bg-line-2" />
      </div>
      <ul ref={rail} className="rail -mx-4 mt-10 flex gap-4 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:px-8">
        {releases.map((r, i) => (
          <li key={r.version} className="w-[84vw] shrink-0 sm:w-[440px] 2xl:w-[500px]">
            <div className="frame group rounded-xl p-2.5">
              <div className={cx("relative aspect-[16/10] overflow-hidden rounded-md", ART[i % ART.length])}>
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_var(--x,50%)_120%,transparent,rgba(0,0,0,0.25))] transition-transform duration-[1.2s] ease-out-soft group-hover:scale-110" />
                <span className="font-display absolute bottom-3 left-4 text-[clamp(34px,4vw,56px)] leading-none text-[#fff3e2] mix-blend-overlay">{r.version.split(" ")[0]}</span>
                <span className="label absolute top-3 right-3 rounded-[4px] bg-black/35 px-2 py-1 text-[#fff3e2] backdrop-blur-sm">
                  {r.done}/{r.total} live
                </span>
              </div>
            </div>
            <div className="mt-4 px-1">
              <p className="text-[17px] font-semibold text-fg">
                {r.version} · {r.theme}
              </p>
              <div className="mt-3 flex items-center gap-3">
                <Progress value={(r.done / Math.max(1, r.total)) * 100} tone={i === 2 ? "rh" : "btc"} label={`${r.version} progress`} />
              </div>
              <ul className="mt-3 divide-y divide-line">
                {r.features.map((f) => (
                  <li key={f.id} className="flex items-start justify-between gap-4 py-2.5">
                    <div className="min-w-0">
                      {f.href ? (
                        <Link href={f.href} className="text-sm text-fg underline decoration-transparent underline-offset-4 transition-colors hover:decoration-btc">
                          {f.title}
                        </Link>
                      ) : (
                        <p className="text-sm text-fg">{f.title}</p>
                      )}
                      <p className="mt-0.5 text-xs leading-5 text-fg-3">{f.detail}</p>
                    </div>
                    <StatusDot status={f.status} className="shrink-0 pt-0.5" />
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
