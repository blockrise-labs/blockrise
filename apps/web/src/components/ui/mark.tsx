/** Blockrise four-petal mark: orange = Bitcoin, green = Robinhood Chain, ivory = balance. */
export const leaf = (x: number, y: number, s: number, R: number, r: number, flip: boolean) =>
  flip
    ? `M${x + r} ${y}H${x + s - R}A${R} ${R} 0 0 1 ${x + s} ${y + R}V${y + s - r}A${r} ${r} 0 0 1 ${x + s - r} ${y + s}H${x + R}A${R} ${R} 0 0 1 ${x} ${y + s - R}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
    : `M${x + R} ${y}H${x + s - r}A${r} ${r} 0 0 1 ${x + s} ${y + r}V${y + s - R}A${R} ${R} 0 0 1 ${x + s - R} ${y + s}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + s - r}V${y + R}A${R} ${R} 0 0 1 ${x + R} ${y}Z`;

/** The four petals on the 96×96 artboard, top-left, top-right, bottom-left, bottom-right. */
export const PETALS = [
  { d: leaf(0, 0, 46, 22, 3, false), fill: "#F46806" },
  { d: leaf(50, 0, 46, 22, 3, true), fill: "#D5C6B3" },
  { d: leaf(0, 50, 46, 22, 3, true), fill: "#B7A797" },
  { d: leaf(50, 50, 46, 22, 3, false), fill: "#A4C924" },
];

export function Mark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" className={className} aria-hidden>
      {PETALS.map((p) => (
        <path key={p.fill} d={p.d} fill={p.fill} />
      ))}
    </svg>
  );
}
