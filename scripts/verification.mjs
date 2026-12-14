#!/usr/bin/env node
// Blockrise contract verification board: checks every deployed contract on Blockscout and shows name, address and explorer link.
// Usage: pnpm testnet:verification | pnpm mainnet:verification | pnpm mainnet:v1:verification | pnpm mainnet:v2:verification | pnpm mainnet:v3:verification
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";

const NETS = {
  testnet: { file: "robinhoodTestnet", label: "TESTNET", chain: "Robinhood Chain Testnet", explorer: "https://explorer.testnet.chain.robinhood.com", site: "https://testnet.blockrise.tech" },
  mainnet: { file: "robinhood", label: "MAINNET", chain: "Robinhood Chain", explorer: "https://robinhoodchain.blockscout.com", site: "https://blockrise.tech" },
};
const net = NETS[process.argv[2] ?? "testnet"];
// Release scope (2nd argument): only the contracts behind that release's features, each with the feature it powers.
const SCOPES = {
  v2: {
    label: "V2.0 CURVE",
    motto: "A market for every Rune",
    powers: {
      "BlockriseCurve|UUPS proxy": "Buy and sell on the WETH curve, quotes, fees, curve progress",
      "BlockriseCurve|implementation": "Curve math behind every quote, slippage and price impact",
      "BlockriseLaunchpad|UUPS proxy": "Reserve ledger read by Proof of Reserves and mismatch alerts",
      "BlockriseLaunchpad|implementation": "Mint guard: supply never above the attested reserve",
      "BlockriseRune|beacon": "One upgrade path for every Rune token traded on a curve",
      "BlockriseRune|implementation": "ERC-20 template behind every market and token page",
      "WETH|quote asset": "Quote asset for every curve: pay and receive in WETH",
      "*|Rune token": "Live market in Explore Markets with its own token page",
    },
  },
  v3: {
    label: "V3.0 RISE",
    motto: "Built to rise",
    powers: {
      "BlockriseLaunchpad|UUPS proxy": "Bridge in mints once per Bitcoin outpoint; bridge out burns and queues the release",
      "BlockriseLaunchpad|implementation": "Release lifecycle: requestRelease, confirmRelease, refundRelease, reserve re-attested",
      "BlockriseCurve|UUPS proxy": "Graduation: a finished curve moves into its Uniswap V2 pool, callable by anyone",
      "BlockriseCurve|implementation": "Seeds the pool at the curve's closing price and sends the LP to the burn address",
      "BlockriseRune|beacon": "One upgrade path for every bridged and graduated Rune token",
      "BlockriseRune|implementation": "ERC-20 that mints on bridge in, burns on bridge out and unlocks at graduation",
      "Blockrise Safe|admin multisig": "Two-key custody: the Safe owns upgrades, pause and fees; the operator signs Bitcoin moves",
      "UniswapV2Factory|graduation DEX": "Creates the pool every graduated Rune moves into",
      "WETH|quote asset": "Pool pair asset: graduated Runes trade against WETH",
      "*|Rune token": "Bridgeable Rune ERC-20: Bitcoin deposits mint it, burns release the Runes",
      "*|graduated pool": "Graduated liquidity at the curve's closing price, LP burned for good",
    },
  },
};
const scopeKey = process.argv[3];
const scope = scopeKey ? SCOPES[scopeKey] : null;
const powers = (c) => scope?.powers[`${c.name}|${c.role}`] ?? scope?.powers[`*|${c.role}`];
const out = process.stdout;
const tty = out.isTTY && process.stdin.isTTY && !process.env.CI;

// ---------- colour (truecolor, 256-colour fallback, NO_COLOR) ----------
const noColor = "NO_COLOR" in process.env || !out.isTTY;
const truecolor = /truecolor|24bit/i.test(process.env.COLORTERM ?? "") || /iTerm|WezTerm|vscode|ghostty/i.test(process.env.TERM_PROGRAM ?? "");
const to256 = (r, g, b) => 16 + 36 * Math.round((r / 255) * 5) + 6 * Math.round((g / 255) * 5) + Math.round((b / 255) * 5);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const fg = (h) => (s) => {
  if (noColor) return s;
  const [r, g, b] = hex(h);
  return `${truecolor ? `\x1b[38;2;${r};${g};${b}m` : `\x1b[38;5;${to256(r, g, b)}m`}${s}\x1b[39m`;
};
const bold = (s) => (noColor ? s : `\x1b[1m${s}\x1b[22m`);
const dim = (s) => (noColor ? s : `\x1b[2m${s}\x1b[22m`);
const inv = (s) => (noColor ? `> ${s}` : `\x1b[7m${s}\x1b[27m`);
// Logo palette (apps/web/public/icon.svg)
const ORANGE = "#F46806", SAND = "#D5C6B3", TAUPE = "#B7A797", LIME = "#A4C924", EMBER = "#FF8A3D", GREY = "#8A8F98";
const o = fg(ORANGE), s = fg(SAND), t = fg(TAUPE), l = fg(LIME), e = fg(EMBER), g = fg(GREY);
const link = (url, text = url) => (noColor ? text : `\x1b]8;;${url}\x1b\\${text}\x1b]8;;\x1b\\`);
const strip = (x) => x.replace(/\x1b\[[0-9;]*m|\x1b\]8;;[^\x1b]*\x1b\\/g, "");
const pad = (x, n) => x + " ".repeat(Math.max(0, n - strip(x).length));
const sleep = (ms) => new Promise((r) => setTimeout(r, tty ? ms : 0));
const write = (x) => out.write(x);

// ---------- logo: four leaf tiles + block wordmark ----------
const leafA = ["▟████", "████▛"]; // rounded top-left + bottom-right
const leafB = ["████▙", "▜████"]; // rounded top-right + bottom-left
const TILES = [[leafA, o], [leafB, s], [leafB, t], [leafA, l]];
const GLYPHS = {
  B: ["████ ", "█   █", "████ ", "█   █", "████ "], L: ["█    ", "█    ", "█    ", "█    ", "█████"],
  O: [" ███ ", "█   █", "█   █", "█   █", " ███ "], C: [" ████", "█    ", "█    ", "█    ", " ████"],
  K: ["█   █", "█  █ ", "███  ", "█  █ ", "█   █"], R: ["████ ", "█   █", "████ ", "█  █ ", "█   █"],
  I: ["███", " █ ", " █ ", " █ ", "███"], S: [" ████", "█    ", " ███ ", "    █", "████ "], E: ["█████", "█    ", "████ ", "█    ", "█████"],
};
const WORD = "BLOCKRISE";
const lerp = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const toHex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const gradient = (k) => toHex(k < 0.5 ? lerp(hex(ORANGE), hex(SAND), k * 2) : lerp(hex(SAND), hex(LIME), (k - 0.5) * 2));

function logoRows(tiles, letters, scramble = -1) {
  const tile = (i, r) => (i < tiles ? TILES[i][1](TILES[i][0][r]) : "     ");
  const mark = [tile(0, 0) + "  " + tile(1, 0), tile(0, 1) + "  " + tile(1, 1), "", tile(2, 0) + "  " + tile(3, 0), tile(2, 1) + "  " + tile(3, 1)];
  return mark.map((m, r) => {
    let word = "";
    [...WORD].forEach((ch, i) => {
      if (i >= letters) return;
      const glyph = i === scramble ? GLYPHS[ch][r].replace(/█/g, () => "▓▒░█"[Math.floor(Math.random() * 4)]) : GLYPHS[ch][r];
      word += fg(gradient(i / (WORD.length - 1)))(glyph) + " ";
    });
    return "  " + pad(m, 12) + "   " + word;
  });
}

async function intro() {
  const frames = [];
  for (let k = 1; k <= 4; k++) frames.push([k, 0, -1]);
  for (let i = 1; i <= WORD.length; i++) frames.push([4, i, i - 1], [4, i, -1]);
  write("\n");
  if (tty) for (const [tiles, letters, sc] of frames) {
    write(logoRows(tiles, letters, sc).join("\n") + "\n");
    await sleep(tiles < 4 ? 110 : 45);
    if (tty) write(`\x1b[5A`);
  }
  write(logoRows(4, WORD.length).join("\n") + "\n\n");
  const tag = `  ${o("●")} ${s("Born on Bitcoin")}  ${g("·")}  ${l("●")} ${s(`Traded on ${net.chain}`)}`;
  write(tag + "\n");
  if (scope) write(`  ${l("◆")} ${bold(l(scope.label))}  ${g("·")}  ${s(scope.motto)}\n`);
  write(`  ${dim("─".repeat(Math.min(86, (out.columns || 90) - 4)))}\n`);
}

// ---------- data ----------
function contracts() {
  let d;
  try {
    d = JSON.parse(readFileSync(new URL(`../packages/contracts/deployments/${net.file}.json`, import.meta.url), "utf8"));
  } catch {
    return null;
  }
  const c = d.contracts;
  return {
    chainId: d.chainId,
    list: [
      { name: "BlockriseLaunchpad", role: "UUPS proxy", group: "core", address: c.BlockriseLaunchpad.proxy },
      { name: "BlockriseLaunchpad", role: "implementation", group: "core", address: c.BlockriseLaunchpad.implementation },
      { name: "BlockriseCurve", role: "UUPS proxy", group: "core", address: c.BlockriseCurve.proxy },
      { name: "BlockriseCurve", role: "implementation", group: "core", address: c.BlockriseCurve.implementation },
      { name: "BlockriseRune", role: "beacon", group: "core", address: c.BlockriseRune.beacon },
      { name: "BlockriseRune", role: "implementation", group: "core", address: c.BlockriseRune.implementation },
      ...(d.safe ? [{ name: "Blockrise Safe", role: "admin multisig", group: "core", address: d.safe }] : []),
      { name: "UniswapV2Factory", role: "graduation DEX", group: "dex", address: d.dexFactory },
      { name: "UniswapV2Router02", role: "swap router", group: "dex", address: d.dexRouter },
      { name: "WETH", role: "quote asset", group: "dex", address: d.weth },
    ],
  };
}

async function runeTokens() {
  try {
    const r = await fetch(`${net.site}/api/v1/markets`, { signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    const markets = j.markets ?? [];
    return [
      ...markets.map((m) => ({ name: `${m.ticker} · ${m.spacedRune}`, role: "Rune token", group: "rune", address: m.token })),
      ...markets.filter((m) => m.status === "GRADUATED" && m.pool).map((m) => ({ name: `${m.ticker}/WETH · Uniswap V2`, role: "graduated pool", group: "pool", address: m.pool })),
    ];
  } catch {
    return [];
  }
}

async function check(c) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(`${net.explorer}/api/v2/smart-contracts/${c.address}`, { signal: AbortSignal.timeout(20000) });
      // Mainnet Blockscout API needs a key; it imports Sourcify matches, so read the same record from Sourcify.
      if (r.status === 402 || r.status === 403) return await sourcify(c);
      if (r.status === 404) return { ...c, verified: false, reason: "no verified source" };
      const j = await r.json();
      return { ...c, verified: Boolean(j.is_verified), reason: "no verified source", full: j.is_fully_verified !== false, compiler: j.compiler_version?.replace(/\+commit.*/, ""), contractName: j.name, at: j.verified_at?.slice(0, 10) };
    } catch {
      await sleep(800);
    }
  }
  return { ...c, verified: false, reason: "explorer did not answer" };
}
async function sourcify(c) {
  const r = await fetch(`https://sourcify.dev/server/v2/contract/${CHAIN_ID}/${c.address}?fields=compilation`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) return { ...c, verified: false, reason: "no verified source" };
  const j = await r.json();
  const ok = j.match === "match" || j.match === "exact_match";
  return { ...c, verified: ok, full: j.match === "exact_match", compiler: j.compilation?.compilerVersion?.replace(/\+commit.*/, ""), contractName: j.compilation?.name, at: j.verifiedAt?.slice(0, 10), ...(ok ? {} : { reason: "no verified source" }) };
}
let CHAIN_ID = 0;
const url = (c) => `${net.explorer}/address/${c.address}?tab=contract`;

// ---------- scan with live spinners ----------
const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
async function scan(list) {
  const res = new Array(list.length);
  list.forEach((c, i) => check(c).then((r) => (res[i] = r)));
  let f = 0;
  const draw = () => {
    const done = res.filter(Boolean).length;
    const w = 30, fill = Math.round((done / list.length) * w);
    const lines = list.map((c, i) => {
      const r = res[i];
      const mark = !r ? o(SPIN[(f + i) % SPIN.length]) : r.verified ? l("✔") : e("✖");
      return `  ${mark} ${pad(bold(c.name), 36)}${g(pad(c.role, 16))}${r ? (r.verified ? l("verified") : e(r.reason)) : dim("scanning…")}`;
    });
    lines.push("", `  ${o("█".repeat(fill))}${dim("░".repeat(w - fill))}  ${s(`${done}/${list.length}`)} ${g("contracts checked on Blockscout")}`);
    return lines;
  };
  write(`\n  ${bold(s("VERIFICATION SCAN"))}${scope ? `  ${l(scope.label)}` : ""}  ${g(`${net.chain} · chain ${list.chainId ?? ""}`)}\n\n`);
  if (!tty) {
    while (res.filter(Boolean).length < list.length) await new Promise((r) => setTimeout(r, 100));
    write(draw().join("\n") + "\n");
    return res;
  }
  let lines = draw();
  write(lines.join("\n") + "\n");
  while (res.filter(Boolean).length < list.length) {
    await sleep(80);
    f++;
    write(`\x1b[${lines.length}A`);
    lines = draw();
    write(lines.map((x) => x + "\x1b[K").join("\n") + "\n");
  }
  await sleep(250);
  write(`\x1b[${lines.length}A`);
  lines = draw();
  write(lines.map((x) => x + "\x1b[K").join("\n") + "\n");
  return res;
}

// ---------- result cards ----------
const GROUPS = { core: "BLOCKRISE CORE", rune: "RUNE TOKENS", pool: "GRADUATED POOLS", dex: "INTEGRATIONS" };
function card(r, selected = false) {
  const status = r.verified ? l(`✔ VERIFIED & PUBLISHED${r.full ? "" : " · partial match"}`) : e(`✖ NOT VERIFIED · ${r.reason}`);
  const bar = selected ? o("▌") : g("│");
  const title = selected ? inv(` ${r.name} `) : bold(s(r.name));
  return [
    ` ${bar} ${pad(title, 30)} ${g(pad(r.role, 16))} ${status}`,
    ` ${bar}   ${g("Address ")}  ${s(r.address)}`,
    ` ${bar}   ${g("Explorer")}  ${link(url(r), l(url(r)))}`,
    ...(scope ? [` ${bar}   ${g("Powers  ")}  ${s(powers(r))}`] : []),
    ...(r.verified ? [` ${bar}   ${g("Source  ")}  ${dim(`${r.contractName ?? r.name} · solc ${r.compiler ?? "?"}${r.at ? ` · verified ${r.at}` : ""}`)}`] : []),
  ];
}
function board(res, sel = -1) {
  const lines = [];
  for (const grp of Object.keys(GROUPS)) {
    const items = res.map((r, i) => [r, i]).filter(([r]) => r.group === grp);
    if (!items.length) continue;
    lines.push("", `  ${o("◆")} ${bold(s(GROUPS[grp]))} ${g(`· ${items.length}`)}`);
    for (const [r, i] of items) lines.push(...card(r, i === sel), "");
  }
  const ok = res.filter((r) => r.verified).length;
  const all = ok === res.length;
  const what = scope ? `${scope.label} contracts` : "contracts";
  lines.push(`  ${all ? l("■") : e("■")} ${bold(all ? l(`${ok}/${res.length} ${what} verified & published`) : e(`${ok}/${res.length} ${what} verified · ${res.length - ok} need attention`))}  ${g(`on ${net.explorer.replace("https://", "")}`)}`);
  return lines;
}

// ---------- interactive browser ----------
function openUrl(u) {
  const cmd = process.platform === "darwin" ? ["open", [u]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", u]] : ["xdg-open", [u]];
  try {
    spawn(cmd[0], cmd[1], { stdio: "ignore", detached: true }).unref();
  } catch {}
}
function copy(text) {
  const cmd = process.platform === "darwin" ? ["pbcopy", []] : process.platform === "win32" ? ["clip", []] : ["xclip", ["-selection", "clipboard"]];
  try {
    const p = spawn(cmd[0], cmd[1], { stdio: ["pipe", "ignore", "ignore"] });
    p.on("error", () => {});
    p.stdin.end(text);
    return true;
  } catch {
    return false;
  }
}

async function browse(res) {
  let sel = 0, note = "";
  const help = `  ${o("↑↓")} ${g("select")}   ${o("⏎")} ${g("open explorer")}   ${o("c")} ${g("copy address")}   ${o("r")} ${g("rescan")}   ${o("q")} ${g("quit")}`;
  const render = () => {
    const rows = out.rows || 40;
    const header = logoRows(4, WORD.length);
    const r = res[sel];
    const list = res.map((x, i) => {
      const m = x.verified ? l("✔") : e("✖");
      const row = `${m} ${pad(x.name, 30)} ${pad(x.role, 16)} ${x.address}`;
      return i === sel ? `  ${o("▶")} ${inv(strip(row) + " ")}` : `    ${row.replace(x.name, s(x.name)).replace(x.role, g(x.role)).replace(x.address, dim(x.address))}`;
    });
    const detail = ["", `  ${o("◆")} ${bold(s("SELECTED"))}`, ...card(r, true)];
    const body = ["", ...header, "", `  ${s(net.label)}${scope ? ` ${l(scope.label)}` : ""} ${g(`· ${net.chain} · ${res.length} contracts`)}`, "", ...list, ...detail, "", help, note ? `  ${note}` : ""];
    write("\x1b[H\x1b[2J" + body.slice(0, Math.max(rows - 1, 20)).join("\n"));
  };
  return new Promise((resolve) => {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");
    const onKey = async (k) => {
      note = "";
      if (k === "\u0003" || k === "q" || k === "\u001b") {
        process.stdin.off("data", onKey);
        process.stdin.setRawMode(false);
        process.stdin.pause();
        return resolve(res);
      }
      if (k === "\u001b[A" || k === "k") sel = (sel - 1 + res.length) % res.length;
      else if (k === "\u001b[B" || k === "j") sel = (sel + 1) % res.length;
      else if (k === "\r" || k === "o") {
        openUrl(url(res[sel]));
        note = l(`↗ opened ${res[sel].name} on the explorer`);
      } else if (k === "c") note = copy(res[sel].address) ? l(`⧉ copied ${res[sel].address}`) : e("clipboard not available");
      else if (k === "r") {
        note = o("⟳ rescanning…");
        render();
        res = await Promise.all(res.map(check));
        note = l(`✔ rescanned · ${res.filter((x) => x.verified).length}/${res.length} verified`);
      }
      render();
    };
    process.stdin.on("data", onKey);
    render();
  });
}

// ---------- main ----------
async function main() {
  if (!net || (scopeKey && !scope)) {
    write(`Unknown network or release. Use: testnet | mainnet, optionally followed by: ${Object.keys(SCOPES).join(" | ")}\n`);
    process.exit(1);
  }
  // Fresh screen (also clears the package-manager banner) and hidden cursor while animating.
  if (tty) write("\x1b[?25l\x1b[H\x1b[2J\x1b[3J");
  const restore = () => tty && write("\x1b[?25h");
  process.on("exit", restore);
  process.on("SIGINT", () => process.exit(130));

  await intro();
  const data = contracts();
  if (!data) {
    write(`\n  ${o("◆")} ${s(`No ${net.label.toLowerCase()} deployment yet.`)} ${g("Contracts appear here right after the deploy.")}\n\n`);
    return;
  }
  CHAIN_ID = data.chainId;
  const list = [...data.list, ...(await runeTokens())].filter((c) => !scope || powers(c));
  list.chainId = data.chainId;
  const scopeLine = scope ? `${list.length} contracts behind the ${scope.label} features` : `${list.length} contracts · Blockrise core, Rune tokens, integrations`;
  write(`  ${g("network ")}  ${s(`${net.chain} · ${data.chainId}`)}\n  ${g("explorer")}  ${link(net.explorer, l(net.explorer.replace("https://", "")))}\n  ${g("scope   ")}  ${s(scopeLine)}\n`);
  let res = await scan(list);
  await sleep(300);

  if (tty) {
    write(`\n  ${g("Press")} ${o("⏎")} ${g("to browse interactively, any other key for the full report")}`);
    const key = await new Promise((r) => {
      process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.once("data", (k) => {
        process.stdin.setRawMode(false);
        process.stdin.pause();
        r(k.toString());
      });
    });
    if (key === "\u0003") process.exit(130);
    if (key === "\r") res = await browse(res);
    write("\x1b[H\x1b[2J\n" + logoRows(4, WORD.length).join("\n") + "\n");
  }
  write(board(res).join("\n") + "\n\n");
}

main().catch((err) => {
  if (process.env.DEBUG) console.error(err);
  write(`\n  ${e("✖")} ${s("Verification board stopped unexpectedly.")} ${g("Check the connection and run it again.")}\n\n`);
  process.exit(1);
});
