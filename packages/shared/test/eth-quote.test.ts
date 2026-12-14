import { describe, expect, it } from "vitest";
import { custodyAddress, ethLaunchSats, ethQuoteWei, floatAddress, FUND_VBYTES } from "../src/custody";

const PUB = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";

describe("ETH launch quote", () => {
  it("prices sats in ETH with the 3% spread, rounded up to gwei", () => {
    // 1,000 sats at 0.03 BTC/ETH = 0.000333.. ETH, +3% = 343,333,333,334 gwei-rounded up
    const wei = ethQuoteWei(1000, 0.03);
    expect(wei % 1_000_000_000n).toBe(0n);
    expect(wei).toBe(343_334_000_000_000n);
    expect(() => ethQuoteWei(0, 0.03)).toThrow();
    expect(() => ethQuoteWei(1000, 0)).toThrow();
  });

  it("charges the float's funding fee on top of the commit", () => {
    expect(ethLaunchSats(1229, 2)).toBe(1229 + FUND_VBYTES * 2);
  });

  it("derives a float address apart from the main custody address", () => {
    const f = floatAddress("mainnet", PUB);
    expect(f.startsWith("bc1q")).toBe(true);
    expect(f).not.toBe(custodyAddress("mainnet", PUB));
  });
});
