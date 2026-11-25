"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { erc20Abi, formatUnits, maxUint256, parseUnits, type Address } from "viem";
import { useAccount, useBalance, useBlockNumber, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { BPS, quoteBuy as mirrorBuy, quoteSell as mirrorSell, type CurveState } from "@blockrise/shared";
import { CURVE, WETH, blockriseCurveAbi, txError } from "@/lib/contracts";
import { fmtEth, fmtPct, fmtTokens } from "@/lib/format";
import { NET } from "@/lib/network";
import { WalletButton } from "../wallet-button";
import { Button, Meta, cx } from "../ui/primitives";

const QUOTE_TTL_MS = 30_000;
const DEADLINE_S = 120n;
const SLIPPAGES = [50n, 100n, 200n];

type Side = "buy" | "sell";

export function TradePanel({ token, ticker, feeBps }: { token: Address; ticker: string; feeBps: number }) {
  const { address, chainId } = useAccount();
  const qc = useQueryClient();
  const router = useRouter();
  const client = usePublicClient();
  const [side, setSide] = useState<Side>("buy");
  const [useEth, setUseEth] = useState(true);
  const [raw, setRaw] = useState("");
  const [slip, setSlip] = useState(100n);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string; hash?: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const { data: block } = useBlockNumber({ watch: { enabled: true, pollingInterval: 4000 } });
  const wrongChain = Boolean(address) && chainId !== NET.chain.id;

  const amount = useMemo(() => {
    try {
      return raw && Number(raw) > 0 ? parseUnits(raw as `${number}`, 18) : 0n;
    } catch {
      return 0n;
    }
  }, [raw]);

  const market = useReadContract({ address: CURVE, abi: blockriseCurveAbi, functionName: "markets", args: [token], query: { refetchInterval: 8000 } });
  const ethBal = useBalance({ address, query: { enabled: Boolean(address), refetchInterval: 10_000 } });
  const wethBal = useReadContract({ address: WETH, abi: erc20Abi, functionName: "balanceOf", args: [address!], query: { enabled: Boolean(address), refetchInterval: 10_000 } });
  const tokBal = useReadContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [address!], query: { enabled: Boolean(address), refetchInterval: 10_000 } });
  const wethAllow = useReadContract({ address: WETH, abi: erc20Abi, functionName: "allowance", args: [address!, CURVE!], query: { enabled: Boolean(address && CURVE) } });
  const tokAllow = useReadContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [address!, CURVE!], query: { enabled: Boolean(address && CURVE) } });

  const buyQ = useReadContract({ address: CURVE, abi: blockriseCurveAbi, functionName: "quoteBuy", args: [token, amount], query: { enabled: side === "buy" && amount > 0n, refetchInterval: 10_000 } });
  const sellQ = useReadContract({ address: CURVE, abi: blockriseCurveAbi, functionName: "quoteSell", args: [token, amount], query: { enabled: side === "sell" && amount > 0n, refetchInterval: 10_000 } });
  const q = side === "buy" ? buyQ : sellQ;
  const quoteAge = q.dataUpdatedAt ? now - q.dataUpdatedAt : Infinity;
  const stale = amount > 0n && quoteAge > QUOTE_TTL_MS;

  const state: CurveState | null = market.data
    ? { virtualWeth: market.data[0], virtualToken: market.data[1], realWeth: market.data[2], tokensLeft: market.data[3], lpTokens: market.data[4], target: market.data[5], feeBps: BigInt(feeBps) }
    : null;
  const status = market.data?.[7];
  const trading = status === 1;

  const out = side === "buy" ? (buyQ.data?.[0] ?? 0n) : (sellQ.data?.[0] ?? 0n);
  const fee = side === "buy" ? (buyQ.data?.[2] ?? 0n) : (sellQ.data?.[1] ?? 0n);
  const used = side === "buy" ? (buyQ.data?.[1] ?? amount) : amount;
  const capped = side === "buy" && buyQ.data !== undefined && used < amount;
  const impact = state && amount > 0n ? (side === "buy" ? mirrorBuy(state, amount).impactBps : mirrorSell(state, amount).impactBps) : 0n;
  const minOut = (out * (BPS - slip)) / BPS;

  const balance = side === "buy" ? (useEth ? ethBal.data?.value : wethBal.data) : tokBal.data;
  const insufficient = balance !== undefined && amount > balance;
  const needsApproval = side === "buy" ? !useEth && (wethAllow.data ?? 0n) < used : (tokAllow.data ?? 0n) < amount;

  const { writeContractAsync } = useWriteContract();

  async function run(label: string, fn: () => Promise<`0x${string}`>) {
    setBusy(label);
    setMsg(null);
    try {
      const hash = await fn();
      setBusy(`${label} · confirming`);
      const r = await client!.waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("Transaction reverted");
      await qc.invalidateQueries();
      return hash;
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    const curve = CURVE;
    const weth = WETH;
    if (!curve || !weth || !client) return;
    try {
      if (needsApproval) {
        await run("Approving", () =>
          writeContractAsync({ address: side === "buy" ? weth : token, abi: erc20Abi, functionName: "approve", args: [curve, maxUint256] }),
        );
        return;
      }
      const deadline = BigInt(Math.floor(Date.now() / 1000)) + DEADLINE_S;
      const hash = await run(side === "buy" ? "Buying" : "Selling", () =>
        side === "buy"
          ? useEth
            ? writeContractAsync({ address: curve, abi: blockriseCurveAbi, functionName: "buyWithEth", args: [token, minOut, deadline], value: amount })
            : writeContractAsync({ address: curve, abi: blockriseCurveAbi, functionName: "buy", args: [token, amount, minOut, deadline] })
          : writeContractAsync({ address: curve, abi: blockriseCurveAbi, functionName: "sell", args: [token, amount, minOut, deadline, useEth] }),
      );
      setRaw("");
      setMsg({ tone: "ok", text: side === "buy" ? `Bought ${fmtTokens(out)} ${ticker}` : `Sold for ${fmtEth(out)} ${useEth ? "ETH" : "WETH"}`, hash });
      router.refresh();
    } catch (e) {
      setMsg({ tone: "err", text: txError(e) });
    }
  }

  async function graduate() {
    const curve = CURVE;
    if (!curve) return;
    try {
      const hash = await run("Graduating", () => writeContractAsync({ address: curve, abi: blockriseCurveAbi, functionName: "graduate", args: [token] }));
      setMsg({ tone: "ok", text: "Graduated to Uniswap V2", hash });
      router.refresh();
    } catch (e) {
      setMsg({ tone: "err", text: txError(e) });
    }
  }

  const payLabel = side === "buy" ? (useEth ? "ETH" : "WETH") : ticker;
  const getLabel = side === "buy" ? ticker : useEth ? "ETH" : "WETH";

  let cta = side === "buy" ? `Buy ${ticker}` : `Sell ${ticker}`;
  let disabled = !trading || amount === 0n || Boolean(busy);
  if (busy) cta = busy;
  else if (!trading) cta = status === 2 ? "Curve complete" : "Market closed";
  else if (amount === 0n) cta = "Enter an amount";
  else if (insufficient) {
    cta = `Not enough ${payLabel}`;
    disabled = true;
  } else if (stale) cta = "Refresh quote";
  else if (needsApproval) cta = `Approve ${side === "buy" ? "WETH" : ticker}`;

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-bg p-1" role="tablist">
        {(["buy", "sell"] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={side === s}
            onClick={() => {
              setSide(s);
              setRaw("");
              setMsg(null);
            }}
            className={cx("h-9 rounded-lg text-sm capitalize transition-colors duration-150", side === s ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]" : "text-fg-3 hover:text-fg")}
          >
            {s}
          </button>
        ))}
      </div>

      {status === 2 ? (
        <div className="mt-4 rounded-xl border border-line bg-bg p-4">
          <p className="text-sm text-fg">The curve hit its target</p>
          <p className="mt-1 text-xs leading-5 text-fg-3">Anyone can trigger graduation. It seeds the Uniswap V2 pool at the curve&apos;s closing price and burns the LP tokens.</p>
          <div className="mt-4">{address ? <Button variant="primary" className="w-full" disabled={Boolean(busy) || wrongChain} onClick={graduate}>{busy ?? "Graduate to Uniswap V2"}</Button> : <WalletButton size="md" />}</div>
        </div>
      ) : (
        <>
          <div className="mt-4 rounded-xl border border-line bg-bg p-3 focus-within:border-line-2">
            <div className="flex items-center justify-between">
              <Meta>You pay</Meta>
              {balance !== undefined && (
                <button type="button" className="font-mono text-xs text-fg-3 hover:text-fg" onClick={() => setRaw(formatUnits(side === "buy" && useEth ? (balance > 200_000_000_000_000n ? balance - 200_000_000_000_000n : 0n) : balance, 18))}>
                  Balance {side === "sell" ? fmtTokens(balance) : fmtEth(balance)}
                </button>
              )}
            </div>
            <div className="mt-2 flex items-center gap-3">
              <input
                inputMode="decimal"
                value={raw}
                onChange={(e) => /^\d*\.?\d{0,18}$/.test(e.target.value) && setRaw(e.target.value)}
                placeholder="0.0"
                aria-label={`Amount in ${payLabel}`}
                className="num min-w-0 flex-1 bg-transparent font-mono text-2xl text-fg outline-none placeholder:text-fg-3"
              />
              {side === "buy" ? (
                <AssetToggle value={useEth} onChange={setUseEth} />
              ) : (
                <span className="rounded-lg border border-line px-2.5 py-1 font-mono text-sm text-fg-2">{ticker}</span>
              )}
            </div>
          </div>

          <div className="mt-2 rounded-xl border border-line bg-bg p-3">
            <div className="flex items-center justify-between">
              <Meta>You receive · at least {amount > 0n && out > 0n ? (side === "buy" ? fmtTokens(minOut) : fmtEth(minOut)) : "after quote"}</Meta>
              {side === "sell" && <AssetToggle value={useEth} onChange={setUseEth} />}
            </div>
            <p className={cx("num mt-2 font-mono text-2xl", out > 0n ? "text-fg" : "text-fg-3")}>{out > 0n ? (side === "buy" ? fmtTokens(out) : fmtEth(out)) : "0.0"}</p>
            <Meta>{getLabel}</Meta>
          </div>

          <dl className="mt-3 space-y-1.5 px-1 font-mono text-xs">
            <Row k="Price impact" v={amount > 0n ? fmtPct(impact) : "after quote"} warn={impact > 500n} />
            <Row k={`Curve fee · ${feeBps / 100}%`} v={fee > 0n ? `${fmtEth(fee)} WETH` : "after quote"} />
            {capped && <Row k="Fills the curve" v={`uses ${fmtEth(used)} · rest refunded`} />}
            <div className="flex items-center justify-between text-fg-3">
              <dt>Slippage</dt>
              <dd className="flex gap-1">
                {SLIPPAGES.map((s) => (
                  <button key={String(s)} onClick={() => setSlip(s)} className={cx("rounded px-1.5 py-0.5 transition-colors", slip === s ? "bg-raised text-fg" : "hover:text-fg")}>
                    {Number(s) / 100}%
                  </button>
                ))}
              </dd>
            </div>
            <Row k="Quote" v={amount === 0n ? "live" : q.isFetching ? "refreshing" : stale ? "expired" : `${Math.max(0, Math.ceil((QUOTE_TTL_MS - quoteAge) / 1000))}s · blk ${block ? block.toLocaleString("en-US") : "syncing"}`} warn={stale} />
          </dl>

          <div className="mt-4">
            {!address ? (
              <WalletButton size="lg" />
            ) : wrongChain ? (
              <Button variant="secondary" size="lg" className="w-full" disabled>
                Switch wallet to {NET.chain.name}
              </Button>
            ) : (
              <Button
                variant={side === "buy" ? "buy" : "sell"}
                size="lg"
                className="w-full"
                disabled={disabled}
                onClick={() => (stale ? void q.refetch() : void submit())}
              >
                {cta}
              </Button>
            )}
          </div>
        </>
      )}
      {msg && (
        <p className={cx("mt-3 text-xs leading-5", msg.tone === "ok" ? "text-rh-ink" : "text-warn")} role="status">
          {msg.text}
          {msg.hash && (
            <>
              {" · "}
              <a className="underline underline-offset-4" href={`${NET.explorer}/tx/${msg.hash}`} target="_blank" rel="noreferrer">
                view tx
              </a>
            </>
          )}
        </p>
      )}
    </div>
  );
}

function Row({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <div className="flex items-center justify-between text-fg-3">
      <dt>{k}</dt>
      <dd className={cx("num", warn ? "text-warn" : "text-fg-2")}>{v}</dd>
    </div>
  );
}

function AssetToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <span className="flex rounded-lg border border-line p-0.5 font-mono text-xs">
      {(["ETH", "WETH"] as const).map((a) => (
        <button key={a} type="button" onClick={() => onChange(a === "ETH")} className={cx("rounded-md px-2 py-1 transition-colors", value === (a === "ETH") ? "bg-raised text-fg" : "text-fg-3 hover:text-fg")}>
          {a}
        </button>
      ))}
    </span>
  );
}
