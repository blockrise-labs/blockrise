"use client";
import { ArrowRight, Check, CircleDashed, Download, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { HeroScene, StarField, useHeroMode } from "./hero-visual";
import { RuneBlock } from "../landing/rune-block";
import { Button, HudNotes, cx } from "../ui/primitives";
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
    id = window.setTimeout(step, 4500); // the brand name holds longer on first load, while the 3D scene fades in
    return () => clearTimeout(id);
  }, [active]);
  return { text: IDEAS[demo.i]!.slice(0, demo.len), full: IDEAS[demo.i]! };
}

/** The hero: type a Rune name, watch it cut into the block and fill the sky, etch it, post it. */
export function HeroStage({ footer }: { footer: ReactNode }) {
  const { mode, live, onReady, onFallback } = useHeroMode();
  const stage = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [etchKey, setEtchKey] = useState(0);
  const [etched, setEtched] = useState(false);
  const name = finalRuneName(raw);
  const nameRef = useRef(name);
  const demo = useDemoName(!raw);
  const shown = name || demo.text;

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
      <div className="absolute inset-0" aria-hidden>
        <StarField className={cx("transition-opacity duration-700", live && "opacity-0")} />
        {mode === "3d" && (
          <div className={cx("absolute inset-0 transition-opacity duration-700 ease-out-soft", live ? "opacity-100" : "opacity-0")}>
            <HeroScene anchor={stage} name={shown} ghost={!name} etchKey={etchKey} onTap={etch} onReady={onReady} onFallback={onFallback} />
          </div>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#020306] to-transparent" />

      <div className="pointer-events-none relative mx-auto flex w-full max-w-[2560px] flex-1 flex-col px-4 sm:px-8">
        <div ref={stage} className="relative min-h-[260px] flex-1">
          <DomStage hidden={live} name={shown} ghost={!name} etchKey={etchKey} etched={etched} onTap={etch} />
          <div className="absolute bottom-10 left-0 hidden [@media(min-width:1280px)_and_(min-height:820px)]:block">
            <HudNotes
              className="grid"
              notes={[
                ["Name", "A–Z · • spacers · 26 max"],
                ["Lock-in", "6-block commitment"],
                ["Reveal", "Premine → custody"],
                ["Market", "Opens after reserve check"],
              ]}
            />
          </div>
          <p className="absolute right-0 bottom-10 hidden font-mono text-[11px] text-fg-3 [@media(min-width:1280px)_and_(min-height:820px)]:block">[ tap the block to etch · drag to spin ]</p>
        </div>

        <div className="pointer-events-auto relative mx-auto w-full max-w-[720px] pt-2 text-center">
          <p className="flex items-center justify-center gap-3 font-mono text-xs">
            <span className="text-btc-ink">Bitcoin Runes</span>
            <span className="text-fg-3">×</span>
            <span className="text-rh-ink">Robinhood Chain</span>
          </p>
          <h1 className="font-display mt-4 text-[40px] leading-[1.02] font-medium tracking-[-0.022em] text-fg sm:text-[52px] lg:text-[60px]">
            Born on Bitcoin. <br className="sm:hidden" />
            Built to <span className="text-btc-ink">rise.</span>
          </h1>
          <p className="mx-auto mt-3 max-w-[42rem] text-[15px] leading-6 text-fg-2 sm:text-base">Launch Bitcoin Runes and trade them on Robinhood Chain. It starts with a name.</p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              etch();
            }}
            className="mx-auto mt-6 flex h-14 w-full max-w-[620px] items-center gap-2 rounded-2xl border border-line-2 bg-[#0a0c12]/80 pr-1.5 pl-4 backdrop-blur-md transition-[border-color,box-shadow] duration-200 ease-out-soft focus-within:border-btc/60 focus-within:shadow-[0_0_0_4px_rgba(244,104,6,0.12)] sm:h-16 sm:pl-5"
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
              className="font-display h-full min-w-0 flex-1 bg-transparent text-[20px] tracking-[0.01em] text-fg uppercase outline-none placeholder:text-fg-3 focus-visible:outline-none sm:text-[24px]"
            />
            <Chip state={state} />
            <Button type="submit" variant="primary" size="lg" className="h-11 shrink-0 sm:h-12">
              Etch it
            </Button>
          </form>

          <div className="mt-4 flex min-h-11 flex-wrap items-center justify-center gap-x-3 gap-y-2 sm:gap-x-5" aria-live="polite">
            {etched ? (
              <>
                <a
                  href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-fg px-3.5 text-sm font-medium text-bg sm:px-4 transition-[filter] duration-150 hover:brightness-90"
                >
                  <XLogo />
                  Post it on X
                </a>
                <Link href={`/launch?name=${encodeURIComponent(name)}`} className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line-2 bg-raised/60 px-3.5 text-sm sm:px-4 font-medium text-fg transition-colors duration-150 hover:bg-raised-2">
                  Launch it for real
                  <ArrowRight className="size-4" strokeWidth={1.5} />
                </Link>
                <a
                  href={`/api/card?name=${encodeURIComponent(name)}`}
                  download={`${name}.png`}
                  aria-label="Save card"
                  className="inline-flex h-10 items-center gap-2 text-sm text-fg-2 transition-colors duration-150 hover:text-fg"
                >
                  <Download className="size-4" strokeWidth={1.5} />
                  <span className="hidden sm:inline">Save card</span>
                </a>
              </>
            ) : (
              <Detail state={state} launch={open || state.kind === "offline" ? `/launch?name=${encodeURIComponent(name)}` : null} />
            )}
          </div>
        </div>

        <div className="pointer-events-auto relative mt-8 mb-5">{footer}</div>
      </div>
    </>
  );
}

/** Same composition without WebGL: the giant name, the horizon and the CSS block. */
function DomStage({ hidden, name, ghost, etchKey, etched, onTap }: { hidden: boolean; name: string; ghost: boolean; etchKey: number; etched: boolean; onTap: () => void }) {
  const len = Math.max(5, name.length);
  return (
    <div className={cx("absolute inset-0 transition-opacity duration-700 ease-out-soft", hidden && "opacity-0")} aria-hidden>
      <p
        className="font-display absolute inset-x-0 top-[30%] -translate-y-1/2 text-center leading-none font-semibold whitespace-nowrap text-[#f4ece0]"
        style={{ fontSize: `min(${(150 / len).toFixed(2)}vw, 168px)`, opacity: ghost ? 0.4 : 0.9 }}
      >
        {name}
      </p>
      <div className="absolute top-[98%] left-1/2 aspect-square w-[260vw] -translate-x-1/2 rounded-full border-t-2 border-[#c9f04a] bg-[#05070a] shadow-[0_0_80px_8px_rgba(164,201,36,0.4)]" />
      <div className={cx("absolute bottom-[6%] left-1/2 w-[min(56vw,230px)] -translate-x-1/2", !hidden && "pointer-events-auto")} onClick={onTap}>
        <RuneBlock name={ghost ? "" : name} placeholder={name} sweep={etchKey} etched={etched} />
      </div>
    </div>
  );
}

function Chip({ state }: { state: State }) {
  if (state.kind === "checking") return <LoaderCircle className="size-4 shrink-0 animate-spin text-fg-3" strokeWidth={1.5} />;
  if (state.kind !== "done") return null;
  const ok = state.check.ok;
  return (
    <span className={cx("hidden shrink-0 items-center gap-1.5 font-mono text-xs sm:inline-flex", ok ? "text-rh-ink" : "text-warn")}>
      <span className={cx("size-1.5 rounded-full", ok ? "bg-rh" : "bg-warn")} />
      {ok ? "open" : /etched/i.test(state.check.reason ?? "") ? "taken" : "locked"}
    </span>
  );
}

function Detail({ state, launch }: { state: State; launch: string | null }) {
  const go = launch && (
    <Link href={launch} className="inline-flex items-center gap-1 text-sm text-fg-2 transition-colors duration-150 hover:text-fg">
      Launch it for real
      <ArrowRight className="size-3.5" strokeWidth={1.5} />
    </Link>
  );
  if (state.kind === "idle")
    return (
      <>
        <p className="font-mono text-xs text-fg-3">A–Z · space adds a • · Enter to etch</p>
        <Link href="/markets" className="inline-flex items-center gap-1 text-sm text-fg-2 transition-colors duration-150 hover:text-fg">
          Explore Markets
          <ArrowRight className="size-3.5" strokeWidth={1.5} />
        </Link>
      </>
    );
  if (state.kind === "checking")
    return <p className="font-mono text-xs text-fg-3">Checking Bitcoin and the Runes index</p>;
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
