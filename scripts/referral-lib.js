// Referral helpers shared by the website tests and the owner-only report.
// A referral tag is 20 bytes (the referrer address) + 4 bytes marker ("ODXR"), appended to the end of the
// transaction data. The presale contract ignores extra bytes after its normal arguments.
const MARK = "4f445852"; // "ODXR"
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const PCT = 7n; // whitepaper section 8.7: 7% of the purchase value, paid in USDC

function appendRef(data, ref) {
  if (!ADDR.test(ref)) throw new Error("bad referrer address");
  return data + ref.slice(2).toLowerCase() + MARK;
}

function parseRef(data) {
  if (typeof data !== "string" || !data.startsWith("0x")) return null;
  const h = data.toLowerCase();
  if (h.length < 2 + 8 + 40 + 8) return null;
  if (!h.endsWith(MARK)) return null;
  const ref = "0x" + h.slice(h.length - 8 - 40, h.length - 8);
  return ADDR.test(ref) ? ref : null;
}

// events must be sorted oldest first. Each: { buyer, usd (BigInt, 18 decimals), ref (address or null), tx }
// Rules (whitepaper 8.7): a buyer cannot refer themselves, and the referrer must have bought before.
function computeReferrals(events) {
  const bought = new Set();
  const referrers = new Map();
  const detail = [];
  const skipped = { noRef: 0, selfReferral: 0, referrerNotBuyerYet: 0 };
  for (const e of events) {
    const buyer = e.buyer.toLowerCase();
    const ref = e.ref ? e.ref.toLowerCase() : null;
    if (!ref) skipped.noRef++;
    else if (ref === buyer) skipped.selfReferral++;
    else if (!bought.has(ref)) skipped.referrerNotBuyerYet++;
    else {
      let r = referrers.get(ref);
      if (!r) { r = { buyers: new Set(), purchases: 0, usd: 0n }; referrers.set(ref, r); }
      r.buyers.add(buyer);
      r.purchases++;
      r.usd += e.usd;
      detail.push({ referrer: ref, buyer, usd: e.usd, tx: e.tx || "" });
    }
    bought.add(buyer);
  }
  return { referrers, detail, skipped };
}

// 7% of a USD amount (18 decimals), returned in USDC units (6 decimals), rounded down
function payoutUsdc6(usd18) {
  return (usd18 * PCT) / 100n / 10n ** 12n;
}

module.exports = { MARK, ADDR, appendRef, parseRef, computeReferrals, payoutUsdc6 };
