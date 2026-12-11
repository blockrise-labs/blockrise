import "server-only";
import { z } from "zod";

const schema = z.object({
  NETWORK: z.enum(["testnet", "mainnet"]),
  DATABASE_URL: z.string().url(),
  RPC_URL: z.string().url(),
  CUSTODY_PUBKEY: z.string().regex(/^0[23][0-9a-fA-F]{64}$/),
  MEMPOOL_API: z.string().url(),
  UNISAT_API: z.string().url(),
  UNISAT_API_KEY: z.string().optional(),
  COMMIT_TTL_HOURS: z.coerce.number().int().positive().default(24),
  /** Uploaded launch logos; must live outside the release folder so deploys keep them. */
  MEDIA_DIR: z.string().default("./media"),
  /** Comma-separated operator wallets that are labelled, never shown, on the site. */
  PROJECT_WALLETS: z.string().default(""),
});

let cached: z.infer<typeof schema> | null = null;

/** Validated server environment; throws at first use if anything is missing. */
export function env() {
  if (cached) return cached;
  const r = schema.safeParse(process.env);
  if (!r.success) throw new Error(`Invalid server env: ${r.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  cached = r.data;
  return cached;
}

let project: Set<string> | null = null;
/** True for the operator key(s) set in PROJECT_WALLETS; the site shows "Blockrise" instead of the address. */
export function isProjectWallet(a?: string | null): boolean {
  project ??= new Set(env().PROJECT_WALLETS.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
  return Boolean(a && project.has(a.toLowerCase()));
}
