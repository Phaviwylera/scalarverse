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
//
// The audit reports a RECOVERED key only as a verdict and a set of boolean
// facts; the scalar itself is never stored on the result, never returned to
// the caller and never rendered. Its input is the holder's own signatures,
// so it can help a holder and cannot help anyone attacking a stranger.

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
 * Input: a list of { r, s, z } triples (z = message hash mod N) and,
 * OPTIONALLY, proof of ownership — the user's own PUBLIC key. The audit
 * never needs, never asks for, and never prints a private key.
 *
 * What this can find: two or more signatures sharing the same r, i.e. the
 * same nonce k used twice. That is algebraically fatal — k, and then d,
 * fall straight out of the pair.
 *
 * What this CANNOT find: a nonce that is merely biased, short, or
 * predictable. Such a key leaks under lattice analysis of many
 * signatures, yet every individual (r, s, z) looks perfectly ordinary.
 * A clean result therefore means "no reuse in this set" and nothing more;
 * the verdict text is scoped to say exactly that.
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
    const label = 'line ' + (i + 1) + ': ';
    let r, s, z;
    try {
      r = parseBig(parts[0]);
      s = parseBig(parts[1]);
      z = parseBig(parts[2]);
    } catch (e) {
      throw new Error(label + e.message);
    }
    // A real ECDSA signature has 1 <= r < n and 1 <= s < n. Reducing an
    // out-of-range value mod n would silently INVENT a signature that was
    // never produced — which can manufacture a false LEAK alarm, or hide a
    // real one. Refuse instead of guessing.
    if (r <= 0n || r >= N) {
      throw new Error(label + 'r must be 1 <= r < n (got ' + r.toString() + ')');
    }
    if (s <= 0n || s >= N) {
      throw new Error(label + 's must be 1 <= s < n (got ' + s.toString() + ')');
    }
    sigs.push({ r, s, z: modN(z), line: i + 1 });
  });
  if (sigs.length < 2) throw new Error('need at least 2 signatures to check for reuse');
  return sigs;
}

// Recover candidate k and d from two signatures that share a nonce (same r).
// s1 = k^-1 (z1 + r d),  s2 = k^-1 (z2 + r d)
//   k = (z1 - z2) / (s1 - s2)
//   d = (s1 k - z1) / r
//
// ECDSA admits ±s: a signer that normalises to low-s may have stored s2 or
// -s2, and the two give different candidates. Both are returned — the old
// version returned whichever came first with 1 <= d < n, which in practice
// was ALWAYS the +s candidate, since a wrong candidate is still almost
// always in range. That made the documented ±s retry dead code, and a
// low-s-normalised paste failed verification. The caller now picks the
// candidate that actually reproduces the signatures.
function recoveryCandidates(a, b) {
  const out = [];
  for (const s2 of [b.s, modN(-b.s)]) {
    const ds = modN(a.s - s2);
    if (ds === 0n) continue;
    const k = modN(modN(a.z - b.z) * invN(ds));
    if (k === 0n) continue;
    const d = modN(modN(a.s * k - a.z) * invN(a.r));
    if (d >= 1n && d < N) out.push({ k, d, sSign: s2 === b.s ? '+s' : '-s' });
  }
  return out;
}

// A real, load-bearing consistency check — unlike the old `!!publicKeyPoint`
// tautology, this can actually fail.
//   (1) the recovered k must be the nonce behind r:  x(k·G) ≡ r (mod n)
//   (2) BOTH signatures must fall out of that same (k, d), accepting the
//       low-s twin because many signers normalise s to the lower half.
function verifyRecovery(rec, a, b) {
  if (!rec || !(rec.d >= 1n && rec.d < N)) return false;
  const kG = publicKeyPoint(rec.k);
  if (!kG || modN(kG.x) !== modN(a.r)) return false;
  for (const sig of [a, b]) {
    const expect = modN(invN(rec.k) * modN(sig.z + modN(sig.r) * rec.d));
    if (expect !== sig.s && modN(-expect) !== sig.s) return false;
  }
  return true;
}

// Interpret the optional ownership proof. A PUBLIC key is preferred and is
// all this tool ever needs; a bare scalar (the old private-key form) is
// still accepted so existing pastes keep working, but it is never required.
//   compressed  33 bytes: 02/03 || x   (parity picks the y)
//   uncompressed 65 bytes: 04 || x || y
//   raw 64 bytes: x || y               (e.g. Ethereum-style, no 04 prefix)
//   anything else: a scalar in 1..n-1
function parseClaim(raw) {
  const s = String(raw).trim();
  if (!s) throw new Error('empty key');
  const h = s.replace(/^0x/i, '').replace(/\s+/g, '').toLowerCase();
  if (!/^[0-9a-f]+$/.test(h)) throw new Error('not hex: ' + s.slice(0, 16));
  if (h.length === 66 && (h.startsWith('02') || h.startsWith('03'))) {
    return { mode: 'compressed', x: BigInt('0x' + h.slice(2)), parity: h.startsWith('03') ? 1n : 0n };
  }
  if (h.length === 130 && h.startsWith('04')) {
    return { mode: 'xy', x: BigInt('0x' + h.slice(2, 66)), y: BigInt('0x' + h.slice(66)) };
  }
  if (h.length === 128) {
    return { mode: 'xy', x: BigInt('0x' + h.slice(0, 64)), y: BigInt('0x' + h.slice(64)) };
  }
  const v = BigInt('0x' + h);
  if (!isWithinKeyRange(v)) throw new Error('scalar out of range (need 1 <= d < n)');
  return { mode: 'scalar', scalar: v };
}

// Does the recovered scalar d belong to the key the user claimed?
function claimMatches(claim, d) {
  if (!claim) return null;
  if (claim.mode === 'scalar') return claim.scalar === d;
  const pt = publicKeyPoint(d);
  if (!pt) return false;
  if (claim.mode === 'compressed') return pt.x === claim.x && (pt.y & 1n) === claim.parity;
  return pt.x === claim.x && pt.y === claim.y;
}

export function auditNonces(sigs, claimed) {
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
    verdict: null,
    verdictCode: null,
    notes: [],
    claim: {
      provided: claimed != null && String(claimed).trim() !== '',
      mode: null,
      matched: null,
      error: null
    }
  };

  let claim = null;
  if (result.claim.provided) {
    try {
      claim = parseClaim(claimed);
      result.claim.mode = claim.mode;
    } catch (e) {
      result.claim.error = e.message;
      result.notes.push('Your supplied key could not be read (' + e.message +
        '), so ownership was NOT checked.');
    }
  }

  let anyVerified = false;      // a candidate key reproduced the signatures
  let anyUnverified = false;    // algebra ran but the result failed the check
  let anySameMessage = false;   // repeats of one message: no nonce information

  for (const { rHex, group } of reused) {
    // Prefer a pair that passes verification; fall back to any candidate so
    // an unexpected algebra failure is reported honestly rather than hidden.
    let best = null;
    let bestVerified = false;
    for (let i = 0; i < group.length && !bestVerified; i++) {
      for (let j = i + 1; j < group.length && !bestVerified; j++) {
        if (group[i].z === group[j].z) continue; // same message, no information
        for (const cand of recoveryCandidates(group[i], group[j])) {
          cand.pair = [group[i].line, group[j].line];
          if (verifyRecovery(cand, group[i], group[j])) { best = cand; bestVerified = true; break; }
          if (!best) best = cand;
        }
      }
    }

    const distinctZ = new Set(group.map(s => s.z.toString(16))).size;
    const leak = {
      rHex: '0x' + rHex,
      occurrences: group.length,
      distinctZ,
      recovered: bestVerified,
      verifiedSelfConsistent: bestVerified,
      keyRecoverable: bestVerified,
      // True when the algebra produced a candidate that did NOT reproduce the
      // signatures. Honest signatures cannot do this, so it means the input is
      // corrupt or fabricated — never that a key has been broken.
      candidateUnverified: !!best && !bestVerified,
      kind: 'identical',
      pair: null,
      claimMatch: null
    };

    if (best) {
      leak.kind = bestVerified ? 'recoverable' : 'unverified-recovery';
      leak.pair = best.pair;
      if (claim) {
        leak.claimMatch = claimMatches(claim, best.d);
        result.claim.matched = result.claim.matched === null
          ? leak.claimMatch : (result.claim.matched && leak.claimMatch);
      }
      // The recovered d is deliberately NOT written onto the result object.
      // It is a secret, and the entire point is to report the leak, not to
      // hand anyone the key.
    } else if (distinctZ === 1) {
      // Every signature here is the same message: repeats of one signature,
      // or its +s/-s twin. Deterministic signers do this by design.
      const sameS = group.every(s => s.s === group[0].s || modN(-s.s) === group[0].s);
      leak.kind = sameS ? 'identical' : 'same-message';
    } else {
      leak.kind = 'same-message';
    }

    if (leak.kind === 'recoverable') anyVerified = true;
    else if (leak.kind === 'unverified-recovery') anyUnverified = true;
    else if (leak.kind === 'same-message') anySameMessage = true;
    result.leaks.push(leak);
  }

  if (result.reusedCount === 0) {
    result.verdictCode = 'CLEAN';
    result.verdict = 'No repeated r in this set, so no nonce REUSE was found. '
      + 'This is not a clean bill of health: a biased, short, or predictable nonce '
      + 'leaves no trace in (r, s, z) and cannot be detected this way. Read it as '
      + '"no reuse", not "safe".';
    if (claim) {
      result.notes.push('Ownership could not be checked: nothing was recovered to compare '
        + 'against your key.');
    }
  } else if (anyVerified) {
    if (result.claim.matched === true) {
      result.verdictCode = 'LEAK-CONFIRMED';
      result.verdict = 'CONFIRMED LEAK: a reused nonce makes the private key for the public '
        + 'key you supplied recoverable from these signatures. This is your key and it is '
        + 'compromised.';
    } else if (result.claim.matched === false) {
      result.verdictCode = 'LEAK-CLAIM-MISMATCH';
      result.verdict = 'LEAK, but not from the key you supplied: a reused nonce makes SOME '
        + 'private key recoverable from these signatures, and it does not match your public '
        + 'key. These signatures are not all from the key you think they are.';
    } else {
      result.verdictCode = 'LEAK';
      result.verdict = 'LEAK: a reused nonce makes the signing key recoverable from these '
        + 'signatures.';
    }
    result.notes.push('If this key is funded, move the funds to a fresh key generated on '
      + 'trusted hardware, then fix the signer: use RFC 6979 deterministic nonces or '
      + 'BIP-340 synthetic nonces, never a bare device RNG.');
    if (result.claim.matched === true) {
      result.notes.push('Confirmed: the recovered key matches the public key you supplied.');
    } else if (result.claim.matched === false) {
      result.notes.push('The recovered key does not match the public key you supplied.');
    }
  } else if (anyUnverified) {
    result.verdictCode = 'INCONSISTENT';
    result.verdict = 'NO CONCLUSION: the same r appears with different message hashes, but the '
      + 'key the algebra produced does not reproduce these signatures. A genuine ECDSA '
      + 'signature cannot fail that check, so the input is most likely corrupt, mis-copied, or '
      + 'fabricated. Nothing here says your key is compromised — and nothing here clears it.';
    result.notes.push('Check that each line really is r, s, z for one signature, that z is the '
      + 'message hash (not the message), and that all signatures come from the same key.');
  } else if (anySameMessage) {
    result.verdictCode = 'SUSPECT';
    result.verdict = 'SUSPECT: the same r appears with different message hashes, yet no pair '
      + 'yielded a verifiable key. That combination should not occur in honest signatures. '
      + 'Treat it as a signer defect and stop using that signer until you understand why.';
  } else {
    result.verdictCode = 'REPEATED-IDENTICAL';
    result.verdict = 'No reuse leak: the repeated r values are the same signature listed more '
      + 'than once, or its +s/-s twin. A deterministic (RFC 6979) signer reproduces the '
      + 'identical signature for the identical message, so this is expected and is not '
      + 'evidence of a bug.';
    result.notes.push('Nothing was recovered, because identical message hashes carry no '
      + 'information about the nonce.');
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

  const a = { r: sig1.r, s: sig1.s, z: sig1.z };
  const b = { r: sig2.r, s: sig2.s, z: sig2.z };
  // Pick the candidate that verifies, so the demo cannot report a false miss.
  const cands = recoveryCandidates(a, b);
  const rec = cands.find(c => verifyRecovery(c, a, b)) || cands[0] || null;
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
