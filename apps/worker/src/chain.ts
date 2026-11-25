import { createPublicClient, createWalletClient, http, type Hash } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { NETWORKS, blockriseLaunchpadAbi, blockriseCurveAbi, type NetworkConfig } from "@blockrise/shared";
import type { Env } from "./env";
import { log } from "./log";

export function makeChain(env: Env) {
  const net: NetworkConfig = NETWORKS[env.NETWORK];
  if (!net.deployment) throw new Error(`no deployment for ${env.NETWORK}`);
  const transport = http(env.RPC_URL, { timeout: 30_000, retryCount: 2 });
  const pub = createPublicClient({ chain: net.chain, transport });
  const account = privateKeyToAccount(`0x${env.DEPLOYER_PRIVATE_KEY.replace(/^0x/, "")}`);
  const wallet = createWalletClient({ chain: net.chain, transport, account });
  const d = net.deployment;

  // The deployer wallet is shared with other services, so nonce races are retried.
  async function send(label: string, fn: () => Promise<Hash>): Promise<Hash> {
    const chainId = await pub.getChainId();
    if (chainId !== net.chain.id) throw new Error(`wrong chain ${chainId}`);
    let last: unknown;
    for (let i = 0; i < 4; i++) {
      try {
        const hash = await fn();
        const r = await pub.waitForTransactionReceipt({ hash, timeout: 120_000 });
        if (r.status !== "success") throw new Error(`${label} reverted: ${hash}`);
        log("chain", "tx confirmed", { label, hash, gasUsed: r.gasUsed, cost: r.gasUsed * r.effectiveGasPrice });
        return hash;
      } catch (e) {
        last = e;
        const msg = String((e as Error).message);
        if (!/nonce|replacement|underpriced|already known/i.test(msg)) throw e;
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
    }
    throw last;
  }

  return {
    net,
    pub,
    wallet,
    account,
    send,
    launchpad: { address: d.contracts.BlockriseLaunchpad.proxy, abi: blockriseLaunchpadAbi },
    curve: { address: d.contracts.BlockriseCurve.proxy, abi: blockriseCurveAbi },
  };
}

export type Chain = ReturnType<typeof makeChain>;
