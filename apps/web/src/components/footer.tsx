import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { custodyAddress } from "@blockrise/shared";
import { ShaderCanvas } from "./fx/shader-canvas";
import { EMBER } from "./fx/shaders";
import { TabEdge, WideCta } from "./ui/primitives";
import { env } from "@/lib/env";
import { DEPLOYMENT, NET, X_URL } from "@/lib/network";

const WORD = "BLOCKRISE";

export function Footer() {
  const custody = (() => {
    try {
      return custodyAddress(NET.btcNetwork, env().CUSTODY_PUBKEY);
    } catch {
      return null;
    }
  })();
  const connect: [string, string][] = [
    [X_URL, "X · @BlockRiseTech"],
    ...(DEPLOYMENT ? ([[`${NET.explorer}/address/${DEPLOYMENT.contracts.BlockriseLaunchpad.proxy}`, `${NET.chain.name.replace(/ Testnet$/, "")} explorer`]] as [string, string][]) : []),
    ...(custody ? ([[`${NET.btcExplorer}/address/${custody}`, "Custody on mempool"]] as [string, string][]) : []),
  ];
  return (
    <footer className="inverse relative mt-24">
      <TabEdge at="bottom" side="right" fill="var(--bg)" className="bottom-full!" run="min(42vw, 620px)" h={56} />
      <div className="mx-auto max-w-[2560px] px-4 pt-14 sm:px-8 sm:pt-20">
        <WideCta href="/launch">Launch a Rune</WideCta>
        <div className="mt-16 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.3fr]">
          <Col title="Product" links={[["/markets", "Explore Markets"], ["/launch", "Launch a Rune"], ["/swap", "Swap"], ["/bridge", "Bridge"], ["/account", "Account"]]} />
          <Col title="Protocol" links={[["/docs", "How it works"], ["/reserves", "Proof of Reserves"], ["/fees", "Fees"], ["/status", "Status"], ["/docs#api", "Public API"], ["/docs#threats", "Threat model"]]} />
          <div>
            <p className="text-[15px] font-semibold text-fg">Connect</p>
            <ul className="mt-4 space-y-2 text-sm">
              {connect.map(([href, label]) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 text-fg-2 transition-colors hover:text-fg">
                    {label}
                    <ArrowUpRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" strokeWidth={1.5} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <p className="max-w-sm text-sm leading-6 text-fg-2 lg:justify-self-end">
            Runes etched on Bitcoin, held 100% in public custody, traded on Robinhood Chain against WETH. Every step leaves a transaction you can open.
          </p>
        </div>

        <div className="label mt-16 flex flex-wrap items-center gap-x-10 gap-y-3 text-fg-3">
          <span>Bitcoin {NET.btcNetwork}</span>
          <span>
            {NET.chain.name} · {NET.chain.id}
          </span>
          <span>UUPS + beacon proxies</span>
          <span className="sm:ml-auto">© {new Date().getFullYear()} Blockrise</span>
        </div>

        <p className="font-display mt-10 flex justify-between overflow-hidden pb-2 text-[clamp(56px,15.6vw,300px)] leading-[0.8] text-fg select-none" aria-label="Blockrise">
          {Array.from(WORD, (c, i) => (
            <span key={i} aria-hidden className="inline-block transition-[transform,color] duration-500 ease-out-soft hover:-translate-y-[0.12em] hover:text-btc">
              {c}
            </span>
          ))}
        </p>
      </div>

      <div className="relative mt-6 h-[150px] overflow-hidden sm:h-[220px]" data-theme="dark">
        <ShaderCanvas frag={EMBER} scale={0.45} className="bg-[radial-gradient(120%_140%_at_70%_110%,#f46806_0%,#7a1d00_38%,#120705_75%)]" />
        <TabEdge at="top" side="left" fill="var(--inverse-bg)" run="min(22vw, 260px)" h={44} />
      </div>
    </footer>
  );
}

function Col({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="text-[15px] font-semibold text-fg">{title}</p>
      <ul className="mt-4 space-y-2 text-sm">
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
