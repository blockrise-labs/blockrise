/** Split a spaced Rune name into up to `k` lines at its • spacers, balancing letters per line. Spacers stay at line ends. */
export function splitAtSpacers(name: string, k: number): string[] {
  const parts = name.split("•");
  if (k <= 1 || parts.length < 2) return [name];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const lines: string[][] = [[]];
  let acc = 0;
  for (const p of parts) {
    const cur = lines[lines.length - 1]!;
    if (cur.length && lines.length < k && acc + p.length / 2 > (total * lines.length) / k) lines.push([p]);
    else cur.push(p);
    acc += p.length;
  }
  return lines.map((l, i) => l.join("•") + (i < lines.length - 1 ? "•" : ""));
}

/** Pick the line split that gives the largest type inside a w×h box. `measure` returns a line's width at font size 1. */
export function fitName(name: string, measure: (line: string) => number, box: { w: number; h: number }, lineHeight = 0.92, maxLines = 3) {
  let best = { lines: [name], size: 0 };
  for (let k = 1; k <= maxLines; k++) {
    const lines = splitAtSpacers(name, k);
    if (lines.length < k) break;
    const size = Math.min(box.w / Math.max(...lines.map(measure)), box.h / (lines.length * lineHeight));
    // More lines only when it clearly wins: one long line reads better than a stack.
    if (size > best.size * (k > 1 ? 1.12 : 1)) best = { lines, size };
  }
  return best;
}
