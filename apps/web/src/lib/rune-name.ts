/** Normalizes free text to a spaced Rune name: A–Z with single • spacers, at most 26 letters. Keeps a trailing • while typing. */
export function cleanRuneName(input: string, max = 26) {
  const s = input.toUpperCase().replace(/[.\s•_-]+/g, "•").replace(/[^A-Z•]/g, "");
  let out = "";
  let letters = 0;
  for (const ch of s) {
    if (ch === "•") {
      if (out && !out.endsWith("•")) out += ch;
    } else {
      if (letters >= max) break;
      letters++;
      out += ch;
    }
  }
  return out;
}

/** Final form for URLs and cards: no trailing spacer. */
export const finalRuneName = (input: string) => cleanRuneName(input).replace(/•+$/, "");
