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
import { N } from './secp256k1.js';
import {
  SEED_SCHEME, LEGACY_SEED_SCHEME, hmacCtrNext32, legacyNext32, cryptoNext32
} from './population-prng.js';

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
 * THE FLOOR. No scalar this system draws may sit below 2^128.
 *
 * The floor was 2^64. It is 2^128 because 2^64 is not actually out of reach:
 * a GPU rig walks 2^64 in days, so a 64-bit scalar is a key that someone else
 * can find. 2^128 is the first power of two that is not searchable by any
 * compute that exists — it is also, not by coincidence, the width where a
 * birthday collision stops being a concern and where the address space begins
 * to matter in its own right.
 *
 * The generator draws from [2^128, upper), never from [0, upper) — so the
 * floor is a property of the DISTRIBUTION, not a filter applied after the
 * fact.
 *
 * `scripts/sweep-range.mjs` enforces the same boundary as a refusal, so the
 * generator cannot produce a scalar the sweep would refuse to write.
 */
export const MIN_SCALAR = 1n << 128n;

/**
 * The smallest allowable `bits` selector. The selector names the TOP of the
 * space, and the bottom is always `MIN_SCALAR`, so a selector at or below
 * 2^128 would describe a space that lies entirely below the floor. 2^160 is
 * the smallest rung on the UI's ladder that is above it.
 */
export const MIN_POPULATION_BITS = 160;

/**
 * The inclusive-exclusive range a `bits` selector denotes.
 *
 *   bits = 160  ->  [2^128, 2^160)    NOT [0, 2^160)
 *   bits = 256  ->  [2^128, N)        where N is the secp256k1 curve order
 *
 * The upper bound is 2^bits, capped at the curve order `N`. The cap only bites
 * at 256 bits, and it is the ONLY rung where it can: 2^255 < N < 2^256, so
 * every narrower selector already lies entirely inside the key range. That is
 * why the whole sub-256 ladder is unaffected.
 *
 * The cap is not cosmetic. A scalar in [N, 2^256) is not a private key — it
 * has no point on the curve — and `deriveWallet` renders it as an explicit
 * `INVALID: scalar outside secp256k1 key range` record. Drawing one would put
 * a star in the universe that cannot carry an address. P(draw >= N) is
 * 2^-127.7, which is why no sample ever showed it, but "unobservable in a
 * sample" is not "impossible", so it is excluded by construction.
 *
 * The cost of the cap is that the 256 rung's maximum is `N - 1` rather than
 * `2^256 - 1`; the two differ by about 2^-127.7 of the space.
 */
export function drawRange(bits) {
  if (!Number.isInteger(bits) || bits < MIN_POPULATION_BITS) {
    throw new RangeError('drawRange: bits must be an integer >= ' + MIN_POPULATION_BITS
      + ' (got ' + bits + '). The selector names the top of the space; at or below '
      + '2^128 it would describe a space that lies entirely below the floor.');
  }
  const top = 1n << BigInt(bits);
  return { lo: MIN_SCALAR, hi: top < N ? top : N };
}

/**
 * THE FLOOR, AS A CHECK ON INPUT. Is `s` a scalar this system is allowed to
 * place in the universe?
 *
 * The floor is not only a property of the draw. `drawRange` keeps the
 * GENERATOR above 2^128, but a scalar typed into the locate box, or sent to
 * deriveOne by any caller, is not produced by the generator — and it used to
 * be accepted and mapped to a star regardless. So a user could type `12345`
 * and be told it had been "located", which is a nonsense answer: no scalar
 * below the floor belongs to this space at all.
 *
 * Returns { ok, reason } rather than throwing, because the two callers treat a
 * rejection differently: the UI toasts it, the worker returns an error. The
 * upper bound is the curve order, for the same reason drawRange caps there —
 * at or above N there is no key.
 */
export function checkScalarInSpace(s, bits = null) {
  if (typeof s !== 'bigint') return { ok: false, reason: 'not-a-scalar' };
  if (s < MIN_SCALAR) return { ok: false, reason: 'below-floor' };
  if (s >= N) return { ok: false, reason: 'at-or-above-curve-order' };
  // The space also has a TOP, chosen by the selector. A scalar above it is a
  // real key but not a star in the current universe, and the old locate path
  // resolved that contradiction by masking the scalar down to its low `bits`
  // bits — silently mapping a DIFFERENT number onto a star and reporting the
  // masked value as if it were what the user pasted.
  //
  // Nothing in this project truncates a key. Refuse and name the operation
  // instead; the caller can widen the space, which is a decision the user
  // makes about their own universe rather than one the code makes about
  // their scalar.
  if (bits !== null && Number.isInteger(bits) && bits < 256) {
    const top = 1n << BigInt(bits);
    if (s >= top) return { ok: false, reason: 'above-space-top', top };
  }
  return { ok: true, reason: null };
}

/**
 * Rejection-sample a uniform BigInt in [lo, hi), consuming from `next32`.
 *
 * A candidate `d` is drawn uniformly on [0, hi) — exactly the words the old
 * generator read — and the draw is REJECTED when d < lo. Accepting the
 * survivors gives d uniform on [lo, hi), so the floor is a property of the
 * distribution and needs no post-hoc filter: no value below `lo` can ever be
 * returned.
 *
 * Rejection rather than the obvious `lo + Uniform[0, hi-lo)` on purpose. The
 * shifted form is equally uniform, but it renumbers every draw: a scalar that
 * once came out as X now comes out as lo+X. That silently invalidates every
 * seeded artifact (examples/snr-top100.json and everything cut from it), which
 * are published as "reproducible by construction" from `sample(n, bits, seed)`.
 * Rejection leaves every above-floor draw bit-for-bit identical, so the seeded
 * canon is untouched, and the correction costs only the rejected mass:
 * 2^-128 of draws at 256 bits, 2^-32 at 160 bits.
 *
 * Uniformity also rules out modulo reduction, which biases toward low values
 * by (2^bits mod range)/2^bits — tiny, but this generator's output is ranked,
 * audited and exported as key material.
 *
 * `next32` is a parameter so the bounds can be tested directly. Both rejects
 * are unobservable from a real sample — P(draw >= N) is 2^-127.7 and the floor
 * reject is 2^-192 at 256 bits — so a test that only draws from the OS entropy
 * source can never exercise either branch. Injecting a word source that
 * returns an out-of-range candidate proves the rejection actually rejects.
 */
export function sampleInRange(lo, hi, next32) {
  const bits = hi.toString(2).length - 1;     // hi is a power of two
  const words = Math.max(1, Math.ceil(bits / 32));
  const maskBits = words * 32;
  const mask = (1n << BigInt(maskBits)) - 1n;
  for (;;) {
    let d = 0n;
    for (let k = 0; k < words; k++) d = (d << 32n) | BigInt(next32());
    d &= mask;
    if (d >= lo && d < hi) return d;          // reject below floor, above N
  }
}

/**
 * Mock scalars drawn uniformly from [2^128, 2^bits), plus the provenance of
 * the stream that produced them.
 *
 * Three sources, and they are not interchangeable:
 *
 *   - no seed            -> crypto.getRandomValues. The live universe. This is
 *                           what "generate a universe" uses, and it is a real
 *                           CSPRNG.
 *   - seed, default      -> HMAC-SHA256 DRBG. Deterministic AND non-linear, so
 *                           a run is re-derivable from its parameters alone
 *                           (F1b) without the stream being predictable from a
 *                           prefix of its own output.
 *   - seed, legacy       -> xorshift32. Linear over GF(2), 2^32 states. Kept
 *                           ONLY because the published canon in examples/ was
 *                           cut from it; nothing new should ask for it.
 *
 * The lower bound is `MIN_SCALAR`, so **every draw is >= 2^128 by
 * construction** and no post-hoc filtering is needed or applied.
 */
export function randomScalars(n, bits, seed = null, opts = {}) {
  const { next32, scheme } = makeStream(seed, opts);
  const { lo, hi } = drawRange(bits);
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = sampleInRange(lo, hi, next32);
  return out;
}

/**
 * Which scheme a (seed, opts) pair selects -- without drawing anything.
 *
 * Callers that persist a population's provenance call this instead of
 * re-deriving the rule, so the label and the stream cannot disagree.
 */
export function seedSchemeFor(seed, opts = {}) {
  if (opts.scheme === 'legacy') return LEGACY_SEED_SCHEME;
  if (seed === null || seed === undefined) return 'crypto-csprng';
  return SEED_SCHEME;
}

/**
 * Build the word source. Split out so the seeded and unseeded paths share one
 * definition and a caller can ask what it got.
 *
 * `opts.scheme === 'legacy'` selects the xorshift32 stream by name. It is not
 * the default and not implied by anything: a caller has to say so.
 */
export function makeStream(seed, opts = {}) {
  if (opts.scheme === 'legacy') {
    return {
      next32: legacyNext32(seed === null || seed === undefined ? 1 : seed),
      scheme: LEGACY_SEED_SCHEME
    };
  }
  if (seed !== null && seed !== undefined) {
    return { next32: hmacCtrNext32(seed), scheme: SEED_SCHEME };
  }
  if (globalThis.crypto && crypto.getRandomValues) {
    return { next32: cryptoNext32(), scheme: 'crypto-csprng' };
  }
  return {
    next32: () => Math.floor(Math.random() * 4294967296),
    scheme: 'math-random-fallback'
  };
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
