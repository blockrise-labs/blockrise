"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";
import { Check, CircleAlert, ImageUp, LoaderCircle } from "lucide-react";
import { MAX_DIVISIBILITY } from "@blockrise/shared";
import { WalletButton } from "../wallet-button";
import { Button, Meta, cx } from "../ui/primitives";
import { NET } from "@/lib/network";
import { fmtEth } from "@/lib/format";

type Check = { ok: boolean; reason?: string; minLength?: number; height?: number; feeRate?: number; commitSats?: number; ethWei?: string; spaced?: string };

const field = "h-11 w-full rounded-[10px] border border-line bg-bg px-3 text-[15px] text-fg outline-none transition-colors placeholder:text-fg-3 focus:border-line-2";

export function LaunchForm({ initialName = "" }: { initialName?: string }) {
  const router = useRouter();
  const { address } = useAccount();
  const [v, setV] = useState({ name: initialName, ticker: "", supply: "21000000", divisibility: "0", symbol: "", refundBtcAddress: "", description: "", website: "", xUrl: "", logo: "" });
  const [payWith, setPayWith] = useState<"btc" | "eth">("btc");
  const [uploading, setUploading] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState<{ field?: string; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const r = await fetch("/api/media", { method: "POST", body });
      const j = (await r.json()) as { logo?: string; error?: string };
      if (!r.ok || !j.logo) throw new Error(j.error ?? "Upload failed");
      setV((s) => ({ ...s, logo: j.logo! }));
    } catch (e) {
      setErr({ field: "logo", text: (e as Error).message });
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    const name = v.name.trim();
    if (!name) return setCheck(null);
    setChecking(true);
    const ac = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/launches/check?name=${encodeURIComponent(name)}`, { signal: ac.signal })
        .then((r) => r.json() as Promise<Check>)
        .then(setCheck)
        .catch(() => {})
        .finally(() => setChecking(false));
    }, 450);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [v.name]);

  const preview = useMemo(() => {
    try {
      return BigInt(v.supply || "0") > 0n ? BigInt(v.supply).toLocaleString("en-US") : null;
    } catch {
      return null;
    }
  }, [v.supply]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!address) return;
    setSending(true);
    setErr(null);
    try {
      const r = await fetch("/api/launches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...v, symbol: v.symbol || undefined, creatorEvm: address, payWith: ethOn ? "eth" : "btc", refundBtcAddress: ethOn ? "" : v.refundBtcAddress }),
      });
      const j = (await r.json()) as { id?: string; error?: string; field?: string };
      if (!r.ok || !j.id) throw Object.assign(new Error(j.error ?? "Launch failed"), { field: j.field });
      router.push(`/launch/${j.id}`);
    } catch (e) {
      setErr({ text: (e as Error).message, field: (e as { field?: string }).field });
      setSending(false);
    }
  }

  const nameState = !v.name.trim() ? null : checking ? "checking" : check?.ok ? "ok" : "bad";
  // The ETH option shows only while the float can cover it and the price feed answers.
  const ethOn = payWith === "eth" && Boolean(check?.ethWei);

  return (
    <form onSubmit={submit} className="grid gap-5">
      <div>
        <label htmlFor="name" className="text-sm text-fg">Rune name</label>
        <div className="relative mt-2">
          <input id="name" value={v.name} onChange={set("name")} placeholder="BLOCKRISE•GENESIS•RUNE" autoComplete="off" spellCheck={false} className={cx(field, "pr-10 font-mono uppercase")} />
          <span className="absolute top-1/2 right-3 -translate-y-1/2">
            {nameState === "checking" && <LoaderCircle className="size-4 animate-spin text-fg-3" strokeWidth={1.5} />}
            {nameState === "ok" && <Check className="size-4 text-rh-ink" strokeWidth={1.5} />}
            {nameState === "bad" && <CircleAlert className="size-4 text-warn" strokeWidth={1.5} />}
          </span>
        </div>
        <p className={cx("mt-2 font-mono text-xs", nameState === "bad" ? "text-warn" : "text-fg-3")}>
          {nameState === "bad" && check?.reason
            ? check.reason
            : nameState === "ok" && check?.spaced
              ? `${check.spaced} is open on Bitcoin ${NET.btcNetwork}`
              : `Letters A to Z, use • or . as spacers${check?.minLength ? ` · at least ${check.minLength} letters at block ${check.height?.toLocaleString("en-US")}` : ""}`}
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="ticker" className="text-sm text-fg">Ticker</label>
          <input id="ticker" value={v.ticker} onChange={set("ticker")} placeholder="RISE" maxLength={10} className={cx(field, "mt-2 font-mono uppercase")} />
          <p className="mt-2 font-mono text-xs text-fg-3">Shown on the ERC-20 and in markets</p>
        </div>
        <div>
          <label htmlFor="symbol" className="text-sm text-fg">Symbol</label>
          <input id="symbol" value={v.symbol} onChange={set("symbol")} placeholder="¤" maxLength={2} className={cx(field, "mt-2 font-mono")} />
          <p className="mt-2 font-mono text-xs text-fg-3">One character written into the etching</p>
        </div>
        <div>
          <label htmlFor="supply" className="text-sm text-fg">Supply</label>
          <input id="supply" value={v.supply} onChange={(e) => /^\d{0,21}$/.test(e.target.value) && set("supply")(e)} inputMode="numeric" className={cx(field, "num mt-2 font-mono")} />
          <p className="mt-2 font-mono text-xs text-fg-3">{preview ? `${preview} whole Runes, all premined to custody` : "Whole Runes, all premined to custody"}</p>
        </div>
        <div>
          <label htmlFor="div" className="text-sm text-fg">Divisibility</label>
          <select id="div" value={v.divisibility} onChange={set("divisibility")} className={cx(field, "mt-2 font-mono")}>
            {Array.from({ length: MAX_DIVISIBILITY + 1 }, (_, i) => (
              <option key={i} value={i}>
                {i} {i === 0 ? "· whole units" : `· ${i} decimals`}
              </option>
            ))}
          </select>
          <p className="mt-2 font-mono text-xs text-fg-3">Decimal places a Rune can be split into</p>
        </div>
      </div>

      {check?.ethWei && (
        <div role="radiogroup" aria-label="Pay the etching with" className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-bg p-1">
          {(["btc", "eth"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={payWith === k}
              onClick={() => setPayWith(k)}
              className={cx("h-10 rounded-[9px] font-mono text-sm transition-colors", payWith === k ? (k === "btc" ? "bg-btc text-[#140800]" : "bg-rh text-[#10140a]") : "text-fg-3 hover:text-fg")}
            >
              Pay with {k.toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {!ethOn && (
      <div>
        <label htmlFor="refund" className="text-sm text-fg">Refund address · Bitcoin {NET.btcNetwork}</label>
        <input id="refund" value={v.refundBtcAddress} onChange={set("refundBtcAddress")} placeholder={NET.btcNetwork === "testnet4" ? "tb1q…" : "bc1q…"} spellCheck={false} className={cx(field, "mt-2 font-mono")} />
        <p className="mt-2 font-mono text-xs text-fg-3">If the commit never confirms, or the name is taken first, the payment comes back here</p>
      </div>
      )}

      <div className="grid gap-5 border-t border-line pt-5 sm:grid-cols-[96px_1fr]">
        <label className="group relative grid aspect-square cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-line-2 bg-bg transition-colors hover:border-btc">
          {v.logo ? (
            <img src={`/api/media/${v.logo}`} alt="Logo preview" className="size-full object-cover" />
          ) : uploading ? (
            <LoaderCircle className="size-5 animate-spin text-fg-3" strokeWidth={1.5} />
          ) : (
            <ImageUp className="size-5 text-fg-3 transition-colors group-hover:text-btc-ink" strokeWidth={1.5} />
          )}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Upload logo" onChange={(e) => void upload(e.target.files?.[0])} />
        </label>
        <div>
          <label htmlFor="desc" className="text-sm text-fg">Story</label>
          <textarea id="desc" value={v.description} onChange={set("description")} maxLength={280} rows={3} placeholder="What this Rune stands for, in one breath" className={cx(field, "mt-2 h-auto resize-none py-2.5")} />
          <p className="mt-2 font-mono text-xs text-fg-3">{v.description.length}/280 · logo PNG, JPEG or WebP up to 2 MB</p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="web" className="text-sm text-fg">Website</label>
          <input id="web" value={v.website} onChange={set("website")} placeholder="https://" spellCheck={false} className={cx(field, "mt-2 font-mono")} />
        </div>
        <div>
          <label htmlFor="x" className="text-sm text-fg">X profile</label>
          <input id="x" value={v.xUrl} onChange={set("xUrl")} placeholder="https://x.com/yourrune" spellCheck={false} className={cx(field, "mt-2 font-mono")} />
        </div>
        <p className="font-mono text-xs leading-5 text-fg-3 sm:col-span-2">Name, ticker, story, website and the token&apos;s future address are inscribed on Bitcoin in the same reveal that etches the Rune.</p>
      </div>

      <div className="flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Meta>{ethOn ? "Etching paid in ETH" : "Commit payment"}</Meta>
          <p className="num mt-1 font-mono text-[15px] text-fg">
            {ethOn && check?.ethWei
              ? `≈ ${fmtEth(check.ethWei, 8)} ETH · one tx on ${NET.chain.name}`
              : check?.commitSats
                ? `${check.commitSats.toLocaleString("en-US")} sats · ${check.feeRate} sat/vB`
                : "Quoted from the live fee market"}
          </p>
        </div>
        {address ? (
          <Button type="submit" variant="primary" size="lg" disabled={sending || nameState !== "ok" || !v.ticker || (!ethOn && !v.refundBtcAddress)}>
            {sending ? (ethOn ? "Locking the ETH quote" : "Preparing commit address") : "Create launch"}
          </Button>
        ) : (
          <WalletButton size="lg" />
        )}
      </div>
      {err && <p className="text-sm text-warn" role="alert">{err.field ? `${err.field}: ` : ""}{err.text}</p>}
    </form>
  );
}
