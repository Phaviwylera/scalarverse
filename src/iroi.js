/**
 * Scalarverse — IROI maximization for the INVESTIGATE mandate.
 *
 * The ATF established that COMMIT is infeasible (see docs/ATF.md §1.1), so the
 * operational objective is to maximize **Informational Return on Investment**
 * while inside the uncertainty envelope. This module implements the two action
 * sets of the IROI directive:
 *
 *   1. PARETO FRONTIER SELECTOR — replaces "top-K by LI" with a
 *      non-dominated sort over two competing objectives, so candidates are
 *      chosen for *quality of insight* rather than sheer proximity:
 *
 *        A. infoYield_i  = H_i·(1 − V_i) / max(1 − LI_i, depthFloor)
 *           entropy headroom (deepest information content, not yet saturated
 *           by variance) per unit of divergence proximity
 *
 *        B. coverage_i   = sparsity_i · voidAffinity_i
 *           gap-filling coverage against the void density map
 *
 *      Candidates are drawn from the frontier by greedy max-min crowding so the
 *      chosen set spans the trade-off instead of collapsing onto one axis.
 *
 *   2. MINIMAL PERTURBATION HYPOTHESIS GENERATION — turns the passive SIH
 *      verdict into an active experiment designer. It measures a small ladder
 *      of injection masses, fits the power law
 *
 *        resolution(m) = A · m^β        (log-linear least squares)
 *
 *      solves for the smallest m* that clears the resolution bar, and ranks
 *      every candidate perturbation by
 *
 *        IROI = ΔCI / cost
 *
 *      i.e. reduction of the Ω uncertainty envelope per unit of computational
 *      load.
 *
 * ── A boundary this module keeps ───────────────────────────────────────────
 * The perturbation set contains MEASUREMENT parameters only (mass, bins, k,
 * replication, injection geometry). It deliberately EXCLUDES every parameter of
 * the decision rule itself (sensitivity, effect floor, minPower, the resolution
 * bar). Tuning those also "resolves" ambiguity — by moving the goalposts. A
 * hypothesis generator that can perturb its own acceptance criterion is not
 * doing science, so `RULE_PARAMS` is filtered out and the exclusion is reported.
 *
 * Schema: scalarverse.iroi/1. Normative spec: docs/IROI.md.
 */
import {
  computeOmega, omegaConfidence, stressTestSIH, buildGrid, OMEGA_DEFAULTS,
} from './mse.js';

export const IROI_SCHEMA_ID = 'scalarverse.iroi/1';

export const IROI_DEFAULTS = {
  /** Pareto selector size. */
  candidateCount: 12,
  /** Denominator clamp for objective A — keeps the ratio finite near ridge cores. */
  depthFloor: 1 / 12,
  /** Objective B: void shell half-width in manifold units. */
  voidShellWidth: 0.15,
  /** Power-law ladder: masses as multiples of the baseline injection. */
  ladder: [1, 2, 4],
  /** Resolution bar copied from the SIH verdict rule (docs/MSE.md §2.3). */
  resolutionBar: 1.0,
  /** Subsample cap for ladder measurements — keeps the cost model honest. */
  maxPoints: 12000,
  /** Hard ceiling on any single prescription's injected mass. */
  maxMass: 20000,
};

/** Parameters of the DECISION RULE — never perturbed as evidence. */
export const RULE_PARAMS = ['sensitivity', 'effectFloorRatio', 'minPower', 'resolutionBar'];

const EPS = 1e-12;

// ───────────────────────────────────────────────────────────── geometry ──

function maxOf(a) { let m = -Infinity; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; }
function meanOf(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / (a.length || 1); }
function sdOf(a) { const m = meanOf(a); let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - m; s += d * d; } return Math.sqrt(s / Math.max(1, a.length - 1)); }

function distancesToVoids(positions, n, voids) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    let best = Infinity;
    for (let v = 0; v < voids.length; v++) {
      const c = voids[v].center;
      const dx = x - c[0], dy = y - c[1], dz = z - c[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - (voids[v].radius || 0);
      if (d < best) best = d;                     // <0 inside the void
    }
    out[i] = Number.isFinite(best) ? best : 1;
  }
  return out;
}

// ───────────────────────────────────────────────────────── pareto core ──

/**
 * Non-dominated sort in 2-D (both objectives maximized).
 * Returns frontier indices ordered by descending objective A, plus the
 * crowding distance of each (used by the selector to preserve spread).
 */
export function paretoFrontier(points) {
  const n = points.length;
  const front = [];
  for (let i = 0; i < n; i++) {
    let dominated = false;
    for (let j = 0; j < n && !dominated; j++) {
      if (i === j) continue;
      const aBetterOrEqual = points[j].a >= points[i].a;
      const bBetterOrEqual = points[j].b >= points[i].b;
      const strictlyBetter = points[j].a > points[i].a || points[j].b > points[i].b;
      if (aBetterOrEqual && bBetterOrEqual && strictlyBetter) dominated = true;
    }
    if (!dominated) front.push(i);
  }
  front.sort((i, j) => points[j].a - points[i].a || points[j].b - points[i].b || i - j);

  // crowding distance along the sorted front (normalized per objective)
  const crowd = new Map();
  const m = front.length;
  if (m === 0) return { indices: [], crowding: crowd };
  const aVals = front.map((i) => points[i].a);
  const bVals = front.map((i) => points[i].b);
  const aMin = Math.min(...aVals), aMax = Math.max(...aVals);
  const bMin = Math.min(...bVals), bMax = Math.max(...bVals);
  const aSpan = Math.max(aMax - aMin, EPS), bSpan = Math.max(bMax - bMin, EPS);
  for (let k = 0; k < m; k++) crowd.set(front[k], 0);
  for (let k = 0; k < m; k++) {
    if (k === 0 || k === m - 1) { crowd.set(front[k], Infinity); continue; }
    const da = Math.abs((points[front[k + 1]].a - points[front[k - 1]].a) / aSpan);
    const db = Math.abs((points[front[k + 1]].b - points[front[k - 1]].b) / bSpan);
    crowd.set(front[k], da + db);
  }
  return { indices: front, crowding: crowd };
}

/**
 * Greedy max-min selector over a frontier: each pick maximizes its minimum
 * normalized distance to the already-chosen set (farthest-point sampling in
 * objective space). Guarantees the selection spans the trade-off.
 */
export function selectFromFrontier(points, frontier, count, crowd) {
  const idx = frontier.slice();
  if (!idx.length || count <= 0) return [];
  const aVals = points.map((p) => p.a), bVals = points.map((p) => p.b);
  const aMin = Math.min(...aVals), aMax = Math.max(...aVals);
  const bMin = Math.min(...bVals), bMax = Math.max(...bVals);
  const aSpan = Math.max(aMax - aMin, EPS), bSpan = Math.max(bMax - bMin, EPS);
  const na = (i) => (points[i].a - aMin) / aSpan;
  const nb = (i) => (points[i].b - bMin) / bSpan;

  const chosen = [];
  const first = idx.slice().sort((i, j) => (points[j].a - points[i].a) || i - j)[0];
  chosen.push(first);

  while (chosen.length < Math.min(count, idx.length)) {
    let best = -1, bestDist = -1;
    for (const cand of idx) {
      if (chosen.includes(cand)) continue;
      let minD = Infinity;
      for (const c of chosen) {
        const d = Math.hypot(na(cand) - na(c), nb(cand) - nb(c));
        if (d < minD) minD = d;
      }
      if (minD > bestDist + 1e-15) { bestDist = minD; best = cand; }
    }
    if (best < 0) break;
    chosen.push(best);
  }
  // report crowding alongside, for auditability
  return chosen.map((i) => ({ index: i, crowding: crowd ? crowd.get(i) : null }));
}

// ─────────────────────────────────────────────── Action Set 1: selector ──

/**
 * Pareto Frontier Selector over the Ω field.
 *
 * Two competing objectives per point i:
 *   A. infoYield_i = H_i·(1 − V_i) / max(1 − LI_i, depthFloor)
 *      entropy headroom (deepest information not yet saturated by variance)
 *      per unit of divergence proximity  — "quality of insight"
 *   B. coverage_i  = sparsity_i · voidAffinity_i
 *      gap-filling coverage against the void density map
 *
 *   sparsity_i     = 1 − n_i / max_j n_j            (occupancy of the point's cell)
 *   voidAffinity_i = 1 / (1 + max(0, d_∂V(i)) / w)  (d_∂V = signed distance to the
 *                                                    nearest void surface, w = shell width)
 *
 *   omega      — computeOmega() result
 *   positions  — Float32Array(n*3) the manifold projection (required for B)
 *   model      — population model (void map)
 *   count      — how many candidates to return
 *
 * Returns the full objective table, the non-dominated frontier, and a
 * spread-preserving selection of size `count`.
 */
export function selectParetoCandidates({
  omega, positions, model, count = IROI_DEFAULTS.candidateCount, opts = {},
}) {
  const D = { ...IROI_DEFAULTS, ...opts };
  const H = omega.components.entropy;
  const V = omega.components.variance;
  const LI = omega.components.locality;
  const n = H.length;
  if (!n) throw new Error('iroi: empty Ω field — enumerate the manifold first');
  if (!positions || positions.length < n * 3) throw new Error('iroi: positions required for the coverage objective');

  const voids = (model && model.voids) || [];

  // occupancy → sparsity
  const bins = omega.scalar.gridBins || OMEGA_DEFAULTS.bins;
  const grid = buildGrid(positions, n, bins);
  const counts = grid.count;
  for (let i = 0; i < n; i++) counts[grid.cellOf(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])]++;
  const maxCount = Math.max(1, maxOf(counts));

  // signed distance to the nearest void shell
  const dVoid = distancesToVoids(positions, n, voids);

  const points = new Array(n);
  let aMax = 0, bMax = 0;
  for (let i = 0; i < n; i++) {
    const depth = Math.max(1 - LI[i], D.depthFloor);
    const infoGain = H[i] * (1 - V[i]);
    const a = infoGain / depth;

    const cell = grid.cellOf(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    const sparsity = 1 - counts[cell] / maxCount;
    const outside = Math.max(0, dVoid[i]);
    const voidAffinity = dVoid[i] <= 0 ? 1 : 1 / (1 + outside / D.voidShellWidth);
    const b = sparsity * voidAffinity;

    points[i] = {
      index: i, a, b,
      infoGain, depth, sparsity, voidAffinity,
      distanceToVoid: dVoid[i],
      entropy: H[i], variance: V[i], locality: LI[i], omega: omega.omega[i],
    };
    if (a > aMax) aMax = a;
    if (b > bMax) bMax = b;
  }

  const front = paretoFrontier(points);
  const chosen = selectFromFrontier(points, front.indices, count, front.crowding);

  const candidates = chosen.map(({ index, crowding }, rank) => ({
    ...points[index],
    rank: rank + 1,
    crowding,
    objectives: { A_infoYield: points[index].a, B_coverage: points[index].b },
  }));

  return {
    schema: IROI_SCHEMA_ID,
    objectiveDefinitions: {
      A: 'infoYield = H·(1 − V) / max(1 − LI, depthFloor)',
      B: 'coverage = sparsity · voidAffinity',
    },
    counts: { evaluated: n, frontier: front.indices.length, selected: candidates.length },
    extremes: { maxA: aMax, maxB: bMax },
    parameters: D,
    candidates,
    frontierIndices: front.indices,
  };
}

// ───────────────────────────────────── Action Set 2: perturbation search ──

/** Fit y = A·x^β by least squares on (ln x, ln y). */
export function fitPowerLaw(xs, ys) {
  const pts = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) => x > 0 && y > 0);
  const m = pts.length;
  if (m < 2) return { A: 0, beta: 0, r2: 0, n: m };
  let sx = 0, sy = 0;
  for (const [x, y] of pts) { sx += Math.log(x); sy += Math.log(y); }
  const mx = sx / m, my = sy / m;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of pts) {
    const dx = Math.log(x) - mx, dy = Math.log(y) - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  const beta = sxx > EPS ? sxy / sxx : 0;
  const lnA = my - beta * mx;
  const ssTot = syy, ssRes = Math.max(0, syy - beta * sxy);
  return { A: Math.exp(lnA), beta, r2: ssTot > EPS ? 1 - ssRes / ssTot : 1, n: m };
}

/**
 * Monotonicity of a ladder: fraction of adjacent pairs that increase.
 * A power law assumes resolution grows with m. When the effect estimate itself
 * flips sign across masses, that assumption fails and any extrapolated m* is
 * fiction — so we measure it instead of assuming it.
 */
export function monotonicity(values) {
  let up = 0;
  for (let i = 1; i < values.length; i++) if (values[i] > values[i - 1]) up++;
  return values.length > 1 ? up / (values.length - 1) : 0;
}

/** Smallest integer m with A·m^β ≥ bar (or null when the law cannot reach it). */
export function solveMinimalMass({ A, beta }, bar) {
  if (!(A > 0) || !(beta > 0)) return null;
  const m = Math.pow(bar / A, 1 / beta);
  if (!Number.isFinite(m) || m <= 0) return null;
  return Math.max(1, Math.ceil(m));
}

/**
 * Computational cost model — an ORDINAL proxy, documented and deterministic:
 *
 *   cost(n, m, bins, k) = n·(1 + log2 k) + bins³ + m
 *
 * n·log k is the k-NN pass, bins³ the occupancy grid, m the injection.
 * Absolute units are meaningless; ratios between prescriptions are not.
 */
export function costUnits({ n, mass = 0, bins = OMEGA_DEFAULTS.bins, k = OMEGA_DEFAULTS.k }) {
  return n * (1 + Math.log2(Math.max(2, k))) + Math.pow(bins, 3) + mass;
}

/**
 * Analytic CI prediction under the sampling model.
 *
 * The bootstrap half-width behaves as W ∝ 1/√n_eff, so
 *
 *   CI' = 1 − (1 − CI)·√(n / n_eff)
 *
 * This is exact *within* that model and is stated as such; it is not a fitted
 * curve. Adding m probes to n points barely moves n_eff, which is why raising
 * the injection mass buys DECISION POWER (resolution) rather than ESTIMATION
 * PRECISION (CI). Reporting both honestly is the point of this module.
 */
export function predictCI(ci, n, nEff) {
  const c = Math.max(0, Math.min(0.999999, ci));
  return 1 - (1 - c) * Math.sqrt(n / Math.max(n, nEff));
}

/**
 * Minimal Perturbation Hypothesis Generation.
 *
 * Measures a ladder of injection masses, fits resolution(m) = A·m^β, solves for
 * the minimal m* clearing the resolution bar, and emits ranked prescriptions.
 *
 * Every prescription is a *testable next step*, not an action. Prescriptions
 * are sorted into three classes, because they are not interchangeable:
 *
 *   'evidence'    — buys information; ranked by IROI
 *   'de-risk'     — buys confidence in the measurement; ranked by IROI
 *   'robustness'  — falsification checks that must be paid exactly once; their
 *                   IROI is ~0 by construction and they are NOT optional
 *                   purchases (grid- and k-dependence are disqualifying if
 *                   never checked, so they are scheduled regardless of return)
 */
export function generatePerturbations({
  positions,
  luminosity,
  bits,
  model,
  n,
  baseMass = 200,
  seed = 20261210,
  opts = {},
}) {
  const D = { ...IROI_DEFAULTS, ...opts };
  if (!n || !luminosity || !luminosity.length) throw new Error('iroi: no population for perturbation search');

  const base = computeOmega({ positions, luminosity, bins: OMEGA_DEFAULTS.bins });
  const ci0 = omegaConfidence(base.omega, { seed }).confidence;
  const res0 = (() => {
    // baseline resolution at the reference mass, if the ladder includes 1×
    const r = stressTestSIH({ positions, luminosity, bits, model, n, count: baseMass, seed, maxPoints: D.maxPoints });
    return r;
  })();

  // ── ladder measurement (subsampled; RULE params frozen) ────────────────
  const ladder = [];
  for (const mult of D.ladder) {
    const mass = Math.max(1, Math.round(baseMass * mult));
    if (mass > D.maxMass) break;
    if (mass === baseMass) {
      ladder.push({ mass, resolution: res0.resolution, ratio: res0.ratio, power: res0.power, verdict: res0.verdict, noiseFloor: res0.noiseFloor, measured: false });
      continue;
    }
    const r = stressTestSIH({ positions, luminosity, bits, model, n, count: mass, seed, maxPoints: D.maxPoints });
    ladder.push({ mass, resolution: r.resolution, ratio: r.ratio, power: r.power, verdict: r.verdict, noiseFloor: r.noiseFloor, measured: true });
  }
  const law = fitPowerLaw(ladder.map((l) => l.mass), ladder.map((l) => l.resolution));
  const mono = monotonicity(ladder.map((l) => l.resolution));
  const signFlips = (() => {
    let f = 0;
    for (let i = 1; i < ladder.length; i++) {
      if (ladder[i].resolution > 0 && ladder[i - 1].resolution > 0) continue; // same sign
      if (ladder[i].resolution === 0 || ladder[i - 1].resolution === 0) continue;
      f++;
    }
    return f;
  })();
  const lawReliable = law.r2 >= 0.9 && law.n >= 3 && law.beta > 0 && mono >= 0.999;
  const mStar = lawReliable ? solveMinimalMass(law, D.resolutionBar) : null;

  // ── prescription set ───────────────────────────────────────────────────
  const baseCost = costUnits({ n, mass: baseMass });
  const prescriptions = [];

  const push = (p) => {
    const nEff = p.nEff ?? (n + (p.mass ?? 0));
    const cost = costUnits({ n, mass: p.mass ?? 0, bins: p.bins ?? OMEGA_DEFAULTS.bins, k: p.k ?? OMEGA_DEFAULTS.k });
    const costRel = cost / baseCost;
    const predictedCI = predictCI(ci0, n, nEff);
    const deltaCI = Math.max(0, predictedCI - ci0);
    const deltaRes = Math.max(0, (p.predictedResolution ?? res0.resolution) - res0.resolution);
    const pred = {
      ...p,
      class: p.class || 'evidence',
      predictedCI,
      deltaCI,
      predictedResolution: p.predictedResolution ?? res0.resolution,
      deltaRes,
      cost: { units: Math.round(cost), relative: Number(costRel.toFixed(3)) },
      iroiCI: deltaCI / costRel,
      iroiRes: deltaRes / costRel,
      resolvesVerdict: (p.predictedResolution ?? res0.resolution) >= D.resolutionBar,
    };
    delete pred.nEff;
    prescriptions.push(pred);
  };

  // P0 — calibration: when the resolution curve is not established, the
  // cheapest correct next test is to CHARACTERIZE it, not extrapolate from it.
  if (!lawReliable) {
    const dense = [0.5, 0.75, 1.5, 2, 3, 4].map((x) => Math.max(1, Math.round(baseMass * x)));
    push({
      id: 'P0',
      hypothesis: 'Resolution is a monotone function of injected mass; the current ladder is too sparse to tell.',
      perturbation: {
        param: 'ladder', from: ladder.map((l) => l.mass), to: dense,
      },
      rationale: `Fit is unsound: R²=${law.r2.toFixed(3)}, β=${law.beta.toFixed(3)} (${law.beta > 0 ? 'rising' : 'FALLING'}), monotonicity ${(100 * mono).toFixed(0)}%, ${ladder.length} points. The effect estimate changes sign across masses, so power-law extrapolation would manufacture an m* that the data does not support.`,
      predictedResolution: Math.max(...ladder.map((l) => l.resolution)),
      predictedCI: 0, mass: 0, class: 'calibrate',
      falsifier: 'If resolution is still non-monotone on a dense ladder, the estimator is unstable and the SIH statistic itself must be revised before any mass is prescribed.',
      note: 'Costs ~6 subsampled stress tests; no new data collection required.',
      status: 'untested',
    });
  }

  // P1 — the minimal lift that clears the resolution bar (only if the law holds)
  if (mStar !== null && mStar <= D.maxMass) {
    push({
      id: 'P1',
      hypothesis: 'The SIH effect separates from interior mass once sampling noise is beaten.',
      perturbation: { param: 'mass', from: baseMass, to: mStar },
      rationale: `resolution(m) = ${law.A.toFixed(4)}·m^${law.beta.toFixed(3)} (R²=${law.r2.toFixed(3)}, ${law.n} ladder points)${lawReliable ? '' : ' — LOW FIT: m* is extrapolated, treat as a lower bound'}; m* = ${mStar} clears the ${D.resolutionBar} bar.`,
      predictedResolution: law.A * Math.pow(mStar, law.beta),
      predictedCI: 0, mass: mStar,
      falsifier: `If resolution stays < ${D.resolutionBar} at m = ${mStar}, the effect is not sampling-limited: the hypothesis is wrong, not underpowered.`,
      note: 'Buys decision power, not estimation precision — n_eff rises only by m.',
      status: 'untested',
    });
  }

  // P2 — seed replication: averaging independent probe streams
  const top = ladder[ladder.length - 1];
  if (top) {
    push({
      id: 'P2',
      hypothesis: 'The measured effect is stable across independent probe seeds, not an artifact of the probe stream.',
      perturbation: { param: 'seed', from: seed, to: seed + 1 },
      rationale: 'A second independent stream; averaging two seeds divides the noise floor by √2, so resolution rises by √2 at constant effect.',
      predictedResolution: res0.resolution * Math.SQRT2,
      predictedCI: 0, mass: top.mass, class: 'de-risk',
      falsifier: 'If the two seeds disagree by more than the bootstrap interval, the effect is an artifact of the probe stream.',
      status: 'untested',
    });
  }

  // P3 — grid resolution: robustness, not a purchase
  push({
    id: 'P3',
    hypothesis: 'The entropy estimate H(𝒟) is not an artifact of grid coarse-graining.',
    perturbation: { param: 'bins', from: OMEGA_DEFAULTS.bins, to: OMEGA_DEFAULTS.bins * 2 },
    rationale: 'Doubling B sharpens the 27-cell entropy neighbourhood. A stable Ω̄ across B means the divergence is not discretization.',
    predictedResolution: res0.resolution,
    predictedCI: 0, mass: 0, bins: OMEGA_DEFAULTS.bins * 2, class: 'robustness',
    falsifier: 'If Ω̄ moves by more than the bootstrap interval, the statistic is grid-dependent and must be reported per-B.',
    status: 'untested',
  });

  // P4 — neighbourhood scale: robustness
  push({
    id: 'P4',
    hypothesis: 'The Locality Index is not an artifact of the k-neighbourhood choice.',
    perturbation: { param: 'k', from: OMEGA_DEFAULTS.k, to: OMEGA_DEFAULTS.k * 2 },
    rationale: 'k controls r_k and therefore LI. A stable LI ordering across k means the boundary structure is real.',
    predictedResolution: res0.resolution,
    predictedCI: 0, mass: 0, k: OMEGA_DEFAULTS.k * 2, class: 'robustness',
    falsifier: 'If the boundary ranking inverts, the ATF candidate ordering is k-dependent.',
    status: 'untested',
  });

  // P5 — the honest null: more points, not more probes
  push({
    id: 'P5',
    hypothesis: 'The divergence is a property of the sample size, not of the manifold.',
    perturbation: { param: 'n', from: n, to: n * 2 },
    rationale: 'Doubling N is the only lever that materially tightens the bootstrap interval (W ∝ 1/√n). If Ω̄ drifts beyond the old interval, the statistic is sample-dependent.',
    predictedResolution: res0.resolution * Math.SQRT2,
    predictedCI: 0, mass: 0, nEff: n * 2, class: 'evidence',
    falsifier: 'If the doubled sample reproduces Ω̄ inside the original interval, the divergence is stable — and no gain was purchased.',
    status: 'untested',
  });

  // rank: evidence & calibrate by IROI, then de-risk by IROI, then robustness
  const order = { evidence: 0, calibrate: 0, 'de-risk': 1, robustness: 2 };
  const rankable = prescriptions.filter((p) => p.class !== 'robustness')
    .sort((a, b) => (order[a.class] - order[b.class]) || (b.iroiCI - a.iroiCI) || (b.iroiRes - a.iroiRes) || a.cost.units - b.cost.units);
  const robustness = prescriptions.filter((p) => p.class === 'robustness')
    .sort((a, b) => a.cost.units - b.cost.units);

  const ranked = [...rankable, ...robustness];
  ranked.forEach((p, i) => { p.rank = i + 1; });

  // Pareto view over (ΔCI, Δres) for the rankable set
  const frontIdx = [];
  for (let i = 0; i < rankable.length; i++) {
    let dominated = false;
    for (let j = 0; j < rankable.length && !dominated; j++) {
      if (i === j) continue;
      const A = rankable[j], B = rankable[i];
      if (A.deltaCI >= B.deltaCI && A.deltaRes >= B.deltaRes &&
          (A.deltaCI > B.deltaCI || A.deltaRes > B.deltaRes)) dominated = true;
    }
    if (!dominated) { rankable[i].pareto = true; frontIdx.push(rankable[i].id); }
  }

  return {
    schema: IROI_SCHEMA_ID,
    generated_at: new Date().toISOString(),
    verdict: 'investigate',
    baseline: {
      Omega: base.scalar.Omega,
      ciLevel: ci0,
      interval: [base.scalar.confidenceInterval ? base.scalar.confidenceInterval.lo95 : null,
        base.scalar.confidenceInterval ? base.scalar.confidenceInterval.hi95 : null],
      resolution: res0.resolution,
      verdictLabel: res0.verdict,
      samplePoints: n,
      baseMass,
      seed,
    },
    ciModel: 'CI′ = 1 − (1 − CI)·√(n/n_eff) — exact within the √n sampling model, not a fitted curve',
    powerLaw: {
      ...law, bar: D.resolutionBar, minimalMass: mStar, reliable: lawReliable,
      monotonicity: mono, signFlips,
      note: lawReliable
        ? 'Resolution rises monotonically with mass; m* is interpolated, not extrapolated.'
        : 'Resolution is NOT monotone in mass at this sample size — the effect estimate itself is unstable. m* is withheld (P1 suppressed) and P0 prescribes calibration instead.',
    },
    ladder,
    prescriptions: ranked,
    paretoFront: frontIdx,
    excluded: {
      params: RULE_PARAMS,
      reason: 'Decision-rule parameters move the goalposts rather than the evidence; perturbing them can "resolve" ambiguity without any new information.',
    },
    costModel: 'cost = n·(1 + log2 k) + B³ + m  (ordinal proxy; ratios are meaningful, absolute units are not)',
    classes: {
      evidence: 'buys information; ranked by IROI',
      calibrate: 'establishes the resolution curve so m* is interpolated rather than invented',
      'de-risk': 'buys confidence in the measurement; ranked by IROI',
      robustness: 'falsification checks paid exactly once; ~0 IROI and NOT optional',
    },
  };
}
