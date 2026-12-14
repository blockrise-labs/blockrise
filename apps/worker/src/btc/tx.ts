// Bitcoin transaction builders for etching reveals, refunds and Rune releases.
import { schnorr } from "@noble/curves/secp256k1.js";
import { SigHash, TaprootControlBlock, Transaction } from "@scure/btc-signer";
import { btcNetwork, commitPayment, DUST_SATS, encodeRunestone, runestoneScript, type BtcNet, type Edict, type Etching } from "@blockrise/shared";

export type Outpoint = { txid: string; vout: number; value: number };

/** Reveal spends the commit through its tapscript leaf; premine and the inscription (first sat) land in the custody output. */
export function buildReveal(p: {
  net: BtcNet;
  masterPubHex: string;
  seq: number;
  etching: Etching;
  commit: Outpoint;
  childPriv: Uint8Array;
  custodyAddress: string;
  feeSats: number;
  inscription?: Uint8Array;
}) {
  const pay = commitPayment(p.net, p.masterPubHex, p.seq, p.etching.rune, p.inscription);
  const value = BigInt(p.commit.value);
  const out0 = value - BigInt(p.feeSats);
  if (out0 < BigInt(DUST_SATS)) throw new Error("commit underfunded for reveal");
  const tx = new Transaction({ allowUnknownOutputs: true });
  tx.addInput({ txid: p.commit.txid, index: p.commit.vout, witnessUtxo: { script: pay.script, amount: value } });
  tx.addOutputAddress(p.custodyAddress, out0, btcNetwork(p.net));
  tx.addOutput({ script: runestoneScript(encodeRunestone({ etching: p.etching })), amount: 0n });
  const [cb, leafWithVersion] = pay.tapLeafScript![0]!;
  const leaf = leafWithVersion.subarray(0, -1);
  const msg = tx.preimageWitnessV1(0, [pay.script], SigHash.DEFAULT, [value], -1, leaf, 0xc0);
  const sig = schnorr.sign(msg, p.childPriv);
  tx.updateInput(0, { finalScriptWitness: [sig, leaf, TaprootControlBlock.encode(cb)] }, true);
  return { hex: tx.hex, txid: tx.id, vsize: tx.vsize };
}

/** Key-path refund of an unused commit output back to the creator. */
export function buildCommitRefund(p: {
  net: BtcNet;
  masterPubHex: string;
  seq: number;
  rune: string;
  commit: Outpoint;
  childPriv: Uint8Array;
  to: string;
  feeRate: number;
}) {
  const pay = commitPayment(p.net, p.masterPubHex, p.seq, p.rune);
  const fee = BigInt(Math.ceil(120 * p.feeRate));
  const amount = BigInt(p.commit.value) - fee;
  if (amount < BigInt(DUST_SATS)) throw new Error("commit too small to refund");
  const tx = new Transaction();
  tx.addInput({ txid: p.commit.txid, index: p.commit.vout, witnessUtxo: { script: pay.script, amount: BigInt(p.commit.value) }, tapInternalKey: pay.tapInternalKey, tapMerkleRoot: pay.tapMerkleRoot });
  tx.addOutputAddress(p.to, amount, btcNetwork(p.net));
  tx.signIdx(p.childPriv, 0);
  tx.finalize();
  return { hex: tx.hex, txid: tx.id };
}

export type SpendInput = Outpoint & { script: Uint8Array; priv: Uint8Array };

/**
 * Sends `edict.amount` of a Rune to output 1 (`to`); other runes and BTC change return to custody at output 0.
 * Change comes first so the first sat of the first input (a launch inscription, if any) stays in custody.
 */
export function buildRelease(p: {
  net: BtcNet;
  inputs: SpendInput[];
  to: string;
  edict: Edict;
  changeAddress: string;
  feeRate: number;
}) {
  const make = (fee: bigint) => {
    const tx = new Transaction({ allowUnknownOutputs: true });
    for (const i of p.inputs) tx.addInput({ txid: i.txid, index: i.vout, witnessUtxo: { script: i.script, amount: BigInt(i.value) } });
    const total = p.inputs.reduce((s, i) => s + BigInt(i.value), 0n);
    const change = total - BigInt(DUST_SATS) - fee;
    if (change < BigInt(DUST_SATS)) throw new Error("insufficient custody BTC for release fees");
    tx.addOutputAddress(p.changeAddress, change, btcNetwork(p.net));
    tx.addOutputAddress(p.to, BigInt(DUST_SATS), btcNetwork(p.net));
    tx.addOutput({ script: runestoneScript(encodeRunestone({ edicts: [{ ...p.edict, output: 1 }], pointer: 0 })), amount: 0n });
    p.inputs.forEach((i, idx) => tx.signIdx(i.priv, idx));
    tx.finalize();
    return tx;
  };
  const draft = make(BigInt(Math.ceil(400 * p.feeRate)));
  const tx = make(BigInt(Math.ceil((draft.vsize + 2) * p.feeRate)));
  return { hex: tx.hex, txid: tx.id, vsize: tx.vsize };
}

/** Plain BTC send from P2WPKH inputs (the launch float) to a commit address; change returns to `changeAddress`. */
export function buildFund(p: { net: BtcNet; inputs: SpendInput[]; to: string; amount: number; changeAddress: string; feeRate: number }) {
  const make = (fee: bigint) => {
    const tx = new Transaction();
    for (const i of p.inputs) tx.addInput({ txid: i.txid, index: i.vout, witnessUtxo: { script: i.script, amount: BigInt(i.value) } });
    const total = p.inputs.reduce((s, i) => s + BigInt(i.value), 0n);
    const change = total - BigInt(p.amount) - fee;
    if (change < 0n) throw new Error("float too small for this commit");
    tx.addOutputAddress(p.to, BigInt(p.amount), btcNetwork(p.net));
    // Change below dust goes to the miner instead of creating an unspendable output.
    if (change >= BigInt(DUST_SATS)) tx.addOutputAddress(p.changeAddress, change, btcNetwork(p.net));
    p.inputs.forEach((i, idx) => tx.signIdx(i.priv, idx));
    tx.finalize();
    return tx;
  };
  const draft = make(BigInt(Math.ceil(250 * p.feeRate)));
  const tx = make(BigInt(Math.ceil((draft.vsize + 1) * p.feeRate)));
  return { hex: tx.hex, txid: tx.id, vsize: tx.vsize, fee: Number(tx.fee) };
}
