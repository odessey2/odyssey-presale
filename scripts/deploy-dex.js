// Usage: npx hardhat run scripts/deploy-dex.js --network sepolia
// Deploys the Odyssey DEX TESTNET: test tokens, faucet, factory, router, and two starter pools.
require("dotenv").config();
const fs = require("fs");
const { ethers, network } = require("hardhat");

const E = (n) => ethers.parseEther(String(n));
const U = (n, d) => ethers.parseUnits(String(n), d);

async function deployWait(factory, ...args) {
  const c = await factory.deploy(...args);
  await c.waitForDeployment();
  return c;
}

async function main() {
  if (network.name === "mainnet") throw new Error("This is the TESTNET deployment. Do not run it on mainnet.");
  const [deployer] = await ethers.getSigners();
  const bal = await ethers.provider.getBalance(deployer.address);
  console.log("Network:", network.name, "| Deployer:", deployer.address, "| ETH:", ethers.formatEther(bal));
  if (network.name !== "hardhat" && bal < ethers.parseEther("0.05")) {
    throw new Error("Deployer has less than 0.05 ETH. Get more test ETH first, the deployment sends about 30 transactions.");
  }

  // token, symbol, decimals, amount given by the faucet per claim
  const TOKENS = [
    ["Test USDC", "tUSDC", 6, U(20000, 6)],
    ["Test USDT", "tUSDT", 6, U(20000, 6)],
    ["Test DAI", "tDAI", 18, E(20000)],
    ["Test WETH", "tWETH", 18, E(10)],
    ["Test WBTC", "tWBTC", 8, U(0.5, 8)],
    ["Test ODX", "tODX", 18, E(100000)],
  ];

  const Token = await ethers.getContractFactory("TestToken");
  const tokens = {};
  for (const [name, symbol, decimals] of TOKENS) {
    tokens[symbol] = await deployWait(Token, name, symbol, decimals);
    console.log(symbol, await tokens[symbol].getAddress());
  }

  const faucet = await deployWait(
    await ethers.getContractFactory("OdysseyFaucet"),
    await Promise.all(Object.values(tokens).map((t) => t.getAddress())),
    TOKENS.map((t) => t[3])
  );
  for (const t of Object.values(tokens)) await (await t.setMinter(await faucet.getAddress())).wait();
  console.log("Faucet", await faucet.getAddress());

  const factory = await deployWait(await ethers.getContractFactory("OdysseyFactory"));
  const router = await deployWait(await ethers.getContractFactory("OdysseyRouter"), await factory.getAddress());
  console.log("Factory", await factory.getAddress());
  console.log("Router ", await router.getAddress());

  // starter pools so that testers see prices from day one (the deployer claims from the faucet like anyone)
  await (await faucet.claimAll()).wait();
  const routerAddr = await router.getAddress();
  for (const t of Object.values(tokens)) await (await t.approve(routerAddr, ethers.MaxUint256)).wait();
  const deadline = (await ethers.provider.getBlock("latest")).timestamp + 3600;
  // 1 tWETH = 2,350 tUSDC;  1 tODX = 0.07 tUSDC (the presale launch price)
  await (await router.addLiquidity(await tokens.tWETH.getAddress(), await tokens.tUSDC.getAddress(), E(5), U(11750, 6), 0, 0, deployer.address, deadline)).wait();
  await (await router.addLiquidity(await tokens.tODX.getAddress(), await tokens.tUSDC.getAddress(), E(100000), U(7000, 6), 0, 0, deployer.address, deadline)).wait();
  console.log("Starter pools created: tWETH/tUSDC and tODX/tUSDC");

  const out = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    deployer: deployer.address,
    factory: await factory.getAddress(),
    router: routerAddr,
    faucet: await faucet.getAddress(),
    tokens: Object.fromEntries(await Promise.all(TOKENS.map(async ([name, symbol, decimals]) => [symbol, { name, decimals, address: await tokens[symbol].getAddress() }]))),
    deployedAtBlock: (await ethers.provider.getBlockNumber()),
  };
  fs.mkdirSync("deployments", { recursive: true });
  const file = `deployments/dex-${network.name}.json`;
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log("\nAddresses saved to", file, "(public, safe to share; the website will read it)");
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
