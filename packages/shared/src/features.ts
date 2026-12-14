// Single source of truth for product status; the landing page and app both read this.
import type { NetworkKey } from "./networks";

export type FeatureStatus = "Live" | "In Development" | "Planned";

export type Feature = {
  id: string;
  version: "V1.0 Genesis" | "V2.0 Curve" | "V3.0 Rise" | "V4.0 Orbit";
  title: string;
  detail: string;
  href?: string;
  status: Record<NetworkKey, FeatureStatus>;
};

const testnetLive = { testnet: "Live", mainnet: "Planned" } as const;
// Deployed and usable on mainnet; the rest flip as their mainnet pieces ship.
const bothLive = { testnet: "Live", mainnet: "Live" } as const;

export const FEATURES: Feature[] = [
  { id: "launch-form", version: "V1.0 Genesis", title: "Rune launch form", detail: "Name, ticker, supply, divisibility and symbol, validated against the live Runes unlock schedule.", href: "/launch", status: bothLive },
  { id: "etching", version: "V1.0 Genesis", title: "Bitcoin etching with live confirmations", detail: "Commit and reveal transactions tracked block by block, with txids at every step.", href: "/launch", status: bothLive },
  { id: "reserve-gate", version: "V1.0 Genesis", title: "Reserve check before activation", detail: "The ERC-20 activates only after the full premine is indexed in custody.", href: "/reserves", status: bothLive },
  { id: "erc20", version: "V1.0 Genesis", title: "Reserve-capped ERC-20 on Robinhood Chain", detail: "BlockriseLaunchpad refuses any mint that would push supply past the attested reserve.", href: "/reserves", status: bothLive },
  { id: "failsafe", version: "V1.0 Genesis", title: "Failed launch and reorg handling", detail: "Unfunded commits expire and refund; confirmations that drop out of the chain roll the launch back.", href: "/launch", status: bothLive },
  { id: "explore", version: "V2.0 Curve", title: "Explore Markets", detail: "Every Rune market with curve progress, price and status, indexed from chain events.", href: "/markets", status: bothLive },
  { id: "token-page", version: "V2.0 Curve", title: "Token pages", detail: "Price chart from indexed trades, curve progress and proof links on both chains.", href: "/markets", status: bothLive },
  { id: "curve-trade", version: "V2.0 Curve", title: "WETH bonding-curve trading", detail: "Buy with ETH or WETH, sell to WETH or ETH, with quote, slippage, price impact and quote expiry.", href: "/markets", status: bothLive },
  { id: "por", version: "V2.0 Curve", title: "Proof of Reserves dashboard", detail: "Rune ID, custody UTXOs, Runes held, tokens outstanding and txids on both chains.", href: "/reserves", status: bothLive },
  { id: "por-alert", version: "V2.0 Curve", title: "Reserve mismatch alerts", detail: "Each check compares custody against supply plus pending releases and flags any gap.", href: "/reserves", status: bothLive },
  { id: "bridge-in", version: "V3.0 Rise", title: "Bridge in: Runes to ERC-20", detail: "A one-time deposit address per request; every confirmed UTXO mints once, duplicates included.", href: "/bridge", status: bothLive },
  { id: "bridge-out", version: "V3.0 Rise", title: "Bridge out: ERC-20 to Runes", detail: "Burn on Robinhood Chain, receive the Runes on Bitcoin, follow both txids.", href: "/bridge", status: bothLive },
  { id: "graduation", version: "V3.0 Rise", title: "Graduation to Uniswap V2", detail: "A finished curve seeds a Uniswap V2 pool at the curve's closing price; LP tokens are burned.", href: "/markets", status: bothLive },
  { id: "custody-model", version: "V3.0 Rise", title: "Two-key custody model", detail: "An operator key signs Bitcoin moves and attestations; the Blockrise Safe owns upgrades, pause and fees.", href: "/reserves#custody", status: bothLive },
  { id: "audit", version: "V3.0 Rise", title: "External security audit", detail: "Scoped after mainnet parameters are final. The report link will be published here.", status: { testnet: "Planned", mainnet: "Planned" } },
  { id: "creator-fees", version: "V4.0 Orbit", title: "Creator fees", detail: "A share of every trade accrues to the Rune's creator, claimable as ETH or WETH from the Account page.", href: "/account", status: testnetLive },
  { id: "first-buy", version: "V4.0 Orbit", title: "Atomic creator first buy", detail: "The creator's buy fills inside the activation transaction, before any public trade.", href: "/launch", status: testnetLive },
  { id: "identity", version: "V4.0 Orbit", title: "Launch record inscribed on Bitcoin", detail: "The reveal carries an ord inscription with the Rune's story and its CREATE2 token address.", href: "/docs#identity", status: testnetLive },
  { id: "eth-launch", version: "V4.0 Orbit", title: "Launch a Rune with ETH", detail: "Pay the etching in one Robinhood Chain transaction; the Blockrise Bitcoin float funds the commit and the ETH settles only once the Rune is live.", href: "/launch", status: testnetLive },
  { id: "wallet-pay", version: "V4.0 Orbit", title: "Pay the etching from Unisat or Xverse", detail: "One click from a browser Bitcoin wallet, with the QR still there for any wallet.", href: "/launch", status: testnetLive },
  { id: "account", version: "V4.0 Orbit", title: "Account", detail: "Positions across every curve, launched Runes, creator fees and both bridge legs.", href: "/account", status: testnetLive },
  { id: "swap", version: "V4.0 Orbit", title: "Swap graduated Runes", detail: "Route ETH and graduated Runes through the Uniswap V2 pool the curve seeded.", href: "/swap", status: testnetLive },
  { id: "activity", version: "V4.0 Orbit", title: "Live activity and fee ledger", detail: "A live tape of trades, launches and graduations, plus every fee stream summed from chain events.", href: "/fees", status: testnetLive },
  { id: "api", version: "V4.0 Orbit", title: "Public API", detail: "Read-only JSON for markets, trades, launches, accounts and fees, open to bots and aggregators.", href: "/docs#api", status: bothLive },
  { id: "history", version: "V4.0 Orbit", title: "Protocol history and status", detail: "Every upgrade, owner and role change from chain events, and a live status board for the worker and both chains.", href: "/status", status: bothLive },
];
