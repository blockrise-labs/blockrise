import { Meta, cx } from "./ui/primitives";

/** Shown until the first reserve check exists: the invariant itself, drawn as the two quantities it compares. */
export function ReserveRule() {
  return (
    <div className="grid gap-6 px-5 py-6">
      {[
        ["In custody", "Summed from custody UTXOs on Bitcoin", "bg-btc shadow-[0_0_14px_rgba(244,104,6,0.6)]"],
        ["Owed to holders", "Token supply + pending releases", "bg-rh shadow-[0_0_14px_rgba(164,201,36,0.5)]"],
      ].map(([k, d, tone]) => (
        <div key={k}>
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-sm text-fg">{k}</p>
            <Meta className="hidden sm:inline">{d}</Meta>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-fg/10">
            <div className={cx("h-full w-full rounded-full", tone)} />
          </div>
        </div>
      ))}
      <div className="grid gap-2 border-t border-line pt-5 font-mono text-xs sm:grid-cols-2">
        <p className="text-fg-2">owed ≤ custody → mint allowed</p>
        <p className="text-fg-2">owed &gt; custody → gap flagged</p>
      </div>
    </div>
  );
}
