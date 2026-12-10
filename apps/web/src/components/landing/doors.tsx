import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "../ui/primitives";

type Door = { href: string; title: string; line: string; art: ReactNode; glow: string; offset: string; tall?: boolean };

/** Line posters for the four app doors: cream strokes over a plasma glow, like duotone prints. */
const DOORS: Door[] = [
  {
    href: "/launch",
    title: "Launch",
    line: "Name it. Etch it.",
    glow: "bg-[radial-gradient(70%_60%_at_30%_70%,rgba(244,104,6,0.55),transparent_70%)]",
    offset: "",
    art: (
      <g>
        <path d="M100 40l56 30v66l-56 30-56-30V70z" />
        <path d="M44 70l56 30 56-30M100 100v66" />
        <path d="M60 84l28 15M60 96l20 11" className="text-btc" stroke="currentColor" strokeWidth="2" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${70 + i * 14} 188v${8 + (i % 2) * 6}`} strokeDasharray="1 3" />
        ))}
      </g>
    ),
  },
  {
    href: "/markets",
    title: "Markets",
    line: "Trade the curve.",
    glow: "bg-[radial-gradient(70%_60%_at_70%_30%,rgba(164,201,36,0.35),transparent_70%)]",
    offset: "lg:mt-16",
    art: (
      <g>
        <path d="M30 170h140M30 170V30" strokeDasharray="2 4" />
        <path d="M34 164C80 160 112 146 132 110S160 48 168 38" strokeWidth="1.6" />
        {[50, 80, 110, 140].map((x, i) => (
          <rect key={x} x={x} y={150 - i * 16} width="10" height={18 + i * 8} className={i === 3 ? "text-rh" : ""} stroke="currentColor" />
        ))}
      </g>
    ),
  },
  {
    href: "/bridge",
    title: "Bridge",
    line: "Runes in. Runes out.",
    glow: "bg-[radial-gradient(60%_60%_at_50%_50%,rgba(244,104,6,0.4),transparent_70%)]",
    offset: "lg:mt-6",
    art: (
      <g>
        <circle cx="56" cy="104" r="30" />
        <circle cx="144" cy="104" r="30" />
        <path d="M86 92c10-16 18-16 28 0M86 116c10 16 18 16 28 0" className="text-btc" stroke="currentColor" />
        <path d="M110 86l4 6-7 2M90 122l-4-6 7-2" className="text-btc" stroke="currentColor" />
        <text x="56" y="109" textAnchor="middle" className="fill-current font-mono text-[14px]" stroke="none">₿</text>
        <text x="144" y="109" textAnchor="middle" className="fill-current font-mono text-[14px]" stroke="none">Ξ</text>
      </g>
    ),
  },
  {
    href: "/reserves",
    title: "Reserves",
    line: "Count it yourself.",
    glow: "bg-[radial-gradient(60%_55%_at_50%_45%,rgba(255,170,90,0.45),transparent_72%)]",
    offset: "lg:mt-24",
    tall: true,
    art: (
      <g>
        <circle cx="100" cy="100" r="64" strokeDasharray="1 4" />
        <circle cx="100" cy="100" r="46" />
        <ellipse cx="100" cy="100" rx="76" ry="16" className="text-btc" stroke="currentColor" transform="rotate(-14 100 100)" />
        <circle cx="100" cy="100" r="26" fill="currentColor" fillOpacity="0.08" />
        <path d="M90 100l7 7 14-15" strokeWidth="1.6" />
      </g>
    ),
  },
];

/** Evmos's staggered photo cards, turned into the four ways into Blockrise. */
export function Doors() {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:items-start lg:gap-4">
      {DOORS.map((d) => (
        <li key={d.href} className={d.offset}>
          <Link href={d.href} className="group block">
            <div className="frame relative overflow-hidden rounded-xl p-2.5">
              <div className={cx("relative overflow-hidden rounded-md bg-bg-deep", d.tall ? "aspect-[4/5] lg:aspect-[3/5]" : "aspect-[4/5]")} data-theme="dark">
                <div className={cx("absolute inset-0 transition-transform duration-700 ease-out-soft group-hover:scale-110", d.glow)} />
                <svg viewBox="0 0 200 220" className="absolute inset-0 m-auto h-[78%] w-[78%] text-fg/75 transition-[transform,color] duration-700 ease-out-soft group-hover:-translate-y-1 group-hover:scale-105 group-hover:text-fg" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden>
                  {d.art}
                </svg>
                <span className="label absolute top-3 left-3 text-fg-3">{d.href}</span>
              </div>
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[15px] font-semibold text-fg">
              {d.title}
              <span className="inline-block transition-transform duration-300 ease-out-soft group-hover:translate-x-1">→</span>
            </p>
            <p className="text-sm text-fg-2">{d.line}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
