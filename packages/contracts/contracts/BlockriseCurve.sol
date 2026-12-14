// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {Ownable2StepUpgradeable} from "@openzeppelin/contracts-upgradeable/access/Ownable2StepUpgradeable.sol";
import {PausableUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IWETH} from "./interfaces/IWETH.sol";
import {IUniswapV2Factory, IUniswapV2Pair} from "./interfaces/IUniswapV2.sol";
import {BlockriseRune} from "./BlockriseRune.sol";

/// @title BlockriseCurve
/// @notice WETH bonding-curve markets for Blockrise Rune tokens, graduating into a Uniswap V2 pool.
contract BlockriseCurve is Initializable, UUPSUpgradeable, Ownable2StepUpgradeable, PausableUpgradeable, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;
    using SafeERC20 for IWETH;

    enum Status {
        None,
        Trading,
        Graduating,
        Graduated
    }

    struct Market {
        uint256 virtualWeth;
        uint256 virtualToken;
        uint256 realWeth;
        uint256 tokensLeft;
        uint256 lpTokens;
        uint256 target;
        address pool;
        Status status;
    }

    uint256 public constant BPS = 10_000;
    uint256 public constant CURVE_SHARE_BPS = 8_000;
    uint256 public constant MAX_FEE_BPS = 200;
    /// @notice A creator's atomic first buy may spend at most this share of the graduation target.
    uint256 public constant MAX_DEV_BUY_BPS = 1_000;
    address public constant LP_SINK = 0x000000000000000000000000000000000000dEaD;

    error NotLaunchpad();
    error MarketExists();
    error BadStatus();
    error QuoteExpired();
    error Slippage();
    error ZeroAmount();
    error FeeTooHigh();
    error PoolMismatch();
    error EthTransferFailed();
    error BadAddress();
    error DevBuyTooLarge();
    error NothingToClaim();

    IWETH public weth;
    address public launchpad;
    address public dexFactory;
    bytes32 public pairInitCodeHash;
    address public treasury;
    uint256 public feeBps;
    uint256 public graduationTarget;
    mapping(address token => Market) public markets;
    /// @notice Share of every trade fee paid to the market's creator, in bps of the fee.
    uint256 public creatorShareBps;
    mapping(address token => address creator) public creatorOf;
    mapping(address creator => uint256 weth) public creatorFeesOwed;

    event MarketCreated(
        address indexed token, uint256 supply, uint256 curveTokens, uint256 lpTokens, uint256 virtualWeth, uint256 virtualToken, uint256 target, address pool
    );
    event Trade(
        address indexed token,
        address indexed trader,
        bool isBuy,
        uint256 wethAmount,
        uint256 tokenAmount,
        uint256 fee,
        uint256 realWeth,
        uint256 tokensLeft,
        uint256 priceAfter
    );
    event TargetReached(address indexed token, uint256 realWeth);
    event Graduated(address indexed token, address indexed pool, uint256 wethAmount, uint256 tokenAmount, uint256 liquidity);
    event ParamsUpdated(address treasury, uint256 feeBps, uint256 creatorShareBps, uint256 graduationTarget);
    event CreatorFeeAccrued(address indexed token, address indexed creator, uint256 amount);
    event CreatorFeesClaimed(address indexed creator, uint256 amount);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address owner_,
        address weth_,
        address dexFactory_,
        bytes32 pairInitCodeHash_,
        address treasury_,
        uint256 feeBps_,
        uint256 creatorShareBps_,
        uint256 graduationTarget_
    ) external initializer {
        if (weth_ == address(0) || dexFactory_ == address(0)) revert BadAddress();
        __Ownable_init(owner_);
        __Pausable_init();
        weth = IWETH(weth_);
        dexFactory = dexFactory_;
        pairInitCodeHash = pairInitCodeHash_;
        _setParams(treasury_, feeBps_, creatorShareBps_, graduationTarget_);
    }

    /// @notice One-time link to the launchpad proxy, which is deployed after this contract.
    function setLaunchpad(address launchpad_) external onlyOwner {
        if (launchpad != address(0) || launchpad_ == address(0)) revert BadAddress();
        launchpad = launchpad_;
    }

    receive() external payable {
        if (msg.sender != address(weth)) revert EthTransferFailed();
    }

    // ---------- views ----------

    function poolFor(address token) public view returns (address) {
        (address t0, address t1) = token < address(weth) ? (token, address(weth)) : (address(weth), token);
        return address(
            uint160(uint256(keccak256(abi.encodePacked(hex"ff", dexFactory, keccak256(abi.encodePacked(t0, t1)), pairInitCodeHash))))
        );
    }

    /// @notice Spot price in WETH wei per 1e18 token units.
    function spotPrice(address token) public view returns (uint256) {
        Market storage m = markets[token];
        return Math.mulDiv(m.virtualWeth + m.realWeth, 1e18, m.virtualToken + m.tokensLeft);
    }

    function quoteBuy(address token, uint256 wethIn) public view returns (uint256 tokensOut, uint256 wethUsed, uint256 fee) {
        Market storage m = markets[token];
        if (m.status != Status.Trading) revert BadStatus();
        uint256 x = m.virtualWeth + m.realWeth;
        uint256 y = m.virtualToken + m.tokensLeft;
        uint256 net = wethIn - (wethIn * feeBps) / BPS;
        tokensOut = Math.mulDiv(y, net, x + net);
        if (tokensOut >= m.tokensLeft) {
            tokensOut = m.tokensLeft;
            net = Math.mulDiv(x, tokensOut, y - tokensOut, Math.Rounding.Ceil);
            fee = Math.mulDiv(net, feeBps, BPS - feeBps, Math.Rounding.Ceil);
            wethUsed = net + fee;
            if (wethUsed > wethIn) {
                wethUsed = wethIn;
                fee = wethIn - net;
            }
        } else {
            wethUsed = wethIn;
            fee = wethIn - net;
        }
    }

    /// @notice Largest atomic dev buy (WETH wei) allowed for a new market.
    function maxDevBuy() public view returns (uint256) {
        return (graduationTarget * MAX_DEV_BUY_BPS) / BPS;
    }

    function quoteSell(address token, uint256 tokensIn) public view returns (uint256 wethOut, uint256 fee) {
        Market storage m = markets[token];
        if (m.status != Status.Trading) revert BadStatus();
        uint256 gross = Math.mulDiv(m.virtualWeth + m.realWeth, tokensIn, m.virtualToken + m.tokensLeft + tokensIn);
        if (gross > m.realWeth) gross = m.realWeth;
        fee = (gross * feeBps) / BPS;
        wethOut = gross - fee;
    }

    // ---------- launchpad ----------

    function createMarket(address token, uint256 supply, address creator) external {
        if (msg.sender != launchpad) revert NotLaunchpad();
        if (markets[token].status != Status.None) revert MarketExists();
        uint256 curveTokens = (supply * CURVE_SHARE_BPS) / BPS;
        uint256 lpTokens = supply - curveTokens;
        uint256 target = graduationTarget;
        // Virtual reserves chosen so the curve's final price equals the opening price of the DEX pool.
        uint256 vWeth = Math.mulDiv(target, lpTokens, curveTokens - lpTokens);
        uint256 vToken = Math.mulDiv(curveTokens, lpTokens, curveTokens - lpTokens);
        address pool = poolFor(token);
        markets[token] = Market(vWeth, vToken, 0, curveTokens, lpTokens, target, pool, Status.Trading);
        creatorOf[token] = creator;
        emit MarketCreated(token, supply, curveTokens, lpTokens, vWeth, vToken, target, pool);
    }

    /// @notice The creator's first buy, run by the launchpad in the same tx that opens the market.
    function devBuy(address token, address to) external payable nonReentrant whenNotPaused returns (uint256 tokensOut) {
        if (msg.sender != launchpad) revert NotLaunchpad();
        if (msg.value > (markets[token].target * MAX_DEV_BUY_BPS) / BPS) revert DevBuyTooLarge();
        uint256 used;
        uint256 fee;
        (tokensOut, used, fee) = _buy(token, msg.value, 0, block.timestamp, to);
        weth.deposit{value: used}();
        IERC20(token).safeTransfer(to, tokensOut);
        _payFee(token, fee);
        if (msg.value > used) _sendEth(to, msg.value - used);
    }

    // ---------- trading ----------

    function buy(address token, uint256 wethIn, uint256 minTokensOut, uint256 deadline)
        external
        nonReentrant
        whenNotPaused
        returns (uint256 tokensOut)
    {
        uint256 used;
        uint256 fee;
        (tokensOut, used, fee) = _buy(token, wethIn, minTokensOut, deadline, msg.sender);
        weth.safeTransferFrom(msg.sender, address(this), used);
        _settleBuy(token, tokensOut, fee);
    }

    function buyWithEth(address token, uint256 minTokensOut, uint256 deadline)
        external
        payable
        nonReentrant
        whenNotPaused
        returns (uint256 tokensOut)
    {
        uint256 used;
        uint256 fee;
        (tokensOut, used, fee) = _buy(token, msg.value, minTokensOut, deadline, msg.sender);
        weth.deposit{value: used}();
        _settleBuy(token, tokensOut, fee);
        if (msg.value > used) _sendEth(msg.sender, msg.value - used);
    }

    function sell(address token, uint256 tokensIn, uint256 minWethOut, uint256 deadline, bool toEth)
        external
        nonReentrant
        whenNotPaused
        returns (uint256 wethOut)
    {
        if (block.timestamp > deadline) revert QuoteExpired();
        if (tokensIn == 0) revert ZeroAmount();
        uint256 fee;
        (wethOut, fee) = quoteSell(token, tokensIn);
        if (wethOut == 0 || wethOut < minWethOut) revert Slippage();

        Market storage m = markets[token];
        m.realWeth -= wethOut + fee;
        m.tokensLeft += tokensIn;

        IERC20(token).safeTransferFrom(msg.sender, address(this), tokensIn);
        _payFee(token, fee);
        if (toEth) {
            weth.withdraw(wethOut);
            _sendEth(msg.sender, wethOut);
        } else {
            weth.safeTransfer(msg.sender, wethOut);
        }
        emit Trade(token, msg.sender, false, wethOut + fee, tokensIn, fee, m.realWeth, m.tokensLeft, spotPrice(token));
    }

    /// @notice Move a completed curve into its Uniswap V2 pool; callable by anyone once the target is hit.
    function graduate(address token) external nonReentrant returns (uint256 liquidity) {
        Market storage m = markets[token];
        if (m.status != Status.Graduating) revert BadStatus();
        m.status = Status.Graduated;
        uint256 wethAmount = m.realWeth;
        uint256 tokenAmount = m.lpTokens;
        address expected = m.pool;
        m.realWeth = 0;
        m.lpTokens = 0;

        IUniswapV2Factory f = IUniswapV2Factory(dexFactory);
        address pair = f.getPair(token, address(weth));
        if (pair == address(0)) pair = f.createPair(token, address(weth));
        if (pair != expected) revert PoolMismatch();

        BlockriseRune(token).setGraduated();
        IERC20(token).safeTransfer(pair, tokenAmount);
        weth.safeTransfer(pair, wethAmount);
        liquidity = IUniswapV2Pair(pair).mint(LP_SINK);
        emit Graduated(token, pair, wethAmount, tokenAmount, liquidity);
    }

    /// @notice Pay out the caller's accrued creator fees in WETH.
    function claimCreatorFees() external nonReentrant returns (uint256 amount) {
        amount = creatorFeesOwed[msg.sender];
        if (amount == 0) revert NothingToClaim();
        creatorFeesOwed[msg.sender] = 0;
        weth.safeTransfer(msg.sender, amount);
        emit CreatorFeesClaimed(msg.sender, amount);
    }

    /// @notice Same as claimCreatorFees, paid out as native ETH.
    function claimCreatorFeesEth() external nonReentrant returns (uint256 amount) {
        amount = creatorFeesOwed[msg.sender];
        if (amount == 0) revert NothingToClaim();
        creatorFeesOwed[msg.sender] = 0;
        weth.withdraw(amount);
        _sendEth(msg.sender, amount);
        emit CreatorFeesClaimed(msg.sender, amount);
    }

    // ---------- admin ----------

    function setParams(address treasury_, uint256 feeBps_, uint256 creatorShareBps_, uint256 graduationTarget_) external onlyOwner {
        _setParams(treasury_, feeBps_, creatorShareBps_, graduationTarget_);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    // ---------- internal ----------

    function _buy(address token, uint256 wethIn, uint256 minTokensOut, uint256 deadline, address trader)
        private
        returns (uint256 tokensOut, uint256 used, uint256 fee)
    {
        if (block.timestamp > deadline) revert QuoteExpired();
        if (wethIn == 0) revert ZeroAmount();
        (tokensOut, used, fee) = quoteBuy(token, wethIn);
        if (tokensOut == 0 || tokensOut < minTokensOut) revert Slippage();

        Market storage m = markets[token];
        m.realWeth += used - fee;
        m.tokensLeft -= tokensOut;
        if (m.tokensLeft == 0) {
            m.status = Status.Graduating;
            emit TargetReached(token, m.realWeth);
        }
        emit Trade(token, trader, true, used, tokensOut, fee, m.realWeth, m.tokensLeft, spotPrice(token));
    }

    function _settleBuy(address token, uint256 tokensOut, uint256 fee) private {
        IERC20(token).safeTransfer(msg.sender, tokensOut);
        _payFee(token, fee);
    }

    /// @dev Creator share accrues for a later claim (pull), the rest goes straight to the treasury.
    function _payFee(address token, uint256 fee) private {
        if (fee == 0) return;
        address creator = creatorOf[token];
        uint256 toCreator = creator == address(0) ? 0 : (fee * creatorShareBps) / BPS;
        if (toCreator > 0) {
            creatorFeesOwed[creator] += toCreator;
            emit CreatorFeeAccrued(token, creator, toCreator);
        }
        if (fee > toCreator) weth.safeTransfer(treasury, fee - toCreator);
    }

    function _sendEth(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert EthTransferFailed();
    }

    function _setParams(address treasury_, uint256 feeBps_, uint256 creatorShareBps_, uint256 graduationTarget_) private {
        if (treasury_ == address(0) || graduationTarget_ == 0) revert BadAddress();
        if (feeBps_ > MAX_FEE_BPS || creatorShareBps_ > BPS) revert FeeTooHigh();
        treasury = treasury_;
        feeBps = feeBps_;
        creatorShareBps = creatorShareBps_;
        graduationTarget = graduationTarget_;
        emit ParamsUpdated(treasury_, feeBps_, creatorShareBps_, graduationTarget_);
    }

    function _authorizeUpgrade(address) internal override onlyOwner {}
}
