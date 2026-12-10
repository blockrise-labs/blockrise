import { Bitcoin, Flame } from "lucide-react";
import type { ReactNode } from "react";
import { ExtLink, Panel } from "../ui/primitives";

const DIRECTIONS = [
  {
    icon: <Bitcoin className="size-[18px] text-btc-ink" strokeWidth={1.5} />,
    title: "Bitcoin → Robinhood Chain",
    steps: ["Request a one-time deposit address", "Send the Runes from any Bitcoin wallet", "3 confirmations, then the Runes index", "Token minted to your wallet, txid attached"],
    note: "Two transfers to the same address are two separate credits. Each Bitcoin output can mint exactly once, enforced on-chain.",
  },
  {
    icon: <Flame className="size-[18px] text-rh-ink" strokeWidth={1.5} />,
    title: "Robinhood Chain → Bitcoin",
    steps: ["Enter a Bitcoin address and amount", "Burn the tokens in one transaction", "Custody sends the Runes on Bitcoin", "Release confirmed on-chain with the Bitcoin txid"],
    note: "A release to an invalid address is refunded on-chain: the burned tokens are minted straight back to you.",
  },
];

/** Both bridge directions as numbered receipts. */
export function BridgeSteps({ link = true }: { link?: boolean }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {DIRECTIONS.map((d) => (
        <Card key={d.title} {...d} link={link} />
      ))}
    </div>
  );
}

function Card({ icon, title, steps, note, link }: { icon: ReactNode; title: string; steps: string[]; note: string; link: boolean }) {
  return (
    <Panel ticks spot className="p-6 sm:p-8">
      <div className="flex items-center gap-3">
        {icon}
        <p className="text-[17px] font-medium text-fg">{title}</p>
      </div>
      <ol className="mt-6 space-y-3">
        {steps.map((s, i) => (
          <li key={s} className="flex items-start gap-3">
            <span className="label mt-0.5 w-7 shrink-0 text-btc-ink">{String(i + 1).padStart(3, "0")}</span>
            <span className="text-sm text-fg-2">{s}</span>
          </li>
        ))}
      </ol>
      <p className="mt-6 border-t border-line pt-4 text-xs leading-5 text-fg-3">{note}</p>
      {link && (
        <div className="mt-4">
          <ExtLink href="/bridge">Open bridge</ExtLink>
        </div>
      )}
    </Panel>
  );
}
