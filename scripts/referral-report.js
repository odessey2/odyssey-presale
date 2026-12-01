// OWNER ONLY. Reads the public blockchain and prints, for every referrer, how many people bought through
// their link and how much they spent. Nothing is shown on the website. Output files go to _share (not in git).
//
// Usage (PowerShell, in the project folder):
//   node scripts/referral-report.js
// Testnet check:  $env:REPORT_NETWORK="sepolia"; node scripts/referral-report.js
// Logs are read through the Etherscan API when ETHERSCAN_API_KEY is in .env (no block-range limit),
// otherwise through the RPC in small steps (free RPC plans often allow only 10 blocks per request).
require("dotenv").config();
const fs = require("fs");
const { ethers } = require("ethers");
const { parseRef, computeReferrals, payoutUsdc6 } = require("./referral-lib");

const EVENT = "event Purchased(address indexed buyer, address indexed asset, uint256 paid, uint256 usdValue, uint256 tokens, uint256 round)";
const MAINNET_USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findDeployBlock(provider, addr, latest) {
  let lo = 0, hi = latest;
  if ((await provider.getCode(addr, hi)) === "0x") throw new Error("No contract at PRESALE_ADDRESS on this network");
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if ((await provider.getCode(addr, mid)) === "0x") lo = mid + 1; else hi = mid;
  }
  return lo;
}

async function logsViaEtherscan(iface, chainId, addr, fromBlock) {
  const key = process.env.ETHERSCAN_API_KEY;
  const topic0 = iface.getEvent("Purchased").topicHash;
  const raw = [];
  for (let page = 1; ; page++) {
    const url = `https://api.etherscan.io/v2/api?chainid=${chainId}&module=logs&action=getLogs&address=${addr}&topic0=${topic0}&fromBlock=${fromBlock}&toBlock=latest&page=${page}&offset=1000&apikey=${key}`;
    const j = await (await fetch(url)).json();
    if (j.status !== "1") {
      if (/no records/i.test(j.message || "")) break;
      throw new Error("Etherscan said: " + (j.message || "") + " " + (typeof j.result === "string" ? j.result : ""));
    }
    raw.push(...j.result);
    if (j.result.length < 1000) break;
    await sleep(300);
  }
  const num = (x) => (x && x !== "0x" ? Number(x) : 0);
  return raw.map((l) => {
    const p = iface.parseLog({ topics: l.topics, data: l.data });
    return { blockNumber: num(l.blockNumber), index: num(l.logIndex), buyer: p.args.buyer, usd: p.args.usdValue, tx: l.transactionHash };
  });
}

async function logsViaRpc(c, fromBlock, latest) {
  const out = [];
  let from = fromBlock, step = 20000;
  while (from <= latest) {
    const to = Math.min(from + step - 1, latest);
    try {
      const part = await c.queryFilter(c.filters.Purchased(), from, to);
      part.forEach((l) => out.push({ blockNumber: l.blockNumber, index: l.index, buyer: l.args.buyer, usd: l.args.usdValue, tx: l.transactionHash }));
      from = to + 1;
    } catch (e) {
      const m = /up to an? (\d+) block range/i.exec(e.message || String(e));
      const next = m ? Number(m[1]) : Math.floor(step / 4);
      if (next < 1 || next >= step) throw e;
      step = next;
      if (step < 50 && latest - from > 3000) {
        throw new Error("This RPC allows only " + step + " blocks per request, which is too slow for this range. Put ETHERSCAN_API_KEY in .env, or set REPORT_FROM_BLOCK closer to the first referral purchase.");
      }
    }
  }
  return out;
}

async function main() {
  const net = (process.env.REPORT_NETWORK || "mainnet").toLowerCase();
  const rpc = net === "sepolia" ? process.env.SEPOLIA_RPC_URL : process.env.MAINNET_RPC_URL;
  const chainId = net === "sepolia" ? 11155111 : 1;
  const presaleAddr = process.env.PRESALE_ADDRESS;
  if (!rpc) throw new Error("Missing RPC URL in .env for " + net);
  if (!presaleAddr || !ethers.isAddress(presaleAddr.toLowerCase())) throw new Error("Set PRESALE_ADDRESS in .env");
  const usdc = net === "sepolia" ? process.env.USDC_ADDRESS : MAINNET_USDC;
  const addr = ethers.getAddress(presaleAddr.toLowerCase());

  const provider = new ethers.JsonRpcProvider(rpc);
  const iface = new ethers.Interface([EVENT]);
  const c = new ethers.Contract(addr, [EVENT], provider);
  const latest = await provider.getBlockNumber();

  let fromBlock = Number(process.env.REPORT_FROM_BLOCK || 0);
  if (!fromBlock) {
    try { fromBlock = await findDeployBlock(provider, addr, latest); }
    catch (e) { throw new Error("Could not find the deployment block automatically. Set REPORT_FROM_BLOCK in .env to the block of the presale deployment (see the contract page on Etherscan). " + e.message); }
  }
  console.log(`Network ${net} | presale ${addr} | from block ${fromBlock} to ${latest}`);

  let logs;
  if (process.env.ETHERSCAN_API_KEY) {
    try { logs = await logsViaEtherscan(iface, chainId, addr, fromBlock); console.log("Logs read through the Etherscan API:", logs.length); }
    catch (e) { console.log("Etherscan path failed (" + e.message + "). Trying the RPC..."); }
  }
  if (!logs) logs = await logsViaRpc(c, fromBlock, latest);
  logs.sort((a, b) => a.blockNumber - b.blockNumber || a.index - b.index);

  const events = [];
  const cache = {};
  for (const l of logs) {
    if (!(l.tx in cache)) {
      const tx = await provider.getTransaction(l.tx);
      cache[l.tx] = tx ? parseRef(tx.data) : null;
    }
    events.push({ buyer: l.buyer, usd: l.usd, ref: cache[l.tx], tx: l.tx });
  }

  const { referrers, detail, skipped } = computeReferrals(events);
  const totalUsd = events.reduce((s, e) => s + e.usd, 0n);
  const referredUsd = detail.reduce((s, d) => s + d.usd, 0n);
  const f2 = (x) => Number(ethers.formatUnits(x, 18)).toFixed(2);

  const rows = [...referrers.entries()]
    .sort((a, b) => (b[1].usd > a[1].usd ? 1 : -1))
    .map(([a, r]) => ({ referrer: a, buyers: r.buyers.size, purchases: r.purchases, volume_usd: f2(r.usd), payout_usdc: ethers.formatUnits(payoutUsdc6(r.usd), 6) }));

  console.log("\nALL PURCHASES:", events.length, "| total volume USD:", f2(totalUsd));
  console.log("BOUGHT THROUGH A VALID REFERRAL:", detail.length, "purchases | volume USD:", f2(referredUsd));
  console.log("Skipped:", JSON.stringify(skipped));
  if (rows.length) console.table(rows); else console.log("\nNo valid referrals yet.");

  fs.mkdirSync("_share", { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  const csv = (arr) => arr.map((r) => r.join(",")).join("\n") + "\n";
  fs.writeFileSync(`_share/referrals-summary-${day}.csv`, csv([["referrer", "buyers", "purchases", "volume_usd", "payout_usdc"], ...rows.map((r) => Object.values(r))]));
  fs.writeFileSync(`_share/referrals-detail-${day}.csv`, csv([["referrer", "buyer", "usd", "tx"], ...detail.map((d) => [d.referrer, d.buyer, f2(d.usd), d.tx])]));
  if (usdc) {
    fs.writeFileSync(`_share/referrals-payout-${day}.csv`, csv([["token_type", "token_address", "receiver", "amount", "id"], ...rows.map((r) => ["erc20", usdc, r.referrer, r.payout_usdc, ""])]));
  }
  console.log(`\nFiles written to _share: referrals-summary-${day}.csv, referrals-detail-${day}.csv` + (usdc ? `, referrals-payout-${day}.csv` : ""));
  console.log("Review the detail file before paying anyone (look for one person using several wallets).");
}

main().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
