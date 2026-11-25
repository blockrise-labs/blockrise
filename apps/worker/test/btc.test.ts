import { describe, expect, it } from "vitest";
import { schnorr, secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { p2wpkh, SigHash, Transaction } from "@scure/btc-signer";
import { encodeRunestone as refEncode } from "@magiceden-oss/runestone-lib";
import { btcNetwork, commitPayment, deriveChildPub, parseSpacedRune, runeCommitment } from "@blockrise/shared";
import { childPriv, custodyFromKey } from "../src/btc/keys";
import { buildCommitRefund, buildRelease, buildReveal } from "../src/btc/tx";

const custody = custodyFromKey("0x" + "11".repeat(32));
const txid = "ab".repeat(32);

describe("custody keys", () => {
  it("private derivation matches public derivation", () => {
    for (const label of ["etch:1", "deposit:7"]) {
      expect(bytesToHex(secp256k1.getPublicKey(childPriv(custody, label), true))).toBe(bytesToHex(deriveChildPub(custody.masterPubHex, label)));
    }
  });
});

describe("etching reveal", () => {
  const { rune, spacers } = parseSpacedRune("BLOCK•RISE•TEST");
  const etching = { rune, spacers, divisibility: 2, premine: 1_000_000n, symbol: "▲" };
  const priv = childPriv(custody, "etch:1");
  const pay = commitPayment("testnet4", custody.masterPubHex, 1, rune);
  const custodyAddr = p2wpkh(custody.masterPub, btcNetwork("testnet4")).address!;

  it("spends the commit leaf with a valid schnorr signature and the right runestone", () => {
    const r = buildReveal({ net: "testnet4", masterPubHex: custody.masterPubHex, seq: 1, etching, commit: { txid, vout: 0, value: 2000 }, childPriv: priv, custodyAddress: custodyAddr, feeSats: 300 });
    const tx = Transaction.fromRaw(Buffer.from(r.hex, "hex"), { allowUnknownOutputs: true });
    const w = tx.getInput(0).finalScriptWitness!;
    expect(w).toHaveLength(3);
    expect(Buffer.from(w[1]!).includes(Buffer.from(runeCommitment(rune)))).toBe(true);
    const leaf = w[1]!;
    const msg = tx.preimageWitnessV1(0, [pay.script], SigHash.DEFAULT, [2000n], -1, leaf, 0xc0);
    expect(schnorr.verify(w[0]!, msg, leaf.subarray(1, 33))).toBe(true);
    expect(tx.getOutput(0).amount).toBe(1700n);
    const ref = refEncode({ etching: { runeName: "BLOCK•RISE•TEST", divisibility: 2, premine: 1_000_000n, symbol: "▲" } });
    expect(bytesToHex(tx.getOutput(1).script!)).toBe(ref.encodedRunestone.toString("hex"));
    expect(r.vsize).toBeLessThan(230);
  });

  it("refuses an underfunded commit and refunds via key path", () => {
    expect(() => buildReveal({ net: "testnet4", masterPubHex: custody.masterPubHex, seq: 1, etching, commit: { txid, vout: 0, value: 700 }, childPriv: priv, custodyAddress: custodyAddr, feeSats: 300 })).toThrow();
    const refund = buildCommitRefund({ net: "testnet4", masterPubHex: custody.masterPubHex, seq: 1, rune, commit: { txid, vout: 0, value: 5000 }, childPriv: priv, to: custodyAddr, feeRate: 2 });
    expect(refund.txid).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("release", () => {
  it("sends the edict to output 0 and returns change to custody with pointer 2", () => {
    const script = p2wpkh(custody.masterPub, btcNetwork("testnet4")).script;
    const user = p2wpkh(deriveChildPub(custody.masterPubHex, "x"), btcNetwork("testnet4")).address!;
    const r = buildRelease({
      net: "testnet4",
      inputs: [{ txid, vout: 0, value: 546, script, priv: custody.masterPriv }, { txid, vout: 1, value: 10_000, script, priv: custody.masterPriv }],
      to: user,
      edict: { block: 163400n, tx: 5, amount: 100n, output: 0 },
      changeAddress: p2wpkh(custody.masterPub, btcNetwork("testnet4")).address!,
      feeRate: 2,
    });
    const tx = Transaction.fromRaw(Buffer.from(r.hex, "hex"), { allowUnknownOutputs: true });
    expect(tx.outputsLength).toBe(3);
    expect(tx.getOutput(0).amount).toBe(546n);
    const ref = refEncode({ edicts: [{ id: { block: 163400n, tx: 5 }, amount: 100n, output: 0 }], pointer: 2 });
    expect(bytesToHex(tx.getOutput(1).script!)).toBe(ref.encodedRunestone.toString("hex"));
    const fee = 10_546n - 546n - tx.getOutput(2).amount!;
    expect(fee).toBeGreaterThanOrEqual(BigInt(r.vsize * 2));
  });
});
