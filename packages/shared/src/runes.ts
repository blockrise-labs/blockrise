// Bitcoin Runes primitives: names, spacers, unlock schedule, runestone encoding (spec: docs.ordinals.com/runes/specification).

const SUBSIDY_HALVING_INTERVAL = 210_000;
const UNLOCK_INTERVAL = SUBSIDY_HALVING_INTERVAL / 12;
const UNLOCKED = 12;
export const RESERVED_RUNE = 6402364363415443603228541259936211926n;
export const COMMIT_CONFIRMATIONS = 6;
export const MAX_DIVISIBILITY = 18;

const STEPS: bigint[] = (() => {
  const s: bigint[] = [0n];
  for (let i = 1; i <= 27; i++) s.push(s[i - 1]! * 26n + 26n);
  return s;
})();

export function runeToValue(name: string): bigint {
  let x = 0n;
  for (let i = 0; i < name.length; i++) {
    const c = name.charCodeAt(i);
    if (c < 65 || c > 90) throw new Error(`invalid rune character ${name[i]}`);
    if (i > 0) x += 1n;
    x = x * 26n + BigInt(c - 65);
  }
  return x;
}

export function valueToRune(v: bigint): string {
  let n = v + 1n;
  let s = "";
  while (n > 0n) {
    s = String.fromCharCode(65 + Number((n - 1n) % 26n)) + s;
    n = (n - 1n) / 26n;
  }
  return s;
}

/** Parses "UNCOMMON•GOODS" (also accepts "." or space as separators) into rune name + spacer bitfield. */
export function parseSpacedRune(input: string): { rune: string; spacers: number; spaced: string } {
  const cleaned = input.trim().toUpperCase().replace(/[.\s]/g, "•");
  let rune = "";
  let spacers = 0;
  for (const ch of cleaned) {
    if (ch === "•") {
      if (rune.length === 0 || spacers & (1 << (rune.length - 1))) throw new Error("spacer must sit between letters");
      spacers |= 1 << (rune.length - 1);
    } else rune += ch;
  }
  if (cleaned.endsWith("•")) throw new Error("spacer must sit between letters");
  runeToValue(rune);
  return { rune, spacers, spaced: cleaned };
}

/** Smallest rune value that may be etched in a block at `height` (testnet4 and signet unlock from 0). */
export function minimumAtHeight(network: "mainnet" | "testnet4", height: number): bigint {
  const offset = height + 1;
  const start = network === "mainnet" ? SUBSIDY_HALVING_INTERVAL * 4 : 0;
  const end = start + SUBSIDY_HALVING_INTERVAL;
  if (offset < start) return STEPS[UNLOCKED]!;
  if (offset >= end) return 0n;
  const progress = offset - start;
  const length = UNLOCKED - Math.floor(progress / UNLOCK_INTERVAL);
  const hi = STEPS[length - 1]!;
  const lo = STEPS[length]!;
  const remainder = BigInt(progress % UNLOCK_INTERVAL);
  return lo - ((lo - hi) * remainder) / BigInt(UNLOCK_INTERVAL);
}

export function minimumNameLength(network: "mainnet" | "testnet4", height: number): number {
  return valueToRune(minimumAtHeight(network, height)).length;
}

export function validateRuneName(network: "mainnet" | "testnet4", height: number, rune: string): string | null {
  if (rune.length < 1 || rune.length > 26) return "Rune names are 1 to 26 letters";
  const v = runeToValue(rune);
  if (v >= RESERVED_RUNE) return "That name falls in the reserved range";
  if (v < minimumAtHeight(network, height)) return `Names shorter than ${minimumNameLength(network, height)} letters are still locked`;
  return null;
}

/** Tapscript data push the reveal input must carry for a named etching. */
export function runeCommitment(rune: string): Uint8Array {
  let v = runeToValue(rune);
  const bytes: number[] = [];
  while (v > 0n) {
    bytes.push(Number(v & 0xffn));
    v >>= 8n;
  }
  return Uint8Array.from(bytes);
}

function varint(n: bigint, out: number[]) {
  if (n < 0n) throw new Error("negative varint");
  while (n >> 7n > 0n) {
    out.push(Number((n & 0x7fn) | 0x80n));
    n >>= 7n;
  }
  out.push(Number(n));
}

export type Etching = { rune: string; spacers: number; divisibility: number; premine: bigint; symbol?: string };
export type Edict = { block: bigint; tx: number; amount: bigint; output: number };

const TAG = { body: 0n, divisibility: 1n, flags: 2n, spacers: 3n, rune: 4n, symbol: 5n, premine: 6n, pointer: 22n } as const;

/** Encodes a runestone payload (without OP_RETURN OP_13 prefix). */
export function encodeRunestone(r: { etching?: Etching; edicts?: Edict[]; pointer?: number }): Uint8Array {
  const out: number[] = [];
  const field = (tag: bigint, value: bigint) => {
    varint(tag, out);
    varint(value, out);
  };
  if (r.etching) {
    const e = r.etching;
    field(TAG.flags, 1n);
    field(TAG.rune, runeToValue(e.rune));
    if (e.divisibility) field(TAG.divisibility, BigInt(e.divisibility));
    if (e.spacers) field(TAG.spacers, BigInt(e.spacers));
    if (e.symbol) field(TAG.symbol, BigInt(e.symbol.codePointAt(0)!));
    if (e.premine) field(TAG.premine, e.premine);
  }
  if (r.pointer !== undefined) field(TAG.pointer, BigInt(r.pointer));
  if (r.edicts?.length) {
    varint(TAG.body, out);
    const sorted = [...r.edicts].sort((a, b) => (a.block === b.block ? a.tx - b.tx : a.block < b.block ? -1 : 1));
    let block = 0n;
    let tx = 0;
    for (const e of sorted) {
      const db = e.block - block;
      const dt = db === 0n ? e.tx - tx : e.tx;
      varint(db, out);
      varint(BigInt(dt), out);
      varint(e.amount, out);
      varint(BigInt(e.output), out);
      block = e.block;
      tx = e.tx;
    }
  }
  return Uint8Array.from(out);
}

/** Full OP_RETURN script: OP_RETURN OP_13 <payload pushes of at most 520 bytes>. */
export function runestoneScript(payload: Uint8Array): Uint8Array {
  const out: number[] = [0x6a, 0x5d];
  for (let i = 0; i < payload.length; i += 520) {
    const chunk = payload.subarray(i, i + 520);
    if (chunk.length <= 75) out.push(chunk.length);
    else if (chunk.length <= 255) out.push(0x4c, chunk.length);
    else out.push(0x4d, chunk.length & 0xff, chunk.length >> 8);
    out.push(...chunk);
  }
  return Uint8Array.from(out);
}

export function parseRuneId(id: string): { block: bigint; tx: number } {
  const m = /^(\d+):(\d+)$/.exec(id);
  if (!m) throw new Error(`invalid rune id ${id}`);
  return { block: BigInt(m[1]!), tx: Number(m[2]) };
}

/** Formats a base-unit amount with the rune's divisibility, trimming trailing zeros. */
export function formatRuneAmount(amount: bigint, divisibility: number): string {
  if (divisibility === 0) return amount.toLocaleString("en-US");
  const d = 10n ** BigInt(divisibility);
  const whole = (amount / d).toLocaleString("en-US");
  const frac = (amount % d).toString().padStart(divisibility, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}
