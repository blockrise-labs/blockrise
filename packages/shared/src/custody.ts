// Public-key-only custody derivation: the web tier derives commit/deposit addresses, only the worker can sign.
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes, concatBytes } from "@noble/hashes/utils.js";
import { Address, NETWORK, TEST_NETWORK, p2tr, p2wpkh, Script } from "@scure/btc-signer";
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

/** Tapscript leaf carrying the rune name commitment: <xonly> CHECKSIG OP_0 OP_IF <commitment> OP_ENDIF. */
export function commitLeaf(xonlyPub: Uint8Array, rune: string): Uint8Array {
  return Script.encode([xonlyPub, "CHECKSIG", "OP_0", "IF", runeCommitment(rune), "ENDIF"]);
}

export function commitPayment(net: BtcNet, masterPubHex: string, seq: number, rune: string) {
  const pub = xOnly(deriveChildPub(masterPubHex, `etch:${seq}`));
  return p2tr(pub, { script: commitLeaf(pub, rune) }, btcNetwork(net), true);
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
export const commitAmountFor = (feeRate: number) => DUST_SATS + REVEAL_VBYTES * feeRate + 400;
