import { z } from "zod";

const schema = z.object({
  NETWORK: z.enum(["testnet", "mainnet"]),
  DATABASE_URL: z.string().url(),
  RPC_URL: z.string().url(),
  DEPLOYER_PRIVATE_KEY: z.string().regex(/^(0x)?[0-9a-fA-F]{64}$/),
  MEMPOOL_API: z.string().url(),
  UNISAT_API: z.string().url(),
  UNISAT_API_KEY: z.string().optional(),
  COMMIT_TTL_HOURS: z.coerce.number().int().positive().default(24),
  REVEAL_CONFIRMATIONS: z.coerce.number().int().positive().default(3),
  DEPOSIT_CONFIRMATIONS: z.coerce.number().int().positive().default(3),
  POLL_MS: z.coerce.number().int().positive().default(5000),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(): Env {
  const r = schema.safeParse(process.env);
  if (!r.success) {
    console.error("invalid worker environment:", r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    process.exit(1);
  }
  return r.data;
}
