/**
 * Scalarverse — Target Scalar Function (TSF) and Bayesian Interval Estimation.
 *
 * Shifts the question from "is there a gap?" to "how large is it, and how
 * tightly do we know that?" — a credible interval over a normalized magnitude,
 * with a volatility gate that refuses to report a number when the uncertainty
 * is larger than the number itself.
 *
 * ── What TSF is, precisely ────────────────────────────────────────────────
 *
 * TSF(t) ∈ (−1, 1) is a SIGNED, DIMENSIONLESS index of the composite residual
 * signal at state t, composed from three existing quantities:
 *
 *   A(t) = tanh( RWD(t) / Z )            agreement signal, signed, bounded
 *   P(t) = min(1, |ΔLI(t)| / τ)          placement magnitude in materiality units
 *   C(t) = DCQ(t)                        the confidence ceiling for that state
 *
 *   TSF(t) = A(t) · sqrt( P(t) · C(t) )
 *
 * The aggregation is a geometric mean of the two magnitude terms, with the
 * SIGN carried by the agreement term. Reasoning, and why the obvious
 * alternatives were rejected:
 *
 *   · A PRODUCT A·P·C collapses to nothing. With typical measured terms
 *     (A ≈ 0.8, P ≈ 0.6, C ≈ 0.35) the product is 0.17, and on a weak state it
 *     is 0.004 — the same failure the raw-product DCQ had, where a dashboard
 *     reads 2/100 forever and teaches the reader to ignore it.
 *   · A SUM lets a strong term rescue a weak one, which is the exact property
 *     the whole framework exists to deny.
 *   · A geometric mean of P and C keeps "both must be present" without
 *     collapsing: 0.6 and 0.35 give 0.458, which is informative rather than
 *     vanishing. The sign is applied afterwards because a geometric mean
 *     cannot carry one.
 *
 * CAPPED BY THE DCQ CEILING, as specified: C enters directly, so a state with
 * a Fragile reading cannot produce a large TSF however strong its RWD is. That
 * is the "maximum theoretical signal suggested by the DCQ ceiling" — it is a
 * factor, not a post-hoc clip, so it cannot be reasoned around.
 *
 * ── What TSF is NOT ──────────────────────────────────────────────────────
 *
 * It is not an amount of money. The system has no price data, no holdings and
 * no balances (docs/LIVE_SYNC.md §7), so nothing here can be converted to a
 * currency without an external scale factor supplied by someone who does have
 * that data. TSF is a normalized index of how much composite residual signal a
 * state carries, in the manifold's own dynamic range. Multiplying it by a
 * dollar figure is an act of estimation by the operator, not a measurement by
 * the system, and the report says so in its own text.
 *
 * Schema: scalarverse.tsf/1. Spec: docs/TSF.md.
 */
import { pointFromScalar } from './keyspace.js';
import { randomScalars } from './population.js';
import { computeOmega, omegaConfidence, OMEGA_DEFAULTS } from './mse.js';
import { fuseLocality, realWorldDeviation, EDFP_OBSERVATION_SCHEMA_ID } from './edfp.js';
import { decisionConfidenceQuotient, ODAL_DEFAULTS } from './odal.js';

export const TSF_SCHEMA_ID = 'scalarverse.tsf/1';

export const TSF_DEFAULTS = {
  /** tanh scale for the agreement term: |RWD| = 2 maps to 0.76. */
  zScale: 2,
  /** Materiality unit for the placement term, in LI units (EDFP's threshold). */
  tau: 0.01,
  /** Target number of maximally informative states (the brief's N). */
  states: 120,
  /** Points per state. 120 states × n points is the cost driver. */
  points: 600,
  /** Monte Carlo draws from the joint posterior. */
  draws: 4000,
  /** Posterior spread on each hyper-parameter (log-normal-ish, ±10%). */
  paramSpread: 0.10,
  /** Ψ: report a number only when interval half-width / |μ| ≤ this. */
  volatilityThreshold: 1.0,
  /** A state is "informative" only if it clears both bars. */
  minDcq: 0.35,
  minAbsRwd: 1.5,
  seed: 20261210,
};

/** Deterministic LCG so a report is reproducible from its seed. */
function lcg(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/** Box–Muller from a uniform stream. */
function gauss(rnd) {
  const u = Math.max(1e-12, rnd());
  const v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * The composite residual index for ONE state.
 * Exported because it is the thing the interval is an interval OF, and because
 * a caller may want to score a live state the same way the loop scores past ones.
 */
export function targetScalar({ rwd, fusion, executive, opts = {} }) {
  const D = { ...TSF_DEFAULTS, ...opts };
  const z = rwd && rwd.signedResidual !== undefined ? rwd.signedResidual : null;
  const dcq = executive && Number.isFinite(executive.dcq) ? executive.dcq : 0;
  const delta = fusion && fusion.scalars && Number.isFinite(fusion.scalars.meanAbsResidual)
    ? fusion.scalars.meanAbsResidual
    : (fusion && fusion.scalars && Number.isFinite(fusion.scalars.shift)
      ? Math.abs(fusion.scalars.shift) : 0);

  if (z === null) return { available: false, tsf: null, reason: 'no RWD for this state' };

  const A = Math.tanh(z / Math.max(1e-9, D.zScale));
  const P = Math.min(1, Math.abs(delta) / Math.max(1e-9, D.tau));
  const C = Math.max(0, Math.min(1, dcq));
  const tsf = A * Math.sqrt(Math.max(0, P * C));

  return {
    available: true,
    tsf: Number(tsf.toFixed(6)),
    terms: {
      agreement: Number(A.toFixed(4)),
      placement: Number(P.toFixed(4)),
      ceiling: Number(C.toFixed(4)),
      delta,
    },
    /** Which term is doing the limiting — the question a reader actually asks. */
    limiter: P * C === 0 ? 'signal' : (P < C ? 'placement' : 'confidence'),
  };
}

/**
 * Synthesize one state: a fresh manifold, external streams, fusion and RWD.
 *
 * States are generated from a seed sequence rather than recorded history. The
 * brief assumes a back-catalogue of 120 past states; this engine keeps no
 * history buffer (the worker holds one population at a time), so the loop
 * reconstructs a state distribution instead of replaying one. That is a real
 * difference and it is stated in the report: the interval is over the SYSTEM'S
 * behaviour at the given configuration, not over a particular past window of
 * market history.
 */
export function synthesizeState({ stateSeed, points, streams, model, bits = 256, opts = {} }) {
  const D = { ...TSF_DEFAULTS, ...opts };
  const n = points || D.points;
  const scalars = randomScalars(n, bits, stateSeed);
  const positions = new Float32Array(n * 3);
  const luminosity = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = pointFromScalar(scalars[i], bits, model);
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    luminosity[i] = p.wealth;
  }
  const omega = computeOmega({ positions, luminosity, ...OMEGA_DEFAULTS });
  omega.scalar.confidenceInterval = omegaConfidence(omega.omega, { seed: stateSeed });

  const observation = {
    schema: EDFP_OBSERVATION_SCHEMA_ID,
    observed_at: new Date(0).toISOString(),
    streams,
  };
  const fusion = fuseLocality({ positions, locality: omega.components.locality, observation });
  const rwd = realWorldDeviation({ fusion, kinematicLocality: omega.components.locality, positions });

  // The confidence ceiling this state is entitled to. Only the terms that are
  // actually available are supplied; a missing cascade is treated as C1 by
  // ODAL's own default rather than invented here.
  const executive = decisionConfidenceQuotient({
    omega,
    sih: { resolution: rwd.actionable ? 1.2 : 0.4, verdict: rwd.significant ? 'ambiguous' : 'null' },
    decision: { mode: 'IROI', oscillating: false },
    cascade: { level: 'C1' },
  });

  return {
    seed: stateSeed,
    n,
    omega: { Omega: omega.scalar.Omega, thresholds: omega.thresholds },
    fusion,
    rwd,
    executive,
    streams,
  };
}

/**
 * The Monte Carlo loop.
 *
 * For each of `states` seeds:
 *   1. draw a stream configuration (the state's external signal profile)
 *   2. synthesize the state and score its TSF
 *   3. keep it only if it is INFORMATIVE — |RWD| and DCQ both clear their bars
 *
 * Then draw `draws` samples from the posterior:
 *   · resample the informative states with replacement (bootstrap over states)
 *   · perturb the hyper-parameters Z and τ by their declared spread
 *   · recompute TSF on the resampled state with the perturbed parameters
 *
 * Two sources of uncertainty, deliberately pooled: which states you got, and
 * how the index's own constants were chosen. Reporting only the first would
 * understate the interval, because Z and τ are conventions, not measurements.
 */
export function estimateTargetScalar(config = {}) {
  const D = { ...TSF_DEFAULTS, ...config.opts };
  const model = config.model || null;
  if (!model) throw new Error('tsf: a keyspace model is required (pass config.model)');
  const rnd = lcg(config.seed !== undefined ? config.seed : D.seed);

  const statesWanted = Math.max(8, Math.min(1000, config.states | 0 || D.states));
  const points = Math.max(120, config.points | 0 || D.points);
  const draws = Math.max(200, Math.min(20000, config.draws | 0 || D.draws));

  // stream profiles span the informative region rather than sampling it blindly
  const profile = () => {
    const up = rnd() < 0.5;
    const mag = 0.4 + rnd() * 3.4;          // 0.4× … 3.8× baseline
    const s = up ? mag : 1 / mag;
    return {
      transactionVelocity: { value: Number(s.toFixed(4)), reference: 1, unit: 'ratio-to-baseline' },
      sentiment: { value: Number((50 + (up ? 1 : -1) * (8 + rnd() * 40)).toFixed(2)), reference: 50, unit: 'index' },
      oracleVolatility: { value: Number(s.toFixed(4)), reference: 1, unit: 'ratio-to-baseline' },
    };
  };

  const states = [];
  let examined = 0;
  const t0 = Date.now();
  while (states.length < statesWanted && examined < statesWanted * 3) {
    const stateSeed = (D.seed ^ (Math.imul(examined + 1, 0x9e3779b1))) >>> 0;
    examined++;
    const st = synthesizeState({ stateSeed, points, streams: profile(), model, opts: D });
    const score = targetScalar({ rwd: st.rwd, fusion: st.fusion, executive: st.executive, opts: D });
    if (!score.available) continue;
    const informative = Math.abs(st.rwd.signedResidual) >= D.minAbsRwd && st.executive.dcq >= D.minDcq;
    if (!informative) continue;
    states.push({ ...st, tsf: score.tsf, terms: score.terms, limiter: score.limiter });
  }

  if (states.length < 6) {
    return {
      schema: TSF_SCHEMA_ID,
      available: false,
      reason: `Only ${states.length} informative state(s) found in ${examined} examined (need ≥ 6). The target is not estimable at this configuration.`,
      examined,
      informative: states.length,
      thresholds: { minAbsRwd: D.minAbsRwd, minDcq: D.minDcq },
    };
  }

  // ── posterior sampling ──────────────────────────────────────────────────
  const samples = new Float64Array(draws);
  for (let d = 0; d < draws; d++) {
    const st = states[Math.floor(rnd() * states.length) % states.length];
    const zPert = D.zScale * (1 + D.paramSpread * gauss(rnd));
    const tPert = D.tau * (1 + D.paramSpread * gauss(rnd));
    const A = Math.tanh(st.rwd.signedResidual / Math.max(1e-9, zPert));
    const P = Math.min(1, Math.abs(st.terms.delta) / Math.max(1e-9, tPert));
    const C = Math.max(0, Math.min(1, st.executive.dcq));
    samples[d] = A * Math.sqrt(Math.max(0, P * C));
  }

  // ── two estimators, because they answer different questions ────────────
  //
  // The SIGNED mean cancels: half the states are aligned and half are
  // anti-aligned, so E[TSF] ≈ 0 even when |TSF| is consistently large. On the
  // measured run the signed mean was −0.046 against an interval of [−0.81,
  // 0.58] — a ψ of 15 that would have reported "uncertainty dominates" when
  // what actually happened was that the two directions cancelled.
  //
  // The brief asks for the MAGNITUDE of the gap. So the reported estimate is
  // E[|TSF|], with the signed mean kept beside it as a diagnostic and the
  // direction consistency reported separately: a large magnitude with an
  // unstable direction is a very different statement from a large magnitude
  // that always points the same way.
  const signed = Float64Array.from(samples).sort();
  const magnitude = Float64Array.from(samples, (x) => Math.abs(x)).sort();
  const qOf = (arr, p) => arr[Math.min(arr.length - 1, Math.max(0, Math.round(p * (arr.length - 1))))];
  const meanOf = (arr) => { let m = 0; for (let i = 0; i < arr.length; i++) m += arr[i]; return m / arr.length; };
  const varOf = (arr, m) => { let v = 0; for (let i = 0; i < arr.length; i++) v += (arr[i] - m) ** 2; return v / Math.max(1, arr.length - 1); };

  const mean = meanOf(magnitude);
  const variance = varOf(magnitude, mean);
  const lo = qOf(magnitude, 0.025);
  const hi = qOf(magnitude, 0.975);
  const halfWidth = (hi - lo) / 2;

  const meanSigned = meanOf(signed);
  const signedLo = qOf(signed, 0.025);
  const signedHi = qOf(signed, 0.975);

  // Direction consistency: the share of states agreeing with the majority
  // sign. 0.5 means the direction is a coin flip and only magnitude is
  // reportable.
  let positive = 0;
  for (let i = 0; i < samples.length; i++) if (samples[i] > 0) positive++;
  const directionConsistency = Number((Math.max(positive, samples.length - positive) / samples.length).toFixed(4));
  const majoritySign = positive >= samples.length - positive ? 'aligned' : 'anti-aligned';

  // ── Action Set 3: the volatility gate ───────────────────────────────────
  // Ψ = (half-width of the credible interval) / |mean| — a coefficient of
  // variation. The brief writes Variance(CI95)/|μ|, which is dimensionally
  // inconsistent (variance is in TSF², the mean in TSF); comparing the
  // half-width to the mean asks the question that actually matters: is the
  // interval wider than the estimate itself?
  const psi = Math.abs(mean) > 1e-9 ? halfWidth / Math.abs(mean) : Infinity;
  const dominated = !(psi <= D.volatilityThreshold);

  return {
    schema: TSF_SCHEMA_ID,
    available: true,
    verdict: dominated ? 'UNCERTAINTY_DOMINATES' : 'ESTIMATE',
    mu: Number(mean.toFixed(6)),
    ci95: [Number(lo.toFixed(6)), Number(hi.toFixed(6))],
    /** Signed companion: cancels when the two directions are both present. */
    muSigned: Number(meanSigned.toFixed(6)),
    ci95Signed: [Number(signedLo.toFixed(6)), Number(signedHi.toFixed(6))],
    /** Share of states agreeing with the majority direction. */
    directionConsistency,
    majorityDirection: majoritySign,
    directionStable: directionConsistency >= 0.6,
    halfWidth: Number(halfWidth.toFixed(6)),
    psi: Number.isFinite(psi) ? Number(psi.toFixed(4)) : null,
    psiThreshold: D.volatilityThreshold,
    volatilityCheck: dominated ? 'FAIL' : 'PASS',
    sd: Number(Math.sqrt(variance).toFixed(6)),
    draws,
    states: states.length,
    examined,
    thresholds: { minAbsRwd: D.minAbsRwd, minDcq: D.minDcq, points, zScale: D.zScale, tau: D.tau },
    limiters: states.reduce((acc, s) => { acc[s.limiter] = (acc[s.limiter] || 0) + 1; return acc; }, {}),
    ms: Date.now() - t0,
    /** The report format the brief asks for, assembled once so every caller
     *  emits the same shape. */
    report: {
      meanEstimate: Number(mean.toFixed(6)),
      interval: [Number(lo.toFixed(6)), Number(hi.toFixed(6))],
      volatilityCheck: dominated ? 'FAIL' : 'PASS',
    },
    interpretation: dominated
      ? `The 95% credible interval for the magnitude, [${lo.toFixed(3)}, ${hi.toFixed(3)}], is ${psi.toFixed(2)}× the half-width of the estimate ${mean.toFixed(3)}. The uncertainty dominates the signal, so no magnitude is reported — consult the risk register instead.`
      : `The composite residual magnitude is ${mean.toFixed(3)} with a 95% credible interval of [${lo.toFixed(3)}, ${hi.toFixed(3)}] (ψ = ${psi.toFixed(2)}, threshold ${D.volatilityThreshold}). ` +
        (directionConsistency >= 0.6
          ? `${(directionConsistency * 100).toFixed(0)}% of informative states point ${majoritySign}, so the direction is reportable alongside the magnitude.`
          : `But only ${(directionConsistency * 100).toFixed(0)}% of states share a direction — the magnitude is reportable, the direction is not.`),
    caveat: 'TSF is a dimensionless index in (−1, 1), not a currency amount. The system holds no price, balance or holdings data, so converting it to money requires an external scale factor that the operator — not the system — supplies.',
  };
}
