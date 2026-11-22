const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

// Whitepaper v1.4, section 7. If you change deploy.js, change the whitepaper (and this table) too.
const MONTH = 30 * 24 * 3600;
const E = (n) => ethers.parseEther(String(n));
const TABLE = {
  "Team":              { amount: 210_000_000, cliff: 6, months: 12 },
  "DAO treasury":      { amount: 225_000_000, cliff: 6, months: 12 },
  "Strategic reserve": { amount: 75_000_000,  cliff: 6, months: 8 },
  "Advisors":          { amount: 45_000_000,  cliff: 6, months: 10 },
};

describe("deploy.js matches the whitepaper allocation", function () {
  this.timeout(120000);
  let d;

  before(async () => {
    const signers = await ethers.getSigners();
    const names = ["TREASURY_MULTISIG", "LIQUIDITY_WALLET", "ECOSYSTEM_WALLET", "SECURITY_RESERVE_WALLET",
                   "TEAM_WALLET", "DAO_TREASURY_WALLET", "STRATEGIC_WALLET", "ADVISORS_WALLET"];
    names.forEach((n, i) => { process.env[n] = signers[i + 1].address; });
    process.env.PRESALE_START_UNIX = String((await time.latest()) + 7200);
    process.env.DEPLOY_NO_AUTORUN = "1";
    delete process.env.FORK_DRY_RUN;
    delete require.cache[require.resolve("../scripts/deploy.js")];
    d = await require("../scripts/deploy.js").main();
  });

  it("every vesting has the whitepaper cliff, duration and amount", async () => {
    const V = await ethers.getContractFactory("OdysseyVesting");
    for (const [label, want] of Object.entries(TABLE)) {
      const addr = d.vestings[label];
      expect(addr, label).to.be.a("string");
      const v = V.attach(addr);
      expect(await v.cliff(), label + " cliff").to.equal(BigInt(want.cliff * MONTH));
      expect(await v.duration(), label + " duration").to.equal(BigInt(want.months * MONTH));
      expect(await d.token.balanceOf(addr), label + " amount").to.equal(E(want.amount));
    }
  });

  it("every vesting is tied to this presale and token", async () => {
    const V = await ethers.getContractFactory("OdysseyVesting");
    for (const label of Object.keys(TABLE)) {
      const v = V.attach(d.vestings[label]);
      expect(await v.presale()).to.equal(d.presaleAddr);
      expect(await v.token()).to.equal(d.tokenAddr);
    }
  });

  it("the non-vested allocations and the total add up to 1.5 billion", async () => {
    const w = d.wallets;
    expect(await d.token.balanceOf(d.presaleAddr)).to.equal(E(300_000_000));
    expect(await d.token.balanceOf(w.ecosystem)).to.equal(E(375_000_000));
    expect(await d.token.balanceOf(w.liquidityWallet)).to.equal(E(180_000_000));
    expect(await d.token.balanceOf(w.security)).to.equal(E(90_000_000));
    const [deployer] = await ethers.getSigners();
    expect(await d.token.balanceOf(deployer.address)).to.equal(0n);
    expect(await d.token.totalSupply()).to.equal(E(1_500_000_000));
  });
});
