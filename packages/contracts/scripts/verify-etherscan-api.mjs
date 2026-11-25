// Submits standard-JSON verification through Blockscout's Etherscan-compatible API and prints the result reason.
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const [api, address, source, name] = process.argv.slice(2);
const require = createRequire(import.meta.url);
let build;
if (source.startsWith("@openzeppelin")) {
  const ozCore = dirname(require.resolve("@openzeppelin/upgrades-core/package.json", { paths: [require.resolve("@openzeppelin/hardhat-upgrades")] }));
  build = JSON.parse(readFileSync(join(ozCore, "artifacts", "build-info-v5.json"), "utf8"));
} else {
  const dir = join(here, "..", "artifacts", "build-info");
  build = readdirSync(dir).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8"))).find((b) => b.input.sources[source]);
}
const body = new URLSearchParams({
  module: "contract", action: "verifysourcecode", codeformat: "solidity-standard-json-input",
  contractaddress: address, contractname: `${source}:${name}`, compilerversion: `v${build.solcLongVersion}`,
  sourceCode: JSON.stringify(build.input), constructorArguements: process.argv[6] ?? "",
});
const r = await (await fetch(api, { method: "POST", body })).json();
console.log("submit", JSON.stringify(r));
if (r.status !== "1") process.exit(1);
for (let i = 0; i < 30; i++) {
  await new Promise((s) => setTimeout(s, 5000));
  const st = await (await fetch(`${api}?module=contract&action=checkverifystatus&guid=${r.result}`)).json();
  console.log("status", JSON.stringify(st));
  if (!/pending|queue/i.test(st.result)) break;
}
