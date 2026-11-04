const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

const E = ethers.parseEther;
const DEAD = "0x000000000000000000000000000000000000dEaD";
const dl = async () => (await time.latest()) + 3600;

async function fixture() {
  const [deployer, alice, bob] = await ethers.getSigners();
  const T = await ethers.getContractFactory("TestToken");
  const tA = await T.deploy("Token A", "TKA", 18);
  const tB = await T.deploy("Token B", "TKB", 18);
  const tC = await T.deploy("Token C", "TKC", 6);
  for (const t of [tA, tB, tC]) await t.setMinter(deployer.address); // in tests the deployer mints freely
  const factory = await (await ethers.getContractFactory("OdysseyFactory")).deploy();
  const router = await (await ethers.getContractFactory("OdysseyRouter")).deploy(await factory.getAddress());
  const routerAddr = await router.getAddress();
  for (const u of [alice, bob]) {
    await tA.mint(u.address, E("1000000"));
    await tB.mint(u.address, E("1000000"));
    await tC.mint(u.address, 1_000_000n * 10n ** 6n);
    for (const t of [tA, tB, tC]) await t.connect(u).approve(routerAddr, ethers.MaxUint256);
  }
  const [a, b, c] = [await tA.getAddress(), await tB.getAddress(), await tC.getAddress()];
  return { deployer, alice, bob, tA, tB, tC, a, b, c, factory, router };
}

const pairOf = async (factory, x, y) => ethers.getContractAt("OdysseyPair", await factory.getPair(x, y));

describe("Odyssey DEX: factory", () => {
  it("creates one pair per token couple and rejects bad input", async () => {
    const { factory, a, b } = await loadFixture(fixture);
    await expect(factory.createPair(a, a)).to.be.revertedWith("IDENTICAL_ADDRESSES");
    await expect(factory.createPair(a, ethers.ZeroAddress)).to.be.revertedWith("ZERO_ADDRESS");
    await expect(factory.createPair(a, "0x00000000000000000000000000000000000000aa")).to.be.revertedWith("NOT_A_CONTRACT");
    await factory.createPair(a, b);
    await expect(factory.createPair(b, a)).to.be.revertedWith("PAIR_EXISTS");
    expect(await factory.allPairsLength()).to.equal(1n);
    expect(await factory.getPair(a, b)).to.equal(await factory.getPair(b, a));
  });

  it("only the factory can initialize a pair, and only once", async () => {
    const { factory, alice, a, b } = await loadFixture(fixture);
    await factory.createPair(a, b);
    const pair = await pairOf(factory, a, b);
    await expect(pair.connect(alice).initialize(a, b)).to.be.revertedWith("FORBIDDEN");
  });
});

describe("Odyssey DEX: liquidity", () => {
  it("creates the pool on the first addLiquidity and locks the minimum liquidity", async () => {
    const { router, factory, alice, a, b } = await loadFixture(fixture);
    await router.connect(alice).addLiquidity(a, b, E("1000"), E("4000"), 0, 0, alice.address, await dl());
    const pair = await pairOf(factory, a, b);
    expect(await pair.balanceOf(DEAD)).to.equal(1000n);
    expect(await pair.balanceOf(alice.address)).to.equal(E("2000") - 1000n); // sqrt(1000 * 4000) = 2000
    expect(await pair.totalSupply()).to.equal(E("2000"));
  });

  it("adds at the pool ratio and respects the minimum amounts", async () => {
    const { router, factory, alice, bob, a, b } = await loadFixture(fixture);
    await router.connect(alice).addLiquidity(a, b, E("1000"), E("4000"), 0, 0, alice.address, await dl());
    // bob offers too much B: only 400 B is used for 100 A
    await router.connect(bob).addLiquidity(a, b, E("100"), E("999"), 0, 0, bob.address, await dl());
    const pair = await pairOf(factory, a, b);
    expect(await pair.balanceOf(bob.address)).to.equal(E("200"));
    // a minimum that cannot be met reverts
    await expect(
      router.connect(bob).addLiquidity(a, b, E("100"), E("999"), 0, E("401"), bob.address, await dl())
    ).to.be.revertedWith("INSUFFICIENT_B_AMOUNT");
  });

  it("removes liquidity pro rata and respects the minimum amounts", async () => {
    const { router, factory, alice, tA, tB, a, b } = await loadFixture(fixture);
    await router.connect(alice).addLiquidity(a, b, E("1000"), E("4000"), 0, 0, alice.address, await dl());
    const pair = await pairOf(factory, a, b);
    await pair.connect(alice).approve(await router.getAddress(), ethers.MaxUint256);
    const lp = await pair.balanceOf(alice.address);
    const beforeA = await tA.balanceOf(alice.address);
    const beforeB = await tB.balanceOf(alice.address);
    await expect(
      router.connect(alice).removeLiquidity(a, b, lp / 2n, E("501"), 0, alice.address, await dl())
    ).to.be.revertedWith("INSUFFICIENT_A_AMOUNT");
    await router.connect(alice).removeLiquidity(a, b, lp / 2n, E("499"), E("1999"), alice.address, await dl());
    expect((await tA.balanceOf(alice.address)) - beforeA).to.be.gt(E("499"));
    expect((await tB.balanceOf(alice.address)) - beforeB).to.be.gt(E("1999"));
  });
});

describe("Odyssey DEX: swaps", () => {
  async function pooled() {
    const f = await fixture();
    await f.router.connect(f.alice).addLiquidity(f.a, f.b, E("1000"), E("4000"), 0, 0, f.alice.address, await dl());
    f.pair = await pairOf(f.factory, f.a, f.b);
    return f;
  }

  it("swaps exact-in at the 0.3% fee price and the invariant never decreases", async () => {
    const { router, tB, bob, a, b, pair } = await loadFixture(pooled);
    const [r0b, r1b] = await pair.getReserves();
    const expected = (E("10") * 997n * E("4000")) / (E("1000") * 1000n + E("10") * 997n);
    const quoted = await router.getAmountsOut(E("10"), [a, b]);
    expect(quoted[1]).to.equal(expected);
    const before = await tB.balanceOf(bob.address);
    await router.connect(bob).swapExactTokensForTokens(E("10"), quoted[1], [a, b], bob.address, await dl());
    expect((await tB.balanceOf(bob.address)) - before).to.equal(expected);
    const [r0a, r1a] = await pair.getReserves();
    expect(r0a * r1a).to.be.gte(r0b * r1b);
  });

  it("protects the trader: minimum output and deadline", async () => {
    const { router, bob, a, b } = await loadFixture(pooled);
    const quoted = await router.getAmountsOut(E("10"), [a, b]);
    await expect(
      router.connect(bob).swapExactTokensForTokens(E("10"), quoted[1] + 1n, [a, b], bob.address, await dl())
    ).to.be.revertedWith("INSUFFICIENT_OUTPUT_AMOUNT");
    await expect(
      router.connect(bob).swapExactTokensForTokens(E("10"), 0, [a, b], bob.address, (await time.latest()) - 1)
    ).to.be.revertedWith("EXPIRED");
  });

  it("rejects bad paths", async () => {
    const { router, bob, a, b, c } = await loadFixture(pooled);
    await expect(router.connect(bob).swapExactTokensForTokens(E("1"), 0, [a], bob.address, await dl())).to.be.revertedWith("INVALID_PATH");
    await expect(router.connect(bob).swapExactTokensForTokens(E("1"), 0, [a, a], bob.address, await dl())).to.be.revertedWith("IDENTICAL_ADDRESSES");
    await expect(router.connect(bob).swapExactTokensForTokens(E("1"), 0, [a, b, c, a, b], bob.address, await dl())).to.be.revertedWith("INVALID_PATH");
    await expect(router.connect(bob).swapExactTokensForTokens(E("1"), 0, [b, c], bob.address, await dl())).to.be.revertedWith("INSUFFICIENT_LIQUIDITY");
  });

  it("cannot take more than the formula allows by calling the pair directly", async () => {
    const { router, tA, bob, a, b, pair } = await loadFixture(pooled);
    const token0 = await pair.token0();
    const aIsToken0 = token0.toLowerCase() === a.toLowerCase();
    const fair = (await router.getAmountsOut(E("10"), [a, b]))[1];
    await tA.connect(bob).transfer(await pair.getAddress(), E("10"));
    const tooMuch = fair + fair / 100n;
    await expect(
      aIsToken0 ? pair.connect(bob).swap(0, tooMuch, bob.address) : pair.connect(bob).swap(tooMuch, 0, bob.address)
    ).to.be.revertedWith("K");
    // the fair amount works
    await (aIsToken0 ? pair.connect(bob).swap(0, fair, bob.address) : pair.connect(bob).swap(fair, 0, bob.address));
  });

  it("rejects a swap with no input, no output, or the pool as its own recipient", async () => {
    const { bob, pair } = await loadFixture(pooled);
    await expect(pair.connect(bob).swap(0, 0, bob.address)).to.be.revertedWith("INSUFFICIENT_OUTPUT_AMOUNT");
    await expect(pair.connect(bob).swap(0, 1, bob.address)).to.be.revertedWith("INSUFFICIENT_INPUT_AMOUNT");
    await expect(pair.connect(bob).swap(0, 1, await pair.token0())).to.be.revertedWith("INVALID_TO");
    await expect(pair.connect(bob).swap(E("1000000"), 0, bob.address)).to.be.revertedWith("INSUFFICIENT_LIQUIDITY");
  });

  it("routes through two pools (A -> B -> C)", async () => {
    const { router, tC, alice, bob, a, b, c } = await loadFixture(pooled);
    await router.connect(alice).addLiquidity(b, c, E("2000"), 2000n * 10n ** 6n, 0, 0, alice.address, await dl());
    const quoted = await router.getAmountsOut(E("5"), [a, b, c]);
    const before = await tC.balanceOf(bob.address);
    await router.connect(bob).swapExactTokensForTokens(E("5"), quoted[2], [a, b, c], bob.address, await dl());
    expect((await tC.balanceOf(bob.address)) - before).to.equal(quoted[2]);
  });

  it("donated tokens do not break the pool: sync and skim", async () => {
    const { tA, tB, bob, alice, pair } = await loadFixture(pooled);
    await tA.connect(bob).transfer(await pair.getAddress(), E("5"));
    await pair.connect(alice).sync();
    const [r0, r1] = await pair.getReserves();
    const bal0 = (await pair.token0()) === (await tA.getAddress()) ? await tA.balanceOf(await pair.getAddress()) : await tB.balanceOf(await pair.getAddress());
    expect(r0).to.equal(bal0);
    // skim on an in-sync pool sends nothing
    await pair.connect(alice).skim(alice.address);
    expect(r1).to.be.gt(0n);
  });
});

describe("Odyssey DEX: random operations keep the invariants", () => {
  it("keeps balances equal to reserves and k non-decreasing on swaps (150 random steps)", async function () {
    this.timeout(180000);
    const { router, factory, alice, bob, tA, tB, a, b } = await loadFixture(fixture);
    await router.connect(alice).addLiquidity(a, b, E("10000"), E("10000"), 0, 0, alice.address, await dl());
    const pair = await pairOf(factory, a, b);
    const pairAddr = await pair.getAddress();
    await pair.connect(alice).approve(await router.getAddress(), ethers.MaxUint256);

    let seed = 987654321n;
    const rnd = (max) => {
      seed = (seed * 6364136223846793005n + 1442695040888963407n) % 2n ** 64n;
      return (seed >> 16n) % max;
    };
    for (let i = 0; i < 150; i++) {
      const op = Number(rnd(10n));
      const [r0, r1] = await pair.getReserves();
      if (op < 6) {
        // swap a random amount in a random direction
        const amount = E("0.001") + rnd(E("500"));
        const path = op % 2 === 0 ? [a, b] : [b, a];
        await router.connect(bob).swapExactTokensForTokens(amount, 0, path, bob.address, await dl());
        const [n0, n1] = await pair.getReserves();
        expect(n0 * n1).to.be.gte(r0 * r1);
      } else if (op < 8) {
        const amount = E("1") + rnd(E("500"));
        await router.connect(alice).addLiquidity(a, b, amount, amount * 2n, 0, 0, alice.address, await dl());
      } else {
        const lp = await pair.balanceOf(alice.address);
        const part = lp / (4n + rnd(6n)); // 10% to 25% of alice's pool tokens
        if (part > 0n) await router.connect(alice).removeLiquidity(a, b, part, 0, 0, alice.address, await dl());
      }
      const [s0, s1] = await pair.getReserves();
      const t0 = (await pair.token0()) === a ? tA : tB;
      const t1 = (await pair.token1()) === a ? tA : tB;
      expect(await t0.balanceOf(pairAddr)).to.equal(s0);
      expect(await t1.balanceOf(pairAddr)).to.equal(s1);
    }
    expect(await pair.balanceOf(DEAD)).to.equal(1000n);
  });
});

describe("Odyssey DEX: faucet and test tokens", () => {
  async function faucetFixture() {
    const [deployer, alice] = await ethers.getSigners();
    const T = await ethers.getContractFactory("TestToken");
    const t1 = await T.deploy("Test One", "T1", 18);
    const t2 = await T.deploy("Test Two", "T2", 6);
    const faucet = await (await ethers.getContractFactory("OdysseyFaucet")).deploy(
      [await t1.getAddress(), await t2.getAddress()],
      [E("100"), 50n * 10n ** 6n]
    );
    await t1.setMinter(await faucet.getAddress());
    await t2.setMinter(await faucet.getAddress());
    return { deployer, alice, t1, t2, faucet };
  }

  it("gives the configured amount and enforces the 24 hour cooldown", async () => {
    const { alice, t1, faucet } = await loadFixture(faucetFixture);
    await expect(faucet.connect(alice).claim(0)).to.emit(faucet, "Claimed").withArgs(alice.address, await t1.getAddress(), E("100"));
    expect(await t1.balanceOf(alice.address)).to.equal(E("100"));
    await expect(faucet.connect(alice).claim(0)).to.be.revertedWith("COOLDOWN");
    await time.increase(24 * 3600 + 1);
    await faucet.connect(alice).claim(0);
    expect(await t1.balanceOf(alice.address)).to.equal(E("200"));
  });

  it("claimAll skips tokens on cooldown and reverts when nothing is left", async () => {
    const { alice, t1, t2, faucet } = await loadFixture(faucetFixture);
    await faucet.connect(alice).claim(0);
    await faucet.connect(alice).claimAll(); // only the second token is paid
    expect(await t1.balanceOf(alice.address)).to.equal(E("100"));
    expect(await t2.balanceOf(alice.address)).to.equal(50n * 10n ** 6n);
    await expect(faucet.connect(alice).claimAll()).to.be.revertedWith("COOLDOWN");
    await expect(faucet.connect(alice).claim(7)).to.be.revertedWith("BAD_INDEX");
  });

  it("only the faucet can mint and the minter can be set only once, by the deployer", async () => {
    const { alice, t1 } = await loadFixture(faucetFixture);
    await expect(t1.connect(alice).mint(alice.address, 1n)).to.be.revertedWith("ONLY_MINTER");
    await expect(t1.setMinter(alice.address)).to.be.revertedWith("FORBIDDEN");
    const T = await ethers.getContractFactory("TestToken");
    const fresh = await T.deploy("Fresh", "FR", 18);
    await expect(fresh.connect(alice).setMinter(alice.address)).to.be.revertedWith("FORBIDDEN");
  });
});
