import { NETWORKS, type NetworkKey } from "@blockrise/shared";

export const NETWORK_KEY: NetworkKey = process.env.NEXT_PUBLIC_NETWORK === "mainnet" ? "mainnet" : "testnet";
export const NET = NETWORKS[NETWORK_KEY];
export const DEPLOYMENT = NET.deployment;
export const IS_TESTNET = NETWORK_KEY === "testnet";
export const TOKEN_CA = (process.env.NEXT_PUBLIC_TOKEN_CA ?? "").trim();
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://testnet.blockrise.tech";
export const X_URL = "https://x.com/BlockRiseTech";
