import { describe, expect, it } from "vitest";
import { genesisState, progressBps, quoteBuy, spotPrice } from "../src/curve";

const WAD = 10n ** 18n;

describe("genesisState", () => {
  const s = genesisState(1_000_000_000n * WAD, 5n * 10n ** 14n, 100n);

  it("opens at 0% progress with 80% of supply on the curve", () => {
    expect(progressBps(s)).toBe(0n);
    expect(s.tokensLeft).toBe(800_000_000n * WAD);
  });

  it("spans a 16x price range from open to close", () => {
    const open = spotPrice(s);
    const close = spotPrice({ ...s, realWeth: s.target, tokensLeft: 0n });
    expect(Number(close) / Number(open)).toBeCloseTo(16, 3);
  });

  it("caps a buy at the remaining curve and graduates", () => {
    const q = quoteBuy(s, 10n * s.target);
    expect(q.capped).toBe(true);
    expect(q.tokensOut).toBe(s.tokensLeft);
  });
});
