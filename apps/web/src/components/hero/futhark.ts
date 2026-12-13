/** The 24 Elder Futhark runes as straight strokes (polylines of x,y pairs), drawn by the hero's sigil rings. */
const RAW: [string, string, number[][]][] = [
  ["Fehu", "wealth", [[0, 0, 0, 1], [0, 0.3, 0.5, 0], [0, 0.55, 0.5, 0.25]]],
  ["Uruz", "strength", [[0, 1, 0, 0, 0.5, 0.3, 0.5, 1]]],
  ["Thurisaz", "force", [[0, 0, 0, 1], [0, 0.25, 0.4, 0.5, 0, 0.75]]],
  ["Ansuz", "signal", [[0, 0, 0, 1], [0, 0, 0.5, 0.3], [0, 0.3, 0.5, 0.6]]],
  ["Raidho", "journey", [[0, 1, 0, 0, 0.45, 0.25, 0, 0.5, 0.45, 1]]],
  ["Kaunan", "torch", [[0.45, 0.15, 0, 0.5, 0.45, 0.85]]],
  ["Gebo", "gift", [[0, 0, 0.6, 1], [0.6, 0, 0, 1]]],
  ["Wunjo", "joy", [[0, 1, 0, 0, 0.42, 0.22, 0, 0.45]]],
  ["Hagalaz", "storm", [[0, 0, 0, 1], [0.5, 0, 0.5, 1], [0, 0.35, 0.5, 0.65]]],
  ["Naudiz", "need", [[0.25, 0, 0.25, 1], [0, 0.35, 0.5, 0.6]]],
  ["Isa", "stillness", [[0, 0, 0, 1]]],
  ["Jera", "harvest", [[0.3, 0.1, 0.05, 0.35, 0.3, 0.6], [0.3, 0.4, 0.55, 0.65, 0.3, 0.9]]],
  ["Eihwaz", "endurance", [[0.3, 0, 0.3, 1], [0.3, 0, 0.55, 0.2], [0.3, 1, 0.05, 0.8]]],
  ["Perthro", "chance", [[0, 0, 0, 1], [0, 0, 0.25, 0.25, 0.5, 0], [0, 1, 0.25, 0.75, 0.5, 1]]],
  ["Algiz", "shield", [[0.3, 1, 0.3, 0], [0, 0, 0.3, 0.4, 0.6, 0]]],
  ["Sowilo", "sun", [[0.45, 0, 0.05, 0.35, 0.45, 0.65, 0.05, 1]]],
  ["Tiwaz", "victory", [[0.3, 0, 0.3, 1], [0, 0.3, 0.3, 0, 0.6, 0.3]]],
  ["Berkano", "growth", [[0, 1, 0, 0, 0.45, 0.25, 0, 0.5, 0.45, 0.75, 0, 1]]],
  ["Ehwaz", "motion", [[0, 1, 0, 0, 0.3, 0.35, 0.6, 0, 0.6, 1]]],
  ["Mannaz", "people", [[0, 1, 0, 0, 0.6, 0.45], [0.6, 1, 0.6, 0, 0, 0.45]]],
  ["Laguz", "flow", [[0, 1, 0, 0, 0.45, 0.3]]],
  ["Ingwaz", "seed", [[0.3, 0.2, 0.6, 0.5, 0.3, 0.8, 0, 0.5, 0.3, 0.2]]],
  ["Dagaz", "dawn", [[0, 0, 0, 1, 0.6, 0, 0.6, 1, 0, 0]]],
  ["Othala", "heritage", [[0.05, 1, 0.55, 0.5, 0.3, 0.2, 0.05, 0.5, 0.55, 1]]],
];

/** Each rune centred on its own box: x around 0, y from -0.5 (top) to 0.5, in units of glyph height. */
export const FUTHARK = RAW.map(([name, sense, strokes]) => {
  const xs = strokes.flatMap((s) => s.filter((_, i) => i % 2 === 0));
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  return { name, sense, strokes: strokes.map((s) => s.map((v, i) => (i % 2 ? v - 0.5 : v - mid))) };
});

/** SVG path data for one rune at height h. */
export const glyphPath = (strokes: number[][], h: number) =>
  strokes.map((s) => s.reduce((d, v, i) => d + (i % 2 ? " " : i ? "L" : "M") + +(v * h).toFixed(2), "")).join("");
