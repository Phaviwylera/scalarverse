/**
 * Scalarverse — SNR_Max (Signal-to-Noise Ratio Maximization).
 *
 * The primary selection criterion, replacing the decommissioned SVD
 * diagnostic (docs/SVD.md → docs/SNR.md). PURE MATH over the SIMULATED
 * sample: no network, no balances, no per-wallet data. Every scalar ranked
 * here was drawn by this simulation; the Aggregate Chain Statistics enter
 * only as the conditioning key of the null ensemble (aggregate terms
 * already present in the population model — mock or live-synced).
 *
 * ── Definitions (normative; mirrored in docs/SNR.md) ──────────────────
 *
 * Signal  S_i  (hash/key-structure deviation, "beyond simple entropy")
 *   A 16-feature structural fingerprint f(s) of the scalar's hashes.js
 *   output — positional bit densities (scalar bytes, keccak256, sha256,
 *   hash160-of-key-bytes), per-quarter diffusion profiles, nibble
 *   alternation, lag-1 byte autocorrelation, and cross-primitive bit
 *   agreements (one of them against an HMAC stream keyed on the
 *   aggregate statistics). Deliberately NOT a plain entropy scalar.
 *
 *   The expected distribution of that fingerprint is measured on an
 *   ensemble of R reference scalars drawn from
 *
 *       r_j = HMAC-SHA256(K_agg, be64(j)),
 *       K_agg = sha256(condition),   masked to the sample's bit width
 *
 *   where `condition` is the canonical serialization of the Aggregate
 *   Chain Statistics as mapped into the population model — i.e.
 *   "hashes.js output randomized against the Aggregate Chain Statistics".
 *   Per-feature expectation (μ_j, σ_j) comes from that ensemble:
 *
 *       S_i = ‖ (f(s_i) − μ) / σ ‖₂          (σ floored at sigmaFloor)
 *
 *   S is the magnitude of agreement/disagreement with the population
 *   averages of hash structure — how far the star's derived structure
 *   sits from the aggregate-conditioned expectation.
 *
 * Noise  N_i  (density uncertainty of the geometric distribution)
 *   The field ℳ (density.js, re-exported by field.js — the same weighted
 *   Gaussian-hub / void-mixture the nebula, foam and cage visualize) is
 *   sampled at the centers of the 27-cell (3×3×3) neighborhood of the
 *   star's grid cell:
 *
 *       N_i = Var { ℳ(center(c)) : c ∈ 𝒩₂₇(i) }     (floored at noiseFloor)
 *
 *   Purely geometric — evaluated at cell centers, so the estimate does
 *   not depend on how many stars happen to occupy the neighborhood.
 *
 * The metric:
 *
 *       SNR_Max_i = S_i / N_i
 *
 * ranked strictly descending (ties broken by sample index, ascending).
 * The deliverable is the top K tuples (scalar_hex, public_address_hex),
 * K the caller's choice and bounded only by the sample — see docs/SNR.md §5.
 *
 * Sample-scoped: only session-generated scalars are ever ranked or
 * derived; no foreign key material enters this module.
 */
import { sha256, keccak_256, ripemd160, hmacSha256, toHex, scalarToBytes32 } from './hashes.js';
import { buildGrid } from './mse.js';
import { densityAt } from './density.js';

export const SNR_DEFAULTS = {
  /**
   * Ranked-list length. Ranking all n points is O(n) beyond the feature pass
   * and costs nothing measurable (2.6 s for n = 200,000 including the 16-feature
   * hash over every star), so K is a PAYLOAD decision, not a compute one:
   * materialising scalar_hex + address per row is ~64 B of hex plus a
   * secp256k1 derivation at ~897 us. 100,000 rows is ~9 s of derivation if
   * addresses are eager, or ~0 if they are lazy (see worker-core: snrDerive).
   */
  K: 100,           // the ranked-list length (ranking is cheap; payload is not)
  nullSize: 8192,   // reference draws for the aggregate-conditioned null
  bins: 24,         // grid cells per axis for the 27-cell neighbourhood
  sigmaFloor: 1e-6, // per-feature σ floor (a near-constant feature can
                    // never divide by zero or explode the z-score)
  noiseFloor: 1e-12,// N floor: a locally flat ℳ still has a denominator
};

export const SNR_FEATURE_COUNT = 16;
export const SNR_SCHEMA_ID = 'scalarverse.snr-top100/1';
export const SNR_CONDITION_SCHEMA = 'scalarverse.snr-null/1';

// popcount over a byte, table-initialized once
const POP8 = new Uint8Array(256);
for (let b = 0; b < 256; b++) {
  let x = b, c = 0;
  while (x) { c += x & 1; x >>= 1; }
  POP8[b] = c;
}

/**
 * Canonical serialization of the Aggregate Chain Statistics as they exist
 * in the population model (the adapter's model-out contract: mock and live
 * data are interchangeable behind it). This string is what the null
 * ensemble is randomized *against* — change the aggregates and the
 * expectation of hash structure moves with them.
 */
export function aggregateCondition(model) {
  const m = model || {};
  const clusters = (m.clusters || []).map((c) => {
    const o = { weight: Number(c.weight ?? 0), sigma: Number(c.sigma ?? 0), hub: Number(c.hub ?? 0) };
    if (c.label !== undefined) o.label = String(c.label);
    return o;
  });
  const voids = (m.voids || []).map((v) => {
    const o = { radius: Number(v.radius ?? 0) };
    if (v.label !== undefined) o.label = String(v.label);
    return o;
  });
  return JSON.stringify({
    schema: SNR_CONDITION_SCHEMA,
    wealthAlpha: Number(m.wealthAlpha ?? 1.2),
    clusters,
    voids,
  });
}

/** Aggregate-conditioned HMAC key: K_agg = sha256(condition). */
export function aggregateKey(model) {
  return sha256(new TextEncoder().encode(aggregateCondition(model)));
}

/**
 * Zero the bits of a 32-byte big-endian scalar above `bits`, so the null
 * ensemble has the same bit-width structure as the sample it is compared
 * against (a 128-bit sample must not be z-scored against 256-bit draws).
 */
export function maskToBits(bytes, bits) {
  if (bits >= 256) return bytes;
  const keepBytes = Math.ceil(bits / 8);
  const drop = 32 - keepBytes;
  for (let i = 0; i < drop; i++) bytes[i] = 0;
  const rem = keepBytes * 8 - bits;
  if (rem > 0) bytes[drop] &= 0xff >> rem;
  return bytes;
}

function bitDensity(bytes, from, to) {
  let ones = 0;
  for (let i = from; i < to; i++) ones += POP8[bytes[i]];
  return ones / (8 * (to - from));
}

/** Fraction of adjacent nibble pairs that differ (63 pairs over 32 bytes). */
function nibbleAlternation(bytes) {
  let diff = 0;
  for (let i = 0; i < 32; i++) {
    const hi = bytes[i] >> 4, lo = bytes[i] & 0x0f;
    if (hi !== lo) diff++;
    if (i + 1 < 32 && lo !== (bytes[i + 1] >> 4)) diff++;
  }
  return diff / 63;
}

/** Lag-1 autocorrelation of the byte sequence (mean-centered). */
function lag1Correlation(bytes) {
  const n = bytes.length;
  let mu = 0;
  for (let i = 0; i < n; i++) mu += bytes[i];
  mu /= n;
  let c0 = 0, c1 = 0;
  for (let i = 0; i < n; i++) {
    const d = bytes[i] - mu;
    c0 += d * d;
    if (i + 1 < n) c1 += d * (bytes[i + 1] - mu);
  }
  return c0 > 0 ? c1 / c0 : 0;
}

/** Fraction of bits equal between two byte strings of equal length. */
function bitAgreement(a, b) {
  let same = 0;
  for (let i = 0; i < a.length; i++) {
    let x = a[i] ^ b[i];
    // count zero-bits of x = agreeing bits of a[i], b[i]
    x = ((x & 0x55) + ((x >> 1) & 0x55));
    x = ((x & 0x33) + ((x >> 2) & 0x33));
    same += 8 - (((x + (x >> 4)) & 0x0f));
  }
  return same / (8 * a.length);
}

/**
 * 16-feature structural fingerprint of a 32-byte scalar through the
 * hashes.js primitives (sha256 / keccak_256 / ripemd160 / hmacSha256).
 * Written into `out` (length ≥ SNR_FEATURE_COUNT); returns `out`.
 *
 *   [0]      bit density of the scalar bytes
 *   [1..4]   bit density per 8-byte quarter of the scalar
 *   [5]      bit density of keccak256(scalar)
 *   [6..9]   bit density per 8-byte quarter of keccak256(scalar)
 *   [10]     bit density of sha256(scalar)
 *   [11]     nibble alternation of keccak256(scalar)
 *   [12]     lag-1 byte autocorrelation of sha256(scalar)
 *   [13]     bit agreement between keccak256(scalar) and sha256(scalar)
 *   [14]     bit agreement between sha256(scalar) and hmacSha256(K, scalar)
 *   [15]     bit density of ripemd160(sha256(scalar))  (hash160 structure)
 */
export function hashStructureFeatures(bytes32, aggKey, out) {
  const o = out || new Float64Array(SNR_FEATURE_COUNT);
  const k = keccak_256(bytes32);
  const h = sha256(bytes32);
  const r = ripemd160(h);
  const mask = hmacSha256(aggKey, bytes32);
  o[0] = bitDensity(bytes32, 0, 32);
  for (let q = 0; q < 4; q++) o[1 + q] = bitDensity(bytes32, q * 8, q * 8 + 8);
  o[5] = bitDensity(k, 0, 32);
  for (let q = 0; q < 4; q++) o[6 + q] = bitDensity(k, q * 8, q * 8 + 8);
  o[10] = bitDensity(h, 0, 32);
  o[11] = nibbleAlternation(k);
  o[12] = lag1Correlation(h);
  o[13] = bitAgreement(k, h);
  o[14] = bitAgreement(h, mask);
  o[15] = bitDensity(r, 0, 20);
  return o;
}

/**
 * The aggregate-conditioned null expectation of hash structure:
 * R reference scalars from HMAC-SHA256(K_agg, be64(j)), masked to the
 * sample's bit width, fingerprinted with the same features. Returns
 * { mu, sigma, condition, key, size, bits } — deterministic for a given
 * (model, size, bits): same inputs → identical expectation.
 */
export function buildNullDistribution({ model, size = SNR_DEFAULTS.nullSize, bits = 256, sigmaFloor = SNR_DEFAULTS.sigmaFloor } = {}) {
  const R = Math.max(2, size | 0);
  const condition = aggregateCondition(model);
  const key = sha256(new TextEncoder().encode(condition));
  const d = SNR_FEATURE_COUNT;
  const sum = new Float64Array(d);
  const sumSq = new Float64Array(d);
  const counter = new Uint8Array(8);
  const ref = new Uint8Array(32);
  const feat = new Float64Array(d);
  for (let j = 0; j < R; j++) {
    let x = BigInt(j);
    for (let b = 7; b >= 0; b--) { counter[b] = Number(x & 0xffn); x >>= 8n; }
    ref.set(hmacSha256(key, counter));
    maskToBits(ref, bits);
    hashStructureFeatures(ref, key, feat);
    for (let t = 0; t < d; t++) { sum[t] += feat[t]; sumSq[t] += feat[t] * feat[t]; }
  }
  const mu = new Float64Array(d);
  const sigma = new Float64Array(d);
  for (let t = 0; t < d; t++) {
    const m = sum[t] / R;
    const v = Math.max(0, (sumSq[t] - R * m * m) / (R - 1));
    mu[t] = m;
    sigma[t] = Math.max(Math.sqrt(v), sigmaFloor);
  }
  // Baseline signal: the average S of the aggregate-conditioned null
  // itself — the "Aggregate Chain Statistics baseline" every candidate
  // must exceed (docs/HFPS.md §2, Threshold_Critical numerator).
  let nullSigSum = 0;
  for (let j = 0; j < R; j++) {
    let x = BigInt(j);
    for (let b = 7; b >= 0; b--) { counter[b] = Number(x & 0xffn); x >>= 8n; }
    ref.set(hmacSha256(key, counter));
    maskToBits(ref, bits);
    hashStructureFeatures(ref, key, feat);
    let acc = 0;
    for (let t = 0; t < d; t++) {
      const z = (feat[t] - mu[t]) / sigma[t];
      acc += z * z;
    }
    nullSigSum += Math.sqrt(acc);
  }
  const nullSignalMean = nullSigSum / R;
  return { mu, sigma, condition, key, size: R, bits, sigmaFloor, nullSignalMean };
}

/**
 * Signal field S over the sample: ‖(f(s_i) − μ)/σ‖₂ per star.
 * Chunked with yields so a worker can service queued messages.
 */
export async function signalField(scalars, nullDist, { chunkPoints = 8000, yieldFn } = {}) {
  const yieldTo = yieldFn || (() => new Promise((r) => setTimeout(r, 0)));
  const n = scalars.length;
  const d = SNR_FEATURE_COUNT;
  const out = new Float64Array(n);
  const feat = new Float64Array(d);
  const { mu, sigma, key } = nullDist;
  for (let from = 0; from < n; from += chunkPoints) {
    const to = Math.min(n, from + chunkPoints);
    for (let i = from; i < to; i++) {
      const bytes = scalarToBytes32(scalars[i]);
      hashStructureFeatures(bytes, key, feat);
      let acc = 0;
      for (let t = 0; t < d; t++) {
        const z = (feat[t] - mu[t]) / sigma[t];
        acc += z * z;
      }
      out[i] = Math.sqrt(acc);
    }
    if (to < n) await yieldTo();
  }
  return out;
}

/**
 * Noise field N over the sample: the variance of ℳ at the centers of the
 * star's 27-cell (3×3×3) grid neighbourhood, floored at noiseFloor.
 * ℳ is sampled once per grid cell (B³ cells), then each star reads the
 * variance of its ≤ 27 precomputed cell values.
 */
export function noiseField(positions, n, { model, bins = SNR_DEFAULTS.bins, noiseFloor = SNR_DEFAULTS.noiseFloor } = {}) {
  if (!model) throw new Error('noiseField: model required (ℳ lives in the model)');
  const grid = buildGrid(positions, n, bins);
  const { B, cellOf, loX, loY, loZ, spanX, spanY, spanZ } = grid;
  const cells = B * B * B;
  const mg = new Float64Array(cells);
  for (let c = 0; c < cells; c++) {
    const iz = c % B;
    const iy = ((c - iz) / B) % B;
    const ix = Math.floor((c - iz - iy * B) / (B * B));
    const cx = loX + (ix + 0.5) * spanX / B;
    const cy = loY + (iy + 0.5) * spanY / B;
    const cz = loZ + (iz + 0.5) * spanZ / B;
    mg[c] = densityAt(cx, cy, cz, model);
  }
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const c = cellOf(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    const iz = c % B;
    const iy = ((c - iz) / B) % B;
    const ix = Math.floor((c - iz - iy * B) / (B * B));
    let m = 0, s = 0, s2 = 0;
    for (let dx = -1; dx <= 1; dx++) {
      const jx = ix + dx;
      if (jx < 0 || jx >= B) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const jy = iy + dy;
        if (jy < 0 || jy >= B) continue;
        for (let dz = -1; dz <= 1; dz++) {
          const jz = iz + dz;
          if (jz < 0 || jz >= B) continue;
          const v = mg[(jx * B + jy) * B + jz];
          m++; s += v; s2 += v * v;
        }
      }
    }
    const varN = m > 1 ? Math.max(0, (s2 - (s * s) / m) / (m - 1)) : 0;
    out[i] = Math.max(varN, noiseFloor);
  }
  return out;
}

/** Strict-descending SNR ordering; ties broken by sample index ascending. */
export function rankBySnr(snr) {
  const n = snr.length;
  const idx = new Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  idx.sort((a, b) => (snr[b] - snr[a]) || (a - b));
  return idx;
}

/**
 * Full SNR_Max pass over the simulated sample.
 *
 *   scalars    — BigInt[n] session-generated scalars
 *   positions  — Float32Array(n*3) their projections
 *   model      — population model (aggregate statistics live here)
 *   K          — ranked tuples to return (default 100)
 *
 * Returns { signal, noise, snr, top[≤K], nullDist, params, stats }.
 * Deterministic for a given (sample, model, params).
 */
export async function computeSnrMax({
  scalars,
  positions,
  model,
  K = SNR_DEFAULTS.K,
  bits = 256,
  nullSize = SNR_DEFAULTS.nullSize,
  bins = SNR_DEFAULTS.bins,
  sigmaFloor = SNR_DEFAULTS.sigmaFloor,
  noiseFloor = SNR_DEFAULTS.noiseFloor,
  yieldFn,
} = {}) {
  const t0 = Date.now();
  const n = scalars.length;
  if (!n || positions.length < 3 * n) throw new Error('computeSnrMax: empty or mismatched sample');
  const yieldTo = yieldFn || (() => new Promise((r) => setTimeout(r, 0)));

  const nullDist = buildNullDistribution({ model, size: nullSize, bits, sigmaFloor });
  await yieldTo();
  const signal = await signalField(scalars, nullDist, { yieldFn: yieldTo });
  const noise = noiseField(positions, n, { model, bins, noiseFloor });
  await yieldTo();

  const snr = new Float64Array(n);
  let sSum = 0, sMax = 0, nSum = 0, nMin = Infinity, nAtFloor = 0, snrSum = 0;
  for (let i = 0; i < n; i++) {
    snr[i] = signal[i] / noise[i];
    sSum += signal[i];
    snrSum += snr[i];
    if (signal[i] > sMax) sMax = signal[i];
    nSum += noise[i];
    if (noise[i] < nMin) nMin = noise[i];
    if (noise[i] <= noiseFloor) nAtFloor++;
  }

  // Threshold_Critical — the empirical activation threshold of the HFPS
  // extraction set S_Act (docs/HFPS.md §2): the average SNR_Max of the
  // Aggregate Chain Statistics baseline, i.e. the null ensemble's mean
  // signal (hashes.js output randomized against the aggregates) over the
  // population's mean density uncertainty (the noise floor derived from
  // the aggregate-mapped field ℳ). A candidate must be louder than this.
  const noiseMean = nSum / n;
  const thresholdCritical = nullDist.nullSignalMean / noiseMean;

  const order = rankBySnr(snr);
  const k = Math.max(1, Math.min(K | 0 || SNR_DEFAULTS.K, n));
  const top = [];
  for (let r = 0; r < k; r++) {
    const i = order[r];
    top.push({ rank: r + 1, index: i, snr_max: snr[i], signal: signal[i], noise: noise[i] });
  }

  return {
    signal,
    noise,
    snr,
    top,
    nullDist,
    params: {
      K: k,
      featureCount: SNR_FEATURE_COUNT,
      nullSize: nullDist.size,
      bins,
      sigmaFloor,
      noiseFloor,
      bitWidth: nullDist.bits,
      ordering: 'snr_max desc, index asc',
    },
    stats: {
      signalMean: sSum / n,
      signalMax: sMax,
      noiseMean,
      noiseMin: nMin,
      noiseAtFloor: nAtFloor,
      snrMean: snrSum / n,
      nullSignalMean: nullDist.nullSignalMean,
      thresholdCritical,
      n,
    },
    elapsedMs: Date.now() - t0,
  };
}

/**
 * The documentation artifact: schema'd JSON holding the ranked tuples.
 * `top` entries already carry scalar_hex / public_address_hex (the worker
 * derives them for the top K only) plus snr_max / signal / noise.
 */
/**
 * Split a ranked list into the slices `snrDerive` accepts.
 *
 * Above SNR_EAGER_ADDRESS_K the worker returns the ranking WITHOUT key
 * material, and `snrDerive` materialises addresses for one bounded slice at a
 * time (its own MAX_SLICE). A caller that wants a large export therefore has to
 * paginate; this returns the pages in order so the caller does not have to
 * rediscover the bound.
 *
 * Kept here, in pure code, so the pagination can be tested without a worker —
 * the bug this fixes was a download path that simply never asked.
 */
export function snrDeriveSlices(total, { size = 20000, from = 0 } = {}) {
  if (!Number.isInteger(total) || total < 0) {
    throw new RangeError('snrDeriveSlices: total must be a non-negative integer (got ' + total + ')');
  }
  if (!Number.isInteger(size) || size < 1) {
    throw new RangeError('snrDeriveSlices: size must be a positive integer (got ' + size + ')');
  }
  const start = Math.max(0, Math.min(total, Math.floor(from) || 0));
  const out = [];
  for (let at = start; at < total; at += size) {
    out.push({ from: at, to: Math.min(total, at + size) });
  }
  return out;
}

/**
 * Fill in scalar/address for every row of a ranking that was returned without
 * key material.
 *
 * The worker's contract is that `snrDerive` returns rows keyed by `rank`; this
 * merges them back onto the ranking by index and reports any row that could not
 * be materialised, so a partial export is stated rather than silently short.
 * A row that the worker skipped (an out-of-range draw, astronomically rare) is
 * DROPPED, never emitted with an empty address.
 */
export function mergeDerivedRows(ranking, derived) {
  const byRank = new Map();
  for (const r of derived) byRank.set(r.rank, r);
  const rows = [];
  let missing = 0;
  for (const t of ranking) {
    const d = byRank.get(t.rank);
    if (!d || typeof d.public_address_hex !== 'string' || typeof d.scalar_hex !== 'string') {
      missing += 1;
      continue;
    }
    rows.push({ ...t, scalar_hex: d.scalar_hex, public_address_hex: d.public_address_hex });
  }
  return { rows, missing };
}

export function buildSnrDocument({ top, params, condition, population = {}, stats = {} }) {
  return {
    schema: SNR_SCHEMA_ID,
    generated_at: new Date().toISOString(),
    metric: 'SNR_Max',
    simulation_notice:
      'SIMULATED SAMPLE ONLY — every tuple is a scalar this simulation generated, '
      + 'ranked by a statistic of its own hash structure and its own modeled density field. '
      + 'No real wallet was scanned, no balance was queried, nothing was signed. Never fund these keys.',
    ordering: 'strictly descending SNR_Max (ties: sample index ascending)',
    params,
    aggregate_conditioning: condition,
    population,
    stats,
    count: top.length,
    ranked: top,
  };
}
