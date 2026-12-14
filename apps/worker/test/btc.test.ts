import { describe, expect, it } from "vitest";
import { schnorr, secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { p2wpkh, SigHash, Transaction } from "@scure/btc-signer";
import { encodeRunestone as refEncode } from "@magiceden-oss/runestone-lib";
import { btcNetwork, commitAmountFor, commitPayment, deriveChildPub, inscriptionBody, parseSpacedRune, runeCommitment } from "@blockrise/shared";
import { childPriv, custodyFromKey } from "../src/btc/keys";
import { buildCommitRefund, buildFund, buildRelease, buildReveal } from "../src/btc/tx";
import { refundKeep } from "../src/launches";

const custody = custodyFromKey("0x" + "11".repeat(32));
const txid = "ab".repeat(32);

describe("custody keys", () => {
  it("private derivation matches public derivation", () => {
    for (const label of ["etch:1", "deposit:7", "float"]) {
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

  it("carries an ord envelope with the rune commitment and the launch record", () => {
    const body = inscriptionBody({ rune: "BLOCK•RISE•TEST", ticker: "BRT", token: "0x" + "AB".repeat(20), description: "Test launch", website: "https://blockrise.tech" });
    const withBody = commitPayment("testnet4", custody.masterPubHex, 1, rune, body);
    expect(withBody.address).not.toBe(pay.address);
    const commitValue = commitAmountFor(2, body.length);
    const r = buildReveal({ net: "testnet4", masterPubHex: custody.masterPubHex, seq: 1, etching, commit: { txid, vout: 0, value: commitValue }, childPriv: priv, custodyAddress: custodyAddr, feeSats: 0, inscription: body });
    const tx = Transaction.fromRaw(Buffer.from(r.hex, "hex"), { allowUnknownOutputs: true });
    const leaf = Buffer.from(tx.getInput(0).finalScriptWitness![1]!);
    expect(leaf.includes(Buffer.from("ord"))).toBe(true);
    expect(leaf.includes(Buffer.from(runeCommitment(rune)))).toBe(true);
    expect(leaf.includes(Buffer.from(body))).toBe(true);
    // ord tags as single-byte pushes: content type (1) and rune commitment (13)
    expect(leaf.includes(Buffer.from([0x01, 0x01]))).toBe(true);
    expect(leaf.includes(Buffer.from([0x01, 0x0d]))).toBe(true);
    const msg = tx.preimageWitnessV1(0, [withBody.script], SigHash.DEFAULT, [BigInt(commitValue)], -1, leaf, 0xc0);
    expect(schnorr.verify(tx.getInput(0).finalScriptWitness![0]!, msg, leaf.subarray(1, 33))).toBe(true);
    // the commit amount covers dust plus the real reveal size at the quoted rate
    expect(commitValue).toBeGreaterThanOrEqual(546 + r.vsize * 2);
  });

  it("refuses an underfunded commit and refunds via key path", () => {
    expect(() => buildReveal({ net: "testnet4", masterPubHex: custody.masterPubHex, seq: 1, etching, commit: { txid, vout: 0, value: 700 }, childPriv: priv, custodyAddress: custodyAddr, feeSats: 300 })).toThrow();
    const refund = buildCommitRefund({ net: "testnet4", masterPubHex: custody.masterPubHex, seq: 1, rune, commit: { txid, vout: 0, value: 5000 }, childPriv: priv, to: custodyAddr, feeRate: 2 });
    expect(refund.txid).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("release", () => {
  it("keeps change (and any inscription sat) in custody at output 0 and sends the edict to output 1", () => {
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
    expect(bytesToHex(tx.getOutput(0).script!)).toBe(bytesToHex(script));
    expect(tx.getOutput(1).amount).toBe(546n);
    const ref = refEncode({ edicts: [{ id: { block: 163400n, tx: 5 }, amount: 100n, output: 1 }], pointer: 0 });
    expect(bytesToHex(tx.getOutput(2).script!)).toBe(ref.encodedRunestone.toString("hex"));
    const fee = 10_546n - 546n - tx.getOutput(0).amount!;
    expect(fee).toBeGreaterThanOrEqual(BigInt(r.vsize * 2));
  });
});

describe("ETH launch funding from the float", () => {
  const priv = childPriv(custody, "float");
  const script = p2wpkh(secp256k1.getPublicKey(priv, true), btcNetwork("testnet4")).script;
  const floatAddr = p2wpkh(secp256k1.getPublicKey(priv, true), btcNetwork("testnet4")).address!;
  const commit = commitPayment("testnet4", custody.masterPubHex, 3, parseSpacedRune("FLOAT•PAID•RUNE").rune).address!;

  it("pays the exact commit amount and returns change to the float", () => {
    const f = buildFund({ net: "testnet4", inputs: [{ txid, vout: 1, value: 12_000, priv, script }], to: commit, amount: 1_229, changeAddress: floatAddr, feeRate: 2 });
    const tx = Transaction.fromRaw(Buffer.from(f.hex, "hex"));
    expect(tx.outputsLength).toBe(2);
    expect(tx.getOutput(0).amount).toBe(1_229n);
    expect(tx.getOutput(1).amount).toBe(12_000n - 1_229n - BigInt(f.fee));
    expect(f.fee).toBeGreaterThanOrEqual(f.vsize * 2);
    expect(f.fee).toBeLessThan(f.vsize * 2 + 10);
  });

  it("refuses to fund from a float that is too small", () => {
    expect(() => buildFund({ net: "testnet4", inputs: [{ txid, vout: 1, value: 1_000, priv, script }], to: commit, amount: 1_229, changeAddress: floatAddr, feeRate: 2 })).toThrow();
  });

  it("keeps nothing before funding, the burned fees after a commit refund, and at most a fifth otherwise", () => {
    const amount = 1_000_000n;
    const base = { feeRate: 2, commitAmountSats: 5_000n };
    expect(refundKeep({ ...base, fundTxid: null, refundTxid: null }, amount)).toBe(0n);
    const keep = refundKeep({ ...base, fundTxid: "f", refundTxid: "r" }, amount);
    expect(keep).toBe((amount * BigInt((210 + 120) * 2)) / BigInt(5_000 + 210 * 2));
    expect(keep).toBeLessThan(amount / 5n);
    expect(refundKeep({ ...base, fundTxid: "f", refundTxid: null }, amount)).toBe(amount / 5n);
  });
});
