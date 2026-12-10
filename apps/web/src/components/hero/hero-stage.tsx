"use client";
import { ArrowRight, Check, CircleDashed, Download, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SpaceBackdrop } from "../space-backdrop";
import { HeroScene, PlasmaFallback, useHeroMode } from "./hero-visual";
import { RuneBlock } from "../landing/rune-block";
import { Button, HudNotes, cx } from "../ui/primitives";
import { Scramble } from "../ui/scramble";
import { XLogo } from "../ui/x-logo";
import { cleanRuneName, finalRuneName } from "@/lib/rune-name";
import { SITE_URL } from "@/lib/network";

type Verdict = { ok: boolean; reason?: string; minLength?: number; height?: number };
type State = { kind: "idle" } | { kind: "checking" } | { kind: "done"; check: Verdict } | { kind: "offline" };

const IDEAS = ["BLOCKRISE•GENESIS", "ORANGE•BLOCK•ENERGY", "UNCOMMON•GOODS•CLUB", "NUMBER•GO•UP•MACHINE"];

/** Types the example names out and back while the field is empty, so the hero shows what to do before anyone touches it. */
function useDemoName(active: boolean) {
  const [demo, setDemo] = useState({ i: 0, len: IDEAS[0]!.length });
  const cur = useRef(demo);
  useEffect(() => {
    if (!active) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let { i, len } = cur.current;
    let erasing = false;
    let id = 0;
    const step = () => {
      const full = IDEAS[i]!.length;
      let wait: number;
      if (calm) {
        i = (i + 1) % IDEAS.length;
        len = IDEAS[i]!.length;
        wait = 2600;
      } else if (erasing) {
        if (len > 0) {
          len--;
          wait = 26;
        } else {
          erasing = false;
          i = (i + 1) % IDEAS.length;
          wait = 280;
        }
      } else if (len < full) {
        len++;
        erasing = len === full;
        wait = erasing ? 2400 : 70 + Math.random() * 50;
      } else {
        erasing = true;
        wait = 0;
      }
      cur.current = { i, len };
      setDemo(cur.current);
      id = window.setTimeout(step, wait);
    };
    id = window.setTimeout(step, 4500); // the first name holds while the 3D scene fades in
    return () => clearTimeout(id);
  }, [active]);
  return { text: IDEAS[demo.i]!.slice(0, demo.len), full: IDEAS[demo.i]! };
}

/** Scattered two-line mono captions, as on a mission patch. */
function Caption({ className }: { className: string }) {
  return (
    <p className={cx("label pointer-events-none absolute hidden text-[11px] leading-[1.5] text-fg/80 lg:block", className)} aria-hidden>
      Etch on Bitcoin
      <br />
      Rise on Robinhood
    </p>
  );
}

/** The hero: a Rune block forged inside Bitcoin plasma. Type a name, watch it cut into the block, etch it, post it. */
export function HeroStage({ footer }: { footer?: ReactNode }) {
  const { mode, live, onReady, onFallback } = useHeroMode();
  const stage = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [etchKey, setEtchKey] = useState(0);
  const [etched, setEtched] = useState(false);
  const name = finalRuneName(raw);
  const nameRef = useRef(name);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(Boolean(e?.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const demo = useDemoName(!raw && onScreen); // the typing re-renders the hero, so it rests while the hero is scrolled away
  const shown = name || demo.full; // the block always carries a whole, legible name; the input types the demo

  useEffect(() => {
    nameRef.current = name;
    setEtched(false);
    if (!name) return setState({ kind: "idle" });
    setState({ kind: "checking" });
    const ac = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/launches/check?name=${encodeURIComponent(name)}`, { signal: ac.signal })
        .then(async (r) => (r.status >= 500 ? setState({ kind: "offline" }) : setState({ kind: "done", check: (await r.json()) as Verdict })))
        .catch((e: Error) => e.name !== "AbortError" && setState({ kind: "offline" }));
    }, 450);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [name]);

  useEffect(() => {
    if (window.location.hash === "#etch") input.current?.focus({ preventScroll: true });
  }, []);

  const etch = useCallback(() => {
    const n = name || demo.full;
    if (!name) setRaw(n);
    setEtchKey((k) => k + 1);
    window.setTimeout(() => nameRef.current === n && setEtched(true), 1100);
  }, [name, demo.full]);

  const open = state.kind === "done" && state.check.ok;
  const shareUrl = `${SITE_URL}/rune/${encodeURIComponent(name)}`;
  const shareText = `Named my Rune on @BlockRiseTech: ${name}\n\nBorn on Bitcoin. Built to rise.`;

  return (
    <>
      <SpaceBackdrop local />
      <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,#000_70%,transparent)]" aria-hidden>
        <PlasmaFallback className={cx("transition-opacity duration-1000", live && "opacity-0")} />
        {mode === "3d" && (
          <div className={cx("absolute inset-0 transition-opacity duration-1000 ease-out-soft", live ? "opacity-100" : "opacity-0")}>
            <HeroScene anchor={stage} name={shown} etchKey={etchKey} onTap={etch} onReady={onReady} onFallback={onFallback} />
          </div>
        )}
      </div>
      <Caption className="top-[12%] right-[30%]" />
      <Caption className="top-[47%] left-8" />
      <Caption className="top-[36%] right-[5%]" />

      <div className="pointer-events-none relative mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-[2560px] flex-col px-4 pb-24 sm:px-8 lg:min-h-[calc(100svh-72px)] lg:pb-28">
        <div className="pt-8 sm:pt-12 lg:pt-[6vh]">
          <p className="label flex items-center gap-3">
            <span className="text-btc-ink">Bitcoin Runes</span>
            <span className="h-px w-6 bg-line-2" />
            <span className="text-rh-ink">Robinhood Chain</span>
          </p>
          <h1 className="font-display mt-5 text-[min(8.6vw,132px)] leading-[0.92] text-fg drop-shadow-[0_2px_24px_rgba(0,0,0,0.35)] lg:text-[min(6.1vw,132px)]">
            <Scramble text={"Born on Bitcoin.\nBuilt to rise."} duration={1200} />
          </h1>
        </div>

        {/* The stage the 3D orb and block are framed in; in flow on phones, floating center-right on desktop */}
        <div ref={stage} className="relative mt-4 h-[38svh] min-h-[260px] lg:absolute lg:top-[16%] lg:right-[24%] lg:bottom-[14%] lg:left-[30%] lg:mt-0 lg:h-auto">
          <DomStage hidden={live} name={shown} etchKey={etchKey} etched={etched} onTap={etch} />
          <p className="label absolute -bottom-2 left-1/2 hidden -translate-x-1/2 text-[11px] whitespace-nowrap text-fg-3 lg:block">[ tap the block to etch · drag to spin ]</p>
        </div>

        <div className="mt-auto grid items-end gap-10 lg:grid-cols-[1fr_minmax(0,500px)]">
          <div className="hidden [@media(min-width:1280px)_and_(min-height:820px)]:block">
            <HudNotes
              className="grid max-w-xs"
              notes={[
                ["Name", "A–Z · • spacers · 26 max"],
                ["Lock-in", "6-block commitment"],
                ["Reveal", "Premine → custody"],
                ["Market", "Opens after reserve check"],
              ]}
            />
          </div>
          <div className="pointer-events-auto relative isolate lg:col-start-2">
            <div className="pointer-events-none absolute -inset-x-20 -inset-y-16 -z-10 bg-[radial-gradient(closest-side,rgba(8,7,6,0.88),rgba(8,7,6,0.6)_55%,transparent)]" aria-hidden />
            <p className="max-w-[30rem] text-[19px] leading-[1.35] font-medium tracking-[-0.01em] text-fg sm:text-[22px]">Blockrise turns a Bitcoin Rune into a live market on Robinhood Chain. It starts with a name.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                etch();
              }}
              className="mt-6 flex h-14 w-full items-center gap-2 rounded-md border border-line-2 bg-bg/85 pr-1.5 pl-4 transition-[border-color,box-shadow] duration-200 ease-out-soft focus-within:border-btc/70 focus-within:shadow-[0_0_0_4px_rgba(244,104,6,0.14)]"
            >
              <span aria-hidden className="font-mono text-base text-btc-ink">
                ›
              </span>
              <label htmlFor="etch-name" className="sr-only">
                Rune name
              </label>
              <input
                id="etch-name"
                ref={input}
                value={raw}
                onChange={(e) => setRaw(cleanRuneName(e.target.value))}
                placeholder={demo.text}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={60}
                enterKeyHint="go"
                className="font-display h-full min-w-0 flex-1 bg-transparent text-[17px] text-fg uppercase outline-none placeholder:text-fg-3 focus-visible:outline-none sm:text-[19px]"
              />
              <Chip state={state} />
              <Button type="submit" variant="primary" size="md" className="h-11 shrink-0 px-5">
                Etch it
              </Button>
            </form>
            <div className="mt-4 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2" aria-live="polite">
              {etched ? (
                <>
                  <a
                    href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-fg px-4 text-sm font-medium text-bg transition-[filter] duration-150 hover:brightness-90"
                  >
                    <XLogo />
                    Post it on X
                  </a>
                  <Link href={`/launch?name=${encodeURIComponent(name)}`} className="inline-flex h-10 items-center gap-2 rounded-md border border-line-2 px-4 text-sm font-medium text-fg transition-colors duration-150 hover:border-fg/55 hover:bg-fg/[0.05]">
                    Launch it for real
                    <ArrowRight className="size-4" strokeWidth={1.5} />
                  </Link>
                  <a href={`/api/card?name=${encodeURIComponent(name)}`} download={`${name}.png`} aria-label="Save card" className="inline-flex h-10 items-center gap-2 text-sm text-fg-2 transition-colors duration-150 hover:text-fg">
                    <Download className="size-4" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Save card</span>
                  </a>
                </>
              ) : (
                <Detail state={state} launch={open || state.kind === "offline" ? `/launch?name=${encodeURIComponent(name)}` : null} />
              )}
            </div>
            {footer && <div className="mt-4">{footer}</div>}
          </div>
        </div>
      </div>
    </>
  );
}

/** Same composition without WebGL: the CSS block at the heart of the CSS plasma. */
function DomStage({ hidden, name, etchKey, etched, onTap }: { hidden: boolean; name: string; etchKey: number; etched: boolean; onTap: () => void }) {
  return (
    <div className={cx("absolute inset-0 grid place-items-center transition-opacity duration-700 ease-out-soft", hidden && "opacity-0")} aria-hidden>
      <div className={cx("w-[min(44vw,210px)] lg:w-[min(16vw,250px)]", !hidden && "pointer-events-auto")} onClick={onTap}>
        <RuneBlock name={name} placeholder={name} sweep={etchKey} etched={etched} />
      </div>
    </div>
  );
}

function Chip({ state }: { state: State }) {
  if (state.kind === "checking") return <LoaderCircle className="size-4 shrink-0 animate-spin text-fg-3" strokeWidth={1.5} />;
  if (state.kind !== "done") return null;
  const ok = state.check.ok;
  return (
    <span className={cx("label hidden shrink-0 items-center gap-1.5 sm:inline-flex", ok ? "text-rh-ink" : "text-warn")}>
      <span className={cx("size-1.5 rounded-full", ok ? "bg-rh shadow-[0_0_8px_rgba(164,201,36,0.8)]" : "bg-warn")} />
      {ok ? "open" : /etched/i.test(state.check.reason ?? "") ? "taken" : "locked"}
    </span>
  );
}

function Detail({ state, launch }: { state: State; launch: string | null }) {
  const go = launch && (
    <Link href={launch} className="group inline-flex items-center gap-1 text-sm text-fg-2 transition-colors duration-150 hover:text-fg">
      Launch it for real
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
    </Link>
  );
  if (state.kind === "idle")
    return (
      <>
        <p className="label text-fg-3">A–Z · space adds a • · Enter to etch</p>
        <Link href="/markets" className="group inline-flex h-10 items-center gap-2 rounded-md border border-line-2 px-4 text-sm font-medium text-fg transition-colors duration-150 hover:border-fg/55 hover:bg-fg/[0.05]">
          Explore Markets
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
        </Link>
      </>
    );
  if (state.kind === "checking") return <p className="label text-fg-3">Checking Bitcoin and the Runes index</p>;
  if (state.kind === "offline")
    return (
      <>
        <p className="flex items-center gap-2 text-sm text-fg-2">
          <CircleDashed className="size-4 text-fg-3" strokeWidth={1.5} />
          Bitcoin check reconnects in a moment. Etch the preview now.
        </p>
        {go}
      </>
    );
  const c = state.check;
  return (
    <>
      <p className={cx("flex items-center gap-2 text-sm", c.ok ? "text-rh-ink" : "text-warn")}>
        {c.ok ? <Check className="size-4" strokeWidth={1.5} /> : <CircleDashed className="size-4" strokeWidth={1.5} />}
        {c.ok ? "Open to etch" : c.reason}
      </p>
      {c.height && c.minLength ? (
        <p className="num font-mono text-xs text-fg-3">
          {c.minLength}+ letters unlocked at block {c.height.toLocaleString("en-US")}
        </p>
      ) : null}
      {go}
    </>
  );
}
