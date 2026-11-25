import type { CurveState } from "@blockrise/shared";
import { DEPLOYMENT } from "./network";

type MarketLike = { virtualWeth: string; virtualToken: string; realWeth: string; tokensLeft: string; lpTokens: string; target: string };

/** Curve state from an indexed market row, in the shape the shared quote math expects. */
export function marketState(m: MarketLike): CurveState {
  return {
    virtualWeth: BigInt(m.virtualWeth),
    virtualToken: BigInt(m.virtualToken),
    realWeth: BigInt(m.realWeth),
    tokensLeft: BigInt(m.tokensLeft),
    lpTokens: BigInt(m.lpTokens),
    target: BigInt(m.target),
    feeBps: BigInt(DEPLOYMENT?.feeBps ?? 100),
  };
}
