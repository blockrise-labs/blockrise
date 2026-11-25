// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IBlockriseCurve {
    function poolFor(address token) external view returns (address);
    function createMarket(address token, uint256 supply) external;
}
