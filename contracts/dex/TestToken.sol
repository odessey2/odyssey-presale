// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title Test token for the Odyssey testnet. Has NO value.
/// Only the faucet (set once by the deployer) can mint.
contract TestToken is ERC20 {
    uint8 private immutable _tokenDecimals;
    address private immutable deployer;
    address public minter;

    constructor(string memory name_, string memory symbol_, uint8 decimals_) ERC20(name_, symbol_) {
        _tokenDecimals = decimals_;
        deployer = msg.sender;
    }

    function decimals() public view override returns (uint8) {
        return _tokenDecimals;
    }

    /// Callable once, by the deployer.
    function setMinter(address newMinter) external {
        require(msg.sender == deployer && minter == address(0) && newMinter != address(0), "FORBIDDEN");
        minter = newMinter;
    }

    function mint(address to, uint256 amount) external {
        require(msg.sender == minter, "ONLY_MINTER");
        _mint(to, amount);
    }
}
