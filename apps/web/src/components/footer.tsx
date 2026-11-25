import Link from "next/link";
import { Mark } from "./ui/mark";
import { XLogo } from "./ui/x-logo";
import { NET, X_URL, DEPLOYMENT } from "@/lib/network";

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-[2560px] gap-10 px-4 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <Mark size={22} />
            <span className="font-semibold text-fg">Blockrise</span>
          </div>
          <p className="mt-4 max-w-xs text-sm leading-6 text-fg-2">Born on Bitcoin. Built to rise. Runes etched on Bitcoin, reserve-backed markets on Robinhood Chain.</p>
        </div>
        <FooterCol title="Product" links={[["/markets", "Explore Markets"], ["/launch", "Launch a Rune"], ["/bridge", "Bridge"], ["/reserves", "Proof of Reserves"]]} />
        <FooterCol title="Protocol" links={[["/docs", "How it works"], ["/docs#contracts", "Contracts"], ["/docs#custody", "Custody model"], ["/docs#parameters", "Curve parameters"]]} />
        <div>
          <p className="font-mono text-xs text-fg-3">Network</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li className="text-fg-2">{NET.chain.name} · {NET.chain.id}</li>
            <li className="text-fg-2">Bitcoin {NET.btcNetwork}</li>
            {DEPLOYMENT && (
              <li>
                <a className="text-fg-2 transition-colors hover:text-fg" href={`${NET.explorer}/address/${DEPLOYMENT.contracts.BlockriseLaunchpad.proxy}`} target="_blank" rel="noreferrer">
                  Explorer
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="mx-auto flex max-w-[2560px] items-center justify-between gap-4 px-4 pb-8 sm:px-8">
        <span className="font-mono text-xs text-fg-3">© {new Date().getFullYear()} Blockrise</span>
        <a href={X_URL} target="_blank" rel="noreferrer" aria-label="Blockrise on X" className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm text-fg-2 transition-colors duration-150 hover:border-line-2 hover:text-fg">
          <XLogo className="size-[15px]" />
          @BlockRiseTech
        </a>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="font-mono text-xs text-fg-3">{title}</p>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-fg-2 transition-colors duration-150 hover:text-fg">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
