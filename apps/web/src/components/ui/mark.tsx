/** Blockrise four-petal mark: orange = Bitcoin, green = Robinhood Chain, ivory = balance. */
export const leaf = (x: number, y: number, s: number, R: number, r: number, flip: boolean) =>
  flip
    ? `M${x + r} ${y}H${x + s - R}A${R} ${R} 0 0 1 ${x + s} ${y + R}V${y + s - r}A${r} ${r} 0 0 1 ${x + s - r} ${y + s}H${x + R}A${R} ${R} 0 0 1 ${x} ${y + s - R}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
    : `M${x + R} ${y}H${x + s - r}A${r} ${r} 0 0 1 ${x + s} ${y + r}V${y + s - R}A${R} ${R} 0 0 1 ${x + s - R} ${y + s}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + s - r}V${y + R}A${R} ${R} 0 0 1 ${x + R} ${y}Z`;

export function Mark({ size = 24, className }: { size?: number; className?: string }) {
  const s = 46;
  const g = 4;
  const R = 22;
  const r = 3;
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" className={className} aria-hidden>
      <path d={leaf(0, 0, s, R, r, false)} fill="#F46806" />
      <path d={leaf(s + g, 0, s, R, r, true)} fill="#D5C6B3" />
      <path d={leaf(0, s + g, s, R, r, true)} fill="#B7A797" />
      <path d={leaf(s + g, s + g, s, R, r, false)} fill="#A4C924" />
    </svg>
  );
}
