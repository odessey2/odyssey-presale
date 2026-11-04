// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {TestToken} from "./TestToken.sol";

/// @title Test-token faucet for the Odyssey testnet.
/// Each wallet can claim each token once every 24 hours. The tokens have no value.
/// No owner. Every claim emits an event that the points system reads.
contract OdysseyFaucet {
    struct Drip {
        TestToken token;
        uint256 amount;
    }

    uint256 public constant COOLDOWN = 24 hours;

    Drip[] public drips;
    mapping(address => mapping(uint256 => uint256)) public lastClaim; // user => drip index => time

    event Claimed(address indexed user, address indexed token, uint256 amount);

    constructor(address[] memory tokens, uint256[] memory amounts) {
        require(tokens.length > 0 && tokens.length == amounts.length && tokens.length <= 16, "BAD_CONFIG");
        for (uint256 i; i < tokens.length; i++) {
            require(tokens[i] != address(0) && amounts[i] > 0, "BAD_CONFIG");
            drips.push(Drip(TestToken(tokens[i]), amounts[i]));
        }
    }

    function dripsLength() external view returns (uint256) {
        return drips.length;
    }

    /// Time at which `user` can claim drip `index` again (0 or in the past means: now).
    function nextClaimTime(address user, uint256 index) public view returns (uint256) {
        uint256 last = lastClaim[user][index];
        return last == 0 ? 0 : last + COOLDOWN;
    }

    function claim(uint256 index) external {
        require(index < drips.length, "BAD_INDEX");
        require(_claim(msg.sender, index), "COOLDOWN");
    }

    /// Claims every token that is not on cooldown.
    function claimAll() external {
        bool any;
        for (uint256 i; i < drips.length; i++) {
            if (_claim(msg.sender, i)) any = true;
        }
        require(any, "COOLDOWN");
    }

    function _claim(address user, uint256 index) private returns (bool) {
        if (block.timestamp < nextClaimTime(user, index)) return false;
        lastClaim[user][index] = block.timestamp;
        Drip memory d = drips[index];
        d.token.mint(user, d.amount);
        emit Claimed(user, address(d.token), d.amount);
        return true;
    }
}
