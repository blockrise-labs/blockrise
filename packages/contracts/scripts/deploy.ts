import { ethers, network, upgrades } from "hardhat";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import factoryArtifact from "@uniswap/v2-core/build/UniswapV2Factory.json";
import pairArtifact from "@uniswap/v2-core/build/UniswapV2Pair.json";
import routerArtifact from "@uniswap/v2-periphery/build/UniswapV2Router02.json";

type NetConfig = {
  chainId: bigint;
  weth: string;
  dexFactory?: string;
  dexRouter?: string;
  pairInitCodeHash?: string;
  feeBps: number;
  graduationTarget: bigint;
};

const CONFIG: Record<string, NetConfig> = {
  "46630": {
    chainId: 46630n,
    weth: "0x7943e237c7F95DA44E0301572D358911207852Fa",
    feeBps: 100,
    graduationTarget: ethers.parseEther("0.0005"),
  },
  "4663": {
    chainId: 4663n,
    weth: "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73",
    dexFactory: "0x8bceaa40b9acdfaedf85adf4ff01f5ad6517937f",
    dexRouter: "0x89e5db8b5aa49aa85ac63f691524311aeb649eba",
    feeBps: 100,
    graduationTarget: ethers.parseEther("1"),
  },
};

const txs: { label: string; hash: string; gasUsed: string; gasPrice: string; costWei: string }[] = [];

async function track(label: string, hash: string | undefined) {
  if (!hash) return;
  const r = await ethers.provider.getTransactionReceipt(hash);
  if (!r) throw new Error(`no receipt for ${label}`);
  const cost = r.gasUsed * r.gasPrice;
  txs.push({ label, hash, gasUsed: r.gasUsed.toString(), gasPrice: r.gasPrice.toString(), costWei: cost.toString() });
  console.log(`${label}: ${hash} gas=${r.gasUsed} cost=${ethers.formatEther(cost)} ETH`);
}

async function main() {
  const [deployer] = await ethers.getSigners();
  const { chainId } = await ethers.provider.getNetwork();
  const cfg = CONFIG[chainId.toString()];
  if (!cfg) throw new Error(`unsupported chain ${chainId}`);
  const startBalance = await ethers.provider.getBalance(deployer.address);
  console.log(`network=${network.name} chainId=${chainId} deployer=${deployer.address}`);
  console.log(`balance=${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH`);

  let { dexFactory, dexRouter } = cfg;
  let initCodeHash = cfg.pairInitCodeHash ?? ethers.keccak256("0x" + pairArtifact.bytecode.replace(/^0x/, ""));

  if (!dexFactory) {
    // No official Uniswap V2 on this network: deploy canonical v2-core/periphery bytecode.
    const f = await new ethers.ContractFactory(factoryArtifact.abi, factoryArtifact.bytecode, deployer).deploy(deployer.address);
    await f.waitForDeployment();
    await track("UniswapV2Factory", f.deploymentTransaction()?.hash);
    dexFactory = await f.getAddress();
    const r = await new ethers.ContractFactory(routerArtifact.abi, routerArtifact.bytecode, deployer).deploy(dexFactory, cfg.weth);
    await r.waitForDeployment();
    await track("UniswapV2Router02", r.deploymentTransaction()?.hash);
    dexRouter = await r.getAddress();
  }

  const Curve = await ethers.getContractFactory("BlockriseCurve");
  const curve = await upgrades.deployProxy(
    Curve,
    [deployer.address, cfg.weth, dexFactory, initCodeHash, deployer.address, cfg.feeBps, cfg.graduationTarget],
    { kind: "uups" },
  );
  await curve.waitForDeployment();
  await track("BlockriseCurve proxy", curve.deploymentTransaction()?.hash);

  const beacon = await upgrades.deployBeacon(await ethers.getContractFactory("BlockriseRune"));
  await beacon.waitForDeployment();
  await track("BlockriseRune beacon", beacon.deploymentTransaction()?.hash);

  const Launchpad = await ethers.getContractFactory("BlockriseLaunchpad");
  const launchpad = await upgrades.deployProxy(
    Launchpad,
    [deployer.address, deployer.address, await beacon.getAddress(), await curve.getAddress()],
    { kind: "uups" },
  );
  await launchpad.waitForDeployment();
  await track("BlockriseLaunchpad proxy", launchpad.deploymentTransaction()?.hash);

  const link = await (curve as any).setLaunchpad(await launchpad.getAddress());
  await link.wait();
  await track("curve.setLaunchpad", link.hash);

  const curveAddr = await curve.getAddress();
  const launchpadAddr = await launchpad.getAddress();
  const beaconAddr = await beacon.getAddress();
  const block = await ethers.provider.getBlockNumber();
  const out = {
    network: network.name,
    chainId: Number(chainId),
    deployedAt: new Date().toISOString(),
    startBlock: block - 20,
    weth: cfg.weth,
    dexFactory,
    dexRouter,
    pairInitCodeHash: initCodeHash,
    feeBps: cfg.feeBps,
    graduationTarget: cfg.graduationTarget.toString(),
    contracts: {
      BlockriseLaunchpad: { proxy: launchpadAddr, implementation: await upgrades.erc1967.getImplementationAddress(launchpadAddr) },
      BlockriseCurve: { proxy: curveAddr, implementation: await upgrades.erc1967.getImplementationAddress(curveAddr) },
      BlockriseRune: { beacon: beaconAddr, implementation: await upgrades.beacon.getImplementationAddress(beaconAddr) },
    },
    totalCostWei: (startBalance - (await ethers.provider.getBalance(deployer.address))).toString(),
    txs,
  };
  const dir = join(__dirname, "..", "deployments");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${process.env.DEPLOY_TAG ?? network.name}.json`), JSON.stringify(out, null, 2));
  const total = startBalance - (await ethers.provider.getBalance(deployer.address));
  console.log(`total cost (balance delta) ${ethers.formatEther(total)} ETH`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
