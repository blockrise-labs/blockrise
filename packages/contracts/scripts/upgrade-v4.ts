// V4 upgrade: deploy new BlockriseLaunchpad + BlockriseCurve implementations (deployer), then the Safe upgrades both proxies.
// Needs DEPLOYER_PRIVATE_KEY and SAFE_OWNER_PRIVATE_KEY. Proxy addresses never change.
import { ethers, network, upgrades } from "hardhat";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execAsOwner, safeInfo } from "./lib/safe";

const CHAIN: Record<string, bigint> = { robinhoodTestnet: 46630n, robinhood: 4663n };

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  if (CHAIN[network.name] !== chainId) throw new Error(`refusing: ${network.name} is chain ${chainId}`);
  const file = join(__dirname, "..", "deployments", `${network.name}.json`);
  const d = JSON.parse(readFileSync(file, "utf8"));
  const owner = new ethers.Wallet(process.env.SAFE_OWNER_PRIVATE_KEY!, ethers.provider);
  const info = await safeInfo(d.safe);
  if (!info.owners.map((a) => a.toLowerCase()).includes(owner.address.toLowerCase())) throw new Error("SAFE_OWNER_PRIVATE_KEY is not a Safe owner");

  for (const name of ["BlockriseLaunchpad", "BlockriseCurve"] as const) {
    const proxy = d.contracts[name].proxy as string;
    const factory = await ethers.getContractFactory(name);
    // Validates the storage layout against the deployed one before deploying anything.
    const impl = (await upgrades.prepareUpgrade(proxy, factory, { kind: "uups" })) as string;
    const current = await upgrades.erc1967.getImplementationAddress(proxy);
    if (current.toLowerCase() === impl.toLowerCase()) {
      console.log(`${name}: already on ${impl}`);
      continue;
    }
    const data = factory.interface.encodeFunctionData("upgradeToAndCall", [impl, "0x"]);
    const hash = await execAsOwner(owner, d.safe, proxy, data);
    const now = await upgrades.erc1967.getImplementationAddress(proxy);
    if (now.toLowerCase() !== impl.toLowerCase()) throw new Error(`${name}: upgrade tx ${hash} did not switch the implementation`);
    console.log(`${name}: ${current} -> ${impl} via Safe ${hash}`);
    d.contracts[name].implementation = impl;
    d.txs.push({ label: `V4 ${name} upgradeToAndCall (Safe)`, hash });
  }
  writeFileSync(file, JSON.stringify(d, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
