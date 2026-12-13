import { describe, expect, it } from "vitest";
import { toBig } from "./format";

describe("toBig", () => {
  it("takes numbers past 1e21, where toFixed turns exponential", () => expect(toBig(5.6e24)).toBe(5600000000000000335544320n));
  it("keeps strings and bigints exact", () => {
    expect(toBig("5600000000000000000000000")).toBe(5600000000000000000000000n);
    expect(toBig(7n)).toBe(7n);
  });
});
