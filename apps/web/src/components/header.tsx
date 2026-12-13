"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Mark } from "./ui/mark";
import { cx } from "./ui/primitives";
import { ThemeToggle } from "./theme-toggle";
import { XLogo } from "./ui/x-logo";
import { WalletButton } from "./wallet-button";
import { BeatDot, LiveNumber, usePulse } from "./live";
import { IS_TESTNET, NET, X_URL } from "@/lib/network";

const LINKS = [
  { href: "/markets", label: "Markets", note: "Every Rune curve, priced in WETH" },
  { href: "/launch", label: "Launch", note: "Name it, etch it on Bitcoin" },
  { href: "/reserves", label: "Reserves", note: "Custody counted against supply" },
  { href: "/swap", label: "Swap", note: "Graduated Runes on Uniswap V2" },
  { href: "/bridge", label: "Bridge", note: "Runes in, Runes out" },
  { href: "/account", label: "Account", note: "Positions, creator fees, history" },
  { href: "/docs", label: "Docs", note: "Contracts, curve math, API" },
];

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const solid = scrolled || open;
  const overHero = path === "/" && !solid; // the hero is always night, so the bar reads light-on-dark over it in both themes
  return (
    <>
      <header
        data-theme={overHero ? "dark" : undefined}
        className={cx("sticky top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300", solid && !open ? "border-b border-line bg-bg/80 backdrop-blur-md" : "border-b border-transparent", overHero && "bg-transparent!")}
      >
        <div className="mx-auto flex h-16 max-w-[2560px] items-center gap-6 px-4 sm:px-8 lg:h-[72px]">
          <Link href="/" className="group flex items-center gap-2.5" aria-label="Blockrise home">
            <Mark size={26} className="transition-transform duration-500 ease-out-soft group-hover:rotate-90" />
            <span className="text-[19px] font-semibold tracking-[-0.02em] text-fg">Blockrise</span>
            {IS_TESTNET && <span className="label rounded-[4px] border border-line-2 px-1.5 py-0.5 text-[11px] text-fg-3">testnet</span>}
          </Link>
          <nav className="hidden items-center gap-1 xl:flex" aria-label="Primary">
            {LINKS.map((l) => {
              const active = path === l.href || path.startsWith(`${l.href}/`);
              return (
                <Link key={l.href} href={l.href} className={cx("group relative inline-flex items-center gap-0.5 px-2.5 py-2 text-sm transition-colors duration-150", active ? "text-fg" : "text-fg-2 hover:text-fg")}>
                  {active && <span className="glow-dot absolute top-1/2 left-0.5 size-1 -translate-y-1/2" />}
                  {l.label}
                  <ArrowUpRight
                    aria-hidden
                    strokeWidth={1.5}
                    className={cx("size-3.5 transition-[transform,color] duration-300 ease-out-soft group-hover:translate-x-0.5 group-hover:-translate-y-0.5", active ? "text-btc" : "text-fg-3 group-hover:text-btc")}
                  />
                  <span className={cx("absolute inset-x-2.5 bottom-1 h-px origin-left bg-btc transition-transform duration-300 ease-out-soft", active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100")} />
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <a href={X_URL} target="_blank" rel="noreferrer" aria-label="Blockrise on X" className="hidden size-9 place-items-center rounded-md text-fg-3 transition-colors duration-150 hover:bg-fg/[0.06] hover:text-fg sm:grid">
              <XLogo className="size-[15px]" />
            </a>
            <ThemeToggle />
            <div className="hidden sm:block">
              <WalletButton />
            </div>
            <Link href="/launch" className="sheen hidden h-10 items-center rounded-md bg-btc px-4 text-sm font-semibold whitespace-nowrap text-[#150a02] transition-[box-shadow,filter] duration-200 hover:shadow-[0_0_28px_-6px_rgba(244,104,6,0.9)] md:inline-flex">
              Launch App
            </Link>
            <MenuKey open={open} onClick={() => setOpen((o) => !o)} />
          </div>
        </div>
      </header>
      <AnimatePresence>{open && <Overlay path={path} onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}

/** The square orange key: three bars that fold into a cross. */
function MenuKey({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={open ? "Close menu" : "Open menu"}
      aria-expanded={open}
      className="group relative z-[61] grid size-10 place-items-center rounded-md bg-btc text-[#150a02] transition-[box-shadow,transform] duration-200 hover:shadow-[0_0_24px_-4px_rgba(244,104,6,0.9)] active:scale-95"
    >
      <span className="relative block h-3 w-[18px]">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cx(
              "absolute left-0 h-[2px] w-full rounded-full bg-current transition-[transform,opacity,top] duration-300 ease-out-soft",
              i === 0 && (open ? "top-[5px] rotate-45" : "top-0"),
              i === 1 && (open ? "top-[5px] opacity-0" : "top-[5px] group-hover:translate-x-[3px]"),
              i === 2 && (open ? "top-[5px] -rotate-45" : "top-[10px]"),
            )}
          />
        ))}
      </span>
    </button>
  );
}

function Overlay({ path, onClose }: { path: string; onClose: () => void }) {
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const pulse = usePulse({ btc: null, rh: null });
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    panel.current?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <motion.div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label="Site menu"
      data-theme="dark"
      data-lenis-prevent
      className="fixed inset-0 z-[45] overflow-y-auto bg-bg-deep pt-16 lg:pt-[72px]"
      initial={reduce ? { opacity: 0 } : { clipPath: "circle(0% at calc(100% - 52px) 36px)" }}
      animate={reduce ? { opacity: 1 } : { clipPath: "circle(150% at calc(100% - 52px) 36px)" }}
      exit={reduce ? { opacity: 0 } : { clipPath: "circle(0% at calc(100% - 52px) 36px)" }}
      transition={{ duration: 0.65, ease: [0.76, 0, 0.24, 1] }}
    >
      <div className="plasma-blob -top-40 -right-40 size-[70vmax]" aria-hidden />
      <div className="plasma-blob ember -bottom-60 -left-40 size-[60vmax]" aria-hidden />
      <div className="relative mx-auto grid min-h-full max-w-[2560px] gap-12 px-4 pt-8 pb-12 sm:px-8 lg:grid-cols-[1.5fr_1fr] lg:pt-14">
        <nav aria-label="Menu">
          <p className="label text-fg-3">[ Navigate ]</p>
          <ul className="mt-6 border-t border-line">
            {LINKS.map((l, i) => {
              const active = path === l.href || path.startsWith(`${l.href}/`);
              return (
                <motion.li key={l.href} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.18 + i * 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="border-b border-line">
                  <Link href={l.href} onClick={onClose} className="group flex items-center gap-4 py-4 sm:gap-8 sm:py-5">
                    <span className="label w-8 text-btc-ink">0{i + 1}</span>
                    <span className={cx("font-display text-[clamp(34px,6.4vw,88px)] leading-none transition-transform duration-500 ease-out-soft group-hover:translate-x-3", active ? "text-btc" : "text-fg")}>{l.label}</span>
                    <span className="ml-auto hidden max-w-[16rem] text-right text-sm text-fg-3 transition-colors group-hover:text-fg-2 md:block">{l.note}</span>
                    <ArrowUpRight className="size-6 shrink-0 text-fg-3 transition-[transform,color] duration-300 group-hover:rotate-45 group-hover:text-btc" strokeWidth={1.25} />
                  </Link>
                </motion.li>
              );
            })}
          </ul>
        </nav>
        <motion.aside initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 0.45 }} className="flex flex-col gap-6 lg:pt-12">
          <div className="frame rounded-xl p-6">
            <p className="label text-fg-3">Live heads</p>
            <dl className="mt-5 grid gap-4">
              {(
                [
                  ["btc", `Bitcoin ${NET.btcNetwork}`, "bg-btc"],
                  ["rh", NET.chain.name, "bg-rh"],
                ] as const
              ).map(([k, label, dot]) => (
                <div key={k} className="flex items-center justify-between gap-4 border-b border-line pb-4 last:border-0 last:pb-0">
                  <dt className="flex items-center gap-2.5 text-sm text-fg-2">
                    <BeatDot beat={pulse[k]} className={dot} />
                    {label}
                  </dt>
                  <dd className="font-mono text-sm text-fg">{pulse[k] ? <>#<LiveNumber value={pulse[k]!} /></> : "syncing"}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:hidden">
            <WalletButton size="md" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/launch" onClick={onClose} className="sheen inline-flex h-12 flex-1 items-center justify-center rounded-md bg-btc px-5 text-[15px] font-semibold text-[#150a02] md:hidden">
              Launch App
            </Link>
            <a href={X_URL} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center gap-2 rounded-md border border-line-2 px-4 text-sm text-fg-2 transition-colors hover:border-fg/50 hover:text-fg">
              <XLogo className="size-[15px]" />
              @BlockRiseTech
            </a>
          </div>
          <p className="label mt-auto text-fg-3">
            Etch on Bitcoin
            <br />
            Trade on Robinhood Chain
          </p>
        </motion.aside>
      </div>
    </motion.div>
  );
}
