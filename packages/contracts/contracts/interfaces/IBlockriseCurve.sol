// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IBlockriseCurve {
    function treasury() external view returns (address);
    function poolFor(address token) external view returns (address);
    function maxDevBuy() external view returns (uint256);
    function createMarket(address token, uint256 supply, address creator) external;
    function devBuy(address token, address to) external payable returns (uint256 tokensOut);
}
