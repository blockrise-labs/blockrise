"use client";
import { useMemo, useState } from "react";
import { erc20Abi, formatUnits, maxUint256, parseAbi, parseUnits, type Address } from "viem";
import { useAccount, useBalance, useReadContract, useWriteContract } from "wagmi";
import { WETH } from "@/lib/contracts";
import { fmtEth, fmtTokens } from "@/lib/format";
import { DEPLOYMENT, NET } from "@/lib/network";
import { TxNote } from "../tx-note";
import { useTx } from "../use-tx";
import { WalletButton } from "../wallet-button";
import { Button, Meta, cx } from "../ui/primitives";

const routerAbi = parseAbi([
  "function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[] amounts)",
  "function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline) payable returns (uint256[] amounts)",
  "function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline) returns (uint256[] amounts)",
]);
const SLIP_BPS = 100n;

/** Graduated Runes trade on the Uniswap V2 pool the curve seeded; this routes ETH <-> token through the canonical router. */
export function SwapPanel({ token, ticker }: { token: Address; ticker: string }) {
  const router = DEPLOYMENT?.dexRouter as Address | undefined;
  const { address, chainId } = useAccount();
  const [buy, setBuy] = useState(true);
  const [raw, setRaw] = useState("");
  const { busy, msg, run } = useTx();
  const { writeContractAsync } = useWriteContract();
  const amount = useMemo(() => {
    try {
      return raw && Number(raw) > 0 ? parseUnits(raw as `${number}`, 18) : 0n;
    } catch {
      return 0n;
    }
  }, [raw]);
  const path = (buy ? [WETH!, token] : [token, WETH!]) as Address[];
  const quote = useReadContract({ address: router, abi: routerAbi, functionName: "getAmountsOut", args: [amount, path], query: { enabled: Boolean(router && WETH) && amount > 0n, refetchInterval: 8000 } });
  const ethBal = useBalance({ address, query: { enabled: Boolean(address), refetchInterval: 10_000 } });
  const tokBal = useReadContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [address!], query: { enabled: Boolean(address), refetchInterval: 10_000 } });
  const allowance = useReadContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [address!, router!], query: { enabled: Boolean(address && router) } });
  const out = quote.data?.[1] ?? 0n;
  const minOut = (out * (10_000n - SLIP_BPS)) / 10_000n;
  const balance = buy ? ethBal.data?.value : tokBal.data;
  const needsApproval = !buy && (allowance.data ?? 0n) < amount;
  if (!router || !WETH) return null;

  async function submit() {
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 120);
    if (needsApproval) return run("Approving", () => writeContractAsync({ address: token, abi: erc20Abi, functionName: "approve", args: [router!, maxUint256] }), `${ticker} approved for the pool`);
    await run(
      buy ? "Buying" : "Selling",
      () =>
        buy
          ? writeContractAsync({ address: router!, abi: routerAbi, functionName: "swapExactETHForTokens", args: [minOut, path, address!, deadline], value: amount })
          : writeContractAsync({ address: router!, abi: routerAbi, functionName: "swapExactTokensForETH", args: [amount, minOut, path, address!, deadline] }),
      buy ? `Bought ${fmtTokens(out)} ${ticker}` : `Sold for ${fmtEth(out)} ETH`,
    );
    setRaw("");
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between">
        <p className="text-[15px] text-fg">Swap on Uniswap V2</p>
        <Meta>pool · 1% max slippage</Meta>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-[10px] bg-bg p-1">
        {[true, false].map((b) => (
          <button key={String(b)} onClick={() => { setBuy(b); setRaw(""); }} className={cx("h-9 rounded-lg text-sm transition-colors", buy === b ? "bg-raised text-fg" : "text-fg-3 hover:text-fg")}>
            {b ? "Buy" : "Sell"}
          </button>
        ))}
      </div>
      <div className="mt-3 rounded-xl border border-line bg-bg p-3">
        <div className="flex justify-between">
          <Meta>You pay · {buy ? "ETH" : ticker}</Meta>
          {balance !== undefined && (
            <button className="font-mono text-xs text-fg-3 hover:text-fg" onClick={() => setRaw(formatUnits(balance, 18))}>
              Balance {buy ? fmtEth(balance) : fmtTokens(balance)}
            </button>
          )}
        </div>
        <input inputMode="decimal" value={raw} onChange={(e) => /^\d*\.?\d{0,18}$/.test(e.target.value) && setRaw(e.target.value)} placeholder="0.0" aria-label="Swap amount" className="num mt-2 w-full bg-transparent font-mono text-2xl text-fg outline-none placeholder:text-fg-3" />
      </div>
      <div className="mt-2 rounded-xl border border-line bg-bg p-3">
        <Meta>You receive · {buy ? ticker : "ETH"}</Meta>
        <p className={cx("num mt-2 font-mono text-2xl", out > 0n ? "text-fg" : "text-fg-3")}>{out > 0n ? (buy ? fmtTokens(out) : fmtEth(out)) : "0.0"}</p>
      </div>
      <div className="mt-4">
        {!address ? (
          <WalletButton size="lg" />
        ) : (
          <Button variant={buy ? "buy" : "sell"} size="lg" className="w-full" disabled={Boolean(busy) || amount === 0n || out === 0n || chainId !== NET.chain.id || (balance !== undefined && amount > balance)} onClick={() => void submit()}>
            {busy ?? (chainId !== NET.chain.id ? `Switch to ${NET.chain.name}` : amount === 0n ? "Enter an amount" : needsApproval ? `Approve ${ticker}` : buy ? `Buy ${ticker}` : `Sell ${ticker}`)}
          </Button>
        )}
      </div>
      <TxNote msg={msg} />
    </div>
  );
}
