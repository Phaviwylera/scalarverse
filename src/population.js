/**
 * Scalarverse — population sampling.
 * Draws mock scalar "wallets" and projects them into the universe via the
 * deterministic keyspace mapping. The MATERIALISED sample is capped at
 * MAX_RENDER points; the requested N_wallets may be far larger and is reported
 * as an aggregate (one rendered dot stands for many scalars).
 *
 * ── Why a materialised cap exists, in measured numbers ───────────────────
 *
 * A star costs 64 bytes of typed arrays (12 position + 12 colour + 4 size +
 * 4 phase + 32 scalar words). That part is cheap: a billion stars would be
 * 64 GB, but 10M is only 0.64 GB.
 *
 * The cost that actually binds is the k-NN scan in the Ω statistic, which is
 * O(n log n) with a large constant. Measured on this machine:
 *
 *     n =   200,000 →   7.9 s
 *     n =   500,000 →  21.9 s
 *     n = 1,000,000 →  49.8 s      (fit: t ≈ 7.0e-6 · n^1.14)
 *     n = 2,000,000 → 110 s
 *     n = 5,000,000 →   5 min
 *     n =10,000,000 →  12 min
 *
 * So MAX_RENDER is a LATENCY budget, not a mathematical limit. 2,000,000 is
 * the largest sample that still completes a "Generate universe" click in about
 * two minutes on one core. The requested total is unbounded — 20 billion is a
 * perfectly valid N_wallets, and the aggregate readout says what one star
 * stands for.
 */
import { pointFromScalar } from './keyspace.js';

/**
 * Largest MATERIALISED sample. Raising this is a straight trade of click
 * latency for resolution; the k-NN scan dominates, and it is not chunked.
 */
export const MAX_RENDER = 2000000;

/**
 * What a BOOT materialises when the operator has asked for nothing.
 *
 * Separate from MAX_RENDER on purpose: MAX_RENDER is a ceiling a click may
 * reach, not a default every page load should pay for. Conflating the two is
 * how a "raise the cap" change turns every visit into a two-minute wait.
 */
export const DEFAULT_SAMPLE = 200000;

/** Largest N_wallets the UI will accept as a REQUESTED total (never materialised). */
export const MAX_REQUESTED_TOTAL = 20000000000n;

/**
 * The lowest bit width whose ENTIRE space lies above 2^64.
 *
 * A 2^64 space is {0 … 2^64−1}, every value of which is below 2^64 — so a
 * 64-bit population is, without exception, a population of brute-forceable
 * keys. 2^96 is the smallest width where the overwhelming majority of draws
 * sit above the floor (P(draw < 2^64) = 2^-32 at 96 bits, versus 2^-192 at
 * 256).
 *
 * This is the same floor scripts/sweep-range.mjs enforces as a refusal; it is
 * mirrored here so the generator cannot produce a key the sweep would refuse
 * to write.
 */
export const MIN_POPULATION_BITS = 96;

/**
 * Mock scalars of the given bit width.
 *
 * By default these are CRYPTOGRAPHICALLY random, which means the same call
 * twice gives different populations — fine for a live universe, fatal for a
 * reproducible test. Passing `seed` switches to a deterministic stream
 * (xorshift32), so a run can be re-derived from its parameters alone. The
 * protocol requires the seeded path: sample(n, seed) must be a function of its
 * arguments (docs/FIP.md, falsification check F1b).
 */
export function randomScalars(n, bits, seed = null) {
  if (!Number.isInteger(bits) || bits < MIN_POPULATION_BITS) {
    throw new RangeError('randomScalars: bits must be an integer >= ' + MIN_POPULATION_BITS
      + ' (got ' + bits + '). A space narrower than 2^96 cannot clear the 2^64 key floor.');
  }
  const words = Math.ceil(bits / 32);
  const raw = new Uint32Array(n * words);
  if (seed !== null && seed !== undefined) {
    let s = (seed >>> 0) || 0x9e3779b9;
    for (let j = 0; j < raw.length; j++) {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      raw[j] = s;
    }
  } else if (globalThis.crypto && crypto.getRandomValues) {
    for (let at = 0; at < raw.length; at += 16384) {
      crypto.getRandomValues(raw.subarray(at, Math.min(at + 16384, raw.length)));
    }
  } else {
    for (let j = 0; j < raw.length; j++) raw[j] = Math.floor(Math.random() * 4294967296);
  }
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let d = 0n;
    const off = i * words;
    for (let k = 0; k < words; k++) d = (d << 32n) | BigInt(raw[off + k]);
    out[i] = d;
  }
  return out;
}

/**
 * Project scalars[from..to) into preallocated geometry arrays.
 * Chunkable so the main thread stays responsive during generation.
 */
export function fillRange(arrays, scalars, from, to, bits, model) {
  const { positions, colors, sizes, phases } = arrays;
  const palette = model.palette;
  for (let i = from; i < to; i++) {
    const p = pointFromScalar(scalars[i], bits, model);
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    const c = palette[p.colorIdx];
    const g = 0.55 + 0.45 * p.wealth;
    colors[i * 3] = c[0] * g;
    colors[i * 3 + 1] = c[1] * g;
    colors[i * 3 + 2] = c[2] * g;
    sizes[i] = p.size;
    phases[i] = p.phase;
  }
}
