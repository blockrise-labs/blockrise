import { describe, expect, it } from "vitest";
import { encodeRunestone as refEncode } from "@magiceden-oss/runestone-lib";
import { encodeRunestone, minimumAtHeight, parseSpacedRune, runeCommitment, runeToValue, runestoneScript, valueToRune, validateRuneName } from "../src/runes";
import { commitAmountFor, custodyAddress, depositAddress, deriveChildPub, isValidBtcAddress } from "../src/custody";
import { quoteBuy, quoteSell, spotPrice, type CurveState } from "../src/curve";


describe("rune names", () => {
  it("round-trips bijective base-26", () => {
    for (const n of ["A", "Z", "AA", "AZ", "BLOCKRISE", "UNCOMMONGOODS"]) expect(valueToRune(runeToValue(n))).toBe(n);
    expect(runeToValue("AA")).toBe(26n);
  });
  it("parses spacers", () => {
    expect(parseSpacedRune("uncommon•goods")).toEqual({ rune: "UNCOMMONGOODS", spacers: 0b10000000, spaced: "UNCOMMON•GOODS" });
    expect(() => parseSpacedRune("•AB")).toThrow();
    expect(() => parseSpacedRune("A••B")).toThrow();
  });
  it("matches ord unlock schedule", () => {
    expect(valueToRune(minimumAtHeight("mainnet", 0))).toBe("AAAAAAAAAAAAA");
    expect(valueToRune(minimumAtHeight("mainnet", 840_000 - 1)).length).toBe(13);
    expect(valueToRune(minimumAtHeight("mainnet", 840_000 + 210_000))).toBe("A");
    expect(validateRuneName("testnet4", 163_000, "ABC")).toMatch(/locked/);
    expect(validateRuneName("testnet4", 163_000, "BLOCKRISE")).toBeNull();
  });
  it("commitment is little-endian trimmed", () => {
    expect(Array.from(runeCommitment("AA"))).toEqual([26]);
  });
});

describe("runestone encoding", () => {
  const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
  it("etching bytes match the reference encoder and commitment matches", () => {
    const { rune, spacers } = parseSpacedRune("BLOCK•RISE•GENESIS");
    const mine = runestoneScript(encodeRunestone({ etching: { rune, spacers, divisibility: 2, premine: 2_100_000_000n, symbol: "▲" } }));
    const ref = refEncode({ etching: { runeName: "BLOCK•RISE•GENESIS", divisibility: 2, premine: 2_100_000_000n, symbol: "▲" } });
    expect(hex(mine)).toBe(ref.encodedRunestone.toString("hex"));
    expect(hex(runeCommitment(rune))).toBe(ref.etchingCommitment!.toString("hex"));
  });
  it("edict + pointer bytes match the reference encoder", () => {
    const mine = runestoneScript(encodeRunestone({ edicts: [{ block: 163400n, tx: 12, amount: 500n, output: 0 }, { block: 163400n, tx: 3, amount: 7n, output: 0 }], pointer: 2 }));
    const ref = refEncode({ edicts: [{ id: { block: 163400n, tx: 12 }, amount: 500n, output: 0 }, { id: { block: 163400n, tx: 3 }, amount: 7n, output: 0 }], pointer: 2 });
    expect(hex(mine)).toBe(ref.encodedRunestone.toString("hex"));
  });
});

describe("custody derivation", () => {
  const pub = "02" + "79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
  it("derives distinct deterministic addresses", () => {
    expect(custodyAddress("testnet4", pub)).toMatch(/^tb1q/);
    expect(depositAddress("testnet4", pub, 1)).not.toBe(depositAddress("testnet4", pub, 2));
    expect(deriveChildPub(pub, "x")).toEqual(deriveChildPub(pub, "x"));
    expect(isValidBtcAddress("testnet4", depositAddress("testnet4", pub, 1))).toBe(true);
    expect(isValidBtcAddress("testnet4", "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh")).toBe(false);
    expect(commitAmountFor(1)).toBeGreaterThan(546);
  });
});

describe("curve mirror", () => {
  const T = 10n ** 18n;
  const S = 10n ** 24n;
  const C = (S * 8n) / 10n;
  const L = S - C;
  const s: CurveState = { virtualWeth: (T * L) / (C - L), virtualToken: (C * L) / (C - L), realWeth: 0n, tokensLeft: C, lpTokens: L, target: T, feeBps: 100n };
  it("caps at curve supply and charges ~1%", () => {
    const q = quoteBuy(s, 3n * T);
    expect(q.capped).toBe(true);
    expect(q.used).toBeGreaterThan(T);
    expect(q.used).toBeLessThan((T * 1011n) / 1000n);
  });
  it("sell after buy returns less", () => {
    const b = quoteBuy(s, T / 10n);
    const after = { ...s, realWeth: b.used - b.fee, tokensLeft: s.tokensLeft - b.tokensOut };
    expect(spotPrice(after)).toBeGreaterThan(spotPrice(s));
    expect(quoteSell(after, b.tokensOut).wethOut).toBeLessThan(T / 10n);
  });
});
