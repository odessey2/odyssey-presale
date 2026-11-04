// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {OdysseyPair} from "./OdysseyPair.sol";

/// @title Odyssey DEX factory (testnet v0)
/// Anyone can create a pool for any two different token contracts. No owner, no fee switch.
/// NOT AUDITED.
contract OdysseyFactory {
    mapping(address => mapping(address => address)) public getPair;
    address[] public allPairs;

    event PairCreated(address indexed token0, address indexed token1, address pair, uint256 pairCount);

    function allPairsLength() external view returns (uint256) {
        return allPairs.length;
    }

    function createPair(address tokenA, address tokenB) external returns (address pair) {
        require(tokenA != tokenB, "IDENTICAL_ADDRESSES");
        (address t0, address t1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        require(t0 != address(0), "ZERO_ADDRESS");
        require(t0.code.length > 0 && t1.code.length > 0, "NOT_A_CONTRACT");
        require(getPair[t0][t1] == address(0), "PAIR_EXISTS");

        pair = address(new OdysseyPair{salt: keccak256(abi.encodePacked(t0, t1))}());
        OdysseyPair(pair).initialize(t0, t1);
        getPair[t0][t1] = pair;
        getPair[t1][t0] = pair;
        allPairs.push(pair);
        emit PairCreated(t0, t1, pair, allPairs.length);
    }
}
