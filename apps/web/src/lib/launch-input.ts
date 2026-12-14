import { z } from "zod";
import { MAX_DIVISIBILITY, parseSpacedRune } from "@blockrise/shared";

const U128_MAX = (1n << 128n) - 1n;
/** Optional text field: empty input counts as not given. */
const opt = <T extends z.ZodTypeAny>(t: T) => z.preprocess((v) => (v === "" || v === null ? undefined : v), t.optional());

export const launchInput = z
  .object({
    name: z.string().trim().min(1).max(60),
    ticker: z.string().trim().regex(/^[A-Za-z0-9]{2,10}$/, "Ticker is 2 to 10 letters or digits").transform((s) => s.toUpperCase()),
    supply: z.string().trim().regex(/^[1-9][0-9]{0,20}$/, "Whole-number supply, up to 21 digits"),
    divisibility: z.coerce.number().int().min(0).max(MAX_DIVISIBILITY),
    symbol: z.string().trim().refine((s) => [...s].length === 1, "One character").default("¤"),
    creatorEvm: z.string().regex(/^0x[0-9a-fA-F]{40}$/, "EVM address"),
    payWith: z.enum(["btc", "eth"]).default("btc"),
    // ETH launches refund to the float, so they send no Bitcoin address.
    refundBtcAddress: z.string().trim().max(90).default(""),
    description: opt(z.string().trim().max(280, "Up to 280 characters")),
    website: opt(z.string().trim().max(120).regex(/^https:\/\/[^\s/$.?#][^\s]*$/, "Website must start with https://")),
    xUrl: opt(z.string().trim().regex(/^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/?$/, "Use an x.com profile link")),
    logo: opt(z.string().regex(/^[0-9a-f]{64}\.(png|jpg|webp)$/, "Upload the logo again")),
  })
  .transform((v, ctx) => {
    let parsed: ReturnType<typeof parseSpacedRune>;
    try {
      parsed = parseSpacedRune(v.name);
    } catch (e) {
      ctx.addIssue({ code: "custom", path: ["name"], message: (e as Error).message });
      return z.NEVER;
    }
    const base = BigInt(v.supply) * 10n ** BigInt(v.divisibility);
    if (base > U128_MAX) {
      ctx.addIssue({ code: "custom", path: ["supply"], message: "Supply too large for a Rune" });
      return z.NEVER;
    }
    return { ...v, ...parsed, supplyBase: base };
  });

export type LaunchInput = z.infer<typeof launchInput>;
