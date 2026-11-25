"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Mark } from "./ui/mark";
import { cx } from "./ui/primitives";
import { ThemeToggle } from "./theme-toggle";
import { XLogo } from "./ui/x-logo";
import { WalletButton } from "./wallet-button";
import { IS_TESTNET, X_URL } from "@/lib/network";

const LINKS = [
  { href: "/markets", label: "Markets" },
  { href: "/launch", label: "Launch" },
  { href: "/reserves", label: "Reserves" },
  { href: "/bridge", label: "Bridge" },
  { href: "/docs", label: "Docs" },
];

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={cx("sticky top-0 z-40 border-b bg-bg/85 backdrop-blur-md transition-[border-color] duration-200", scrolled || open ? "border-line" : "border-transparent")}>
      <div className="mx-auto flex h-16 max-w-[2560px] items-center gap-6 px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Blockrise home">
          <Mark size={24} />
          <span className="text-[17px] font-semibold tracking-[-0.01em] text-fg">Blockrise</span>
          {IS_TESTNET && <span className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[11px] text-fg-3">testnet</span>}
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {LINKS.map((l) => {
            const active = path === l.href || path.startsWith(`${l.href}/`);
            return (
              <Link key={l.href} href={l.href} className={cx("rounded-lg px-3 py-1.5 text-sm transition-colors duration-150", active ? "bg-raised text-fg" : "text-fg-2 hover:text-fg")}>
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={X_URL} target="_blank" rel="noreferrer" aria-label="Blockrise on X" className="grid size-8 place-items-center rounded-lg text-fg-3 transition-colors duration-150 hover:bg-raised hover:text-fg">
            <XLogo className="size-[15px]" />
          </a>
          <ThemeToggle />
          <div className="hidden sm:block">
            <WalletButton />
          </div>
          <button type="button" className="grid size-8 place-items-center rounded-lg text-fg-2 hover:bg-raised md:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? <X className="size-4" strokeWidth={1.5} /> : <Menu className="size-4" strokeWidth={1.5} />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-line px-4 pt-2 pb-4 md:hidden" aria-label="Mobile">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="flex h-11 items-center rounded-lg px-3 text-[15px] text-fg-2 hover:bg-raised hover:text-fg">
              {l.label}
            </Link>
          ))}
          <div className="mt-3 px-1 sm:hidden">
            <WalletButton size="md" />
          </div>
        </nav>
      )}
    </header>
  );
}
