import type { PrismaClient } from "@blockrise/db";
import { custodyAddress, floatAddress, NETWORKS, type BtcNet } from "@blockrise/shared";
import { hexToBytes } from "@noble/hashes/utils.js";
import { p2wpkh } from "@scure/btc-signer";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { btcNetwork } from "@blockrise/shared";
import type { Env } from "./env";
import type { Chain } from "./chain";
import { mempool, unisat, type Mempool, type Unisat } from "./btc/api";
import { childPriv, custodyFromKey, type Custody } from "./btc/keys";

export type Ctx = {
  env: Env;
  db: PrismaClient;
  chain: Chain;
  btc: Mempool;
  idx: Unisat;
  custody: Custody;
  net: BtcNet;
  custodyAddress: string;
  /** Plain-BTC float that funds ETH-paid launches. */
  float: { address: string; priv: Uint8Array; script: Uint8Array };
  keyFor: (address: string) => Promise<{ priv: Uint8Array; script: Uint8Array } | null>;
};

export function makeCtx(env: Env, db: PrismaClient, chain: Chain): Ctx {
  const custody = custodyFromKey(env.DEPLOYER_PRIVATE_KEY);
  const net = NETWORKS[env.NETWORK].btcNetwork;
  const main = custodyAddress(net, custody.masterPubHex);
  const mainScript = p2wpkh(custody.masterPub, btcNetwork(net)).script;
  const floatPriv = childPriv(custody, "float");
  const float = { address: floatAddress(net, custody.masterPubHex), priv: floatPriv, script: p2wpkh(secp256k1.getPublicKey(floatPriv, true), btcNetwork(net)).script };
  return {
    env, db, chain, custody, net,
    btc: mempool(env),
    idx: unisat(env),
    custodyAddress: main,
    float,
    keyFor: async (address) => {
      if (address === main) return { priv: custody.masterPriv, script: mainScript };
      const d = await db.deposit.findUnique({ where: { depositAddress: address } });
      if (!d) return null;
      const priv = childPriv(custody, `deposit:${d.seq}`);
      return { priv, script: p2wpkh(secp256k1.getPublicKey(priv, true), btcNetwork(net)).script };
    },
  };
}

export const txidToBytes32 = (txid: string) => `0x${txid}` as `0x${string}`;
export const hex = hexToBytes;
