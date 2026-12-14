// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {PausableUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import {BeaconProxy} from "@openzeppelin/contracts/proxy/beacon/BeaconProxy.sol";
import {Create2} from "@openzeppelin/contracts/utils/Create2.sol";
import {BlockriseRune} from "./BlockriseRune.sol";
import {IBlockriseCurve} from "./interfaces/IBlockriseCurve.sol";

/// @title BlockriseLaunchpad
/// @notice Registry, reserve ledger and bridge controller for Runes held in Blockrise custody.
contract BlockriseLaunchpad is Initializable, UUPSUpgradeable, AccessControlUpgradeable, PausableUpgradeable {
    bytes32 public constant ATTESTER_ROLE = keccak256("ATTESTER_ROLE");

    enum ReleaseStatus {
        None,
        Pending,
        Released,
        Refunded
    }

    struct Release {
        address user;
        address token;
        uint256 amount;
        ReleaseStatus status;
        string btcAddress;
    }

    enum PaymentStatus {
        None,
        Paid,
        Settled,
        Refunded
    }

    struct LaunchPayment {
        address payer;
        uint64 paidAt;
        PaymentStatus status;
        uint256 amount;
    }

    struct Activation {
        string runeId;
        string spacedRune;
        string ticker;
        uint8 divisibility;
        uint256 supply;
        bytes32 etchTxid;
        address creator;
    }

    error RuneAlreadyActive();
    error UnknownToken();
    error BadDivisibility();
    error BadAmount();
    error BadBtcAddress();
    error OutpointUsed();
    error ReserveExceeded();
    error BadReleaseStatus();
    error NameActive();
    error NothingToWithdraw();
    error EthTransferFailed();
    error AlreadyPaid();
    error BadPaymentStatus();
    error TooEarly();
    error KeepTooHigh();

    /// @notice A payer can take back an unsettled launch payment after this long.
    uint256 public constant RECLAIM_DELAY = 48 hours;

    address public runeBeacon;
    IBlockriseCurve public curve;
    mapping(bytes32 runeKey => address token) public tokenOf;
    mapping(address token => uint256 reserve) public reserveOf;
    mapping(bytes32 outpoint => bool used) public outpointUsed;
    mapping(uint256 id => Release) public releases;
    uint256 public nextReleaseId;
    address[] public allTokens;
    mapping(address token => bool) public isRuneToken;
    /// @notice ETH a creator set aside for the atomic first buy of a Rune name not yet active.
    mapping(bytes32 nameKey => mapping(address creator => uint256 amount)) public devBuyEscrow;
    /// @notice ETH paid for a launch's Bitcoin etching; key = keccak256(launch id).
    mapping(bytes32 key => LaunchPayment) public launchPayments;

    event RuneActivated(
        address indexed token,
        string runeId,
        string spacedRune,
        string ticker,
        uint8 divisibility,
        uint256 supply,
        bytes32 etchTxid,
        address pool,
        address indexed creator,
        uint256 devBuy
    );
    event DevBuyFunded(bytes32 indexed nameKey, address indexed creator, string spacedRune, uint256 amount, uint256 escrow);
    event DevBuyWithdrawn(bytes32 indexed nameKey, address indexed creator, uint256 amount);
    event LaunchPaid(bytes32 indexed key, address indexed payer, uint256 amount);
    event LaunchPaymentSettled(bytes32 indexed key, address treasury, uint256 amount);
    event LaunchPaymentRefunded(bytes32 indexed key, address indexed payer, uint256 refunded, uint256 kept);
    event ReserveAttested(address indexed token, uint256 reserve, uint256 supply, bytes32 btcRef);
    event BridgeMinted(address indexed token, address indexed to, uint256 runeAmount, uint256 tokenAmount, bytes32 btcTxid, uint32 vout);
    event ReleaseRequested(uint256 indexed id, address indexed token, address indexed user, uint256 tokenAmount, uint256 runeAmount, string btcAddress);
    event ReleaseConfirmed(uint256 indexed id, bytes32 btcTxid);
    event ReleaseRefunded(uint256 indexed id, string reason);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address admin, address attester, address runeBeacon_, address curve_) external initializer {
        if (runeBeacon_ == address(0) || curve_ == address(0)) revert UnknownToken();
        __AccessControl_init();
        __Pausable_init();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ATTESTER_ROLE, attester);
        runeBeacon = runeBeacon_;
        curve = IBlockriseCurve(curve_);
    }

    function runeKey(string memory runeId) public pure returns (bytes32) {
        return keccak256(bytes(runeId));
    }

    function nameKey(string memory spacedRune) public pure returns (bytes32) {
        return keccak256(bytes(spacedRune));
    }

    /// @notice Address the Rune's ERC-20 will have; fixed before the etching so it can be inscribed on Bitcoin.
    function predictToken(string memory spacedRune) public view returns (address) {
        return Create2.computeAddress(nameKey(spacedRune), keccak256(_proxyCode()), address(this));
    }

    function tokenCount() external view returns (uint256) {
        return allTokens.length;
    }

    /// @notice Activate the ERC-20 market for a Rune whose full premine sits in verified custody.
    function activateRune(Activation calldata a) external onlyRole(ATTESTER_ROLE) whenNotPaused returns (address token) {
        bytes32 key = runeKey(a.runeId);
        if (tokenOf[key] != address(0)) revert RuneAlreadyActive();
        if (a.divisibility > 18) revert BadDivisibility();
        if (a.supply == 0) revert BadAmount();

        bytes32 nk = nameKey(a.spacedRune);
        token = Create2.deploy(0, nk, _proxyCode());
        tokenOf[key] = token;
        isRuneToken[token] = true;
        allTokens.push(token);
        BlockriseRune(token).initialize(a.spacedRune, a.ticker, a.runeId, a.spacedRune, a.divisibility, address(this), address(curve));

        address pool = curve.poolFor(token);
        BlockriseRune(token).setPool(pool);

        uint256 tokenSupply = a.supply * BlockriseRune(token).scale();
        reserveOf[token] = tokenSupply;
        BlockriseRune(token).mint(address(curve), tokenSupply);
        curve.createMarket(token, tokenSupply, a.creator);

        // Creator's first buy runs before any public trade; anything above the cap stays withdrawable.
        uint256 dev = devBuyEscrow[nk][a.creator];
        if (dev > 0) {
            uint256 cap = curve.maxDevBuy();
            if (dev > cap) dev = cap;
            devBuyEscrow[nk][a.creator] -= dev;
            // slither-disable-next-line arbitrary-send-eth,unused-return
            curve.devBuy{value: dev}(token, a.creator);
        }

        emit RuneActivated(token, a.runeId, a.spacedRune, a.ticker, a.divisibility, a.supply, a.etchTxid, pool, a.creator, dev);
        emit ReserveAttested(token, tokenSupply, tokenSupply, a.etchTxid);
    }

    /// @notice Escrow ETH for the creator's atomic first buy. Use the same spaced name as the launch.
    function fundDevBuy(string calldata spacedRune) external payable whenNotPaused {
        if (msg.value == 0) revert BadAmount();
        if (predictToken(spacedRune).code.length > 0) revert NameActive();
        bytes32 nk = nameKey(spacedRune);
        uint256 escrow = devBuyEscrow[nk][msg.sender] + msg.value;
        if (escrow > curve.maxDevBuy()) revert BadAmount();
        devBuyEscrow[nk][msg.sender] = escrow;
        emit DevBuyFunded(nk, msg.sender, spacedRune, msg.value, escrow);
    }

    /// @notice Take back escrowed ETH (a failed launch, or what was left above the cap).
    function withdrawDevBuy(string calldata spacedRune) external {
        bytes32 nk = nameKey(spacedRune);
        uint256 amount = devBuyEscrow[nk][msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        devBuyEscrow[nk][msg.sender] = 0;
        _sendEth(msg.sender, amount);
        emit DevBuyWithdrawn(nk, msg.sender, amount);
    }

    /// @notice Pay a launch's etching in ETH; the operator then funds the commit from its Bitcoin float.
    function payLaunch(bytes32 key) external payable whenNotPaused {
        if (msg.value == 0) revert BadAmount();
        LaunchPayment storage p = launchPayments[key];
        if (p.status != PaymentStatus.None) revert AlreadyPaid();
        launchPayments[key] = LaunchPayment(msg.sender, uint64(block.timestamp), PaymentStatus.Paid, msg.value);
        emit LaunchPaid(key, msg.sender, msg.value);
    }

    /// @notice The launch went live: the payment covers the BTC the float spent, so it moves to the treasury.
    function settleLaunchPayment(bytes32 key) external onlyRole(ATTESTER_ROLE) {
        LaunchPayment storage p = _paid(key);
        p.status = PaymentStatus.Settled;
        address treasury = curve.treasury();
        _sendEth(treasury, p.amount);
        emit LaunchPaymentSettled(key, treasury, p.amount);
    }

    /// @notice Refund a launch that did not go live; `keep` (at most a fifth) covers Bitcoin fees already spent.
    function refundLaunchPayment(bytes32 key, uint256 keep) external onlyRole(ATTESTER_ROLE) {
        LaunchPayment storage p = _paid(key);
        if (keep > p.amount / 5) revert KeepTooHigh();
        _refund(key, p, keep);
    }

    /// @notice Full refund to the payer once RECLAIM_DELAY passes without a settlement.
    function reclaimLaunchPayment(bytes32 key) external {
        LaunchPayment storage p = _paid(key);
        if (msg.sender != p.payer) revert BadPaymentStatus();
        if (block.timestamp < p.paidAt + RECLAIM_DELAY) revert TooEarly();
        _refund(key, p, 0);
    }

    /// @notice Record the custody balance observed on Bitcoin; mints stay blocked while reserve < supply.
    function attestReserve(address token, uint256 runeAmount, bytes32 btcRef) external onlyRole(ATTESTER_ROLE) {
        _requireToken(token);
        uint256 reserve = runeAmount * BlockriseRune(token).scale();
        reserveOf[token] = reserve;
        emit ReserveAttested(token, reserve, BlockriseRune(token).totalSupply(), btcRef);
    }

    /// @notice Mint representation tokens for a confirmed Rune deposit into custody.
    function bridgeMint(address token, address to, uint256 runeAmount, bytes32 btcTxid, uint32 vout)
        external
        onlyRole(ATTESTER_ROLE)
        whenNotPaused
    {
        _requireToken(token);
        if (runeAmount == 0 || to == address(0)) revert BadAmount();
        bytes32 outpoint = keccak256(abi.encode(btcTxid, vout));
        if (outpointUsed[outpoint]) revert OutpointUsed();
        outpointUsed[outpoint] = true;

        BlockriseRune rune = BlockriseRune(token);
        uint256 amount = runeAmount * rune.scale();
        uint256 reserve = reserveOf[token] + amount;
        if (rune.totalSupply() + amount > reserve) revert ReserveExceeded();
        reserveOf[token] = reserve;
        rune.mint(to, amount);

        emit BridgeMinted(token, to, runeAmount, amount, btcTxid, vout);
        emit ReserveAttested(token, reserve, rune.totalSupply(), btcTxid);
    }

    /// @notice Burn representation tokens and queue the matching Rune release to a Bitcoin address.
    function requestRelease(address token, uint256 amount, string calldata btcAddress) external whenNotPaused returns (uint256 id) {
        _requireToken(token);
        BlockriseRune rune = BlockriseRune(token);
        uint256 s = rune.scale();
        if (amount == 0 || amount % s != 0) revert BadAmount();
        uint256 len = bytes(btcAddress).length;
        if (len < 14 || len > 90) revert BadBtcAddress();

        rune.burn(msg.sender, amount);
        id = nextReleaseId++;
        releases[id] = Release(msg.sender, token, amount, ReleaseStatus.Pending, btcAddress);
        emit ReleaseRequested(id, token, msg.sender, amount, amount / s, btcAddress);
    }

    function confirmRelease(uint256 id, bytes32 btcTxid) external onlyRole(ATTESTER_ROLE) {
        Release storage r = releases[id];
        if (r.status != ReleaseStatus.Pending) revert BadReleaseStatus();
        r.status = ReleaseStatus.Released;
        uint256 reserve = reserveOf[r.token] - r.amount;
        reserveOf[r.token] = reserve;
        emit ReleaseConfirmed(id, btcTxid);
        emit ReserveAttested(r.token, reserve, BlockriseRune(r.token).totalSupply(), btcTxid);
    }

    /// @notice Return burned tokens when a release cannot be sent on Bitcoin (e.g. invalid address).
    function refundRelease(uint256 id, string calldata reason) external onlyRole(ATTESTER_ROLE) {
        Release storage r = releases[id];
        if (r.status != ReleaseStatus.Pending) revert BadReleaseStatus();
        r.status = ReleaseStatus.Refunded;
        BlockriseRune(r.token).mint(r.user, r.amount);
        emit ReleaseRefunded(id, reason);
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    function _paid(bytes32 key) private view returns (LaunchPayment storage p) {
        p = launchPayments[key];
        if (p.status != PaymentStatus.Paid) revert BadPaymentStatus();
    }

    function _refund(bytes32 key, LaunchPayment storage p, uint256 keep) private {
        p.status = PaymentStatus.Refunded;
        uint256 back = p.amount - keep;
        if (keep > 0) _sendEth(curve.treasury(), keep);
        _sendEth(p.payer, back);
        emit LaunchPaymentRefunded(key, p.payer, back, keep);
    }

    function _sendEth(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert EthTransferFailed();
    }

    function _proxyCode() private view returns (bytes memory) {
        return abi.encodePacked(type(BeaconProxy).creationCode, abi.encode(runeBeacon, bytes("")));
    }

    function _requireToken(address token) private view {
        if (!isRuneToken[token]) revert UnknownToken();
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
