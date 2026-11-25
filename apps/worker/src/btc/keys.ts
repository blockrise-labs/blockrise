// Private-side custody derivation; mirrors the public derivation in @blockrise/shared/custody.
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { labelTweak } from "@blockrise/shared";

const N = secp256k1.Point.Fn.ORDER;

export type Custody = { masterPriv: Uint8Array; masterPub: Uint8Array; masterPubHex: string };

export function custodyFromKey(hex: string): Custody {
  const masterPriv = hexToBytes(hex.replace(/^0x/, ""));
  const masterPub = secp256k1.getPublicKey(masterPriv, true);
  return { masterPriv, masterPub, masterPubHex: bytesToHex(masterPub) };
}

export function childPriv(c: Custody, label: string): Uint8Array {
  const k = (BigInt("0x" + bytesToHex(c.masterPriv)) + labelTweak(c.masterPub, label)) % N;
  return hexToBytes(k.toString(16).padStart(64, "0"));
}
