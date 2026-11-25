import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/primitives";
import { finalRuneName } from "@/lib/rune-name";

type Props = { params: Promise<{ name: string }> };

async function runeFrom(params: Props["params"]) {
  const { name } = await params;
  return finalRuneName(decodeURIComponent(name)) || "NAME•YOUR•RUNE";
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const rune = await runeFrom(params);
  const card = `/api/card?name=${encodeURIComponent(rune)}`;
  const title = `${rune} · a Bitcoin Rune`;
  const description = "Named on Blockrise. Etch it on Bitcoin, trade it on Robinhood Chain.";
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: card, width: 1200, height: 630 }], type: "website" },
    twitter: { card: "summary_large_image", title, description, images: [card] },
  };
}

/** Landing spot for shared Rune cards: the card itself and the two ways forward. */
export default async function RunePage({ params }: Props) {
  const rune = await runeFrom(params);
  return (
    <section data-theme="dark" className="relative -mt-16 min-h-[100svh] bg-[#020306] px-4 pt-28 pb-24 text-fg sm:px-8">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="font-mono text-xs text-btc-ink">A Bitcoin Rune, named on Blockrise</p>
          <h1 className="font-display mt-4 text-[40px] leading-[1.02] font-medium tracking-[-0.03em] break-words sm:text-[64px]">{rune}</h1>
          <p className="mt-6 max-w-md text-lg leading-7 text-fg-2">Born on Bitcoin. Built to rise. Etch it on Bitcoin, keep the premine in a custody anyone can count, and trade it on Robinhood Chain.</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href={`/launch?name=${encodeURIComponent(rune)}`} variant="primary" size="lg">
              Launch {rune.length > 16 ? "this Rune" : rune}
              <ArrowRight className="size-4" strokeWidth={1.5} />
            </ButtonLink>
            <ButtonLink href="/#etch" size="lg">
              Name your own
            </ButtonLink>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG, already sized */}
        <img src={`/api/card?name=${encodeURIComponent(rune)}`} alt={`Share card for ${rune}`} width={1200} height={630} className="w-full rounded-2xl border border-line" />
      </div>
    </section>
  );
}
