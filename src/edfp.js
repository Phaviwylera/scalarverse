/**
 * Scalarverse — External Data Fusion Protocol (EDFP) + Automated Hypothesis
 * Chaining (AHC).
 *
 * The engine has, until now, been closed: it generates a manifold, measures
 * Ω, audits itself, and reports. This module defines its relationship to data
 * it did not generate.
 *
 * ── The transformation T_Eco ──────────────────────────────────────────────
 *
 * The brief asks for "a standardized transformation function mapping external
 * economic signals onto the Locality Index scale". The naive reading is
 *
 *     LI_Hybrid(i) = LI_kinematic(i) · g(signal)
 *
 * which is wrong on two counts, and the second is fatal:
 *
 *   1. Signals are on incommensurate scales (ETH transactions/day, a bounded
 *      sentiment index, a sat/vB fee, an oracle deviation in basis points).
 *      They must be mapped to a common unit before they can be combined.
 *   2. LI is a PER-POINT TOPOLOGICAL quantity: it is exp(-r_k(i)/r_med), a
 *      property of where point i sits relative to its k-th neighbour. An
 *      external macro signal has no index i. Multiplying every point's LI by
 *      the same scalar does not change which points are local — it changes the
 *      mean and nothing else, i.e. it is a change of units dressed as a
 *      measurement.
 *
 * The transform implemented here therefore acts in two stages:
 *
 *   (a) CALIBRATION — each raw signal is mapped to a dimensionless intensity
 *       j ∈ [0,1] by a log-ratio against its own trailing baseline, squashed
 *       by a logistic. Scale-free, so ETH tx/day and a 0–100 sentiment index
 *       become comparable without a fudge factor:
 *
 *           x  = ln( v / v̄_ref )                    log-surprise vs baseline
 *           j  = σ(x / h) = 1 / (1 + exp(-x/h))      h = half-life halfwidth
 *
 *       j = 0.5 means "exactly at baseline"; there is no privileged zero.
 *
 *   (b) LOCALIZATION — the fused intensity J is applied through a field that
 *       is itself a function of position, so it can move LI *differentially*:
 *
 *           J(i)    = Σ_s w_s · j_s · A_s(i) / Σ_s w_s        fused field
 *           A_s(i)  = exp( -‖p_i - c_s‖² / 2σ_s² )            exposure kernel
 *       The localization step is a rescale of the neighbourhood radius that
 *       the exponential is formed from:
 *
 *           r_eff(i) = r_k(i) / (1 + γ · (J(i) − ½))
 *           LI_H(i)  = exp( -r_eff(i) / r_med )
 *                    = LI(i) ^ (1 + γ·(J(i) − ½))
 *
 *       Because it enters as an EXPONENT of LI rather than a multiplier, an
 *       external signal can change the ORDER of points, not just the mean:
 *       J > ½ (above-baseline activity) compresses r_eff and raises LI, J < ½
 *       expands it and lowers LI. γ is the single external coupling constant.
 *
 * The decomposition is exact and reported, so a reader can always ask "how
 * much of this shift came from the world, and how much from the geometry":
 *
 *           LI_H = LI^α  with α(i) = 1 + γ·(J(i) − ½)
 *
 * ── What external data CANNOT do here ─────────────────────────────────────
 *
 * applyAggregates() anchors cluster CENTERS to the default model and lets
 * external statistics move only weight, sigma and hub. The topology is frozen:
 * external data re-weights a fixed family of shapes. Measured, LI_H moves the
 * per-point ORDER by ~1–2% of pairs at the default coupling — enough to say
 * "the world slightly reorders the interior", not enough to claim a new
 * boundary was found. This ceiling is a property of the code as it stands and
 * is stated in docs/EDFP.md rather than papered over.
 *
 * Schema: scalarverse.edfp/1. Spec: docs/EDFP.md.
 */
import { quantile } from './metrics.js';

export const EDFP_SCHEMA_ID = 'scalarverse.edfp/1';

export const EDFP_DEFAULTS = {
  /** Logistic halfwidth for log-surprise. h=0.35 ⇒ a 42% deviation from
   *  baseline is one unit of x, and j spans ~0.06–0.94 over ±1 in x. */
  halfwidth: 0.35,
  /** External coupling constant γ: LI_H = LI^(1 + γ(J−½)). At γ=0.5 a fully
   *  exposed point moving from baseline to 2× baseline activity (j≈0.87)
   *  shifts α by ~0.19, i.e. a 19% rotation of the exponential. */
  gamma: 0.5,
  /** Prior weight of the (frozen) kinematic LI in the hybrid. */
  baseWeight: 0.6,
  /** Stream weights: flows carry more information about WHERE activity is
   *  than a bounded opinion index does; oracle volatility is a confidence
   *  term, not a location term. */
  streamWeights: { transactionVelocity: 0.5, sentiment: 0.2, oracleVolatility: 0.2 },
  /** Below this availability the fusion is declined outright. */
  minAvailability: 0.25,
  /** Coupling constant κ: how sharply a standardized external deviation is
   *  allowed to move the fused field. */
  contrast: 1.2,
  /** Mean |LI_H − LI| below which a deviation is reported but never acted on. */
  materialityThreshold: 0.01,
  /** Permutations used to build the null for RWD. */
  permutations: 200,
  permSeed: 20261210,
  /** AHC: this many top candidates are chained (brief says 3). */
  chainDepth: 3,
};

/** Which region of the manifold a stream is expected to act on. */
/**
 * Kernel widths are expressed as a FRACTION of the manifold's own spread
 * (the RMS distance of points from the dense core), never as absolute
 * keyspace units. Fixed absolute widths are the same bug as a fixed exposure:
 * the manifold's scale is set by r_med and the cluster sigmas, so a constant
 * tuned at one n is wrong at every other density.
 */
export const STREAM_KERNELS = {
  transactionVelocity: { spread: 0.45, anchor: 'dense-core', why: 'throughput concentrates where the population concentrates' },
  sentiment: { spread: 1.20, anchor: 'dense-core', why: 'an opinion index is diffuse in keyspace but not uniform' },
  oracleVolatility: { spread: 3.00, anchor: 'dense-core', why: 'volatility is a precision term, deliberately near-uniform' },
};

export const STREAMS = ['transactionVelocity', 'sentiment', 'oracleVolatility'];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const logistic = (x) => 1 / (1 + Math.exp(-x));

/**
 * Stage (a): raw signal → dimensionless intensity j ∈ (0,1).
 *
 * Log-ratio against a reference baseline, so the transform is invariant to the
 * units the source reports in (tx/day and tx/block differ only by a constant
 * that cancels in the ratio). Monotone, so "more activity" is always "higher j".
 */
export function calibrateSignal({ value, reference, halfwidth = EDFP_DEFAULTS.halfwidth } = {}) {
  const v = Number(value);
  const ref = Number(reference);
  if (!Number.isFinite(v) || !Number.isFinite(ref) || ref <= 0 || v < 0) {
    return { ok: false, j: null, reason: 'need a positive value and a positive baseline' };
  }
  if (v === 0) return { ok: true, j: 0, x: -Infinity, note: 'zero observation: log-ratio undefined, pinned to j=0' };
  const x = Math.log(v / ref);
  const j = clamp(logistic(x / halfwidth), 0, 1);
  return {
    ok: true,
    j: Number(j.toFixed(6)),
    x: Number(x.toFixed(6)),
    ratio: Number((v / ref).toFixed(6)),
    /** How far the source is from its own baseline, in baseline-relative terms. */
    deviation: Number((v / ref - 1).toFixed(6)),
    saturating: j > 0.98 || j < 0.02,
  };
}

/**
 * Stage (b): per-point exposure kernel for one stream.
 * Anchor is a unit direction inside the manifold; exposure is Gaussian in
 * keyspace distance. `anchor: 'global'` ⇒ uniform exposure 1.
 */
function exposureAt(positions, i, kernel, center) {
  if (!center) return 1;
  const dx = positions[i * 3] - center[0];
  const dy = positions[i * 3 + 1] - center[1];
  const dz = positions[i * 3 + 2] - center[2];
  const d2 = dx * dx + dy * dy + dz * dz;
  return Math.exp(-d2 / (2 * kernel.sigma * kernel.sigma));
}

/** Mean position of the densest quartile by locality — the "dense core". */
function denseCoreCenter(positions, locality, n) {
  if (!locality || !locality.length) return [0, 0, 0];
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => locality[b] - locality[a]);
  const take = Math.max(1, Math.floor(n * 0.25));
  let sx = 0, sy = 0, sz = 0;
  for (let q = 0; q < take; q++) {
    const i = idx[q];
    sx += positions[i * 3]; sy += positions[i * 3 + 1]; sz += positions[i * 3 + 2];
  }
  return [sx / take, sy / take, sz / take];
}

/**
 * The observation payload accepted by the fusion.
 *
 *   { schema: 'scalarverse.edfp-observation/1',
 *     observed_at, window_seconds,
 *     streams: { transactionVelocity: { value, reference, unit }, ... } }
 *
 * Aggregates only — there is no field here that can carry an address, a
 * balance, or anything keyed to an individual (docs/LIVE_SYNC.md §7).
 */
export const EDFP_OBSERVATION_SCHEMA_ID = 'scalarverse.edfp-observation/1';

export function validateObservation(obs) {
  const errors = [];
  if (!obs || typeof obs !== 'object') return ['observation: expected an object'];
  if (obs.schema !== EDFP_OBSERVATION_SCHEMA_ID) errors.push(`observation: expected schema ${EDFP_OBSERVATION_SCHEMA_ID}`);
  if (!obs.streams || typeof obs.streams !== 'object') errors.push('observation: missing streams{}');
  else {
    for (const s of Object.keys(obs.streams)) {
      if (!STREAMS.includes(s)) errors.push(`observation: unknown stream "${s}"`);
    }
    for (const s of STREAMS) {
      const v = obs.streams[s];
      if (!v) continue;
      if (!Number.isFinite(Number(v.value))) errors.push(`stream ${s}: value must be finite`);
      if (!Number.isFinite(Number(v.reference)) || Number(v.reference) <= 0) errors.push(`stream ${s}: reference must be > 0`);
      for (const forbidden of ['address', 'addresses', 'wallet', 'balance', 'privateKey', 'key']) {
        if (v[forbidden] !== undefined) errors.push(`stream ${s}: field "${forbidden}" is out of contract (aggregates only)`);
      }
    }
  }
  return errors;
}

/**
 * Fuse external streams onto the kinematic Locality Index.
 *
 * Returns per-point LI_Hybrid together with the full decomposition, so the
 * fusion can always be audited back to (signal, kernel, exponent).
 */
export function fuseLocality({
  positions,
  locality,
  rk = null,
  rMed = null,
  observation,
  opts = {},
}) {
  const D = { ...EDFP_DEFAULTS, ...opts };
  const n = locality ? locality.length : 0;
  if (!n) throw new Error('edfp: fuseLocality requires a populated locality array');

  const errors = validateObservation(observation);
  if (errors.length) {
    const e = new Error('edfp observation invalid: ' + errors.join('; '));
    e.code = 'SCHEMA_MISMATCH';
    throw e;
  }

  const core = denseCoreCenter(positions, locality, n);
  // scale-free kernel widths
  let dsum = 0;
  for (let i = 0; i < n; i++) {
    const dx = positions[i * 3] - core[0];
    const dy = positions[i * 3 + 1] - core[1];
    const dz = positions[i * 3 + 2] - core[2];
    dsum += dx * dx + dy * dy + dz * dz;
  }
  const spread = Math.sqrt(dsum / n) || 1;
  const sigmaOf = (k) => k.spread * spread;
  const perStream = {};
  let weightSum = 0;
  let available = 0;

  for (const s of STREAMS) {
    const raw = observation.streams[s];
    const w = D.streamWeights[s] ?? 0;
    if (!raw) {
      perStream[s] = { available: false, weight: w, j: null, kernel: STREAM_KERNELS[s] };
      weightSum += w;
      continue;
    }
    const cal = calibrateSignal({ value: raw.value, reference: raw.reference, halfwidth: D.halfwidth });
    if (!cal.ok) {
      perStream[s] = { available: false, weight: w, j: null, error: cal.reason, kernel: STREAM_KERNELS[s] };
      weightSum += w;
      continue;
    }
    perStream[s] = {
      available: true,
      weight: w,
      j: cal.j,
      x: cal.x,
      ratio: cal.ratio,
      deviation: cal.deviation,
      unit: raw.unit || null,
      kernel: STREAM_KERNELS[s],
    };
    weightSum += w;
    available += w;
  }

  const availability = weightSum > 0 ? available / weightSum : 0;
  if (availability < D.minAvailability) {
    return {
      schema: EDFP_SCHEMA_ID,
      available: false,
      availability: Number(availability.toFixed(4)),
      reason: `Only ${(availability * 100).toFixed(0)}% of the stream weight was present (floor ${(D.minAvailability * 100).toFixed(0)}%). Fusion declined; the kinematic LI stands unchanged.`,
      locality: Float32Array.from(locality),
      perStream,
    };
  }

  // ── Standardize the exposure field ──────────────────────────────────────
  // Only SPATIAL VARIATION in exposure can reorder points. A stream with a
  // global kernel (or any constant exposure) contributes nothing positional,
  // so its exposure is standardized to zero mean before it is allowed to
  // enter J. Without this step a "fusion" that multiplies every point by the
  // same factor would look like a result.
  const center = {};
  const z = {};
  for (const s of STREAMS) {
    const st = perStream[s];
    if (!st.available) { center[s] = null; z[s] = null; continue; }
    const k = STREAM_KERNELS[s];
    center[s] = k.anchor === 'dense-core' ? core : null;
    st.exposure = center[s] ? 'dense-core' : 'global';
    st.sigma = Number(sigmaOf(k).toFixed(4));
    const ex = new Float64Array(n);
    let m = 0;
    for (let i = 0; i < n; i++) { ex[i] = exposureAt(positions, i, { sigma: sigmaOf(k) }, center[s]); m += ex[i]; }
    m /= n;
    let v = 0;
    for (let i = 0; i < n; i++) { ex[i] -= m; v += ex[i] * ex[i]; }
    v = Math.sqrt(v / n) || 1;
    z[s] = Float64Array.from(ex, (e) => e / v);
    st.exposureSpread = Number(v.toFixed(4));
  }

  const liH = new Float32Array(n);
  const J = new Float32Array(n);
  const alpha = new Float32Array(n);

  // The single representative kernel: the highest-weight LOCATED stream. The
  // null hypothesis in realWorldDeviation() re-anchors exactly this kernel, so
  // the two functions must agree on it. Reported, not inferred.
  const positioned = STREAMS
    .filter((st) => perStream[st].available && center[st])
    .sort((a, b) => (D.streamWeights[b] || 0) - (D.streamWeights[a] || 0));
  let signedDevSum = 0, devWeight = 0;
  for (const st of positioned) {
    signedDevSum += (D.streamWeights[st] || 0) * (2 * perStream[st].j - 1);
    devWeight += (D.streamWeights[st] || 0);
  }
  const kernelSpec = {
    stream: positioned[0] || null,
    center: positioned[0] ? center[positioned[0]] : null,
    params: {
      sigma: positioned[0] ? Number(sigmaOf(STREAM_KERNELS[positioned[0]]).toFixed(6)) : 0,
      signedDev: devWeight > 0 ? signedDevSum / devWeight : 0,
    },
  };

  for (let i = 0; i < n; i++) {
    // signed external deviation, standardized by the exposure field's own
    // spatial variation, squashed by the coupling constant κ
    let num = 0, den = 0;
    for (const s of STREAMS) {
      const st = perStream[s];
      if (!st.available || !z[s]) continue;
      num += D.streamWeights[s] * (2 * st.j - 1) * z[s][i];
      den += D.streamWeights[s];
    }
    const dev = den > 0 ? num / den : 0;
    const Ji = clamp(0.5 + 0.5 * Math.tanh(D.contrast * dev), 0, 1);
    J[i] = Ji;
    const a = 1 + D.gamma * (Ji - 0.5);
    alpha[i] = a;
    const base = Math.max(locality[i], 1e-9);
    liH[i] = clamp(Math.pow(base, a), 0, 1);
  }

  const kinematicMean = mean(locality);
  const hybridMean = mean(liH);
  const shift = hybridMean - kinematicMean;

  // Does the world REORDER the manifold, or merely rescale it? Count discordant
  // pairs on a sample: if external data cannot reorder points, it cannot have
  // discovered a boundary, and we say so.
  const reorder = reorderFraction(locality, liH, n, 4096);

  // Effective sample size. Points inside one correlation cell are not
  // independent observations of the locality field, and treating them as
  // independent makes every residual "significant". The count is therefore
  // bounded by the number of OCCUPIED CELLS at the field's own correlation
  // scale, deflated further when only some streams are present.
  const occupiedCells = countOccupiedCells(positions, n, 32);
  const nEff = Math.max(1, Math.min(
    occupiedCells * (0.35 + 0.65 * availability),
    n * (availability * (1 - D.baseWeight) + D.baseWeight * 0.35),
  ));

  return {
    schema: EDFP_SCHEMA_ID,
    available: true,
    availability: Number(availability.toFixed(4)),
    gamma: D.gamma,
    halfwidth: D.halfwidth,
    baseWeight: D.baseWeight,
    perStream,
    kernelSpec,
    locality: liH,
    J,
    alpha,
    scalars: {
      kinematicMean: Number(kinematicMean.toFixed(4)),
      hybridMean: Number(hybridMean.toFixed(4)),
      shift: Number(shift.toFixed(4)),
      shiftRelative: Number((kinematicMean > 0 ? shift / kinematicMean : 0).toFixed(4)),
      jMean: Number(mean(J).toFixed(4)),
      jSpread: Number((quantile(J, 0.9) - quantile(J, 0.1)).toFixed(4)),
      reorderFraction: Number(reorder.toFixed(4)),
      reordered: reorder > 0.01,
      nEff: Math.round(nEff),
    },
    /** Prose statement of what the fusion did and did not establish. */
    verdict: {
      reordered: reorder > 0.01,
      text: reorder > 0.01
        ? `The external streams reorder ${(reorder * 100).toFixed(1)}% of sampled point pairs. The world is weighting the interior — no new boundary is implied.`
        : 'The external streams rescale the manifold almost uniformly and reorder <1% of pairs; the fusion carries no positional information in this window.',
      ceiling: 'Cluster centers remain anchored to the base model (adapter.js:applyAggregates), so external data can re-weight a frozen geometry but cannot create new structure in it.',
    },
    warnings: warningsFor(perStream),
  };
}

/** Distinct occupied cells on a `bins³` grid — the field's independent units. */
function countOccupiedCells(positions, n, bins) {
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    const x = clamp(Math.floor((positions[i * 3] + 1) * 0.5 * bins), 0, bins - 1);
    const y = clamp(Math.floor((positions[i * 3 + 1] + 1) * 0.5 * bins), 0, bins - 1);
    const zc = clamp(Math.floor((positions[i * 3 + 2] + 1) * 0.5 * bins), 0, bins - 1);
    seen.add((x * bins + y) * bins + zc);
  }
  return Math.max(1, seen.size);
}

function warningsFor(perStream) {
  const out = [];
  for (const [s, st] of Object.entries(perStream)) {
    if (!st.available) { out.push(`${s}: not supplied — absent, not zero (an unobserved stream must not read as calm).`); continue; }
    if (st.j > 0.97) out.push(`${s}: ${st.ratio}× baseline saturates the logistic; the reading is bounded but the ordering information is gone.`);
    if (st.j < 0.03) out.push(`${s}: ${st.ratio}× baseline sits at the floor; treat as "no activity observed", not "activity suppressed".`);
  }
  return out;
}

/** Sample-based fraction of pairs whose LI order flipped under fusion. */
function reorderFraction(a, b, n, sample) {
  const m = Math.min(sample, n * (n - 1) / 2);
  if (m <= 0) return 0;
  let flips = 0, total = 0;
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
  };
  for (let q = 0; q < m; q++) {
    const i = Math.floor(rnd() * n) % n;
    const j = Math.floor(rnd() * n) % n;
    if (i === j) continue;
    const da = a[i] - a[j];
    const db = b[i] - b[j];
    if (da === 0) continue;
    total++;
    if (Math.sign(da) !== Math.sign(db)) flips++;
  }
  return total ? flips / total : 0;
}

function mean(arr) {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return arr.length ? s / arr.length : 0;
}

/**
 * ── Real-World Deviation (RWD) ────────────────────────────────────────────
 *
 * The prediction the chain is supposed to deliver, and the one place a
 * plausible-looking formula is easiest to get wrong.
 *
 * The obvious statistic is the mean per-point residual
 *
 *     μ(i) = LI_H(i) − LI(i),      RWD = |E[μ]| / (σ_μ/√n)
 *
 * and it is a dead end. J is built from a standardised exposure field with
 * zero mean, so positive and negative exposures cancel by construction: the
 * mean residual sits at ~1e-4 while its naive standard error says p < 1e-6.
 * The number would look spectacular and mean nothing.
 *
 * What is actually being asked is whether the external field ALIGNS with the
 * geometry — whether points the world says are busy are the points the model
 * says are local. That is a covariance, and its null is not "zero mean" but
 * "the exposure pattern carries no information about the locality field".
 * So the null is generated by PERMUTATION: shuffle the external exposure
 * across points, recompute, and see how the observed alignment compares with
 * alignments that cannot be real.
 *
 *     S      = mean_i [ LI(i)^(1+γ(J(i)−½)) − LI(i) ]
 *     S*_b   = the same with J permuted across points (b = 1..B)
 *     RWD    = (S − mean S*) / sd(S*)
 *
 * This is a z-score against a null that is actually null, it is deterministic
 * for a fixed seed, and it cannot be inflated by sample size — the permutation
 * preserves n and destroys only the pairing under test.
 *
 * Actionability additionally requires the effect to be MATERIAL in LI units
 * and the fusion to REORDER the manifold. A deviation can be real and still
 * too small to act on, or real and uniform, in which case nothing positional
 * has been learned.
 */
export function realWorldDeviation({ fusion, kinematicLocality, positions, opts = {} }) {
  const D = { ...EDFP_DEFAULTS, ...opts };
  if (!fusion || !fusion.available) {
    return {
      schema: EDFP_SCHEMA_ID,
      available: false,
      rwd: null,
      reason: (fusion && fusion.reason) || 'fusion unavailable',
      actionable: false,
    };
  }
  const n = kinematicLocality.length;
  const liH = fusion.locality;
  const alpha = fusion.alpha;
  const J = fusion.J;

  // S = covariance between "the world says busy here" and "the model says the
  // population is dense here". Signed, so an ANTI-aligned window (activity
  // draining exactly where the model says the mass is) reads negative rather
  // than being hidden by a magnitude.
  const observed = alignment(J, kinematicLocality, n);

  // ── the null: the SAME kernel and the SAME signal, anchored elsewhere ────
  //
  // Permuting α across points is not a null: the exposure kernel is a fixed
  // function of position, so a non-zero signal aligns with a smooth locality
  // field by construction and every run would look significant. The question
  // is not "is there alignment" but "does the place we anchored the world
  // explain more than an arbitrary place in the same manifold". The null
  // re-anchors the identical kernel at a random point, destroying only the
  // thing under test: WHERE the world is.
  const B = Math.max(20, Math.min(500, D.permutations | 0 || 200));
  const stats = new Float64Array(B);
  let seed = (D.permSeed | 0) || 20261210;
  const rnd = () => {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
  };
  const kernelSpec = fusion.kernelSpec;
  const kn = kernelSpec && kernelSpec.params;
  if (!kn || !kn.sigma) {
    return {
      schema: EDFP_SCHEMA_ID, available: true, rwd: null, actionable: false,
      reason: 'RWD undefined: no located stream in this fusion (every kernel is global), so there is no anchoring hypothesis to test against.',
      alignment: 0, p: 1, significant: false, material: false, reordered: false,
    };
  }
  const Jb = new Float32Array(n);
  for (let b = 0; b < B; b++) {
    const idx = Math.floor(rnd() * n) % n;
    const cx = positions[idx * 3], cy = positions[idx * 3 + 1], cz = positions[idx * 3 + 2];
    const ex = new Float64Array(n);
    let m = 0;
    for (let i = 0; i < n; i++) {
      const dx = positions[i * 3] - cx;
      const dy = positions[i * 3 + 1] - cy;
      const dz = positions[i * 3 + 2] - cz;
      ex[i] = Math.exp(-(dx * dx + dy * dy + dz * dz) / (2 * kn.sigma * kn.sigma));
      m += ex[i];
    }
    m /= n;
    let v = 0;
    for (let i = 0; i < n; i++) { ex[i] -= m; v += ex[i] * ex[i]; }
    v = Math.sqrt(v / n) || 1;
    for (let i = 0; i < n; i++) {
      Jb[i] = clamp(0.5 + 0.5 * Math.tanh(D.contrast * kn.signedDev * (ex[i] / v)), 0, 1);
    }
    stats[b] = alignment(Jb, kinematicLocality, n);
  }
  let mStar = 0;
  for (let b = 0; b < B; b++) mStar += stats[b];
  mStar /= B;
  let vStar = 0;
  for (let b = 0; b < B; b++) vStar += (stats[b] - mStar) * (stats[b] - mStar);
  const sdStar = Math.sqrt(vStar / Math.max(1, B - 1));
  const z = sdStar > 0 ? (observed - mStar) / sdStar : 0;
  const p = 2 * (1 - normalCdf(Math.abs(z)));

  // Materiality is judged on the SIZE of the reweighting, not on the signed
  // mean: half the manifold gets heavier while the other half gets lighter and
  // the net is legitimately near zero.
  const meanAbs = (() => {
    let acc = 0;
    for (let i = 0; i < n; i++) acc += Math.abs(liH[i] - kinematicLocality[i]);
    return acc / n;
  })();

  const significant = p < 0.05 && Math.abs(z) >= 2;
  const material = meanAbs >= D.materialityThreshold;
  const actionable = significant && material && !!fusion.scalars.reordered;

  return {
    schema: EDFP_SCHEMA_ID,
    available: true,
    rwd: Number(z.toFixed(4)),
    /** SIGNED. Positive: external activity confirms the interior. Negative:
     *  activity drains where the model places the mass (informational debt). */
    signedResidual: Number(z.toFixed(4)),
    alignment: Number(observed.toFixed(6)),
    direction: z > 0.05 ? 'aligned' : z < -0.05 ? 'anti-aligned' : 'neutral',
    meanResidual: Number(meanResidual(kinematicLocality, liH, n).toFixed(6)),
    meanAbsResidual: Number(meanAbs.toFixed(6)),
    nullMean: Number(mStar.toFixed(6)),
    nullSd: Number(sdStar.toFixed(6)),
    permutations: B,
    p: Number(p.toFixed(6)),
    significant,
    material,
    reordered: !!fusion.scalars.reordered,
    actionable,
    verdict: actionable
      ? (z > 0
        ? 'External activity concentrates where the model already places the mass, beyond what a displaced anchor explains, and the shift is material. The world confirms the interior.'
        : 'External activity is DRAINING where the model places the mass, beyond what a displaced anchor explains. This is the anti-aligned case \u2014 informational debt \u2014 and the only direction in which the fusion has something to say that the model did not already assume.')
      : !significant
        ? 'The externally-weighted field is indistinguishable from the same signal anchored at an arbitrary point. The world did not say anything this window.'
        : !material
          ? 'The alignment is detectable but the shift is too small to act on: statistically real, practically nil.'
          : 'The alignment is real but does not reorder the manifold, so no boundary moved. Reported, not acted on.',
    note: 'RWD is a permutation z-score of the locality field vs external exposure. It is not a price forecast, a return, or a valuation of any asset.',
  };
}

/** Covariance of the world's busy-ness with the model's density. */
function alignment(J, li, n) {
  let ml = 0, mj = 0;
  for (let i = 0; i < n; i++) { ml += li[i]; mj += J[i]; }
  ml /= n; mj /= n;
  let c = 0;
  for (let i = 0; i < n; i++) c += (J[i] - mj) * (li[i] - ml);
  return c / n;
}

function meanResidual(li, liH, n) {
  let s = 0;
  for (let i = 0; i < n; i++) s += liH[i] - li[i];
  return s / n;
}

function normalCdf(z) {
  // Abramowitz–Stegun 7.1.26
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const prob = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - prob : prob;
}

/**
 * ── Automated Hypothesis Chaining (AHC) ───────────────────────────────────
 *
 * DCQ → HPA gate → EDFP → RWD → actionable insight.
 *
 * The brief has the AHC fire when the HPA "triggers an Override (due to high
 * DCQ)". Read literally, that is a contradiction: the HPA fires on its OWN
 * optimistic score, and last release that score was shown to sit at 0.98–0.995
 * on every run precisely because it ignores DCQ. So there are two possible
 * gates, and they disagree:
 *
 *   optimistic gate  hpa.score > 0.8        fires on every run, including nulls
 *   rigorous gate    DCQ ≥ directional band   fires when the finding survived
 *
 * The chain runs on the OPTIMISTIC gate as specified — it is cheap, and the
 * point of a hypothesis generator is to generate — but every hypothesis it
 * produces is SCORED against the rigorous reading, and the chain's output
 * carries the gate that would have suppressed it. If the DCQ band is
 * "Not supported", the chain still runs and still reports, and says plainly
 * that it did so on a number the engine does not endorse. Refusing to run
 * would hide the disagreement; running it as if it were endorsed would be a
 * false claim. Naming the gap is the only honest third option.
 */
export function runAHC({
  executive, hpa, positions, locality, observation, opts = {},
}) {
  const D = { ...EDFP_DEFAULTS, ...opts };
  const steps = [];
  const chainId = `ahc-${Math.abs(hash32(String(executive.dcq) + String(observation && observation.observed_at))) .toString(16)}`;

  steps.push({
    step: 1,
    link: 'DCQ',
    detail: `DCQ ${executive.dcq.toFixed(3)} (${executive.label}); optimistic HPA score ${hpa.steps[0].detail.replace('HPA score = ', '').split(' ')[0]}`,
    endorsed: executive.band === 'supported' || executive.band === 'directional',
  });

  const fired = hpa.fired;
  steps.push({
    step: 2,
    link: 'HPA gate',
    detail: fired ? 'optimistic score above 0.8 → override requested' : 'score below gate → chain does not start',
    fired,
  });

  if (!fired) {
    return {
      schema: EDFP_SCHEMA_ID,
      chainId,
      ran: false,
      stages: steps,
      hypotheses: [],
      insight: {
        actionable: false,
        text: 'The chain did not run: the optimistic gate did not fire. Nothing to chain.',
      },
    };
  }

  // EDFP on the top candidates. The candidates come from the target list the
  // HPA built (highest LI = dense core = the most ordinary points); the chain
  // therefore predicts about the interior, and says so.
  const candidates = (hpa.targetList && hpa.targetList.points || []).slice(0, D.chainDepth);
  steps.push({
    step: 3,
    link: 'EDFP',
    detail: `T_Eco applied to ${candidates.length} candidate(s); fusion availability ${(observation && observation.streams ? Object.keys(observation.streams).length : 0)}/3 stream(s)`,
    applied: true,
  });

  const fusion = fuseLocality({ positions, locality, observation, opts });
  const rwd = realWorldDeviation({ fusion, kinematicLocality: locality, positions, opts });

  const hypotheses = candidates.map((c) => {
    const i = c.index;
    const liH = fusion.available && fusion.locality ? fusion.locality[i] : null;
    const a = fusion.available && fusion.alpha ? fusion.alpha[i] : null;
    const delta = liH !== null ? liH - locality[i] : null;
    return {
      index: i,
      rank: c.rank,
      localityKinematic: Number(locality[i].toFixed(4)),
      localityHybrid: liH !== null ? Number(liH.toFixed(4)) : null,
      exponent: a !== null ? Number(a.toFixed(4)) : null,
      delta: delta !== null ? Number(delta.toFixed(6)) : null,
      /** Predicted real-world deviation attributable to this candidate, in its
       *  own units: LI_H − LI, i.e. how much the world moved this point. */
      rwdPoint: delta !== null && rwd.nullSd > 0 ? Number((delta / rwd.nullSd).toFixed(3)) : null,
    };
  });

  steps.push({
    step: 4,
    link: 'RWD',
    detail: rwd.available
      ? `RWD ${rwd.rwd} (${rwd.direction}, p ${rwd.p}); mean|ΔLI| ${rwd.meanAbsResidual}; ${rwd.permutations} re-anchored nulls, sd ${rwd.nullSd}`
      : `RWD unavailable: ${rwd.reason}`,
    verdict: rwd.available ? rwd.verdict : null,
  });

  const gates = {
    optimisticFired: hpa.fired,
    dcqEndorsed: executive.band === 'supported' || executive.band === 'directional',
    rwdActionable: !!rwd.actionable,
  };

  // Actionability requires all three: the optimistic gate (it ran), the
  // rigorous gate (the finding survived), and the deviation gate (the world
  // moved the field by more than its noise AND reordered it).
  const actionable = gates.dcqEndorsed && gates.rwdActionable;

  steps.push({
    step: 5,
    link: 'Actionable insight',
    detail: actionable
      ? `Chain complete: ${hypotheses.length} hypothesis(es) survived both gates.`
      : blockedReason(gates),
    actionable,
  });

  return {
    schema: EDFP_SCHEMA_ID,
    chainId,
    ran: true,
    gates,
    fusion,
    rwd,
    stages: steps,
    hypotheses,
    insight: {
      actionable,
      headline: actionable
        ? 'A real-world deviation survived every gate in the chain.'
        : 'The chain ran, and stopped short of an actionable claim.',
      text: actionable
        ? buildInsight(hypotheses, rwd, fusion)
        : blockedReason(gates),
      whatThisDoesNotMean: [
        'It does not identify any address, wallet, or holder.',
        'It does not predict a price, a return, or a market direction.',
        'It is not financial advice; nothing here should move funds.',
        'It does not claim the world caused the deviation — only that an external reading moved the locality field by more than its own sampling error.',
      ],
    },
  };
}

function blockedReason(gates) {
  if (!gates.dcqEndorsed) {
    return 'Blocked at the rigorous gate: the DCQ band does not endorse acting on this run, so the chain output is a hypothesis to test, not an instruction.';
  }
  if (!gates.rwdActionable) {
    return 'Blocked at the deviation gate: the external streams moved the locality field by less than their own sampling error, or did not reorder it. There is nothing to act on.';
  }
  return 'Chain stopped before completion.';
}

function buildInsight(hypotheses, rwd, fusion) {
  const top = hypotheses.slice().sort((a, b) => Math.abs(b.rwdPoint || 0) - Math.abs(a.rwdPoint || 0))[0];
  return `External streams shifted the locality field by ${(fusion.scalars.shiftRelative * 100).toFixed(1)}% and reordered ${(fusion.scalars.reorderFraction * 100).toFixed(1)}% of sampled pairs (RWD ${rwd.rwd}, p ${rwd.p}). ` +
    `The candidate with the largest movement is index ${top.index} (LI ${top.localityKinematic} → ${top.localityHybrid}, ${top.rwdPoint} se). ` +
    'Interpretation: the interior is weighted differently by real activity than the model alone assumed. This is a statement about measurement, not about value.';
}

function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** A do-nothing observation that keeps the pipeline shaped (used by tests/UI). */
export function neutralObservation(now = new Date().toISOString()) {
  return {
    schema: EDFP_OBSERVATION_SCHEMA_ID,
    observed_at: now,
    streams: {
      transactionVelocity: { value: 1, reference: 1, unit: 'ratio' },
      sentiment: { value: 50, reference: 50, unit: 'index' },
      oracleVolatility: { value: 1, reference: 1, unit: 'ratio' },
    },
  };
}
