// Verifies Blockrise contracts on Blockscout via the v2 standard-JSON API, then re-checks status independently.
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const tag = process.argv[2] ?? "robinhoodTestnet";
const EXPLORERS = { 46630: "https://explorer.testnet.chain.robinhood.com", 4663: "https://robinhoodchain.blockscout.com" };
const dep = JSON.parse(readFileSync(join(here, "..", "deployments", `${tag}.json`), "utf8"));
const explorer = EXPLORERS[dep.chainId];

const require = createRequire(import.meta.url);
const ozCore = dirname(require.resolve("@openzeppelin/upgrades-core/package.json", { paths: [require.resolve("@openzeppelin/hardhat-upgrades")] }));
const ozBuild = JSON.parse(readFileSync(join(ozCore, "artifacts", "build-info-v5.json"), "utf8"));
const biDir = join(here, "..", "artifacts", "build-info");
const ownBuilds = readdirSync(biDir).map((f) => JSON.parse(readFileSync(join(biDir, f), "utf8")));

function buildFor(source) {
  const b = ownBuilds.find((x) => x.input.sources[source]);
  if (!b) throw new Error(`no build-info for ${source}`);
  return b;
}

// Keep only the sources listed in the contract's metadata so the verifier gets a minimal input.
function pruneInput(build, name) {
  const entry = Object.entries(build.output.contracts).find(([, cs]) => cs[name])?.[1][name];
  if (!entry) throw new Error(`no output for ${name}`);
  const used = Object.keys(JSON.parse(entry.metadata).sources);
  const sources = Object.fromEntries(used.map((k) => [k, build.input.sources[k]]));
  return { ...build.input, sources, settings: { ...build.input.settings, outputSelection: { "*": { "*": ["abi", "evm.bytecode", "evm.deployedBytecode", "metadata"] } } } };
}

async function status(address) {
  const r = await fetch(`${explorer}/api/v2/smart-contracts/${address}`).catch(() => null);
  if (!r?.ok) return { verified: false };
  const d = await r.json();
  return { verified: Boolean(d.is_verified), name: d.name };
}

async function verify(address, build, contractName) {
  const s = await status(address);
  if (s.verified) return console.log(`already verified ${contractName} ${address}`);
  const form = new FormData();
  form.append("compiler_version", `v${build.solcLongVersion}`);
  form.append("contract_name", contractName.split(":").pop());
  form.append("license_type", "mit");
  form.append("autodetect_constructor_args", "true");
  form.append("files[0]", new Blob([JSON.stringify(pruneInput(build, contractName))], { type: "application/json" }), "input.json");
  const r = await fetch(`${explorer}/api/v2/smart-contracts/${address}/verification/via/standard-input`, { method: "POST", body: form });
  console.log(`submit ${contractName} ${address}: ${r.status} ${(await r.text()).slice(0, 160)}`);
}

const c = dep.contracts;
const jobs = [
  [c.BlockriseLaunchpad.implementation, buildFor("contracts/BlockriseLaunchpad.sol"), "BlockriseLaunchpad"],
  [c.BlockriseCurve.implementation, buildFor("contracts/BlockriseCurve.sol"), "BlockriseCurve"],
  [c.BlockriseRune.implementation, buildFor("contracts/BlockriseRune.sol"), "BlockriseRune"],
  [c.BlockriseLaunchpad.proxy, ozBuild, "ERC1967Proxy"],
  [c.BlockriseCurve.proxy, ozBuild, "ERC1967Proxy"],
  [c.BlockriseRune.beacon, ozBuild, "UpgradeableBeacon"],
  // Rune tokens (BeaconProxy, compiled inside the launchpad build) passed as extra args.
  ...process.argv.slice(3).map((a) => [a, buildFor("contracts/BlockriseLaunchpad.sol"), "BeaconProxy"]),
];
for (const [a, b, n] of jobs) await verify(a, b, n);

console.log("waiting for Blockscout to process...");
let pending = jobs.map((j) => j[0]);
for (let i = 0; i < 20 && pending.length; i++) {
  await new Promise((r) => setTimeout(r, 15000));
  const next = [];
  for (const a of pending) if (!(await status(a)).verified) next.push(a);
  pending = next;
}
for (const [a, , n] of jobs) console.log(`${n} ${a} verified=${(await status(a)).verified}`);
if (pending.length) process.exitCode = 1;
