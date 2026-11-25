// Single source of truth for product status; the landing page and app both read this.
import type { NetworkKey } from "./networks";

export type FeatureStatus = "Live" | "In Development" | "Planned";

export type Feature = {
  id: string;
  version: "V1.0 Genesis" | "V2.0 Curve" | "V3.0 Rise";
  title: string;
  detail: string;
  href?: string;
  status: Record<NetworkKey, FeatureStatus>;
};

const testnetLive = { testnet: "Live", mainnet: "Planned" } as const;

export const FEATURES: Feature[] = [
  { id: "launch-form", version: "V1.0 Genesis", title: "Rune launch form", detail: "Name, ticker, supply, divisibility and symbol, validated against the live Runes unlock schedule.", href: "/launch", status: testnetLive },
  { id: "etching", version: "V1.0 Genesis", title: "Bitcoin etching with live confirmations", detail: "Commit and reveal transactions tracked block by block, with txids at every step.", href: "/launch", status: testnetLive },
  { id: "reserve-gate", version: "V1.0 Genesis", title: "Reserve check before activation", detail: "The ERC-20 activates only after the full premine is indexed in custody.", href: "/reserves", status: testnetLive },
  { id: "erc20", version: "V1.0 Genesis", title: "Reserve-capped ERC-20 on Robinhood Chain", detail: "BlockriseLaunchpad refuses any mint that would push supply past the attested reserve.", href: "/reserves", status: testnetLive },
  { id: "failsafe", version: "V1.0 Genesis", title: "Failed launch and reorg handling", detail: "Unfunded commits expire and refund; confirmations that drop out of the chain roll the launch back.", href: "/launch", status: testnetLive },
  { id: "explore", version: "V2.0 Curve", title: "Explore Markets", detail: "Every Rune market with curve progress, price and status, indexed from chain events.", href: "/markets", status: testnetLive },
  { id: "token-page", version: "V2.0 Curve", title: "Token pages", detail: "Price chart from indexed trades, curve progress and proof links on both chains.", href: "/markets", status: testnetLive },
  { id: "curve-trade", version: "V2.0 Curve", title: "WETH bonding-curve trading", detail: "Buy with ETH or WETH, sell to WETH or ETH, with quote, slippage, price impact and quote expiry.", href: "/markets", status: testnetLive },
  { id: "por", version: "V2.0 Curve", title: "Proof of Reserves dashboard", detail: "Rune ID, custody UTXOs, Runes held, tokens outstanding and txids on both chains.", href: "/reserves", status: testnetLive },
  { id: "por-alert", version: "V2.0 Curve", title: "Reserve mismatch alerts", detail: "Each check compares custody against supply plus pending releases and flags any gap.", href: "/reserves", status: testnetLive },
  { id: "bridge-in", version: "V3.0 Rise", title: "Bridge in: Runes to ERC-20", detail: "A one-time deposit address per request; every confirmed UTXO mints once, duplicates included.", href: "/bridge", status: testnetLive },
  { id: "bridge-out", version: "V3.0 Rise", title: "Bridge out: ERC-20 to Runes", detail: "Burn on Robinhood Chain, receive the Runes on Bitcoin, follow both txids.", href: "/bridge", status: testnetLive },
  { id: "graduation", version: "V3.0 Rise", title: "Graduation to Uniswap V2", detail: "A finished curve seeds a Uniswap V2 pool at the curve's closing price; LP tokens are burned.", href: "/markets", status: testnetLive },
  { id: "custody-model", version: "V3.0 Rise", title: "Custody and signing disclosure", detail: "One custody key signs Bitcoin releases and on-chain attestations. Every move is public.", href: "/reserves#custody", status: testnetLive },
  { id: "audit", version: "V3.0 Rise", title: "External security audit", detail: "Scoped after mainnet parameters are final. The report link will be published here.", status: { testnet: "Planned", mainnet: "Planned" } },
  { id: "next", version: "V3.0 Rise", title: "Anti-sniper, rewards, buyback", detail: "Researched for a later release.", status: { testnet: "Planned", mainnet: "Planned" } },
];
