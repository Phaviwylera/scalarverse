// lab.js — Scalarverse practical lab: real algorithms, run live.
//
// Every station here runs the actual mathematics, but only on:
//   - secrets this module generates itself inside a chosen interval, or
//   - data the user supplies about their own keys/phrases.
// Nothing here searches the keyspace at large, enumerates against funded
// addresses, or accepts an external target to crack. The point is to let
// you SEE the real attack behave exactly as the hardness math predicts.

import { P, GX, GY, N } from './secp256k1.js';
import { deriveWallet, scorePhrase, derivePhraseKeys } from './audit.js';

/* ---------------- field + curve arithmetic (affine) ---------------- */

const mod = (a, m) => ((a % m) + m) % m;

function invmod(a, m) {
  a = mod(a, m);
  if (a === 0n) throw new Error('inverse of 0');
  let [or, r] = [a, m], [os, s] = [1n, 0n];
  while (r !== 0n) { const q = or / r; [or, r] = [r, or - q * r]; [os, s] = [s, os - q * s]; }
  return mod(os, m);
}

const G = { x: GX, y: GY };
const INF = null;

function ptDouble(Pt) {
  if (Pt === INF) return INF;
  if (Pt.y === 0n) return INF;
  const lam = mod(3n * Pt.x * Pt.x * invmod(2n * Pt.y, P), P);
  const x3 = mod(lam * lam - 2n * Pt.x, P);
  const y3 = mod(lam * (Pt.x - x3) - Pt.y, P);
  return { x: x3, y: y3 };
}

function ptAdd(a, b) {
  if (a === INF) return b;
  if (b === INF) return a;
  if (a.x === b.x) {
    if (mod(a.y + b.y, P) === 0n) return INF;
    return ptDouble(a);
  }
  const lam = mod((b.y - a.y) * invmod(b.x - a.x, P), P);
  const x3 = mod(lam * lam - a.x - b.x, P);
  const y3 = mod(lam * (a.x - x3) - a.y, P);
  return { x: x3, y: y3 };
}

function scalarMul(k, Pt) {
  k = mod(k, N);
  let acc = INF, base = Pt;
  while (k > 0n) {
    if (k & 1n) acc = ptAdd(acc, base);
    base = ptDouble(base);
    k >>= 1n;
  }
  return acc;
}

const mulG = (k) => scalarMul(k, G);

/* ---------------- crypto-secure small-interval secret ---------------- */

function randBelow(w) {
  // uniform random bigint in [1, w]
  if (w < 1n) return 1n;
  const bytes = (w.toString(16).length + 1) >> 1;
  const buf = new Uint8Array(bytes + 4);
  let v;
  do {
    (globalThis.crypto || window.crypto).getRandomValues(buf);
    v = 0n;
    for (const b of buf) v = (v << 8n) | BigInt(b);
    v = mod(v, w);
  } while (v === 0n);
  return v;
}

/* ================================================================== *
 * STATION 1 — POLLARD'S KANGAROO over a known interval               *
 * ================================================================== *
 * Generates a secret x in [1, 2^bits], then recovers it with the real
 * kangaroo method. Demonstrates: a key confined to a known interval of
 * width L falls in ~2*sqrt(L) group operations. Full keyspace is never
 * touched — remove the interval and this returns to the 2^128 wall.
 */

function bigSqrt(n) {
  if (n < 2n) return n;
  let x = n, y = (x + 1n) >> 1n;
  while (y < x) { x = y; y = (x + n / x) >> 1n; }
  return x;
}

export function kangaroo(bits, opts = {}) {
  if (bits < 2 || bits > 48) throw new Error('bits must be 2..48 (live demo caps at 2^48)');
  const W = 1n << BigInt(bits);           // interval width [1, W]
  const secret = opts.secret != null ? BigInt(opts.secret) : randBelow(W);
  const Q = mulG(secret);                 // the "public key" we attack

  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());

  const sq = bigSqrt(W);
  // jump set: powers of two, mean jump ~ sqrt(W)
  let L = Math.max(2, Math.round(Math.log2(Number(sq)) ) + 1);
  const attempts = [];
  let found = null, totalOps = 0;

  for (let attempt = 0; attempt < 6 && !found; attempt++) {
    const salt = BigInt(attempt * 2654435761);
    const jumps = [];
    for (let i = 0; i < L; i++) jumps.push(1n << BigInt(i));
    const k = BigInt(L);
    const idx = (pt) => Number(mod(pt.x + salt, k));

    // precompute jump points j*G
    const jumpG = jumps.map(j => mulG(j));

    // Tame kangaroo: start at scalar W (top of interval), hop forward,
    // store every visited point -> its scalar.
    const trap = new Map();
    let tScalar = W, tPt = mulG(W);
    const tameSteps = Number(sq) * 4 + 80;
    let ops = 0;
    for (let i = 0; i < tameSteps; i++) {
      trap.set(tPt.x.toString(16), tScalar);
      const j = idx(tPt);
      tScalar += jumps[j];
      tPt = ptAdd(tPt, jumpG[j]);
      ops++;
    }

    // Wild kangaroo: start at Q (scalar x unknown), hop forward, check trap.
    let wDist = 0n, wPt = Q;
    const maxWild = Number(sq) * 60 + 500;
    for (let i = 0; i < maxWild; i++) {
      const hit = trap.get(wPt.x.toString(16));
      if (hit !== undefined) {
        const cand = mod(hit - wDist, N);          // x = tameScalar - wildDist
        if (mulG(cand).x === Q.x) { found = cand; ops += i; break; }
      }
      const j = idx(wPt);
      wDist += jumps[j];
      wPt = ptAdd(wPt, jumpG[j]);
      ops++;
    }
    totalOps += ops;
    attempts.push({ attempt, ops });
  }

  const t1 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const fullHex = '0x' + secret.toString(16);
  return {
    bits,
    intervalWidth: W.toString(),
    secretPrefix: '0x' + secret.toString(16).slice(0, 12) + (secret.toString(16).length > 12 ? '…' : ''),
    secretFull: fullHex,
    secretDecimal: secret.toString(10),
    recoveredFull: found !== null ? '0x' + found.toString(16) : null,
    recovered: found !== null,
    correct: found !== null && found === secret,
    groupOps: totalOps,
    predicted2SqrtL: Math.round(2 * Number(sq)),
    ms: Math.round((t1 - t0) * 10) / 10,
    retries: attempts.length - 1
  };
}

/* ================================================================== *
 * STATION 2 — BRAINWALLET derivation + strength verdict              *
 * ================================================================== *
 * Shows the real key/address a passphrase derives, and how weak it is.
 * Defensive: enter YOUR phrase to learn it is guessable before funding.
 */

export function brainwallet(phrase) {
  if (!phrase || !phrase.trim()) throw new Error('enter a passphrase');
  const score = scorePhrase(phrase);          // { length, entropy_bits, score, findings }
  const keys = derivePhraseKeys(phrase);      // { sha256: {...}, keccak256: {...} }
  const sha = keys.sha256 || {};
  return {
    score,
    entropyBits: score.entropy_bits,
    verdict: score.score,                     // 'weak' | 'moderate' | 'strong'
    findings: score.findings,
    scalarHex: sha.private_key_hex ? '0x' + sha.private_key_hex : null,
    eth: sha.public_ethereum_address || null,
    btc: sha.bitcoin_address || null
  };
}

/* ================================================================== *
 * STATION 3 — ENTROPY COLLAPSE (synthetic, illustrative)            *
 * ================================================================== *
 * A deliberately synthetic small-seed generator: key = H(seed) for seed
 * in [0, 2^bits). Shows that when the seed space is small, the WHOLE key
 * space is enumerable — the Milk Sad / Randstorm failure mode — without
 * reproducing any real deployed generator or touching any chain.
 */

async function sha256Big(str) {
  const data = new TextEncoder().encode(str);
  const buf = await (globalThis.crypto || window.crypto).subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(buf);
  let v = 0n;
  for (const b of bytes) v = (v << 8n) | BigInt(b);
  return v;
}

export async function entropyCollapse(bits, sampleSeeds = []) {
  if (bits < 1 || bits > 40) throw new Error('bits must be 1..40');
  const space = 2 ** bits;
  // derive a few sample keys deterministically to show seed -> key mapping
  const samples = [];
  const seeds = sampleSeeds.length ? sampleSeeds : [0, 1, 2, space - 1];
  for (const s of seeds) {
    const key = await sha256Big('scalarverse-synthetic-seed:' + s);
    samples.push({
      seed: s,
      keyPrefix: '0x' + (mod(key, N)).toString(16).padStart(64, '0').slice(0, 16) + '…'
    });
  }
  // determinism proof: same seed twice -> same key
  const a = await sha256Big('scalarverse-synthetic-seed:7');
  const b = await sha256Big('scalarverse-synthetic-seed:7');
  const enumRatePerSec = 1e7; // modest browser-scale derivation rate
  return {
    bits,
    spaceSize: space,
    fullKeyspaceBits: 256,
    collapseFactorLog2: 256 - bits,
    deterministic: a === b,
    samples,
    enumerateSeconds: space / enumRatePerSec,
    note: 'Synthetic generator for teaching only. Real secp256k1 keys from a ' +
      'CSPRNG occupy the full 2^256 and cannot be enumerated.'
  };
}
