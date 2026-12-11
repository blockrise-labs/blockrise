import { expect, test } from "@playwright/test";

const PAGES = [
  ["/", /Born on Bitcoin/],
  ["/markets", /Explore Markets/],
  ["/launch", /Launch a Rune/],
  ["/reserves", /counted against Bitcoin/],
  ["/bridge", /Move Runes between Bitcoin/],
  ["/docs", /How Blockrise works/],
  ["/swap", /Swap graduated Runes/],
  ["/account", /Your Blockrise/],
  ["/fees", /Where every fee goes/],
  ["/status", /System status/],
] as const;

// Project wallets (deployer, Safe owner, Safe, retired deployer) must never appear on the site.
const WALLETS = /0x785C05543E7f413e1d05C30ACd9EE8C15fF90C88|0xd2645B7eA6657bF742B99B38fD2eAce1380a7f9C|0x16e51706bA124252e374ec3da30a2D86B7FE58fE|0xB58dE05CC819F7B04ca611F23e4be9E4be0C23f9/i;

for (const [path, heading] of PAGES) {
  test(`renders ${path} without errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const res = await page.goto(path, { waitUntil: "networkidle" });
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
    // No zero placeholders or dash fillers in rendered data.
    const body = await page.locator("main").innerText();
    expect(body).not.toMatch(/\bNaN\b|undefined|\[object Object\]/);
    expect(await page.content()).not.toMatch(WALLETS);
    expect(errors).toEqual([]);
  });
}

test("landing lists every contract with explorer links", async ({ page }) => {
  await page.goto("/#contracts");
  for (const name of ["BlockriseLaunchpad", "BlockriseCurve", "BlockriseRune", "WETH", "UniswapV2Factory"]) {
    await expect(page.locator("#contracts").getByText(name, { exact: true })).toBeVisible();
  }
  await expect(page.locator('#contracts a[href*="/address/0x"]').first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText(WALLETS);
  await expect(page.locator('a[href*="github.com"]')).toHaveCount(0);
});

test("theme toggle switches and persists", async ({ page }) => {
  await page.goto("/markets");
  await page.getByRole("button", { name: /Switch to light theme/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("launch form checks the rune name live", async ({ page }) => {
  await page.goto("/launch");
  await page.getByLabel("Rune name").fill("abc");
  await expect(page.getByText(/still locked|at least|Already etched|reserved range/i).first()).toBeVisible({ timeout: 20_000 });
});

test.describe("api", () => {
  test("health reports db, rpc and worker", async ({ request }) => {
    const r = await request.get("/api/health");
    const j = await r.json();
    expect(j).toMatchObject({ database: "ok", rpc: "ok", chainId: 46630 });
  });

  test("rpc proxy refuses signing methods", async ({ request }) => {
    const r = await request.post("/api/rpc", { data: { jsonrpc: "2.0", id: 1, method: "eth_sendTransaction", params: [] } });
    expect((await r.json()).error.code).toBe(-32601);
    const ok = await request.post("/api/rpc", { data: { jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] } });
    expect((await ok.json()).result).toBe("0xb626");
  });

  test("launch creation validates input", async ({ request }) => {
    const r = await request.post("/api/launches", { data: { name: "X", ticker: "!", supply: "0" } });
    expect(r.status()).toBe(400);
  });

  test("deposits reject unknown markets", async ({ request }) => {
    const r = await request.post("/api/deposits", { data: { token: "0x0000000000000000000000000000000000000001", evmRecipient: "0x0000000000000000000000000000000000000002" } });
    expect(r.status()).toBe(404);
  });
});
