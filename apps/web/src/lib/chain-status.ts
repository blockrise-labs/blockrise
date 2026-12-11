import "server-only";
import { createPublicClient, http } from "viem";
import { NET, DEPLOYMENT } from "./network";
import { env } from "./env";
import { cached } from "./cache";

export const rpcClient = () => createPublicClient({ chain: NET.chain, transport: http(env().RPC_URL, { timeout: 15_000 }) });

export async function bitcoinTip(): Promise<number | null> {
  return cached("btc-tip", 30_000, async () => {
    const r = await fetch(`${env().MEMPOOL_API}/blocks/tip/height`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) throw new Error("mempool tip");
    return Number(await r.text());
  }).catch(() => null);
}

export async function robinhoodBlock(): Promise<number | null> {
  return cached("rh-block", 3_000, async () => Number(await rpcClient().getBlockNumber())).catch(() => null);
}

export type ContractRow = {
  name: string;
  role: string;
  address: string;
  kind: "UUPS proxy" | "Implementation" | "Beacon" | "External";
  implementation?: string;
  verified: boolean | null;
};

async function isVerified(address: string): Promise<boolean | null> {
  return cached(`verified:${address}`, 10 * 60_000, async () => {
    const r = await fetch(`${NET.explorer}/api/v2/smart-contracts/${address}`, { signal: AbortSignal.timeout(8000), cache: "no-store" }).catch(() => null);
    if (r?.ok) {
      const j = (await r.json()) as { is_verified?: boolean };
      if (j.is_verified) return true;
    }
    // The mainnet explorer API sits behind a key/bot wall; Blockscout imports Sourcify matches, so Sourcify is the same source of truth.
    const s = await fetch(`https://sourcify.dev/server/v2/contract/${NET.chain.id}/${address}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!s.ok) return false;
    const m = ((await s.json()) as { match?: string | null }).match;
    return m === "match" || m === "exact_match";
  }).catch(() => null);
}

export async function contractRows(): Promise<ContractRow[]> {
  if (!DEPLOYMENT) return [];
  const c = DEPLOYMENT.contracts;
  const rows: Omit<ContractRow, "verified">[] = [
    { name: "BlockriseLaunchpad", role: "Rune registry, reserve ledger and bridge controller. Refuses any mint above the attested reserve.", address: c.BlockriseLaunchpad.proxy, kind: "UUPS proxy", implementation: c.BlockriseLaunchpad.implementation },
    { name: "BlockriseCurve", role: "WETH bonding-curve markets, quotes, fees and graduation into Uniswap V2.", address: c.BlockriseCurve.proxy, kind: "UUPS proxy", implementation: c.BlockriseCurve.implementation },
    { name: "BlockriseRune", role: "ERC-20 template for every Rune. One beacon upgrades all Rune tokens at once.", address: c.BlockriseRune.beacon, kind: "Beacon", implementation: c.BlockriseRune.implementation },
    { name: "WETH", role: "Canonical wrapped ether on Robinhood Chain. Quote asset for every curve.", address: DEPLOYMENT.weth, kind: "External" },
    { name: "UniswapV2Factory", role: `Graduation venue: ${NET.dexLabel}.`, address: DEPLOYMENT.dexFactory, kind: "External" },
  ];
  return Promise.all(rows.map(async (r) => ({ ...r, verified: await isVerified(r.address) })));
}
