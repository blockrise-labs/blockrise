import { expect } from "chai";
import { ethers, upgrades } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import factoryArtifact from "@uniswap/v2-core/build/UniswapV2Factory.json";
import pairArtifact from "@uniswap/v2-core/build/UniswapV2Pair.json";
import type { BlockriseCurve, BlockriseLaunchpad, BlockriseRune, MockWETH } from "../typechain-types";

const INIT_CODE_HASH = ethers.keccak256(pairArtifact.bytecode.startsWith("0x") ? pairArtifact.bytecode : "0x" + pairArtifact.bytecode);
const TARGET = ethers.parseEther("1");
const SUPPLY = 1_000_000n * 10n ** 8n; // 1M runes at divisibility 8
const TXID = ethers.id("etch");
const CREATOR_SHARE = 2_500n; // 25% of the 1% fee
const far = async () => (await time.latest()) + 3600;

async function deploy() {
  const [admin, attester, alice, bob, treasury, creator] = await ethers.getSigners();
  const weth = (await (await ethers.getContractFactory("MockWETH")).deploy()) as unknown as MockWETH;
  const uniFactory = await new ethers.ContractFactory(factoryArtifact.abi, factoryArtifact.bytecode, admin).deploy(admin.address);

  const Curve = await ethers.getContractFactory("BlockriseCurve");
  const curve = (await upgrades.deployProxy(
    Curve,
    [admin.address, await weth.getAddress(), await uniFactory.getAddress(), INIT_CODE_HASH, treasury.address, 100, CREATOR_SHARE, TARGET],
    { kind: "uups" },
  )) as unknown as BlockriseCurve;

  const Rune = await ethers.getContractFactory("BlockriseRune");
  const beacon = await upgrades.deployBeacon(Rune);

  const Launchpad = await ethers.getContractFactory("BlockriseLaunchpad");
  const launchpad = (await upgrades.deployProxy(
    Launchpad,
    [admin.address, attester.address, await beacon.getAddress(), await curve.getAddress()],
    { kind: "uups" },
  )) as unknown as BlockriseLaunchpad;
  await curve.setLaunchpad(await launchpad.getAddress());

  return { admin, attester, alice, bob, treasury, creator, weth, uniFactory, curve, beacon, launchpad };
}

async function activated() {
  const f = await deploy();
  await f.launchpad.connect(f.attester).activateRune({
    runeId: "163400:12",
    spacedRune: "BLOCK•RISE•TEST",
    ticker: "BRT",
    divisibility: 8,
    supply: SUPPLY,
    etchTxid: TXID,
    creator: ethers.ZeroAddress,
  });
  const tokenAddr = await f.launchpad.tokenOf(await f.launchpad.runeKey("163400:12"));
  const token = (await ethers.getContractAt("BlockriseRune", tokenAddr)) as unknown as BlockriseRune;
  for (const u of [f.alice, f.bob]) {
    await f.weth.connect(u).deposit({ value: ethers.parseEther("5") });
    await f.weth.connect(u).approve(await f.curve.getAddress(), ethers.MaxUint256);
    await token.connect(u).approve(await f.curve.getAddress(), ethers.MaxUint256);
  }
  return { ...f, token, tokenAddr };
}

describe("Deployment & initialization", () => {
  it("locks implementations and blocks re-initialization", async () => {
    const { curve, launchpad, admin, beacon } = await loadFixture(deploy);
    await expect(
      launchpad.initialize(admin.address, admin.address, admin.address, admin.address),
    ).to.be.revertedWithCustomError(launchpad, "InvalidInitialization");
    const impl = await ethers.getContractAt("BlockriseCurve", await upgrades.erc1967.getImplementationAddress(await curve.getAddress()));
    await expect(
      impl.initialize(admin.address, admin.address, admin.address, ethers.ZeroHash, admin.address, 0, 0, 1),
    ).to.be.revertedWithCustomError(impl, "InvalidInitialization");
    const runeImpl = await ethers.getContractAt("BlockriseRune", await upgrades.beacon.getImplementationAddress(await beacon.getAddress()));
    await expect(runeImpl.initialize("a", "b", "c", "d", 0, admin.address, admin.address)).to.be.revertedWithCustomError(
      runeImpl,
      "InvalidInitialization",
    );
  });

  it("setLaunchpad is one-shot", async () => {
    const { curve, alice } = await loadFixture(deploy);
    await expect(curve.setLaunchpad(alice.address)).to.be.revertedWithCustomError(curve, "BadAddress");
  });
});

describe("Activation & access control", () => {
  it("activates a rune with full supply on the curve and reserve == supply", async () => {
    const { launchpad, curve, token, tokenAddr, uniFactory, weth } = await loadFixture(activated);
    const supply = SUPPLY * 10n ** 10n;
    expect(await token.totalSupply()).to.equal(supply);
    expect(await launchpad.reserveOf(tokenAddr)).to.equal(supply);
    expect(await token.balanceOf(await curve.getAddress())).to.equal(supply);
    expect(await token.decimals()).to.equal(18);
    const m = await curve.markets(tokenAddr);
    expect(m.tokensLeft).to.equal((supply * 8n) / 10n);
    expect(m.lpTokens).to.equal(supply / 5n);
    const created = await (uniFactory as any).createPair.staticCall(tokenAddr, await weth.getAddress());
    expect(created).to.equal(m.pool);
    expect(await token.pool()).to.equal(m.pool);
  });

  it("rejects duplicate rune, bad divisibility and unauthorized callers", async () => {
    const { launchpad, attester, alice } = await loadFixture(activated);
    const base = { runeId: "163400:12", spacedRune: "X", ticker: "X", divisibility: 8, supply: 1n, etchTxid: TXID, creator: ethers.ZeroAddress };
    await expect(launchpad.connect(attester).activateRune(base)).to.be.revertedWithCustomError(launchpad, "RuneAlreadyActive");
    await expect(launchpad.connect(attester).activateRune({ ...base, runeId: "1:1", divisibility: 19 })).to.be.revertedWithCustomError(
      launchpad,
      "BadDivisibility",
    );
    await expect(launchpad.connect(alice).activateRune({ ...base, runeId: "1:2" })).to.be.revertedWithCustomError(
      launchpad,
      "AccessControlUnauthorizedAccount",
    );
  });

  it("only launchpad mints/burns, only curve graduates the token", async () => {
    const { token, alice } = await loadFixture(activated);
    await expect(token.mint(alice.address, 1)).to.be.revertedWithCustomError(token, "NotLaunchpad");
    await expect(token.burn(alice.address, 1)).to.be.revertedWithCustomError(token, "NotLaunchpad");
    await expect(token.setGraduated()).to.be.revertedWithCustomError(token, "NotCurve");
  });

  it("admin-only curve params with fee cap", async () => {
    const { curve, alice, treasury } = await loadFixture(activated);
    await expect(curve.connect(alice).setParams(treasury.address, 100, CREATOR_SHARE, TARGET)).to.be.revertedWithCustomError(
      curve,
      "OwnableUnauthorizedAccount",
    );
    await expect(curve.setParams(treasury.address, 201, CREATOR_SHARE, TARGET)).to.be.revertedWithCustomError(curve, "FeeTooHigh");
    await expect(curve.setParams(treasury.address, 100, 10_001, TARGET)).to.be.revertedWithCustomError(curve, "FeeTooHigh");
  });
});

describe("Bonding curve trading", () => {
  it("buy then sell round-trips below input because of fees", async () => {
    const { curve, token, tokenAddr, alice, weth, treasury } = await loadFixture(activated);
    const wethIn = ethers.parseEther("0.1");
    const [quoted] = await curve.quoteBuy(tokenAddr, wethIn);
    const before = await weth.balanceOf(alice.address);
    await expect(curve.connect(alice).buy(tokenAddr, wethIn, quoted, await far())).to.emit(curve, "Trade");
    const bal = await token.balanceOf(alice.address);
    expect(bal).to.equal(quoted);
    expect(await weth.balanceOf(treasury.address)).to.equal(wethIn / 100n);
    await curve.connect(alice).sell(tokenAddr, bal, 0, await far(), false);
    const after = await weth.balanceOf(alice.address);
    expect(after).to.be.lt(before);
    expect(before - after).to.be.closeTo(ethers.parseEther("0.002"), ethers.parseEther("0.00001"));
  });

  it("price only increases with buys", async () => {
    const { curve, tokenAddr, alice } = await loadFixture(activated);
    const p0 = await curve.spotPrice(tokenAddr);
    await curve.connect(alice).buy(tokenAddr, ethers.parseEther("0.2"), 0, await far());
    expect(await curve.spotPrice(tokenAddr)).to.be.gt(p0);
  });

  it("enforces slippage, deadline and zero amounts", async () => {
    const { curve, tokenAddr, alice } = await loadFixture(activated);
    const wethIn = ethers.parseEther("0.1");
    const [quoted] = await curve.quoteBuy(tokenAddr, wethIn);
    await expect(curve.connect(alice).buy(tokenAddr, wethIn, quoted + 1n, await far())).to.be.revertedWithCustomError(curve, "Slippage");
    await expect(curve.connect(alice).buy(tokenAddr, wethIn, 0, (await time.latest()) - 1)).to.be.revertedWithCustomError(
      curve,
      "QuoteExpired",
    );
    await expect(curve.connect(alice).buy(tokenAddr, 0, 0, await far())).to.be.revertedWithCustomError(curve, "ZeroAmount");
  });

  it("buyWithEth wraps and sell can unwrap to ETH", async () => {
    const { curve, token, tokenAddr, bob } = await loadFixture(activated);
    await curve.connect(bob).buyWithEth(tokenAddr, 0, await far(), { value: ethers.parseEther("0.05") });
    const bal = await token.balanceOf(bob.address);
    expect(bal).to.be.gt(0);
    const ethBefore = await ethers.provider.getBalance(bob.address);
    await curve.connect(bob).sell(tokenAddr, bal, 0, await far(), true);
    expect(await ethers.provider.getBalance(bob.address)).to.be.gt(ethBefore - ethers.parseEther("0.001"));
  });

  it("caps the final buy at the remaining curve supply and refunds excess ETH", async () => {
    const { curve, token, tokenAddr, alice } = await loadFixture(activated);
    const ethBefore = await ethers.provider.getBalance(alice.address);
    await expect(curve.connect(alice).buyWithEth(tokenAddr, 0, await far(), { value: ethers.parseEther("3") })).to.emit(
      curve,
      "TargetReached",
    );
    const spent = ethBefore - (await ethers.provider.getBalance(alice.address));
    expect(spent).to.be.closeTo(ethers.parseEther("1.0101"), ethers.parseEther("0.001"));
    const m = await curve.markets(tokenAddr);
    expect(m.status).to.equal(2n);
    expect(m.tokensLeft).to.equal(0n);
    expect(m.realWeth).to.be.gte(TARGET);
    expect(await token.balanceOf(alice.address)).to.equal((SUPPLY * 10n ** 10n * 8n) / 10n);
    await expect(curve.connect(alice).buy(tokenAddr, 1n, 0, await far())).to.be.revertedWithCustomError(curve, "BadStatus");
  });
});

describe("Graduation", () => {
  it("blocks seeding the pool before graduation", async () => {
    const { curve, token, tokenAddr, alice } = await loadFixture(activated);
    await curve.connect(alice).buy(tokenAddr, ethers.parseEther("0.1"), 0, await far());
    await expect(token.connect(alice).transfer(await token.pool(), 1n)).to.be.revertedWithCustomError(token, "PoolLocked");
  });

  it("migrates liquidity to Uniswap V2 at a continuous price, LP burned", async () => {
    const { curve, token, tokenAddr, alice, bob, weth } = await loadFixture(activated);
    await expect(curve.graduate(tokenAddr)).to.be.revertedWithCustomError(curve, "BadStatus");
    // donated WETH in the pool must not block graduation
    await weth.connect(bob).transfer(await token.pool(), 1000n);
    await curve.connect(alice).buy(tokenAddr, ethers.parseEther("2"), 0, await far());
    const lastPrice = await curve.spotPrice(tokenAddr);
    await expect(curve.connect(bob).graduate(tokenAddr)).to.emit(curve, "Graduated");
    const pair = await ethers.getContractAt(pairArtifact.abi, await token.pool());
    expect(await pair.balanceOf("0x000000000000000000000000000000000000dEaD")).to.be.gt(0);
    const [r0, r1] = await pair.getReserves();
    const t0 = await pair.token0();
    const [wr, tr] = t0.toLowerCase() === tokenAddr.toLowerCase() ? [r1, r0] : [r0, r1];
    const poolPrice = (wr * 10n ** 18n) / tr;
    const diff = poolPrice > lastPrice ? poolPrice - lastPrice : lastPrice - poolPrice;
    expect((diff * 1000n) / lastPrice).to.be.lte(5n);
    expect(await token.graduated()).to.equal(true);
    await token.connect(alice).transfer(await token.pool(), 1n);
    await expect(curve.graduate(tokenAddr)).to.be.revertedWithCustomError(curve, "BadStatus");
  });
});

describe("Reserve ledger & bridge", () => {
  it("bridge mint increases reserve, rejects reused outpoints", async () => {
    const { launchpad, attester, token, tokenAddr, alice } = await loadFixture(activated);
    const btcTx = ethers.id("deposit");
    await expect(launchpad.connect(attester).bridgeMint(tokenAddr, alice.address, 5n * 10n ** 8n, btcTx, 0)).to.emit(
      launchpad,
      "BridgeMinted",
    );
    expect(await token.balanceOf(alice.address)).to.equal(5n * 10n ** 18n);
    expect(await launchpad.reserveOf(tokenAddr)).to.equal(await token.totalSupply());
    await expect(launchpad.connect(attester).bridgeMint(tokenAddr, alice.address, 1n, btcTx, 0)).to.be.revertedWithCustomError(
      launchpad,
      "OutpointUsed",
    );
    await expect(launchpad.connect(alice).bridgeMint(tokenAddr, alice.address, 1n, btcTx, 1)).to.be.revertedWithCustomError(
      launchpad,
      "AccessControlUnauthorizedAccount",
    );
  });

  it("supply can never exceed attested reserve", async () => {
    const { launchpad, attester, tokenAddr, alice } = await loadFixture(activated);
    await launchpad.connect(attester).attestReserve(tokenAddr, SUPPLY - 1n, ethers.id("audit"));
    await expect(
      launchpad.connect(attester).bridgeMint(tokenAddr, alice.address, 1n, ethers.id("d2"), 0),
    ).to.be.revertedWithCustomError(launchpad, "ReserveExceeded");
  });

  it("release burns, confirm lowers reserve, refund re-mints", async () => {
    const { launchpad, attester, curve, token, tokenAddr, alice } = await loadFixture(activated);
    await curve.connect(alice).buy(tokenAddr, ethers.parseEther("0.1"), 0, await far());
    const one = 10n ** 10n;
    await expect(launchpad.connect(alice).requestRelease(tokenAddr, one + 1n, "tb1qmhpuugty0k9whd4033rcrraxrasd0u8tlsngyz")).to.be
      .revertedWithCustomError(launchpad, "BadAmount");
    await expect(launchpad.connect(alice).requestRelease(tokenAddr, one, "short")).to.be.revertedWithCustomError(launchpad, "BadBtcAddress");

    const bal = await token.balanceOf(alice.address);
    const amt = 100n * one;
    await expect(launchpad.connect(alice).requestRelease(tokenAddr, amt, "tb1qmhpuugty0k9whd4033rcrraxrasd0u8tlsngyz"))
      .to.emit(launchpad, "ReleaseRequested")
      .withArgs(0, tokenAddr, alice.address, amt, 100n, "tb1qmhpuugty0k9whd4033rcrraxrasd0u8tlsngyz");
    expect(await token.balanceOf(alice.address)).to.equal(bal - amt);
    const reserveBefore = await launchpad.reserveOf(tokenAddr);
    await launchpad.connect(attester).confirmRelease(0, ethers.id("btc-release"));
    expect(await launchpad.reserveOf(tokenAddr)).to.equal(reserveBefore - amt);
    await expect(launchpad.connect(attester).confirmRelease(0, ethers.id("x"))).to.be.revertedWithCustomError(launchpad, "BadReleaseStatus");

    await launchpad.connect(alice).requestRelease(tokenAddr, amt, "tb1qmhpuugty0k9whd4033rcrraxrasd0u8tlsngyz");
    await launchpad.connect(attester).refundRelease(1, "invalid address");
    expect(await token.balanceOf(alice.address)).to.equal(bal - amt);
    expect(await launchpad.reserveOf(tokenAddr)).to.be.gte(await token.totalSupply());
  });

  it("pause blocks user flows", async () => {
    const { launchpad, curve, tokenAddr, alice } = await loadFixture(activated);
    await launchpad.pause();
    await expect(launchpad.connect(alice).requestRelease(tokenAddr, 10n ** 10n, "tb1qmhpuugty0k9whd4033rcrraxrasd0u8tlsngyz")).to.be
      .revertedWithCustomError(launchpad, "EnforcedPause");
    await curve.pause();
    await expect(curve.connect(alice).buy(tokenAddr, 1n, 0, await far())).to.be.revertedWithCustomError(curve, "EnforcedPause");
  });
});

describe("Upgrades", () => {
  it("upgrades proxies and beacon keeping state; non-admin cannot upgrade", async () => {
    const { curve, launchpad, beacon, tokenAddr, alice, token } = await loadFixture(activated);
    const reserve = await launchpad.reserveOf(tokenAddr);
    const CurveV2 = await ethers.getContractFactory("BlockriseCurveV2Mock");
    await upgrades.validateUpgrade(await curve.getAddress(), CurveV2, { kind: "uups" });
    const c2 = await upgrades.upgradeProxy(await curve.getAddress(), CurveV2);
    expect(await (c2 as any).version()).to.equal(2n);
    expect((await (c2 as any).markets(tokenAddr)).status).to.equal(1n);

    const LaunchV2 = await ethers.getContractFactory("BlockriseLaunchpadV2Mock");
    const l2 = await upgrades.upgradeProxy(await launchpad.getAddress(), LaunchV2);
    expect(await (l2 as any).reserveOf(tokenAddr)).to.equal(reserve);

    const RuneV2 = await ethers.getContractFactory("BlockriseRuneV2Mock");
    await upgrades.upgradeBeacon(await beacon.getAddress(), RuneV2);
    const t2 = await ethers.getContractAt("BlockriseRuneV2Mock", tokenAddr);
    expect(await t2.version()).to.equal(2n);
    expect(await token.runeId()).to.equal("163400:12");

    const impl = await (await ethers.getContractFactory("BlockriseCurveV2Mock")).deploy();
    await expect((curve as any).connect(alice).upgradeToAndCall(await impl.getAddress(), "0x")).to.be.revertedWithCustomError(
      curve,
      "OwnableUnauthorizedAccount",
    );
    await expect((launchpad as any).connect(alice).upgradeToAndCall(await impl.getAddress(), "0x")).to.be.revertedWithCustomError(
      launchpad,
      "AccessControlUnauthorizedAccount",
    );
  });
});

async function withCreator() {
  const f = await deploy();
  const name = "CREATOR•RUNE";
  const predicted = await f.launchpad.predictToken(name);
  return { ...f, name, predicted };
}

const activation = (name: string, creator: string, runeId = "200000:1") => ({
  runeId,
  spacedRune: name,
  ticker: "CR",
  divisibility: 8,
  supply: SUPPLY,
  etchTxid: TXID,
  creator,
});

describe("Creator fees, dev buy and deterministic token address", () => {
  it("deploys the token at the address predicted before the etching", async () => {
    const { launchpad, attester, creator, name, predicted } = await loadFixture(withCreator);
    expect(await ethers.provider.getCode(predicted)).to.equal("0x");
    await launchpad.connect(attester).activateRune(activation(name, creator.address));
    expect(await launchpad.tokenOf(await launchpad.runeKey("200000:1"))).to.equal(predicted);
    const token = await ethers.getContractAt("BlockriseRune", predicted);
    expect(await token.runeId()).to.equal("200000:1");
    await expect(token.initialize("a", "b", "c", "d", 0, creator.address, creator.address)).to.be.revertedWithCustomError(
      token,
      "InvalidInitialization",
    );
  });

  it("splits every trade fee between creator (claimable) and treasury", async () => {
    const { launchpad, attester, curve, creator, alice, weth, treasury, name, predicted } = await loadFixture(withCreator);
    await launchpad.connect(attester).activateRune(activation(name, creator.address));
    const wethIn = ethers.parseEther("0.1");
    await weth.connect(alice).deposit({ value: wethIn });
    await weth.connect(alice).approve(await curve.getAddress(), wethIn);
    const fee = wethIn / 100n;
    const toCreator = (fee * CREATOR_SHARE) / 10_000n;
    await expect(curve.connect(alice).buy(predicted, wethIn, 0, await far()))
      .to.emit(curve, "CreatorFeeAccrued")
      .withArgs(predicted, creator.address, toCreator);
    expect(await weth.balanceOf(treasury.address)).to.equal(fee - toCreator);
    expect(await curve.creatorFeesOwed(creator.address)).to.equal(toCreator);
    await expect(curve.connect(creator).claimCreatorFees()).to.emit(curve, "CreatorFeesClaimed").withArgs(creator.address, toCreator);
    expect(await weth.balanceOf(creator.address)).to.equal(toCreator);
    await expect(curve.connect(creator).claimCreatorFees()).to.be.revertedWithCustomError(curve, "NothingToClaim");
  });

  it("runs the creator's escrowed dev buy atomically as the first trade, capped", async () => {
    const { launchpad, attester, curve, creator, alice, name, predicted } = await loadFixture(withCreator);
    const cap = await curve.maxDevBuy();
    expect(cap).to.equal(TARGET / 10n);
    await expect(launchpad.connect(creator).fundDevBuy(name, { value: cap + 1n })).to.be.revertedWithCustomError(launchpad, "BadAmount");
    await launchpad.connect(creator).fundDevBuy(name, { value: cap });
    // another account's escrow for the same name is never spent on the creator's behalf
    await launchpad.connect(alice).fundDevBuy(name, { value: 1000n });

    const tx = launchpad.connect(attester).activateRune(activation(name, creator.address));
    await expect(tx).to.emit(curve, "Trade");
    await expect(tx).to.emit(launchpad, "RuneActivated");
    const token = await ethers.getContractAt("BlockriseRune", predicted);
    expect(await token.balanceOf(creator.address)).to.be.gt(0);
    expect(await launchpad.devBuyEscrow(await launchpad.nameKey(name), creator.address)).to.equal(0);
    expect((await curve.markets(predicted)).realWeth).to.equal(cap - cap / 100n);

    await expect(launchpad.connect(creator).fundDevBuy(name, { value: 1n })).to.be.revertedWithCustomError(launchpad, "NameActive");
    await expect(launchpad.connect(alice).withdrawDevBuy(name)).to.emit(launchpad, "DevBuyWithdrawn");
    await expect(launchpad.connect(alice).withdrawDevBuy(name)).to.be.revertedWithCustomError(launchpad, "NothingToWithdraw");
  });

  it("keeps escrow above a lowered cap withdrawable and only the launchpad can dev-buy", async () => {
    const { launchpad, attester, curve, admin, creator, treasury, name } = await loadFixture(withCreator);
    const cap = await curve.maxDevBuy();
    await launchpad.connect(creator).fundDevBuy(name, { value: cap });
    await curve.connect(admin).setParams(treasury.address, 100, CREATOR_SHARE, TARGET / 2n);
    await launchpad.connect(attester).activateRune(activation(name, creator.address));
    const nk = await launchpad.nameKey(name);
    expect(await launchpad.devBuyEscrow(nk, creator.address)).to.equal(cap - cap / 2n);
    await launchpad.connect(creator).withdrawDevBuy(name);
    await expect(curve.connect(creator).devBuy(await launchpad.predictToken(name), creator.address, { value: 1n })).to.be.revertedWithCustomError(
      curve,
      "NotLaunchpad",
    );
  });
});

describe("Launch paid in ETH", () => {
  const KEY = ethers.id("cmlaunchid");
  const PAY = ethers.parseEther("0.001");

  it("takes one payment per key and settles it to the treasury", async () => {
    const { launchpad, attester, alice, bob, treasury } = await loadFixture(deploy);
    await expect(launchpad.connect(alice).payLaunch(KEY, { value: 0 })).to.be.revertedWithCustomError(launchpad, "BadAmount");
    await expect(launchpad.connect(alice).payLaunch(KEY, { value: PAY })).to.emit(launchpad, "LaunchPaid").withArgs(KEY, alice.address, PAY);
    await expect(launchpad.connect(bob).payLaunch(KEY, { value: PAY })).to.be.revertedWithCustomError(launchpad, "AlreadyPaid");
    await expect(launchpad.connect(alice).settleLaunchPayment(KEY)).to.be.revertedWithCustomError(launchpad, "AccessControlUnauthorizedAccount");
    await expect(launchpad.connect(attester).settleLaunchPayment(KEY)).to.changeEtherBalances([treasury, launchpad], [PAY, -PAY]);
    expect((await launchpad.launchPayments(KEY)).status).to.equal(2n);
    await expect(launchpad.connect(attester).settleLaunchPayment(KEY)).to.be.revertedWithCustomError(launchpad, "BadPaymentStatus");
    await expect(launchpad.connect(attester).refundLaunchPayment(KEY, 0)).to.be.revertedWithCustomError(launchpad, "BadPaymentStatus");
  });

  it("refunds with at most a fifth kept for spent Bitcoin fees", async () => {
    const { launchpad, attester, alice, treasury } = await loadFixture(deploy);
    await launchpad.connect(alice).payLaunch(KEY, { value: PAY });
    await expect(launchpad.connect(attester).refundLaunchPayment(KEY, PAY / 5n + 1n)).to.be.revertedWithCustomError(launchpad, "KeepTooHigh");
    const tx = launchpad.connect(attester).refundLaunchPayment(KEY, PAY / 5n);
    await expect(tx).to.changeEtherBalances([alice, treasury, launchpad], [PAY - PAY / 5n, PAY / 5n, -PAY]);
    await expect(tx).to.emit(launchpad, "LaunchPaymentRefunded").withArgs(KEY, alice.address, PAY - PAY / 5n, PAY / 5n);
    await expect(launchpad.connect(alice).reclaimLaunchPayment(KEY)).to.be.revertedWithCustomError(launchpad, "BadPaymentStatus");
  });

  it("lets only the payer reclaim, and only after 48 hours", async () => {
    const { launchpad, alice, bob } = await loadFixture(deploy);
    await launchpad.connect(alice).payLaunch(KEY, { value: PAY });
    await expect(launchpad.connect(alice).reclaimLaunchPayment(KEY)).to.be.revertedWithCustomError(launchpad, "TooEarly");
    await time.increase(48 * 3600);
    await expect(launchpad.connect(bob).reclaimLaunchPayment(KEY)).to.be.revertedWithCustomError(launchpad, "BadPaymentStatus");
    await expect(launchpad.connect(alice).reclaimLaunchPayment(KEY)).to.changeEtherBalances([alice, launchpad], [PAY, -PAY]);
  });

  it("blocks new payments while paused but still settles", async () => {
    const { launchpad, admin, attester, alice } = await loadFixture(deploy);
    await launchpad.connect(alice).payLaunch(KEY, { value: PAY });
    await launchpad.connect(admin).pause();
    await expect(launchpad.connect(alice).payLaunch(ethers.id("other"), { value: PAY })).to.be.revertedWithCustomError(launchpad, "EnforcedPause");
    await launchpad.connect(attester).settleLaunchPayment(KEY);
  });
});

describe("Creator fees paid as ETH", () => {
  it("unwraps the owed WETH and sends native ETH", async () => {
    const { launchpad, attester, curve, creator, alice, name } = await loadFixture(withCreator);
    await launchpad.connect(attester).activateRune(activation(name, creator.address));
    const token = await launchpad.predictToken(name);
    await curve.connect(alice).buyWithEth(token, 0, await far(), { value: ethers.parseEther("0.1") });
    const owed = await curve.creatorFeesOwed(creator.address);
    expect(owed).to.be.gt(0n);
    await expect(curve.connect(creator).claimCreatorFeesEth()).to.changeEtherBalance(creator, owed);
    expect(await curve.creatorFeesOwed(creator.address)).to.equal(0n);
    await expect(curve.connect(creator).claimCreatorFeesEth()).to.be.revertedWithCustomError(curve, "NothingToClaim");
  });
});
