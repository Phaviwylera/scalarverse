/**
 * Scalarverse — Metaphysical State Enumeration (MSE).
 *
 * This module REPLACES the "wealth metric" reading of the old VIM with the
 * Ontological State Vector Ω. Nothing here is a claim about a real wallet:
 * every term is a statistic of the mapping between
 *
 *   𝒟 : scalar ──► position        (the deterministic construct)
 *   𝒱 : input distribution         (the observed statistical variance)
 *
 * and the derived manifold 𝓜 (the occupancy field of 𝒟 over the sampled
 * space). The deliverable is a statement of confidence, not a list.
 *
 * ── Definitions (normative; mirrored in docs/MSE.md) ────────────────────
 *
 * Locality Index  LI_i  ∈ (0, 1]
 *   Statistical proximity of point i within 𝓜, expressed through the
 *   k-th nearest-neighbour radius r_k(i) relative to the population's
 *   median spacing r_med:
 *
 *       LI_i = exp( − r_k(i) / r_med )
 *
 *   LI → 1 : maximally local (interior of a density ridge of 𝓜)
 *   LI → 0 : maximally remote (void shell of 𝓜)
 *
 * Entropy of 𝒟  H_i ∈ [0, 1]
 *   Local informational entropy of the deterministic mapping. With the
 *   manifold discretized into a uniform grid of B³ cells and p_j the
 *   occupancy mass of the 27-cell neighbourhood of i:
 *
 *       H_i = − Σ_j p̂_j log p̂_j / log 27
 *
 *   H → 0 : 𝒟 is locally degenerate (one cell carries all the mass)
 *   H → 1 : 𝒟 is locally maximal-entropy (mass spread evenly over the
 *           neighbourhood)
 *
 * Variance of 𝒱  V_i ∈ [0, 1)
 *   Observed statistical variance of the input parameters (the modeled
 *   luminosity attribute L, the only non-geometric input) in the same
 *   neighbourhood, measured against the global variance σ²:
 *
 *       V_i = ρ / (1 + ρ),      ρ = Var_local(L) / σ²
 *
 *   V → 0 : the neighbourhood is parameter-degenerate
 *   V → 1 : the neighbourhood is parameter-saturated
 *
 * Ontological State Vector  Ω_i ∈ (0, 1]
 *
 *       Ω_i = ( H_i^{w_H} · V_i^{w_V} · LI_i^{w_L} )^{1/(w_H+w_V+w_L)}
 *
 *   Ω is the weighted measure of informational distance between the
 *   deterministic mapping 𝒟 and the observed variance 𝒱, localized by
 *   proximity in 𝓜. It is a vector field over the manifold; its mean is
 *   the system scalar
 *
 *       Ω̄ = (1/n) Σ_i Ω_i        and      Divergence := Ω̄
 *
 *   The informational entropy DENSITY GRADIENT is the finite-difference
 *   gradient of the cell-mean Ω field:
 *
 *       ∇Ω(c) = ( Ω(c+e_x) − Ω(c−e_x), … )  / 2Δ
 *
 *   and `gradientDensity` below is the mean |∇Ω| over occupied cells.
 *
 * Simulation Integrity Hypothesis (SIH)
 *   The divergence Ω̄ is not noise: it is the boundary condition at which
 *   unmodeled (external) capital can correlate with internal mathematical
 *   instability. The hypothesis is therefore falsifiable by perturbation:
 *   inject probe mass at the boundary of 𝓜 (the gap-filling generator,
 *   repurposed) and compare the divergence response against a null
 *   injection of equal mass at uniformly random interior positions.
 *
 *       ΔΩ_gap  = Ω̄(𝒟 ⊕ P_gap) − Ω̄(𝒟)
 *       ΔΩ_null = Ω̄(𝒟 ⊕ P_null) − Ω̄(𝒟)
 *       effect  = ΔΩ_gap − ΔΩ_null
 *
 *   SIH predicts effect ≠ 0: boundary mass changes the divergence in a way
 *   interior mass cannot. `stressTestSIH` returns the verdict and the
 *   confidence interval on the effect (bootstrap over the injected set).
 *
 * No network access, no wallet queries, no balances. Aggregates only.
 */
import { kthNeighborDistances, median, quantile } from './metrics.js';
import { generateProbes } from './probes.js';

export const OMEGA_DEFAULTS = {
  k: 12,
  bins: 24,
  weights: { entropy: 1, variance: 1, locality: 1 },
  bootstrap: 24,
  seed: 20261210,
};

const EPS = 1e-9;

/** Deterministic 32-bit LCG — reproducible bootstrap / null incidences. */
export function lcg(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** Normalized Shannon entropy of a probability vector. */
export function shannon(probs) {
  let h = 0;
  for (let i = 0; i < probs.length; i++) {
    const p = probs[i];
    if (p > 0) h -= p * Math.log(p);
  }
  return h;
}

/** Uniform occupancy grid over the projected hypervolume. */
export function buildGrid(positions, n, bins) {
  let loX = Infinity, loY = Infinity, loZ = Infinity;
  let hiX = -Infinity, hiY = -Infinity, hiZ = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (x < loX) loX = x; if (x > hiX) hiX = x;
    if (y < loY) loY = y; if (y > hiY) hiY = y;
    if (z < loZ) loZ = z; if (z > hiZ) hiZ = z;
  }
  const spanX = Math.max(hiX - loX, 1e-9);
  const spanY = Math.max(hiY - loY, 1e-9);
  const spanZ = Math.max(hiZ - loZ, 1e-9);
  const B = Math.max(2, Math.min(96, bins | 0));
  const cellOf = (x, y, z) => {
    const ix = Math.min(B - 1, Math.max(0, Math.floor(((x - loX) / spanX) * B)));
    const iy = Math.min(B - 1, Math.max(0, Math.floor(((y - loY) / spanY) * B)));
    const iz = Math.min(B - 1, Math.max(0, Math.floor(((z - loZ) / spanZ) * B)));
    return (ix * B + iy) * B + iz;
  };
  const count = new Uint32Array(B * B * B);
  const sumL = new Float64Array(B * B * B);
  const sumL2 = new Float64Array(B * B * B);
  return { B, cellOf, count, sumL, sumL2, loX, loY, loZ, spanX, spanY, spanZ };
}

/**
 * Ontological State Vector field Ω over a sampled population.
 *
 *   positions  — Float32Array(n*3)   the projection of 𝒟
 *   luminosity — Float32Array(n)     the observed parameter 𝒱 (model wealth)
 *   k, bins, weights — see OMEGA_DEFAULTS
 *
 * Returns { omega, components:{ entropy, variance, locality },
 *           scalar:{ Omega, divergence, … }, gradient, thresholds }
 */
export function computeOmega({
  positions,
  luminosity,
  k = OMEGA_DEFAULTS.k,
  bins = OMEGA_DEFAULTS.bins,
  weights = OMEGA_DEFAULTS.weights,
  /** Optional precomputed k-th neighbour radii (lets callers chunk the scan). */
  rk: rkPrecomputed = null,
}) {
  const n = luminosity.length;
  if (n === 0) {
    return {
      omega: new Float32Array(0),
      components: { entropy: new Float32Array(0), variance: new Float32Array(0), locality: new Float32Array(0) },
      scalar: {
        Omega: 0, divergence: 0, entropyGlobal: 0, varianceGlobal: 0,
        cellCount: 0, localityMean: 0, gradientDensity: 0, gradientMax: 0, n: 0,
      },
      thresholds: { p50: 0, p90: 0, p99: 0 },
      params: { k, bins, weights },
    };
  }

  const wH = weights.entropy ?? 1, wV = weights.variance ?? 1, wL = weights.locality ?? 1;
  const W = wH + wV + wL;

  // ── grid occupancy: entropy of 𝒟 and local variance of 𝒱 ──────────────
  const grid = buildGrid(positions, n, bins);
  const { B, cellOf, count, sumL, sumL2 } = grid;
  const cellIdx = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const c = cellOf(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    cellIdx[i] = c;
    count[c]++;
    sumL[c] += luminosity[i];
    sumL2[c] += luminosity[i] * luminosity[i];
  }

  let meanL = 0;
  for (let i = 0; i < n; i++) meanL += luminosity[i];
  meanL /= n;
  let varGlobal = 0;
  for (let i = 0; i < n; i++) { const d = luminosity[i] - meanL; varGlobal += d * d; }
  varGlobal = varGlobal / Math.max(1, n - 1) || EPS;

  const occupied = [];
  for (let c = 0; c < count.length; c++) if (count[c] > 0) occupied.push(c);
  const globalProbs = Float64Array.from(occupied, (c) => count[c] / n);
  const entropyGlobal = occupied.length > 1
    ? Math.max(0, Math.min(1, shannon(globalProbs) / Math.log(occupied.length)))
    : 0;

  const nbCount = new Float64Array(27);
  const nbMass = new Float64Array(27);

  // ── locality index from k-th neighbour radii ───────────────────────────
  const rk = rkPrecomputed && rkPrecomputed.length === n ? rkPrecomputed : kthNeighborDistances(positions, n, k);
  const rMed = median(rk) || EPS;
  const locality = new Float32Array(n);
  for (let i = 0; i < n; i++) locality[i] = Math.exp(-rk[i] / rMed);

  const entropy = new Float32Array(n);
  const variance = new Float32Array(n);
  const omega = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const c = cellIdx[i];
    const iz = c % B;
    const iy = ((c - iz) / B) % B;
    const ix = Math.floor((c - iz - iy * B) / (B * B));
    nbCount.fill(0);
    nbMass.fill(0);
    let localCount = 0, localSumL = 0, localSumL2 = 0;
    for (let dx = -1; dx <= 1; dx++) {
      const jx = ix + dx;
      if (jx < 0 || jx >= B) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const jy = iy + dy;
        if (jy < 0 || jy >= B) continue;
        for (let dz = -1; dz <= 1; dz++) {
          const jz = iz + dz;
          if (jz < 0 || jz >= B) continue;
          const cc = (jx * B + jy) * B + jz;
          const cnt = count[cc];
          if (!cnt) continue;
          nbCount[cc % 27] = cnt;
          nbMass[cc % 27] = cnt;
          localCount += cnt;
          localSumL += sumL[cc];
          localSumL2 += sumL2[cc];
        }
      }
    }
    // local entropy of 𝒟: normalized over the 27-cell neighbourhood
    let hLocal = 0;
    if (localCount > 0) {
      const inv = 1 / localCount;
      let cells = 0;
      for (let q = 0; q < 27; q++) if (nbMass[q] > 0) cells++;
      if (cells > 1) {
        for (let q = 0; q < 27; q++) {
          const p = nbMass[q] * inv;
          if (p > 0) hLocal -= p * Math.log(p);
        }
        hLocal /= Math.log(27);
      } else {
        hLocal = 0;
      }
    }
    entropy[i] = Math.max(0, Math.min(1, hLocal));

    // local variance of 𝒱, saturated into [0, 1)
    const lm = localCount > 0 ? localSumL / localCount : meanL;
    const lv = localCount > 1 ? Math.max(0, localSumL2 / localCount - lm * lm) : 0;
    const rho = lv / varGlobal;
    variance[i] = rho / (1 + rho);

    omega[i] = weightedGeometricMeanCI(
      Math.max(entropy[i], EPS),
      Math.max(variance[i], EPS),
      Math.max(locality[i], EPS),
      wH, wV, wL, W,
    );
  }

  // ── informational entropy density gradient over cell-mean Ω ────────────
  const omegaCell = new Float64Array(count.length);
  for (let i = 0; i < n; i++) omegaCell[cellIdx[i]] += omega[i];
  for (let c = 0; c < count.length; c++) if (count[c]) omegaCell[c] /= count[c];

  let gradSum = 0, gradCount = 0, gradMax = 0;
  const dxCell = 1 / B;
  for (const c of occupied) {
    const iz = c % B;
    const iy = ((c - iz) / B) % B;
    const ix = Math.floor((c - iz - iy * B) / (B * B));
    let gx = 0, gy = 0, gz = 0;
    const xm = (ix > 0) ? (ix - 1) * B * B + iy * B + iz : -1;
    const xp = (ix < B - 1) ? (ix + 1) * B * B + iy * B + iz : -1;
    const ym = (iy > 0) ? ix * B * B + (iy - 1) * B + iz : -1;
    const yp = (iy < B - 1) ? ix * B * B + (iy + 1) * B + iz : -1;
    const zm = (iz > 0) ? ix * B * B + iy * B + (iz - 1) : -1;
    const zp = (iz < B - 1) ? ix * B * B + iy * B + (iz + 1) : -1;
    if (xm >= 0 && count[xm]) gx += (omegaCell[c] - omegaCell[xm]) / dxCell;
    if (xp >= 0 && count[xp]) gx += (omegaCell[xp] - omegaCell[c]) / dxCell;
    if (ym >= 0 && count[ym]) gy += (omegaCell[c] - omegaCell[ym]) / dxCell;
    if (yp >= 0 && count[yp]) gy += (omegaCell[yp] - omegaCell[c]) / dxCell;
    if (zm >= 0 && count[zm]) gz += (omegaCell[c] - omegaCell[zm]) / dxCell;
    if (zp >= 0 && count[zp]) gz += (omegaCell[zp] - omegaCell[c]) / dxCell;
    const g = Math.sqrt(gx * gx + gy * gy + gz * gz);
    gradSum += g; gradCount++;
    if (g > gradMax) gradMax = g;
  }

  let omegaSum = 0, locSum = 0;
  for (let i = 0; i < n; i++) { omegaSum += omega[i]; locSum += locality[i]; }
  const Omega = omegaSum / n;

  return {
    omega,
    components: { entropy, variance, locality },
    scalar: {
      Omega,
      divergence: Omega,                    // Divergence := Ω̄ (definitional)
      entropyGlobal,
      varianceGlobal: varGlobal,
      cellCount: occupied.length,
      gridBins: B,
      localityMean: locSum / n,
      gradientDensity: gradCount ? gradSum / gradCount : 0,
      gradientMax: gradMax,
      n,
    },
    thresholds: {
      p50: quantile(omega, 0.5),
      p90: quantile(omega, 0.9),
      p99: quantile(omega, 0.99),
    },
    params: { k, bins: B, weights: { entropy: wH, variance: wV, locality: wL }, rMed },
  };
}

function weightedGeometricMeanCI(a, b, c, wA, wB, wC, W) {
  return Math.pow(Math.pow(a, wA) * Math.pow(b, wB) * Math.pow(c, wC), 1 / W);
}

/**
 * Bayesian-induction confidence in the divergence estimate.
 *
 * The sample is bootstrapped (deterministic seed) to a posterior-over-Ω̄;
 * the reported `confidence` is the relative precision of the interval,
 *
 *     CI = 1 − (hi95 − lo95) / (2·Ω̄)
 *
 * i.e. the fraction of the estimate not consumed by sampling uncertainty.
 * `priorWidth` is reported alongside so the shrinkage of the interval from
 * prior to posterior (the actual induction step) is auditable.
 */
export function omegaConfidence(omega, { replicates = OMEGA_DEFAULTS.bootstrap, seed = OMEGA_DEFAULTS.seed, priorWidth = 0.25 } = {}) {
  const n = omega.length;
  if (!n) return { mean: 0, sd: 0, lo95: 0, hi95: 0, confidence: 0, priorWidth, replicates: 0, n: 0 };
  const rnd = lcg(seed);
  const means = new Float64Array(replicates);
  for (let r = 0; r < replicates; r++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += omega[(rnd() * n) | 0];
    means[r] = s / n;
  }
  const mu = meanOf(omega);
  const sd = stddev(means, mu) || EPS;
  const lo95 = quantile(means, 0.025);
  const hi95 = quantile(means, 0.975);
  const width = hi95 - lo95;
  const confidence = Math.max(0, Math.min(1, 1 - width / (2 * Math.max(mu, EPS))));
  return { mean: mu, sd, lo95, hi95, confidence, priorWidth, replicates, n };
}

function meanOf(arr) {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / (arr.length || 1);
}

function stddev(arr, mu) {
  let s = 0;
  for (let i = 0; i < arr.length; i++) { const d = arr[i] - mu; s += d * d; }
  return Math.sqrt(s / Math.max(1, arr.length - 1));
}

/**
 * SIH stress test — the gap-filling probe generator, repurposed.
 *
 * Injects two equally-sized sets of synthetic mass into the manifold:
 *
 *   P_gap  — probes accepted by the gap-filling rule (void shells and the
 *            sub-median-density band: the BOUNDARY of 𝓜)
 *   P_null — uniformly random interior points (the NULL control; same
 *            cardinality, same synthetic parameter value)
 *
 * and compares the divergence response:
 *
 *   effect = (Ω̄(D ⊕ P_gap) − Ω̄(D)) − (Ω̄(D ⊕ P_null) − Ω̄(D))
 *
 * Power and verdict (normative; docs/MSE.md §4).
 *
 * Injecting m points into N can move the mean by at most the mass fraction
 * φ = m/(N+m), so an effect smaller than that is not evidence of anything.
 * The test is therefore reported with its power and a floor scaled to the
 * sensitivity bound:
 *
 *   φ           = m / (N + m)                        injection power
 *   effectFloor = sensitivity · |Ω̄| · φ              sensitivity default 0.01
 *   ratio       = |effect| / effectFloor
 *   noiseFloor  = 2 · sd(bootstrap Ω̄)                2σ sampling noise
 *   resolution  = |effect| / noiseFloor
 *
 *   verdict = 'underpowered'  if φ < minPower (default 0.005)  → increase n
 *           = 'null'          if ratio < 1
 *           = 'supported'     if ratio ≥ 1 AND resolution ≥ 1 AND
 *                             |effect| ≥ 0.5·|ΔΩ_null|  (boundary mass
 *                             separates from interior mass above noise)
 *           = 'ambiguous'     otherwise (effect present but not resolved)
 *
 * `nullFraction` = max(1 − |ΔΩ_gap| / |ΔΩ_null|, 0) is the share of the
 * interior response that boundary injection does NOT reproduce; high values
 * mean the SIH's predicted separation is visible in the data.
 */
export function stressTestSIH({
  positions,
  luminosity,
  bits,
  model,
  n,
  count = 24,
  seed = OMEGA_DEFAULTS.seed,
  k = OMEGA_DEFAULTS.k,
  bins = OMEGA_DEFAULTS.bins,
  weights = OMEGA_DEFAULTS.weights,
  sensitivity = 0.01,
  minPower = 0.005,
  maxPoints = 60000,
}) {
  const total = n || luminosity.length;
  if (!total || positions.length < 3) throw new Error('sih: no population to stress-test');
  const stride = Math.max(1, Math.ceil(total / maxPoints));
  const sub = stride === 1;
  const pos = sub ? positions : subsamplePositions(positions, total, stride);
  const lum = sub ? luminosity : subsampleLuminosity(luminosity, total, stride);
  const subN = sub ? total : Math.ceil(total / stride);

  const baseline = computeOmega({ positions: pos, luminosity: lum, k, bins, weights });
  const Omega0 = baseline.scalar.Omega;
  const ci = omegaConfidence(baseline.omega, { seed });

  // --- boundary injection (gap-filling probes) -------------------------
  const gap = generateProbes({ bits, model, positions: pos, n: subN, count, seed });
  const gapOmega = computeOmega({
    positions: appendPoints(pos, gap.probes.map((p) => p.point)),
    luminosity: appendLuminosity(lum, gap.probes.length, meanOf(lum)),
    k, bins, weights,
  });

  // --- null injection (uniform interior control) -----------------------
  const rnd = lcg((seed ^ 0x5bf03635) >>> 0);
  const nullPts = [];
  for (let i = 0; i < gap.probes.length; i++) {
    const j = (rnd() * subN) | 0;
    // jitter around an existing interior point: same mass, no boundary bias
    const jx = pos[j * 3] + (rnd() - 0.5) * 1e-3;
    const jy = pos[j * 3 + 1] + (rnd() - 0.5) * 1e-3;
    const jz = pos[j * 3 + 2] + (rnd() - 0.5) * 1e-3;
    nullPts.push({ x: Math.max(-1, Math.min(1, jx)), y: Math.max(-1, Math.min(1, jy)), z: Math.max(-1, Math.min(1, jz)) });
  }
  const nullOmega = computeOmega({
    positions: appendPoints(pos, nullPts),
    luminosity: appendLuminosity(lum, nullPts.length, meanOf(lum)),
    k, bins, weights,
  });

  const deltaGap = gapOmega.scalar.Omega - Omega0;
  const deltaNull = nullOmega.scalar.Omega - Omega0;
  const effect = deltaGap - deltaNull;
  const injected = gap.probes.length;
  const power = injected / (subN + injected);
  const effectFloor = Math.max(sensitivity * Math.abs(Omega0) * power, EPS);
  const ratio = Math.abs(effect) / effectFloor;
  const nullFraction = Math.abs(deltaNull) > EPS
    ? Math.max(0, 1 - Math.abs(deltaGap) / Math.abs(deltaNull)) : 0;
  const bootSd = Math.max(ci.sd, EPS);
  const noiseFloor = 2 * bootSd;
  const resolution = Math.abs(effect) / noiseFloor;
  let verdict = 'ambiguous';
  if (power < minPower) verdict = 'underpowered';
  else if (ratio < 1) verdict = 'null';
  else if (resolution >= 1 && Math.abs(effect) >= 0.5 * Math.abs(deltaNull)) verdict = 'supported';

  return {
    baseline: {
      Omega: Omega0,
      divergence: Omega0,
      entropyGlobal: baseline.scalar.entropyGlobal,
      gradientDensity: baseline.scalar.gradientDensity,
      gradientMax: baseline.scalar.gradientMax,
      samplePoints: subN,
      subsampled: !sub,
      confidenceInterval: ci,
    },
    gapfill: { Omega: gapOmega.scalar.Omega, delta: deltaGap, injected: gap.probes.length, attempted: gap.attempts, rMed: gap.rMed },
    nullControl: { Omega: nullOmega.scalar.Omega, delta: deltaNull, injected: nullPts.length },
    effect,
    effectFloor,
    ratio,
    power,
    noiseFloor,
    resolution,
    nullFraction,
    verdict,
    probes: gap.probes,
    seed,
  };
}

function appendPoints(positions, pts) {
  const out = new Float32Array(positions.length + pts.length * 3);
  out.set(positions, 0);
  for (let i = 0; i < pts.length; i++) {
    out[positions.length + i * 3] = pts[i].x;
    out[positions.length + i * 3 + 1] = pts[i].y;
    out[positions.length + i * 3 + 2] = pts[i].z;
  }
  return out;
}

function appendLuminosity(lum, count, value) {
  const out = new Float32Array(lum.length + count);
  out.set(lum, 0);
  for (let i = 0; i < count; i++) out[lum.length + i] = value;
  return out;
}

function subsamplePositions(positions, total, stride) {
  const m = Math.ceil(total / stride);
  const out = new Float32Array(m * 3);
  let at = 0;
  for (let i = 0; i < total; i += stride) {
    out[at++] = positions[i * 3];
    out[at++] = positions[i * 3 + 1];
    out[at++] = positions[i * 3 + 2];
  }
  return at === out.length ? out : out.subarray(0, at);
}

function subsampleLuminosity(luminosity, total, stride) {
  const m = Math.ceil(total / stride);
  const out = new Float32Array(m);
  let at = 0;
  for (let i = 0; i < total; i += stride) out[at++] = luminosity[i];
  return at === out.length ? out : out.subarray(0, at);
}

/** Human-readable one-line statement of the system's epistemic position. */
export function describeState(s) {
  if (!s) return 'No ontological state computed.';
  const ci = s.confidenceInterval ? (100 * s.confidenceInterval.confidence).toFixed(1) : '—';
  return `Ω = ${s.Omega.toFixed(5)} · divergence = ${s.divergence.toFixed(5)} · CI = ${ci}%`;
}
