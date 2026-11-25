// Off-chain mirror of BlockriseCurve quote math, used for previews, price impact and charts.

export const BPS = 10_000n;
const WAD = 10n ** 18n;

export type CurveState = {
  virtualWeth: bigint;
  virtualToken: bigint;
  realWeth: bigint;
  tokensLeft: bigint;
  lpTokens: bigint;
  target: bigint;
  feeBps: bigint;
};

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

export function spotPrice(s: CurveState): bigint {
  return ((s.virtualWeth + s.realWeth) * WAD) / (s.virtualToken + s.tokensLeft);
}

export function quoteBuy(s: CurveState, wethIn: bigint) {
  const x = s.virtualWeth + s.realWeth;
  const y = s.virtualToken + s.tokensLeft;
  let net = wethIn - (wethIn * s.feeBps) / BPS;
  let tokensOut = (y * net) / (x + net);
  let used = wethIn;
  let fee = wethIn - net;
  if (tokensOut >= s.tokensLeft) {
    tokensOut = s.tokensLeft;
    net = ceilDiv(x * tokensOut, y - tokensOut);
    fee = ceilDiv(net * s.feeBps, BPS - s.feeBps);
    used = net + fee;
    if (used > wethIn) {
      used = wethIn;
      fee = wethIn - net;
    }
  }
  const before = spotPrice(s);
  const exec = tokensOut > 0n ? ((used - fee) * WAD) / tokensOut : 0n;
  const impactBps = before > 0n && exec > before ? ((exec - before) * BPS) / before : 0n;
  return { tokensOut, used, fee, impactBps, capped: tokensOut === s.tokensLeft };
}

export function quoteSell(s: CurveState, tokensIn: bigint) {
  let gross = ((s.virtualWeth + s.realWeth) * tokensIn) / (s.virtualToken + s.tokensLeft + tokensIn);
  if (gross > s.realWeth) gross = s.realWeth;
  const fee = (gross * s.feeBps) / BPS;
  const before = spotPrice(s);
  const exec = tokensIn > 0n ? (gross * WAD) / tokensIn : 0n;
  const impactBps = before > 0n && exec < before ? ((before - exec) * BPS) / before : 0n;
  return { wethOut: gross - fee, fee, impactBps };
}

/** Curve progress toward graduation in basis points. */
export function progressBps(s: CurveState): bigint {
  const sold = s.lpTokens * 4n - s.tokensLeft;
  const total = s.lpTokens * 4n;
  return total > 0n ? (sold * BPS) / total : 0n;
}

/** State of a fresh market, mirroring BlockriseCurve.createMarket: 80% of supply on the curve, 20% reserved for the pool. */
export function genesisState(supply: bigint, target: bigint, feeBps: bigint): CurveState {
  const curveTokens = (supply * 8n) / 10n;
  const lpTokens = supply - curveTokens;
  return {
    virtualWeth: (target * lpTokens) / (curveTokens - lpTokens),
    virtualToken: (curveTokens * lpTokens) / (curveTokens - lpTokens),
    realWeth: 0n,
    tokensLeft: curveTokens,
    lpTokens,
    target,
    feeBps,
  };
}

export const minOut =(amount: bigint, slippageBps: bigint) => (amount * (BPS - slippageBps)) / BPS;
