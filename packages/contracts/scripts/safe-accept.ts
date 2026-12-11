// Run with the Safe owner key: the Safe accepts ownership of BlockriseCurve (Ownable2Step).
import { ethers, network } from "hardhat";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execAsOwner, safeInfo } from "./lib/safe";

async function main() {
  const [owner] = await ethers.getSigners();
  const d = JSON.parse(readFileSync(join(__dirname, "..", "deployments", `${process.env.DEPLOY_TAG ?? network.name}.json`), "utf8"));
  const curve = await ethers.getContractAt("BlockriseCurve", d.contracts.BlockriseCurve.proxy);
  const info = await safeInfo(d.safe);
  if (!info.owners.map((a) => a.toLowerCase()).includes((await owner.getAddress()).toLowerCase())) throw new Error("signer is not a Safe owner");
  if ((await curve.owner()).toLowerCase() === d.safe.toLowerCase()) return console.log("curve already owned by the Safe");
  if ((await curve.pendingOwner()).toLowerCase() !== d.safe.toLowerCase()) throw new Error("Safe is not the pending owner");
  const hash = await execAsOwner(owner, d.safe, await curve.getAddress(), curve.interface.encodeFunctionData("acceptOwnership"));
  console.log(`curve.acceptOwnership via Safe: ${hash}; owner=${await curve.owner()}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
