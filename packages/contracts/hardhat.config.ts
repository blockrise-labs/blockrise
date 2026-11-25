import "@nomicfoundation/hardhat-toolbox";
import "@openzeppelin/hardhat-upgrades";
import type { HardhatUserConfig } from "hardhat/config";
import { config as loadEnv } from "dotenv";

loadEnv({ path: process.env.DOTENV_PATH ?? ".env" });
const accounts = process.env.DEPLOYER_PRIVATE_KEY ? [process.env.DEPLOYER_PRIVATE_KEY] : [];

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",
    settings: { optimizer: { enabled: true, runs: 200 }, viaIR: true, evmVersion: "cancun" },
  },
  networks: {
    hardhat: process.env.FORK_URL
      ? { chainId: Number(process.env.FORK_CHAIN_ID), forking: { url: process.env.FORK_URL }, accounts: accounts.map((privateKey) => ({ privateKey, balance: "1000000000000000000" })) }
      : {},
    robinhoodTestnet: { url: process.env.RPC_URL_TESTNET ?? "https://rpc.testnet.chain.robinhood.com", chainId: 46630, accounts },
    robinhood: { url: process.env.RPC_URL_MAINNET ?? "https://rpc.mainnet.chain.robinhood.com", chainId: 4663, accounts },
  },
  etherscan: {
    apiKey: { robinhoodTestnet: "blockscout", robinhood: "blockscout" },
    customChains: [
      {
        network: "robinhoodTestnet",
        chainId: 46630,
        urls: { apiURL: "https://explorer.testnet.chain.robinhood.com/api", browserURL: "https://explorer.testnet.chain.robinhood.com" },
      },
      {
        network: "robinhood",
        chainId: 4663,
        urls: { apiURL: "https://robinhoodchain.blockscout.com/api", browserURL: "https://robinhoodchain.blockscout.com" },
      },
    ],
  },
  sourcify: { enabled: false },
};

export default config;
