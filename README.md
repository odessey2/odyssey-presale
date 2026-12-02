# Odyssey DEX: ODX token, presale and vesting contracts

[Read the whitepaper (v1.5)](WHITEPAPER.md)

## Status
- Independent technical review done. **No formal audit has been done.**
- Tests: `npx hardhat test` (57 passing; 6 mainnet-fork tests run only with `FORK=1`).
- Deployed on Ethereum mainnet and verified on Etherscan. The contracts cannot be changed. Addresses: https://odysseypresale.com

## Contracts
- `contracts/OdysseyToken.sol`: ERC-20, 1.5B ODX minted once, burn, permit, votes. No owner, no mint, no pause, no fees.
- `contracts/OdysseyPresale.sol`: 17 rounds ($0.008 to $0.07), pay with ETH / USDC / USDT (Chainlink prices), min $80,
  max $2,000 per wallet, max $700 per round in rounds 1-5. Every payment goes to the treasury in the same transaction.
  No owner, no pause, no refunds. Buyers pass `minTokens` (slippage protection). Unsold tokens are burned.
  Claims: 40% at the end, 70% after 30 days, 100% after 90 days.
- `contracts/OdysseyVesting.sol`: linear vesting that starts at presale end + cliff (team, DAO treasury, strategic, advisors).
- `contracts/dex/`: **testnet v0 only**. A simple constant-product AMM (0.3% fee), faucet and test tokens. NOT AUDITED.
  It is not the anti-LVR / anti-MEV Uniswap v4 Hook described in the whitepaper; that Hook is not in this repository yet.
- `contracts/mocks/`: tests and testnet only. Never deploy to mainnet.

## Whitepaper v1.4 vs code
1. ETH price feed may be at most 2 hours old (the ETH/USD heartbeat is 1 hour); stablecoin feeds at most 25 hours.
   Stablecoins are credited at min(feed price, $1.00).
2. A purchase over a wallet or round limit reverts. Only a "round sold out" purchase is partly filled, and the excess is returned.
3. The 30% liquidity share of the proceeds is a public commitment, not enforced by code: the presale sends 100% to the treasury Safe.
4. Months in vesting are 30 days. Ecosystem, security reserve and liquidity tokens are sent to project wallets (use Safes);
   they are not locked by code. The airdrop distributor contract is not in this repository.
5. Presale start is a fixed timestamp set in the constructor. The presale must hold 300M ODX before purchases work.

## Setup
Node.js 20+.

```
npm install
npx hardhat test
```

Mainnet fork tests (needs `MAINNET_RPC_URL` in `.env`), in PowerShell:

```
$env:FORK="1"
npx hardhat test
Remove-Item Env:FORK
```

## Deploying
1. Copy `.env.example` to `.env`. Fill in RPC URLs, the deployer key and the 8 project wallets. Never commit `.env`.
2. On mainnet every project wallet must be a Safe with at least 2 signers; `scripts/deploy.js` refuses otherwise.
   `PRESALE_START_UNIX` must be at least 1 hour in the future.
3. Sepolia: `npm run deploy:sepolia`, then put the new addresses into `CFG` in `frontend/index.html`.
4. Dry run on a mainnet fork: `scripts/dry-run-fork.js` (see the comments at the top of the file).
5. Check the mainnet addresses: `node scripts/verify-mainnet-addresses.js`.
6. Mainnet: `npm run deploy:mainnet`, verify the source on Etherscan, publish every address.

Never put private keys in the repository or share them.