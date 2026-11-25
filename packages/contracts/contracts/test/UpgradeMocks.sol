// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {BlockriseCurve} from "../BlockriseCurve.sol";
import {BlockriseLaunchpad} from "../BlockriseLaunchpad.sol";
import {BlockriseRune} from "../BlockriseRune.sol";

/// @custom:oz-upgrades-from BlockriseCurve
/// @custom:oz-upgrades-unsafe-allow missing-initializer
contract BlockriseCurveV2Mock is BlockriseCurve {
    function version() external pure returns (uint256) {
        return 2;
    }
}

/// @custom:oz-upgrades-from BlockriseLaunchpad
/// @custom:oz-upgrades-unsafe-allow missing-initializer
contract BlockriseLaunchpadV2Mock is BlockriseLaunchpad {
    function version() external pure returns (uint256) {
        return 2;
    }
}

/// @custom:oz-upgrades-from BlockriseRune
/// @custom:oz-upgrades-unsafe-allow missing-initializer
contract BlockriseRuneV2Mock is BlockriseRune {
    function version() external pure returns (uint256) {
        return 2;
    }
}
