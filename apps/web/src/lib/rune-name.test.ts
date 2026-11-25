import { describe, expect, it } from "vitest";
import { cleanRuneName, finalRuneName } from "./rune-name";

describe("cleanRuneName", () => {
  it("uppercases and turns separators into single spacers", () => {
    expect(cleanRuneName("satoshi  rises.now")).toBe("SATOSHI•RISES•NOW");
  });
  it("drops leading spacers, digits and symbols", () => {
    expect(cleanRuneName(" ..ab1c$d")).toBe("ABCD");
  });
  it("caps the letter count", () => {
    expect(cleanRuneName("A".repeat(40)).length).toBe(26);
  });
  it("keeps a trailing spacer while typing, drops it when final", () => {
    expect(cleanRuneName("MOON ")).toBe("MOON•");
    expect(finalRuneName("MOON ")).toBe("MOON");
  });
});
