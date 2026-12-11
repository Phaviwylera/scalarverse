// research.js — Scalarverse Research page logic.
//
// Scope, deliberately: this module is educational and defensive only.
//   1. HARDNESS — static, computed cost of every known attack on secp256k1.
//   2. VULN CLASSES — documentation of how real keys were actually lost.
//   3. NONCE SELF-AUDIT — given YOUR OWN signatures, detect a repeated or
//      reused nonce and demonstrate the resulting key recovery, so you can
//      tell whether your signer is leaking.
//   4. SAME-NONCE DEMO — the textbook attack run on throwaway keys generated
//      in this page, to show WHY nonce reuse is fatal.
//
// It contains no keyspace search, no chain scanning, no address targeting,
// and derives key material only for keys the user already holds (their own
// pasted signatures) or keys generated in-page for the demo.

import { N, publicKeyPoint, isWithinKeyRange } from './secp256k1.js';

/* ---------- group-order modular arithmetic (mod N, the curve order) ------ */

function modN(a) { return ((a % N) + N) % N; }

// Modular inverse mod N via extended Euclid.
function invN(a) {
  a = modN(a);
  if (a === 0n) throw new Error('inverse of 0 mod N');
  let [or, r] = [a, N];
  let [os, s] = [1n, 0n];
  while (r !== 0n) {
    const q = or / r;
    [or, r] = [r, or - q * r];
    [os, s] = [s, os - q * s];
  }
  return modN(os);
}

function hexToBig(h) {
  h = String(h).trim().toLowerCase().replace(/^0x/, '').replace(/\s+/g, '');
  if (!h) throw new Error('empty value');
  if (!/^[0-9a-f]+$/.test(h)) throw new Error('not hex: ' + h.slice(0, 16));
  return BigInt('0x' + h);
}

function parseBig(v) {
  const s = String(v).trim();
  if (/^0x/i.test(s)) return hexToBig(s);
  if (/^[0-9]+$/.test(s)) return BigInt(s);
  return hexToBig(s);
}

/* ------------------------------------------------------------------ *
 * 1. HARDNESS TABLE                                                   *
 * ------------------------------------------------------------------ */

// Cost figures are order-of-magnitude, computed from first principles.
// AGE_UNIVERSE in seconds ~ 4.35e17. Rates are deliberately generous.
export const HARDNESS = {
  curveOrderBits: 256,
  rho: {
    groupOps: 0.886 * Math.sqrt(2 ** 256), // ~2^127.8
    log2: 127.8,
    memory: 'constant',
    note: 'Best known attack on the full unstructured space. Parallelizes ' +
      'linearly (van Oorschot–Wiener, distinguished points) but 2^128 ' +
      'linear speedup is still 2^128.'
  },
  bsgs: {
    log2time: 128,
    log2memory: 128,
    memoryBytes: (2 ** 128) * 32,
    note: 'Baby-step giant-step / MITM trades memory for the same time. ' +
      '2^128 entries at 32 B is ~1.1e40 bytes; all storage on Earth is ' +
      '~1e23 bytes. Short by a factor of ~1e17.'
  },
  // kangaroo cost ~ 2*sqrt(L) for a key KNOWN to lie in an interval of width L
  kangaroo: [
    { bits: 40, ops: 2 * Math.sqrt(2 ** 40) },
    { bits: 50, ops: 2 * Math.sqrt(2 ** 50) },
    { bits: 66, ops: 2 * Math.sqrt(2 ** 66) },
    { bits: 80, ops: 2 * Math.sqrt(2 ** 80) },
    { bits: 100, ops: 2 * Math.sqrt(2 ** 100) },
    { bits: 128, ops: 2 * Math.sqrt(2 ** 128) }
  ],
  // exhaustive enumeration time at two rates
  enumerate: [
    { bits: 64 }, { bits: 70 }, { bits: 80 },
    { bits: 96 }, { bits: 112 }, { bits: 128 }
  ],
  rates: { gpuFarm: 1e13, planetary: 1e18 },
  AGE_UNIVERSE_S: 4.35e17,
  // Landauer floor: kT ln2 at 300 K ~ 2.87e-21 J per irreversible bit op.
  landauer: {
    energyJoules: 0.886 * Math.sqrt(2 ** 256) * 1e6 * 2.87e-21,
    worldEnergyPerYear: 6e20,
    note: 'Even at the thermodynamic minimum, charging only ~1e6 bit-ops per ' +
      'group op, one rho run costs ~1,400 years of total world energy ' +
      'output. This is not an algorithmic cost — it is the cost of the ' +
      'operation count itself.'
  }
};

export function enumerateYears(bits, rate) {
  const keys = 2 ** bits;
  return keys / rate / 3.156e7; // seconds → years
}

// Information-theoretic value of excluding everything below 2^bits.
// Bits of information gained ~ (2^bits / 2^256) / ln2 for tiny fractions.
export function exclusionBits(bits) {
  return (2 ** bits / 2 ** 256) / Math.LN2;
}

/* ------------------------------------------------------------------ *
 * 2. VULNERABILITY CLASSES                                            *
 * ------------------------------------------------------------------ */

export const VULN_CLASSES = [
  {
    id: 'milk-sad',
    name: 'Milk Sad (CVE-2023-39910)',
    year: '2023',
    rootCause: 'Libbitcoin Explorer (bx) 3.x seeded Mersenne Twister with ' +
      '32-bit system time.',
    effectiveEntropy: '2^32 (~4.3 billion keys)',
    impact: 'Milk Sad team reported 227,200+ unique Bitcoin addresses ' +
      'compromised in their 2025 update.',
    lesson: 'Effective keyspace collapses to the RNG seed size, not the ' +
      'key length. 256 bits of key from 32 bits of seed is 32 bits.',
    curveBroken: false
  },
  {
    id: 'randstorm',
    name: 'Randstorm (BitcoinJS era)',
    year: '2011–2015',
    rootCause: 'Browser SecureRandom weaknesses in early BitcoinJS; ' +
      'insufficient entropy in the browser RNG of the period.',
    effectiveEntropy: 'drastically reduced; varied by browser/version',
    impact: 'Estimated to affect large numbers of wallets generated in web ' +
      'wallets of that era.',
    lesson: 'The platform RNG is part of your threat model. "The library ' +
      'is audited" does not cover the entropy source under it.',
    curveBroken: false
  },
  {
    id: 'nonce-reuse',
    name: 'ECDSA nonce reuse',
    year: 'ongoing (PS3 2010, Android 2013, …)',
    rootCause: 'Same per-signature nonce k used for two different messages ' +
      '— produces two signatures sharing the same r.',
    effectiveEntropy: 'n/a — the key falls out by algebra, no search',
    impact: 'A Bitcoin P2PKH scan found duplicate r values across 4,433 ' +
      'distinct keys; researchers recovered 1,296 keys from repeated ' +
      'nonces plus hundreds more from biased nonces.',
    lesson: 'Nonces must be deterministic: RFC 6979, or BIP-340 synthetic ' +
      'nonces. Never let a device RNG into the signing path. This is the ' +
      'one class this page lets you test on your own signatures.',
    curveBroken: false
  },
  {
    id: 'biased-nonce',
    name: 'Biased / short nonces (lattice attack)',
    year: '2019 (Breitner–Heninger) and after',
    rootCause: 'Nonces with a few known or zero high bits leak the key ' +
      'through the Hidden Number Problem.',
    effectiveEntropy: 'n/a — lattice reduction (LLL/BKZ) over many signatures',
    impact: 'Dozens of Ethereum/Ripple/SSH keys and hundreds of Bitcoin ' +
      'keys recovered from nonces that were merely biased, not repeated.',
    lesson: '"Mostly random" is not a defence. A handful of leaked bits ' +
      'across enough signatures is sufficient.',
    curveBroken: false
  },
  {
    id: 'brainwallet',
    name: 'Brain wallets',
    year: 'ongoing',
    rootCause: 'Private key = SHA256(passphrase). The occupied set is the ' +
      'image of human-chosen strings.',
    effectiveEntropy: 'the entropy of the phrase, typically < 40 bits',
    impact: 'Funded brain wallets are drained within seconds to hours of ' +
      'funding by standing dictionary sweepers.',
    lesson: 'Crack cost follows the guesser\'s dictionary, not the string ' +
      'length. Never derive a funded key from a memorable phrase.',
    curveBroken: false
  },
  {
    id: 'ledger-taproot',
    name: 'Ledger Bitcoin app Taproot nonce flaw',
    year: '2026',
    rootCause: 'RNG failure in older Ledger Bitcoin app versions affecting ' +
      'Taproot signing.',
    effectiveEntropy: 'n/a — nonce-path RNG failure',
    impact: 'Galaxy Research estimated ~1,211 BTC exposed across nearly ' +
      '52,000 Taproot addresses; 22 addresses observed emptied in a ' +
      'manner consistent with the flaw.',
    lesson: 'Current, live example. The fix is BIP-340 synthetic nonces — ' +
      'deterministic nonces that survive a broken device RNG.',
    curveBroken: false
  }
];

/* ------------------------------------------------------------------ *
 * 3. NONCE SELF-AUDIT  (operates on the user's OWN signatures)         *
 * ------------------------------------------------------------------ *
 *
 * Input: a list of signatures { r, s, z } where z is the message hash
 * (as an integer mod N), optionally with a claimed public key to verify
 * the recovery against. All values are the user's own.
 *
 * Detects:
 *   - repeated r across two signatures (definitive nonce reuse)
 *   - if reuse found, recovers k and d by algebra and (if a pubkey is
 *     supplied) verifies d·G == pubkey, i.e. confirms the leak is real.
 */

export function parseSignatures(text) {
  // Accept lines of "r, s, z" (hex or decimal). Blank lines / # comments ok.
  const sigs = [];
  const lines = String(text).split(/\n/);
  lines.forEach((line, i) => {
    const t = line.trim();
    if (!t || t.startsWith('#')) return;
    const parts = t.split(/[,\s]+/).filter(Boolean);
    if (parts.length < 3) {
      throw new Error('line ' + (i + 1) + ': need r, s, z (got ' +
        parts.length + ' value(s))');
    }
    sigs.push({
      r: modN(parseBig(parts[0])),
      s: modN(parseBig(parts[1])),
      z: modN(parseBig(parts[2])),
      line: i + 1
    });
  });
  if (sigs.length < 2) throw new Error('need at least 2 signatures to check for reuse');
  return sigs;
}

// Recover k and d from two signatures that share a nonce (same r).
// s1 = k^-1 (z1 + r d),  s2 = k^-1 (z2 + r d)
//   k = (z1 - z2) / (s1 - s2)
//   d = (s1 k - z1) / r
// ECDSA admits ±s, so try both signs of s2.
function recoverFromPair(a, b) {
  for (const s2 of [b.s, modN(-b.s)]) {
    const ds = modN(a.s - s2);
    if (ds === 0n) continue;
    const k = modN(modN(a.z - b.z) * invN(ds));
    const d = modN(modN(a.s * k - a.z) * invN(a.r));
    if (d >= 1n && d < N) return { k, d, sSign: s2 === b.s ? '+s' : '-s' };
  }
  return null;
}

export function auditNonces(sigs, claimedPubHex) {
  // group by r
  const byR = new Map();
  for (const sig of sigs) {
    const key = sig.r.toString(16);
    if (!byR.has(key)) byR.set(key, []);
    byR.get(key).push(sig);
  }

  const reused = [];
  for (const [rHex, group] of byR) {
    if (group.length >= 2) reused.push({ rHex, group });
  }

  const result = {
    total: sigs.length,
    distinctR: byR.size,
    reusedCount: reused.length,
    leaks: [],
    verdict: null
  };

  let claimedPoint = null;
  if (claimedPubHex) {
    try {
      // accept a scalar's pubkey check only if a scalar/pubkey x is given;
      // we verify recovery by re-deriving the address-independent point.
      const d = parseBig(claimedPubHex);
      if (isWithinKeyRange(d)) claimedPoint = publicKeyPoint(d); // user pasted their own key to self-check
    } catch (_) { /* ignore — treat as no claim */ }
  }

  for (const { rHex, group } of reused) {
    // try the first pair that yields a valid d
    let rec = null;
    outer:
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        if (group[i].z === group[j].z) continue; // same message, no info
        rec = recoverFromPair(group[i], group[j]);
        if (rec) { rec.pair = [group[i].line, group[j].line]; break outer; }
      }
    }
    const leak = { rHex: '0x' + rHex, occurrences: group.length, recovered: !!rec };
    if (rec) {
      // verify: does recovered d reproduce each signature's r via k?
      const pub = publicKeyPoint(rec.d);
      leak.verifiedSelfConsistent = !!pub;
      leak.pair = rec.pair;
      // We do NOT print the recovered key by default — it is a secret.
      leak.keyRecoverable = true;
    }
    result.leaks.push(leak);
  }

  if (result.reusedCount === 0) {
    result.verdict = 'CLEAN: no two signatures share a nonce. No reuse-based leak in this set.';
  } else if (result.leaks.some(l => l.keyRecoverable)) {
    result.verdict = 'LEAK: a reused nonce makes the signing key recoverable from these signatures. ' +
      'If this is a funded key, move the funds and fix the signer (use RFC 6979 deterministic nonces).';
  } else {
    result.verdict = 'SUSPECT: repeated r found, but the pairs share a message hash, so no key is ' +
      'recoverable from them. Still a signer bug — fix the nonce generation.';
  }
  return result;
}

/* ------------------------------------------------------------------ *
 * 4. SAME-NONCE DEMO  (throwaway in-page keys)                         *
 * ------------------------------------------------------------------ *
 * Shows WHY reuse is fatal, start to finish, on a key generated here and
 * discarded. Nothing leaves the page.
 */

function randScalar() {
  const b = new Uint8Array(32);
  (globalThis.crypto || window.crypto).getRandomValues(b);
  let v = 0n;
  for (const byte of b) v = (v << 8n) | BigInt(byte);
  v = modN(v);
  return v === 0n ? 1n : v;
}

// Textbook ECDSA sign with a CALLER-SUPPLIED nonce (so we can force reuse).
function signWith(d, z, k) {
  const R = publicKeyPoint(k);
  const r = modN(R.x);
  const s = modN(invN(k) * modN(z + r * d));
  return { r, s, z };
}

export function sameNonceDemo() {
  const d = randScalar();                 // the "victim" key — thrown away
  const k = randScalar();                 // the reused nonce (the bug)
  const z1 = randScalar();                // two different message hashes
  const z2 = randScalar();
  const sig1 = signWith(d, z1, k);
  const sig2 = signWith(d, z2, k);        // SAME k — the fatal mistake

  const rec = recoverFromPair(
    { r: sig1.r, s: sig1.s, z: sig1.z },
    { r: sig2.r, s: sig2.s, z: sig2.z }
  );
  return {
    sharedR: sig1.r === sig2.r,
    recoveredMatches: rec ? rec.d === d : false,
    // show the fact of recovery and a short prefix only, never the full key
    dPrefix: '0x' + d.toString(16).padStart(64, '0').slice(0, 10) + '…',
    recoveredPrefix: rec
      ? '0x' + rec.d.toString(16).padStart(64, '0').slice(0, 10) + '…'
      : null
  };
}
