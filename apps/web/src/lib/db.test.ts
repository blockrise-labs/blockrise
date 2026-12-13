import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@blockrise/db", () => ({ getPrisma: () => null }));
const { plain } = await import("./db");

/** Shaped like Prisma's Decimal: toJSON turns exponential from 1e21, toFixed(0) stays exact. */
const big = { d: [5600000], toFixed: () => "5600000000000000000000000", toJSON: () => "5.6e+24" };

describe("plain", () => {
  it("writes large Decimals as full integers", () => expect(plain({ virtualToken: big })).toEqual({ virtualToken: "5600000000000000000000000" }));
  it("writes bigints as strings", () => expect(plain({ n: 7n })).toEqual({ n: "7" }));
});
