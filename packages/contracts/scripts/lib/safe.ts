// Minimal Safe 1.4.1 helpers: create a Safe and execute a call as its single owner.
import { ethers } from "hardhat";
import type { Signer } from "ethers";

// Canonical Safe 1.4.1 deployments (present on Robinhood Chain testnet and mainnet).
export const SAFE = {
  proxyFactory: "0x4e1DCf7AD4e460CfD30791CCC4F9c8a4f820ec67",
  singletonL2: "0x29fcB43b46531BcA003ddC8FCB67FFE91900C762",
  fallbackHandler: "0xfd0732Dc9E303f09fCEf3a7388Ad10A83459Ec99",
};

const factoryAbi = [
  "function createProxyWithNonce(address singleton, bytes initializer, uint256 saltNonce) returns (address proxy)",
  "event ProxyCreation(address indexed proxy, address singleton)",
];
const safeAbi = [
  "function setup(address[] owners, uint256 threshold, address to, bytes data, address fallbackHandler, address paymentToken, uint256 payment, address paymentReceiver)",
  "function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures) payable returns (bool)",
  "function getOwners() view returns (address[])",
  "function getThreshold() view returns (uint256)",
];

export async function createSafe(sender: Signer, owner: string, saltNonce: bigint) {
  for (const a of [SAFE.proxyFactory, SAFE.singletonL2]) {
    if ((await ethers.provider.getCode(a)) === "0x") throw new Error(`Safe contract missing on this chain: ${a}`);
  }
  const handler = (await ethers.provider.getCode(SAFE.fallbackHandler)) === "0x" ? ethers.ZeroAddress : SAFE.fallbackHandler;
  const setup = new ethers.Interface(safeAbi).encodeFunctionData("setup", [
    [owner], 1n, ethers.ZeroAddress, "0x", handler, ethers.ZeroAddress, 0n, ethers.ZeroAddress,
  ]);
  const factory = new ethers.Contract(SAFE.proxyFactory, factoryAbi, sender);
  const tx = await factory.createProxyWithNonce(SAFE.singletonL2, setup, saltNonce);
  const r = await tx.wait();
  const ev = r!.logs.map((l: any) => { try { return factory.interface.parseLog(l); } catch { return null; } }).find((e: any) => e?.name === "ProxyCreation");
  if (!ev) throw new Error("ProxyCreation event not found");
  return { address: ev.args.proxy as string, hash: tx.hash as string };
}

/** Execute `to.call(data)` from a 1/1 Safe; the owner sends the tx, so a pre-validated signature suffices. */
export async function execAsOwner(owner: Signer, safe: string, to: string, data: string) {
  const ownerAddr = await owner.getAddress();
  const sig = ethers.concat([ethers.zeroPadValue(ownerAddr, 32), ethers.ZeroHash, "0x01"]);
  const s = new ethers.Contract(safe, safeAbi, owner);
  const tx = await s.execTransaction(to, 0n, data, 0, 0n, 0n, 0n, ethers.ZeroAddress, ethers.ZeroAddress, sig);
  await tx.wait();
  return tx.hash as string;
}

export async function safeInfo(safe: string) {
  const s = new ethers.Contract(safe, safeAbi, ethers.provider);
  return { owners: (await s.getOwners()) as string[], threshold: (await s.getThreshold()) as bigint };
}
