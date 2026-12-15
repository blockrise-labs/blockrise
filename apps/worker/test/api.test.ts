import { afterEach, describe, expect, it, vi } from "vitest";
import { mempool } from "../src/btc/api";
import type { Env } from "../src/env";

describe("mempool client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reuses a watched address answer, refetches when fresh data is needed, and spaces calls", async () => {
    const starts: number[] = [];
    vi.stubGlobal("fetch", vi.fn(async () => (starts.push(Date.now()), new Response("[]"))));
    const btc = mempool({ MEMPOOL_API: "https://x/api" } as Env);
    await btc.utxos("a", 120_000);
    await btc.utxos("a", 120_000);
    expect(starts).toHaveLength(1);
    await btc.utxos("a");
    expect(starts).toHaveLength(2);
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(240);
  });
});

describe("mempool tip height", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("answers from a one-minute cache", async () => {
    const f = vi.fn(async () => new Response("980176"));
    vi.stubGlobal("fetch", f);
    const btc = mempool({ MEMPOOL_API: "https://x/api" } as Env);
    expect(await btc.tipHeight()).toBe(980176);
    expect(await btc.tipHeight()).toBe(980176);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
