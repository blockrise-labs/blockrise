// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {ERC20Upgradeable} from "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";

/// @title BlockriseRune
/// @notice ERC-20 representation of a Bitcoin Rune held in Blockrise custody. Deployed as a beacon proxy per Rune.
contract BlockriseRune is Initializable, ERC20Upgradeable {
    error NotLaunchpad();
    error NotCurve();
    error PoolLocked();
    error PoolAlreadySet();

    address public launchpad;
    address public curve;
    address public pool;
    bool public graduated;
    string public runeId;
    string public spacedRune;
    uint8 public runeDivisibility;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        string memory name_,
        string memory symbol_,
        string memory runeId_,
        string memory spacedRune_,
        uint8 runeDivisibility_,
        address launchpad_,
        address curve_
    ) external initializer {
        __ERC20_init(name_, symbol_);
        runeId = runeId_;
        spacedRune = spacedRune_;
        runeDivisibility = runeDivisibility_;
        launchpad = launchpad_;
        curve = curve_;
    }

    modifier onlyLaunchpad() {
        if (msg.sender != launchpad) revert NotLaunchpad();
        _;
    }

    /// @notice Token units per one Rune base unit.
    function scale() public view returns (uint256) {
        return 10 ** (18 - runeDivisibility);
    }

    function setPool(address pool_) external onlyLaunchpad {
        if (pool != address(0)) revert PoolAlreadySet();
        pool = pool_;
    }

    function mint(address to, uint256 amount) external onlyLaunchpad {
        _mint(to, amount);
    }

    function burn(address from, uint256 amount) external onlyLaunchpad {
        _burn(from, amount);
    }

    function setGraduated() external {
        if (msg.sender != curve) revert NotCurve();
        graduated = true;
    }

    // Block seeding the DEX pool before graduation so nobody can set its opening price.
    function _update(address from, address to, uint256 value) internal override {
        if (!graduated && to == pool && to != address(0)) revert PoolLocked();
        super._update(from, to, value);
    }
}
