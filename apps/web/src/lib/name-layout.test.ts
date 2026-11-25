import { describe, expect, it } from "vitest";
import { fitName, splitAtSpacers } from "./name-layout";

const measure = (s: string) => s.length * 0.6;

describe("splitAtSpacers", () => {
  it("keeps names without spacers on one line", () => expect(splitAtSpacers("BLOCKRISE", 3)).toEqual(["BLOCKRISE"]));
  it("balances two lines and keeps the spacer", () => expect(splitAtSpacers("SATOSHI•RISES", 2)).toEqual(["SATOSHI•", "RISES"]));
  it("balances three lines", () => expect(splitAtSpacers("NUMBER•GO•UP•MACHINE", 3)).toEqual(["NUMBER•", "GO•UP•", "MACHINE"]));
});

describe("fitName", () => {
  it("uses one line in a wide box", () => expect(fitName("SATOSHI•RISES", measure, { w: 1200, h: 250 }).lines).toHaveLength(1));
  it("stacks in a narrow box", () => expect(fitName("SATOSHI•RISES", measure, { w: 360, h: 300 }).lines).toEqual(["SATOSHI•", "RISES"]));
  it("never overflows the box", () => {
    const { lines, size } = fitName("ORANGE•BLOCK•ENERGY", measure, { w: 400, h: 200 });
    expect(Math.max(...lines.map(measure)) * size).toBeLessThanOrEqual(400.0001);
    expect(lines.length * 0.92 * size).toBeLessThanOrEqual(200.0001);
  });
});
