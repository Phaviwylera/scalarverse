/**
 * Scalarverse — deterministic PRNG schemes for reproducible populations.
 *
 * `legacy-xorshift32` is the original seeded stream. It is retained ONLY so
 * that published artifacts can still be re-derived. It is NOT a CSPRNG, and
 * nothing new should ask for it:
 *
 *   - xorshift32 is LINEAR over GF(2). From 32 consecutive outputs the state
 *     (hence every past and future draw) is recoverable by solving a 32x32
 *     linear system over GF(2).
 *   - the seed is coerced with `>>> 0`, so there are at most 2^32 distinct
 *     universes: seed 0 and seed 4294967296 are literally the same universe.
 *
 * `hmac-ctr-sha256` is the hardened default for seeded runs: an
 * HMAC-SHA256 PRF in counter mode, the same construction HKDF-Expand
 * (RFC 5869) uses, with a 32-bit block counter instead of a single byte:
 *
 *     PRK  = HMAC-SHA256("", seed)              (HKDF-Extract)
 *     B(i) = HMAC-SHA256(PRK, "scalarverse/v1" || i_be32)
 *
 * The single-byte counter of RFC 5869 caps a stream at 8160 bytes — a
 * 200,000-scalar population needs ~1.7 million words, so it runs out. The
 * 32-bit counter extends the same PRF to 137 GB, which no population reaches.
 * The one deviation from RFC 5869 (4-byte vs 1-byte counter encoding) is
 * deliberate and tested against a reference implementation.
 *
 * On the two axes the legacy stream fails:
 *
 *   - non-linear: predicting output from a prefix requires breaking HMAC.
 *   - full-precision seed: no `>>> 0`, so seeds differing only above bit 32
 *     produce different universes.
 *
 * Reproducibility (F1b) is preserved: same seed => same stream.
 *
 * Note what this is for: a deterministic KEYSTREAM from a seed, not live
 * entropy. The unseeded path supplies entropy and reads crypto.getRandomValues
 * directly. A stateful DRBG would answer the wrong question here — there is no
 * secret internal state to protect, only a seed the caller already knows.
 */

import { hmacSha256, sha256 } from './hashes.js';

/** Scheme used when a caller asks for a reproducible population. */
export const SEED_SCHEME = 'hmac-ctr-sha256';

/** Scheme that produced the published canon in examples/. */
export const LEGACY_SEED_SCHEME = 'legacy-xorshift32';

/** Domain separation, so this keystream is not reusable in another context. */
const INFO = new TextEncoder().encode('scalarverse/v1');

/**
 * Normalise a caller-supplied seed to bytes at full precision.
 *
 * BigInt is absorbed exactly; an integral Number is encoded big-endian over
 * its 64-bit two's-complement range; a fractional Number is folded in as its
 * IEEE-754 bits; anything else is hashed via its string form.
 */
function seedToBytes(seed) {
  if (typeof seed === 'bigint') return scalarBytes(seed);
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    const t = Math.trunc(seed);
    if (t === seed) return scalarBytes(BigInt(t));
    const dv = new DataView(new ArrayBuffer(8));
    dv.setFloat64(0, seed);
    return new Uint8Array(dv.buffer);
  }
  return sha256(new TextEncoder().encode(String(seed)));
}

function scalarBytes(v) {
  const out = new Uint8Array(8);
  let x = BigInt.asUintN(64, v);
  for (let i = 7; i >= 0; i--) { out[i] = Number(x & 0xffn); x >>= 8n; }
  return out;
}

/**
 * HMAC-SHA256 counter-mode keystream, yielding uint32 words.
 *
 * `next32()` returns whole 32-bit words in order. The 32-bit counter allows
 * 2^32 blocks (137 GB) before exhaustion; that limit is enforced rather than
 * wrapped, because silently repeating a keystream correlates draws.
 */
export function hmacCtrNext32(seed) {
  const prk = hmacSha256(new Uint8Array(0), seedToBytes(seed)); // HKDF-Extract
  const ctr = new Uint8Array(4);
  let counter = 0;
  let block = new Uint8Array(0);
  let at = 0;

  return function next32() {
    if (at + 4 > block.length) {
      counter += 1;
      if (counter > 0xffffffff) {
        throw new Error('keystream exhausted: 2^32 blocks reached. Silently ' +
          'repeating the stream would correlate draws.');
      }
      ctr[0] = (counter >>> 24) & 0xff;
      ctr[1] = (counter >>> 16) & 0xff;
      ctr[2] = (counter >>> 8) & 0xff;
      ctr[3] = counter & 0xff;
      block = hmacSha256(prk, INFO, ctr);
      at = 0;
    }
    const w = block[at] * 0x1000000 + (block[at + 1] << 16) +
      (block[at + 2] << 8) + block[at + 3];
    at += 4;
    return w >>> 0;
  };
}

/** The original xorshift32 stream. Reproducibility only — not a CSPRNG. */
export function legacyNext32(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s;
  };
}

/**
 * Bulk crypto word source: one getRandomValues per 16k words rather than one
 * per word, ~100x fewer syscalls on a 200k generation.
 */
export function cryptoNext32() {
  const block = new Uint32Array(16384);
  // `at` starts past the end so the FIRST call fills the block. Starting at 0
  // served a zero-filled buffer: `at >= block.length` is false, so the refill
  // never ran and the first 16,384 words returned were all zeros — every draw
  // clamped to the floor, silently. Prime the index, not the buffer.
  let at = block.length;
  return () => {
    if (at >= block.length) { crypto.getRandomValues(block); at = 0; }
    return block[at++];
  };
}
