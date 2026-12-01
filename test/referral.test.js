const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { appendRef, parseRef, computeReferrals, payoutUsdc6 } = require("../scripts/referral-lib");

const E = (n) => ethers.parseEther(String(n));
const U = (n) => BigInt(n) * 10n ** 6n;

async function deploy() {
  const [deployer, treasury, alice, bob, carol] = await ethers.getSigners();
  const token = await (await ethers.getContractFactory("OdysseyToken")).deploy(deployer.address);
  const Stable = await ethers.getContractFactory("MockStable");
  const Feed = await ethers.getContractFactory("MockFeed");
  const usdc = await Stable.deploy("USDC", "USDC");
  const usdt = await Stable.deploy("USDT", "USDT");
  const ethFeed = await Feed.deploy(3000n * 10n ** 8n);
  const usdcFeed = await Feed.deploy(10n ** 8n);
  const usdtFeed = await Feed.deploy(10n ** 8n);
  const start = (await time.latest()) + 1000;
  const presale = await (await ethers.getContractFactory("OdysseyPresale")).deploy({
    token: await token.getAddress(),
    treasury: treasury.address,
    startTime: start,
    usdc: await usdc.getAddress(),
    usdt: await usdt.getAddress(),
    ethUsdFeed: await ethFeed.getAddress(),
    usdcUsdFeed: await usdcFeed.getAddress(),
    usdtUsdFeed: await usdtFeed.getAddress(),
  });
  const presaleAddr = await presale.getAddress();
  await token.transfer(presaleAddr, E(300_000_000));
  await usdc.mint(bob.address, U(1000));
  await usdc.connect(bob).approve(presaleAddr, ethers.MaxUint256);
  return { presale, presaleAddr, usdc, alice, bob, carol, start };
}

describe("Referral tag", () => {
  const a = (n) => "0x" + n.toString(16).padStart(40, "0");

  it("tag helpers: round trip, plain data and bad input", () => {
    const data = "0x12345678" + "00".repeat(32);
    const ref = a(0xabcdef);
    expect(parseRef(appendRef(data, ref))).to.equal(ref);
    expect(parseRef(data)).to.equal(null);
    expect(parseRef("0x")).to.equal(null);
    expect(() => appendRef(data, "0x1234")).to.throw();
  });

  it("the presale accepts a purchase with ETH when a tag is added, and the tag can be read back", async () => {
    const { presale, presaleAddr, alice, carol, start } = await loadFixture(deploy);
    await time.increaseTo(start);
    const data = presale.interface.encodeFunctionData("buyWithETH", [0n]);
    const resp = await alice.sendTransaction({ to: presaleAddr, data: appendRef(data, carol.address), value: E("0.034") });
    await resp.wait();
    expect(await presale.purchased(alice.address)).to.equal(E(12750)); // $102 at $0.008
    const tx = await ethers.provider.getTransaction(resp.hash);
    expect(parseRef(tx.data)).to.equal(carol.address.toLowerCase());
  });

  it("the presale accepts a purchase with USDC when a tag is added", async () => {
    const { presale, presaleAddr, usdc, bob, carol, start } = await loadFixture(deploy);
    await time.increaseTo(start);
    const data = presale.interface.encodeFunctionData("buyWithToken", [await usdc.getAddress(), U(100), 0n]);
    const resp = await bob.sendTransaction({ to: presaleAddr, data: appendRef(data, carol.address) });
    await resp.wait();
    expect(await presale.purchased(bob.address)).to.equal(E(12500)); // $100 at $0.008
    const tx = await ethers.provider.getTransaction(resp.hash);
    expect(parseRef(tx.data)).to.equal(carol.address.toLowerCase());
  });

  it("report rules: no self referral, the referrer must have bought first, 7% payout", () => {
    const A = a(1), B = a(2), C = a(3), D = a(4), Z = a(99);
    const usd = (n) => BigInt(n) * 10n ** 18n;
    const { referrers, skipped } = computeReferrals([
      { buyer: A, usd: usd(100), ref: null },
      { buyer: B, usd: usd(200), ref: A },
      { buyer: C, usd: usd(50), ref: A },
      { buyer: A, usd: usd(10), ref: A },
      { buyer: D, usd: usd(100), ref: Z },
    ]);
    const r = referrers.get(A);
    expect(referrers.size).to.equal(1);
    expect(r.buyers.size).to.equal(2);
    expect(r.purchases).to.equal(2);
    expect(r.usd).to.equal(usd(250));
    expect(skipped).to.deep.equal({ noRef: 1, selfReferral: 1, referrerNotBuyerYet: 1 });
    expect(payoutUsdc6(r.usd)).to.equal(17_500_000n); // 7% of $250 = $17.50 in USDC units
  });
});
