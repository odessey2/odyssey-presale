# Odyssey DEX Whitepaper

ODX token and protocol overview | Version 1.5 | November 2026

Official website: https://odysseypresale.com

## 1. Summary

Odyssey DEX is a decentralized exchange built on Ethereum. It is an anti-LVR and anti-MEV layer built on Uniswap v4 Hooks. The value that bots usually take through arbitrage and transaction ordering is sold in an on-chain auction, and the proceeds go to the people who provide the liquidity. Anyone can swap tokens from their own wallet, and anyone can add liquidity to a pool and earn a share of the trading fees.

ODX is the native token of the exchange. The maximum supply is 1,500,000,000 tokens, and it can only go down, through burns. Nobody can mint more, there is no owner key on the token contract, and there are no transfer fees. ODX is used to vote on the exchange's parameters, to get fee discounts, and to boost liquidity rewards.

20% of the supply (300,000,000 ODX) is sold in a public presale made of 17 rounds. The price starts at \$0.008 and ends at \$0.07. Each wallet can spend at most \$2,000 in total, and at most \$700 per round in the first five rounds, so the token is spread across many hands instead of a few large holders.

This document explains the problem we address, how the exchange and its technology work, how the token and the presale work, where the money goes, and what the risks are.

## 2. The problem

Ordinary automated market maker pools leak value in two ways.

**LVR (loss-versus-rebalancing).** The pool price only updates when someone trades, so it lags the market. Arbitrageurs profit from that gap, and the profit comes out of the liquidity providers' pocket. An LP can lose money in practice even while earning fees. This is different from impermanent loss, which comes from changes in asset prices.

**MEV (maximal extractable value).** A bot sees a trade in the public mempool, buys before it and sells after it (a sandwich attack), and the trader gets a worse price.

Two further problems affect many tokens. Hidden control (owner keys, mint functions, hidden fees) and concentrated ownership (a few wallets decide every vote). Odyssey DEX answers these directly: the token has no mint function, no owner and no fees, the presale limits how much one wallet can buy, and the unlock dates of locked allocations are public.

We cannot promise that nothing will ever go wrong. We can promise to build in the open, publish what we do, and keep the rules simple enough that anyone can check them.

## 3. The exchange and its technology

### 3.1 Built on Uniswap v4 Hooks

Odyssey DEX is built on Uniswap v4, an open-source, permissionless protocol. The pool core is the Uniswap contract. Our own logic (the arbitrage auction, the dynamic fee and the batch settlement) lives in a separate Hook attached to our pools. The project, token, governance and revenue are independent. Odyssey DEX is not affiliated with and not owned by Uniswap Labs.

### 3.2 Top-of-Block auction

Arbitrageurs bid for the right to make the first trade on a pool in each block. Instead of the arbitrage profit going to a bot or a block builder, a large part of it comes back to liquidity providers as auction revenue (the am-AMM model). Projects such as Angstrom on Uniswap v4 have used this approach.

### 3.3 Dynamic fee from the oracle

The fee is not fixed. When market volatility or the gap between the pool price and the Chainlink oracle price grows, the fee goes up. This cuts arbitrage profit and protects LPs when markets move fast. When the market is calm, the fee stays low so ordinary traders do not lose.

### 3.4 Batch auction with a uniform clearing price

Orders are submitted as intents and collected over short windows. All of them run at the same clearing price, and solvers compete to offer the best one. When everyone gets one price, reordering gives no profit and a sandwich attack has nothing to exploit. CoW Protocol has shown this model well.

### 3.5 Private order flow

Orders travel by a private route and are not visible in the public mempool before they run, so bots cannot trade ahead of them.

### 3.6 Non-custodial exchange

Funds stay in the user's wallet until the moment of a swap or a deposit, and the user can withdraw liquidity at any time. A router contract finds the route for a swap, including routes that pass through more than one pool.

### 3.7 What this does and does not do

The design aims to reduce LVR and MEV so that more of that value stays in the pool. It is a reduction, not a full removal, and the result depends on market conditions. The risk has two layers: the Uniswap v4 core has been audited many times, but our Hook is new code and is audited separately. If a bug is found in the v4 core, our pools are affected too. The goal is a better real yield for LPs and a more predictable execution price for traders, not a guaranteed result.

## 4. Security approach

We claim only what can be checked.

- **Independent audit.** The token, presale and vesting contracts have not been audited by an independent firm. An independent technical review was done and its findings were fixed, but that is not an audit, and we make no audit claim. The contracts cannot be changed after deployment, so a bug found later cannot be fixed in them. The exchange contracts, including the anti-LVR and anti-MEV Hook, are audited separately: that audit begins before the exchange launches, an interim report is published during the presale, and the final report is published before the exchange goes live. Presale buyers pay before the final exchange audit exists. The presale contract passes every payment to the project treasury at once and does not hold money back, so the team commits to use the liquidity share only after the final exchange report is out (see sections 8.5 and 12). This commitment is not enforced by code.
- **Automated testing.** Every contract has unit tests and automated analysis in the development pipeline.
- **Bug bounty.** A public bounty opens when the testnet starts and continues after launch. Reward levels and platform will be announced.
- **Multisig and timelock.** Protocol keys sit in a Safe multisig that needs at least 2 of 3 signers. Sensitive changes pass through a timelock of at least 48 hours.
- **Gradual launch.** The mainnet exchange starts with deposit limits that are raised step by step.
- **Security reserve.** 6% of the ODX supply is set aside. Before governance goes live, it can only be used to compensate users after a confirmed security incident, with a public report within 7 days. After that, it is released only by governance decision. This is a commitment by the team and is not enforced by code.
- **Monitoring.** Pools and contracts are watched around the clock, with a documented response plan.

### What each contract does and cannot do

| Contract | What it does | What it cannot do |
|---|---|---|
| ODX token | Creates 1.5 billion tokens once. Supports burning, voting and gasless approvals. | Mint, pause, blacklist or charge transfer fees. It has no owner key. |
| Presale | Runs the rounds, reads the price from Chainlink, sends each payment to the treasury at once, and hands out tokens after the presale. | Hold buyers' money. Its rules and the treasury address never change. |
| Vesting | Releases team, treasury, advisor and strategic tokens on the schedule in section 7. | Release anything early. The addresses are public. |
| Exchange | Trading, liquidity, routing and the anti-LVR and anti-MEV layer. | Make users deposit assets. Funds stay in your own wallet until the moment of a trade. |

## 5. Testnet and airdrop

Before the mainnet launch, the exchange runs on a public test network. Users get free test tokens from a faucet and earn points in five areas: testnet participation, liquidity provision, DEX trading, community support and community engagement. Points are converted into an ODX airdrop that can be claimed after the mainnet launch.

Points depend on the type and amount of activity. To keep the campaign fair, there is a daily points limit, bot detection, checks on suspicious wallets and prevention of repeated activity. Cheating may lead to lost points or a ban from rewards. Test tokens have no value.

The airdrop is paid from the ecosystem allocation of the ODX supply. It is never paid from presale money. Taking part does not guarantee any amount of tokens or any financial value. The amount, scoring rules and schedule will be announced on the official channels.

## 6. The ODX token

The contracts are deployed on Ethereum mainnet and verified on Etherscan. Check every address on the official website https://odysseypresale.com before you pay.

- ODX token: [0xbE5Efd33378547661fac9cc7CfA3cDfD51d924D1](https://etherscan.io/address/0xbE5Efd33378547661fac9cc7CfA3cDfD51d924D1)
- Presale: [0x1676aF59D91C543D9C98f1D197414FE4E34aF5E7](https://etherscan.io/address/0x1676aF59D91C543D9C98f1D197414FE4E34aF5E7)
- Treasury Safe: [0x30D9a9D42CBBE4aa4F626A1278e90D673D1158e1](https://etherscan.io/address/0x30D9a9D42CBBE4aa4F626A1278e90D673D1158e1)
- Team vesting: [0xf13AB393102B04dA743fdc0641C31Da733167DFA](https://etherscan.io/address/0xf13AB393102B04dA743fdc0641C31Da733167DFA)
- DAO treasury vesting: [0xc6C0323aA373198110898Ed4DB5434Cd3C85b5BD](https://etherscan.io/address/0xc6C0323aA373198110898Ed4DB5434Cd3C85b5BD)
- Strategic reserve vesting: [0xf9C03c787461897C2f09d327E4814095a31139e8](https://etherscan.io/address/0xf9C03c787461897C2f09d327E4814095a31139e8)
- Advisors vesting: [0x01c2ebfDf761aec3015576037a1A43dA7c28E781](https://etherscan.io/address/0x01c2ebfDf761aec3015576037a1A43dA7c28E781)

| Property | Value |
|---|---|
| Name | Odyssey DEX |
| Symbol | ODX |
| Network | Ethereum mainnet |
| Standard | ERC-20 |
| Maximum supply | 1,500,000,000 ODX at deployment. It can only decrease, through burns. |
| Decimals | 18 |
| Minting | None. The full supply is created once, when the contract is deployed. |
| Owner or admin keys | None |
| Transfer fees or taxes | None |
| Blacklist or pause function | None |
| Burning | Any holder can burn their own tokens, or let another address burn a set amount through an allowance. |
| Voting | Built-in voting power, activated when a holder delegates |
| Gasless approvals | Supported (ERC-2612 permit) |

**Utility.** Governance (votes on parameters, fees and token listings), fee discounts for holders who lock ODX, a bigger share of the liquidity rewards pool for LPs who lock ODX, and burning. ODX is a utility and governance token. It is not a share in a company, it does not promise a return, and its price depends only on the market.

**Value for holders.** Auction revenue and fees go to LPs first, because their return is the main goal of the design. A smaller part (the proposed starting figure is 20%, and it can change by vote) goes to the DAO treasury. Holders vote on how it is used: buy and burn ODX, add to the lockers' reward pool, or pay for development and security. There is no automatic or fixed payment to ODX holders. Revenue depends on trading volume and is not guaranteed.

## 7. Token allocation and unlock schedule

| Category | Share | ODX |
|---|---|---|
| Public presale | 20% | 300,000,000 |
| Ecosystem, incentives and airdrop | 25% | 375,000,000 |
| Treasury (DAO) | 15% | 225,000,000 |
| Team and founders | 14% | 210,000,000 |
| Liquidity provision | 12% | 180,000,000 |
| Security and insurance reserve | 6% | 90,000,000 |
| Future listings and strategic reserve | 5% | 75,000,000 |
| Advisors and partners | 3% | 45,000,000 |
| **Total** | **100%** | **1,500,000,000** |

| Category | At launch | Cliff | Release after cliff |
|---|---|---|---|
| Public presale | 40% when the presale ends | None | 30% after one month, 30% after three months |
| Ecosystem, incentives and airdrop | Airdrop claim opens at mainnet launch | None | Rewards emitted over 9 months |
| Treasury (DAO) | 0% | 6 months | Linear over 12 months |
| Team and founders | 0% | 6 months | Linear over 12 months |
| Liquidity provision | Used to seed pools | None | LP tokens locked for at least 14 months, lock proof published |
| Security and insurance reserve | 0% | None | Released only by governance vote |
| Future listings and strategic reserve | 0% | 6 months | Linear over 8 months |
| Advisors and partners | 0% | 6 months | Linear over 10 months |

The cliffs and release periods of the team, treasury, advisor and strategic tokens are counted from the end of the presale and run in vesting contracts with public addresses. The ecosystem, security reserve and liquidity allocations are held in project wallets and are not locked by code; their rules are public commitments. These unlock periods are short compared with many projects (see section 12).

## 8. Presale

### 8.1 Terms

| Item | Value |
|---|---|
| Network | Ethereum mainnet |
| Tokens for sale | 300,000,000 ODX (20% of supply) |
| Number of rounds | 17 |
| Round length | 12 days at most; 204 days at most for the whole presale |
| Price in round 1 | \$0.008 |
| Price in round 17 | \$0.07 |
| Accepted payment | ETH, USDT, USDC |
| Minimum purchase | \$80 (counted at the feed price, so a stablecoin priced slightly under \$1 may need a little more than 80 units) |
| Maximum per wallet | \$2,000 in total across the whole presale |
| Limit in rounds 1 to 5 | \$700 per wallet per round (counts toward the \$2,000 total) |
| Price source | Chainlink price feeds for ETH, USDT and USDC, read at the time of purchase. A stablecoin is counted at its feed price but never above \$1.00. |
| Slippage protection | Every purchase carries a minimum token amount. If the price moves against the buyer, the transaction fails. |
| Payment custody | None. Every payment is sent to the project treasury address in the same transaction as the purchase. The presale contract holds no buyer funds. |

### 8.2 How the rounds move

- A round ends when all its tokens are sold or when 12 days have passed, whichever comes first.
- If a round sells out early, the next round starts right away.
- If a round does not sell out, the next round starts automatically after the 12 days. Unsold tokens are not moved to the next round. After the presale, all unsold presale tokens are burned.

These rules are written into the smart contract and nobody on the team can change them after deployment. A purchase larger than what remains in a round only receives what is left, and the extra payment is returned in the same transaction. A purchase that would take a wallet over its \$2,000 total or its \$700 round limit is rejected in full. Purchases are also rejected if the ETH price is older than 2 hours, if a stablecoin price is older than 25 hours, or if a price is invalid.

### 8.3 Price by round

The price rises in equal steps. Each round has about 17.65 million ODX; the last round holds a few more so the total is exactly 300,000,000.

| Round | Price (USD) | Most that can be raised (USD) |
|---|---|---|
| 1 | 0.008000 | 141,176 |
| 2 | 0.011875 | 209,559 |
| 3 | 0.015750 | 277,941 |
| 4 | 0.019625 | 346,324 |
| 5 | 0.023500 | 414,706 |
| 6 | 0.027375 | 483,088 |
| 7 | 0.031250 | 551,471 |
| 8 | 0.035125 | 619,853 |
| 9 | 0.039000 | 688,235 |
| 10 | 0.042875 | 756,618 |
| 11 | 0.046750 | 825,000 |
| 12 | 0.050625 | 893,382 |
| 13 | 0.054500 | 961,765 |
| 14 | 0.058375 | 1,030,147 |
| 15 | 0.062250 | 1,098,529 |
| 16 | 0.066125 | 1,166,912 |
| 17 | 0.070000 | 1,235,295 |

If every token is sold, the presale raises about \$11.7 million. At the round 1 price the fully diluted value of ODX is \$12 million, and at the round 17 price it is \$105 million. The price after listing is decided by the market and is not guaranteed.

### 8.4 Spreading the tokens widely

One wallet can spend at most \$2,000 over the entire presale, and at most \$700 per round in rounds 1 to 5. Round 1 needs at least 202 different wallets to sell out, where a plain \$2,000 limit would let 71 wallets do it. The most ODX one wallet can buy is about 184,500, which is about 0.0123% of the supply. This rule limits each wallet, not each person, and a determined buyer can use several wallets.

### 8.5 Use of funds

Every payment goes to one address fixed in the contract at deployment: the project treasury, a Safe multisig that needs 2 of 3 signers. The address cannot be changed afterwards, and the contract does not split the money or hold any part of it back.

| Use | Share |
|---|---|
| Development of the exchange | 25% |
| Security audits and bug bounty | 15% |
| Initial liquidity (planned; not used before the final exchange audit) | 30% |
| Marketing and community | 12% |
| Operations | 10% |
| Legal and compliance | 8% |

This is a public plan, not a rule enforced by code. The team commits not to use the liquidity share before the final exchange audit report is published, but nothing in the contract forces this. We will publish a spending report every quarter. Presale payments cannot be refunded.

### 8.6 Receiving your tokens

Tokens bought in the presale are claimed on the same contract after the presale ends: 40% when the presale ends, 30% one month later, and 30% three months after the end. The schedule starts automatically when the last round ends, and every buyer can see their allocation on the contract.

### 8.7 Referral programme

Your referral code is your wallet address, and it turns on after your first purchase. When someone buys through your link, you receive 7% of their purchase value in USDC. A buyer cannot refer themselves, and the referrer must have bought first. The programme runs outside the presale contract, and its terms may change.

### 8.8 Launch price and initial liquidity

The first exchange pool pairs ODX with USDC and opens at \$0.07 per ODX, the same price as the last presale round. It is funded with the part of the presale proceeds set aside for liquidity (30% in the plan), matched by ODX from the liquidity allocation. If every token is sold, that is about \$3.5 million paired with about 50 million ODX. The pool tokens (LP tokens) are locked for at least 14 months, and the lock proof is published. No ODX is lent to outside market makers.

A pool of about \$3.5 million is small next to a fully diluted value of \$105 million, so large trades will move the price. Early buyers hold ODX bought up to 8.75 times cheaper than \$0.07, and some of them may sell. The rest of the liquidity allocation, about 130 million ODX, is used to deepen pools over time, as locked liquidity and in amounts that governance approves.

## 9. Governance

Control moves from the team to ODX holders in three stages, counted from the exchange mainnet launch.

**Stage 1, months 0 to 6: team multisig.** A Safe wallet with 2 of 3 signers controls protocol parameters behind a timelock of at least 48 hours. By commitment (not enforced by code), it does not move treasury tokens.

**Stage 2, months 6 to 12: shared control.** Holders vote on fees, parameters, listings and use of the security reserve. The multisig only carries out approved votes and responds to security emergencies.

**Stage 3, from month 12: holder control.** Governance controls all parameters, the treasury and the security reserve. The multisig keeps only the right to pause the exchange contracts in an emergency, and every use is reported in public.

Voting power comes from locked ODX, where a longer lock gives more weight, together with a cap on the weight any one address can use. The exact numbers are published before governance starts. A per-address cap cannot stop one person from using many addresses, so we also rely on longer locks and vote delegation. The voting, lock and timelock contracts are built and audited before governance starts.

## 10. Roadmap

**Q1 2026: Plan and foundation.** Project plan, token economy design, contract coding started (done).

**Q2 2026: Team and development.** Team complete, token, presale and vesting contracts developed, partnership requests sent (done).

**Q3 2026: Completion and testing.** Contracts completed, automated tests written, presale website and whitepaper designed (done).

**Q4 2026: Preparation.** Independent technical review done and findings fixed. Team announced by name and role (done). Full test on Sepolia (done). Website deployed (done). Mainnet deployment with Etherscan verification and published addresses (done). Planned: start of the exchange audit.

**Q1 2027: Presale and community.** The presale starts on 1 January 2027 at 14:00 UTC. Presale rounds continue (up to 204 days in total, so the presale ends by 24 July 2027 at the latest), monthly progress and spending reports, public exchange testnet with points campaign and airdrop, public bug bounty, interim exchange audit report.

**Q2 to Q3 2027: Presale ends.** The presale ends when all 17 rounds are sold out, or after 204 days (24 July 2027 at the latest). Unsold tokens are burned, claims open (40% at once, 30% after 30 days, 30% after 90 days), final exchange audit published.

**Q3 2027: Launch and listings.** Mainnet launch with step-by-step deposit limits, first ODX/USDC pool at \$0.07 with locked LP tokens, airdrop claims open. Listing goals on centralized and decentralized venues; no listing is agreed or guaranteed.

**Q4 2027 and after: Growth and governance.** Fee discounts and rewards for ODX lockers, shared control from month 6 after launch and full holder control from month 12, new networks by community vote.

Dates are targets. If a security review is not finished, the schedule moves, not the review.

## 11. Team

The team is listed by name and role. For safety reasons, we do not publish photos, locations or personal contact details of team members.

| Name | Role | Background |
|---|---|---|
| Stani Klurov | Founder and CEO | Experience in several DeFi protocols. |
| Dani J. Christensen | Deputy CEO | Experience managing decentralized ecosystems. |
| Julien Minko | CTO | Blockchain architecture, security and infrastructure. |
| Anthony Zhi Gui | Product Manager | Experience managing blockchain projects. |
| Rio Sarida | Head of Tokenomics | Token economic design and economic-model simulation. |
| Fahad Al Zahrani | Head of Growth and Marketing | Growth management and digital marketing. |
| Antoine Bulkov | DeFi Protocol Engineer | Software engineering and architecture. |
| Ahmed Haidar | Blockchain Developer | Senior blockchain architecture engineer. |

## 12. Risks

Buying any crypto asset carries a high risk of loss. Please read these points before taking part.

**Price risk.** The market price of ODX can fall to zero. The presale price does not set a floor.

**Smart contract risk.** Contracts can contain bugs, even after audits. Funds can be lost.

**Audit status risk.** The token, presale and vesting contracts have not been audited by an independent firm. Buyers pay without any audit report, and a bug in these contracts cannot be fixed after deployment.

**Exchange audit timing risk.** The final exchange audit is published after the presale. A later audit can find problems that delay or change the exchange. The commitment to wait before using the liquidity share rests on the team, not on code.

**Two-layer exchange risk.** The Uniswap v4 core and our own Hook can each have bugs. The anti-LVR and anti-MEV design reduces these losses but does not remove them.

**Short unlock risk.** Team, treasury, advisor and strategic allocations unlock within 8 to 12 months after a 6-month cliff, and ecosystem rewards over 9 months. That is shorter than at many projects, and large unlocks can push the price down. Part of the allocations is not locked by code.

**Project risk.** The exchange may be delayed, may change, or may not launch. There is no refund mechanism for presale payments.

**Treasury control risk.** Presale payments go to one Safe multisig address fixed at deployment, and the team controls the money from the first purchase. If enough signer keys are lost or stolen, funds can be lost or locked, and the address cannot be changed. If a token issuer blocks that address, purchases in that token stop.

**Early-buyer selling risk.** Buyers in early rounds pay up to 8.75 times less than the launch price and may sell.

**Liquidity risk.** There may not be enough buyers when you want to sell.

**Oracle and market risk.** Presale prices use external feeds. A feed can fail or be wrong, and the contract rejects stale or invalid prices, which can pause purchases for a while.

**Network cost.** Ethereum transaction fees can be high and may exceed the value of a small purchase.

**Regulatory risk.** Laws about crypto assets differ by country and change often. In the EU, the MiCA rules may apply to the offer. The referral reward and the airdrop may also be affected.

**Wallet risk.** Lost keys or phishing sites cannot be reversed. Only use links from the official website.

## 13. Legal notice

This document is for information only. It is not an offer to sell, a request to buy, investment advice, legal advice or tax advice. ODX is not a share, a bond or a claim on the profits of any company, and the project makes no promise about its price or returns. The text may change as the project develops, and the latest version on the official website applies.

The presale may not be available to people in some countries. It is each person's responsibility to check the rules that apply to them. The project has not obtained legal advice on how securities and crypto-asset laws apply to ODX and the presale, including MiCA. You should get your own advice before buying. Do not buy if the law of your country forbids it.

Legal entity and jurisdiction: to be published.

Official channels: website https://odysseypresale.com, X https://x.com/odysseydex, email contact@odysseypresale.com. Telegram: link to be published.
