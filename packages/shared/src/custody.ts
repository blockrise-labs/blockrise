// Public-key-only custody derivation: the web tier derives commit/deposit addresses, only the worker can sign.
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes, concatBytes } from "@noble/hashes/utils.js";
import { Address, NETWORK, TEST_NETWORK, p2tr, p2wpkh, Script } from "@scure/btc-signer";
import { keccak256, toBytes } from "viem";
import { runeCommitment } from "./runes";

export type BtcNet = "testnet4" | "mainnet";
const Point = secp256k1.Point;
const N = Point.Fn.ORDER;

export const btcNetwork = (n: BtcNet) => (n === "mainnet" ? NETWORK : TEST_NETWORK);

function toBig(b: Uint8Array): bigint {
  return BigInt("0x" + (bytesToHex(b) || "0"));
}

/** Deterministic tweak for a derivation label; shared by public and private derivation. */
export function labelTweak(masterPub: Uint8Array, label: string): bigint {
  const t = toBig(sha256(concatBytes(masterPub, utf8ToBytes(`blockrise:${label}`)))) % N;
  if (t === 0n) throw new Error("zero tweak");
  return t;
}

export function deriveChildPub(masterPubHex: string, label: string): Uint8Array {
  const masterPub = hexToBytes(masterPubHex);
  const child = Point.fromBytes(masterPub).add(Point.BASE.multiply(labelTweak(masterPub, label)));
  return child.toBytes(true);
}

export const xOnly = (pub33: Uint8Array) => pub33.subarray(1, 33);

export function custodyAddress(net: BtcNet, masterPubHex: string): string {
  return p2wpkh(hexToBytes(masterPubHex), btcNetwork(net)).address!;
}

export function depositAddress(net: BtcNet, masterPubHex: string, seq: number): string {
  return p2wpkh(deriveChildPub(masterPubHex, `deposit:${seq}`), btcNetwork(net)).address!;
}

export type LaunchMeta = { rune: string; ticker: string; token: string; description?: string | null; website?: string | null };

/** Launch record inscribed with the etching: identity on Bitcoin, including the ERC-20 address fixed by CREATE2. */
export function inscriptionBody(m: LaunchMeta): Uint8Array {
  const body: Record<string, string> = { p: "blockrise", op: "launch", rune: m.rune, ticker: m.ticker, token: m.token.toLowerCase() };
  if (m.description) body.desc = m.description;
  if (m.website) body.web = m.website;
  return utf8ToBytes(JSON.stringify(body));
}

/**
 * Tapscript leaf carrying the rune name commitment: <xonly> CHECKSIG OP_0 OP_IF ... OP_ENDIF.
 * With a body it is an ord envelope: "ord" 1 <content-type> 13 <rune commitment> 0 <body chunks>.
 */
export function commitLeaf(xonlyPub: Uint8Array, rune: string, body?: Uint8Array): Uint8Array {
  if (!body?.length) return Script.encode([xonlyPub, "CHECKSIG", "OP_0", "IF", runeCommitment(rune), "ENDIF"]);
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < body.length; i += 520) chunks.push(body.subarray(i, i + 520));
  return Script.encode([
    xonlyPub, "CHECKSIG", "OP_0", "IF",
    utf8ToBytes("ord"), new Uint8Array([1]), utf8ToBytes("application/json"),
    new Uint8Array([13]), runeCommitment(rune),
    new Uint8Array(0), ...chunks,
    "ENDIF",
  ]);
}

export function commitPayment(net: BtcNet, masterPubHex: string, seq: number, rune: string, body?: Uint8Array) {
  const pub = xOnly(deriveChildPub(masterPubHex, `etch:${seq}`));
  return p2tr(pub, { script: commitLeaf(pub, rune, body) }, btcNetwork(net), true);
}

export function isValidBtcAddress(net: BtcNet, address: string): boolean {
  try {
    Address(btcNetwork(net)).decode(address);
    return true;
  } catch {
    return false;
  }
}

/** Reveal tx size budget (1 script-path input, custody output, runestone) used to price the commit. */
export const REVEAL_VBYTES = 230;
export const DUST_SATS = 546;
/** Witness bytes cost a quarter vbyte; the envelope adds its body plus ~30 bytes of tags. */
export const commitAmountFor = (feeRate: number, bodyBytes = 0) =>
  DUST_SATS + (REVEAL_VBYTES + (bodyBytes ? Math.ceil((bodyBytes + 30) / 4) : 0)) * feeRate + 400;

/** Plain-BTC float that pays the commits of ETH-paid launches; it never holds Runes or inscriptions. */
export function floatAddress(net: BtcNet, masterPubHex: string): string {
  return p2wpkh(deriveChildPub(masterPubHex, "float"), btcNetwork(net)).address!;
}

/** Commit funding tx from the float: up to 2 P2WPKH inputs, commit output and change. */
export const FUND_VBYTES = 210;
export const ETH_QUOTE_SPREAD_BPS = 300;
export const ETH_QUOTE_TTL_MS = 10 * 60_000;

/** Sats the float spends on one ETH launch: the commit plus its own funding fee. */
export const ethLaunchSats = (commitSats: number, feeRate: number) => commitSats + FUND_VBYTES * feeRate;

/** ETH price of `sats` at `btcPerEth`, plus the spread, rounded up to whole gwei. */
export function ethQuoteWei(sats: number, btcPerEth: number): bigint {
  if (!(btcPerEth > 0) || !(sats > 0)) throw new Error("bad quote input");
  const wei = (sats / 1e8 / btcPerEth) * 1e18 * (1 + ETH_QUOTE_SPREAD_BPS / 10_000);
  return BigInt(Math.ceil(wei / 1e9)) * 1_000_000_000n;
}

/** On-chain key of a launch's ETH payment: keccak256 of the launch id (ids survive a DB rebuild, seq does not). */
export const launchKey = (id: string) => keccak256(toBytes(id));
