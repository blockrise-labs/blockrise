import { defineChain } from "viem";
import mainnetDeployment from "./generated/deployment.robinhood.json";
import testnetDeployment from "./generated/deployment.robinhoodTestnet.json";

export type NetworkKey = "testnet" | "mainnet";

export const robinhoodTestnet = defineChain({
  id: 46630,
  name: "Robinhood Chain Testnet",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.chain.robinhood.com"] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://explorer.testnet.chain.robinhood.com" } },
  testnet: true,
});

export const robinhoodMainnet = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.mainnet.chain.robinhood.com"] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://robinhoodchain.blockscout.com" } },
});

type Addr = `0x${string}`;

export type Deployment = {
  chainId: number;
  startBlock: number;
  weth: Addr;
  dexFactory: Addr;
  dexRouter: Addr;
  feeBps: number;
  creatorShareBps: number;
  /** Safe that owns upgrades, admin rights and protocol fees. */
  safe: Addr;
  graduationTarget: string;
  contracts: {
    BlockriseLaunchpad: { proxy: Addr; implementation: Addr };
    BlockriseCurve: { proxy: Addr; implementation: Addr };
    BlockriseRune: { beacon: Addr; implementation: Addr };
  };
};

export type NetworkConfig = {
  key: NetworkKey;
  chain: typeof robinhoodTestnet | typeof robinhoodMainnet;
  explorer: string;
  btcNetwork: "testnet4" | "mainnet";
  btcExplorer: string;
  deployment: Deployment | null;
  dexLabel: string;
};

export const NETWORKS: Record<NetworkKey, NetworkConfig> = {
  testnet: {
    key: "testnet",
    chain: robinhoodTestnet,
    explorer: "https://explorer.testnet.chain.robinhood.com",
    btcNetwork: "testnet4",
    btcExplorer: "https://mempool.space/testnet4",
    deployment: testnetDeployment as unknown as Deployment,
    dexLabel: "Uniswap V2 (canonical bytecode, testnet instance)",
  },
  mainnet: {
    key: "mainnet",
    chain: robinhoodMainnet,
    explorer: "https://robinhoodchain.blockscout.com",
    btcNetwork: "mainnet",
    btcExplorer: "https://mempool.space",
    deployment: mainnetDeployment as unknown as Deployment,
    dexLabel: "Uniswap V2",
  },
};

export const explorerTx = (n: NetworkConfig, hash: string) => `${n.explorer}/tx/${hash}`;
export const explorerAddress = (n: NetworkConfig, addr: string) => `${n.explorer}/address/${addr}`;
export const btcTx = (n: NetworkConfig, txid: string) => `${n.btcExplorer}/tx/${txid}`;
export const btcAddress = (n: NetworkConfig, addr: string) => `${n.btcExplorer}/address/${addr}`;
