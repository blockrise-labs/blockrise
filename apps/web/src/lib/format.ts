import { formatUnits } from "viem";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const fixed = (d: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });

export const toBig = (v: string | bigint | number | { toFixed: (n: number) => string }) =>
  typeof v === "bigint" ? v : typeof v === "number" ? BigInt(Math.round(v)) : BigInt(typeof v === "string" ? v : v.toFixed(0)); // number.toFixed goes exponential from 1e21

/** ETH-denominated amount with sensible precision for tiny testnet values. */
export function fmtEth(wei: bigint | string, digits = 6) {
  const n = Number(formatUnits(toBig(wei), 18));
  if (n === 0) return "0";
  if (n < 1e-6) return n.toExponential(2);
  return fixed(n < 1 ? digits : 4).format(n);
}

/** Market cap in WETH wei: last price (wei per whole token) × total supply (18-decimal units). */
export const marketCapWei = (lastPrice: bigint | string, totalSupply: bigint | string) => (toBig(lastPrice) * toBig(totalSupply)) / 10n ** 18n;

/** USD amount for display; tiny values keep two significant digits instead of rounding to $0. */
export function fmtUsd(n: number) {
  if (n >= 1000) return `$${compact.format(n)}`;
  if (n >= 1) return `$${fixed(2).format(n)}`;
  return `$${Number(n.toPrecision(2))}`;
}

/** WETH price per whole token, shown in gwei-like precision when tiny. */
export function fmtPrice(weiPerToken: bigint | string) {
  const n = Number(formatUnits(toBig(weiPerToken), 18));
  if (n === 0) return "0";
  if (n < 1e-9) return n.toExponential(3);
  return n.toPrecision(4);
}

export function fmtTokens(units: bigint | string, decimals = 18) {
  const n = Number(formatUnits(toBig(units), decimals));
  return n >= 1e5 ? compact.format(n) : fixed(n < 1 ? 6 : 2).format(n);
}

export const fmtInt = (n: number | bigint) => new Intl.NumberFormat("en-US").format(n);
export const fmtPct = (bps: bigint | number) => `${(Number(bps) / 100).toFixed(2)}%`;
export const shortHash = (h: string, n = 6) => (h.length > 2 * n + 2 ? `${h.slice(0, n + (h.startsWith("0x") ? 2 : 0))}…${h.slice(-n)}` : h);

export function timeAgo(d: Date | string) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
