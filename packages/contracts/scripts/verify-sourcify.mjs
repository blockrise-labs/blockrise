// Verifies Blockrise contracts on Sourcify (no API key); Blockscout reads Sourcify matches. Usage: node scripts/verify-sourcify.mjs robinhood
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCIFY = "https://sourcify.dev/server";
const here = dirname(fileURLToPath(import.meta.url));
const tag = process.argv[2] ?? "robinhood";
const dep = JSON.parse(readFileSync(join(here, "..", "deployments", `${tag}.json`), "utf8"));

const require = createRequire(import.meta.url);
const ozCore = dirname(require.resolve("@openzeppelin/upgrades-core/package.json", { paths: [require.resolve("@openzeppelin/hardhat-upgrades")] }));
const ozBuild = JSON.parse(readFileSync(join(ozCore, "artifacts", "build-info-v5.json"), "utf8"));
const biDir = join(here, "..", "artifacts", "build-info");
const ownBuilds = readdirSync(biDir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(biDir, f), "utf8")));
const buildFor = (source) => ownBuilds.find((x) => x.input.sources[source]) ?? (() => { throw new Error(`no build-info for ${source}`); })();

// Minimal standard-JSON input: only the sources listed in the contract's metadata.
function job(address, build, name) {
  const [file, entry] = Object.entries(build.output.contracts).find(([, cs]) => cs[name]) ?? [];
  if (!entry) throw new Error(`no output for ${name}`);
  const used = Object.keys(JSON.parse(entry[name].metadata).sources);
  const stdJsonInput = { ...build.input, sources: Object.fromEntries(used.map((k) => [k, build.input.sources[k]])) };
  return { address, name, compilerVersion: build.solcLongVersion, contractIdentifier: `${file}:${name}`, stdJsonInput };
}

async function safeJob(address) {
  // SafeProxy 1.4.1 sources, taken from the verified SafeProxyFactory on the testnet explorer (same bytecode on every chain).
  const f = await (await fetch("https://explorer.testnet.chain.robinhood.com/api/v2/smart-contracts/0x4e1DCf7AD4e460CfD30791CCC4F9c8a4f820ec67")).json();
  const sources = { [f.file_path]: { content: f.source_code } };
  for (const s of f.additional_sources) sources[s.file_path] = { content: s.source_code };
  return { address, name: "SafeProxy", compilerVersion: f.compiler_version.replace(/^v/, ""), contractIdentifier: "contracts/proxies/SafeProxy.sol:SafeProxy", stdJsonInput: { language: "Solidity", sources, settings: f.compiler_settings } };
}

async function matchOf(address) {
  const r = await fetch(`${SOURCIFY}/v2/contract/${dep.chainId}/${address}`);
  if (!r.ok) return null;
  return (await r.json()).match ?? null;
}

const c = dep.contracts;
const jobs = [
  job(c.BlockriseLaunchpad.implementation, buildFor("contracts/BlockriseLaunchpad.sol"), "BlockriseLaunchpad"),
  job(c.BlockriseCurve.implementation, buildFor("contracts/BlockriseCurve.sol"), "BlockriseCurve"),
  job(c.BlockriseRune.implementation, buildFor("contracts/BlockriseRune.sol"), "BlockriseRune"),
  job(c.BlockriseLaunchpad.proxy, ozBuild, "ERC1967Proxy"),
  job(c.BlockriseCurve.proxy, ozBuild, "ERC1967Proxy"),
  job(c.BlockriseRune.beacon, ozBuild, "UpgradeableBeacon"),
  ...(dep.safe ? [await safeJob(dep.safe)] : []),
  // Rune tokens (BeaconProxy, compiled inside the launchpad build) passed as extra args.
  ...process.argv.slice(3).map((a) => job(a, buildFor("contracts/BlockriseLaunchpad.sol"), "BeaconProxy")),
];

let failed = 0;
for (const j of jobs) {
  const have = await matchOf(j.address);
  if (have) {
    console.log(`already ${have} ${j.name} ${j.address}`);
    continue;
  }
  const r = await fetch(`${SOURCIFY}/v2/verify/${dep.chainId}/${j.address}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ stdJsonInput: j.stdJsonInput, compilerVersion: j.compilerVersion, contractIdentifier: j.contractIdentifier }),
  });
  const body = await r.json();
  if (!body.verificationId) {
    console.log(`submit failed ${j.name} ${j.address}: ${r.status} ${JSON.stringify(body).slice(0, 200)}`);
    failed++;
    continue;
  }
  let st;
  for (let i = 0; i < 40; i++) {
    await new Promise((s) => setTimeout(s, 4000));
    st = await (await fetch(`${SOURCIFY}/v2/verify/${body.verificationId}`)).json();
    if (st.isJobCompleted) break;
  }
  const m = st?.contract?.match;
  console.log(`${m ?? "FAILED"} ${j.name} ${j.address}${m ? "" : ` ${JSON.stringify(st?.error ?? st).slice(0, 200)}`}`);
  if (!m) failed++;
}
process.exitCode = failed ? 1 : 0;
