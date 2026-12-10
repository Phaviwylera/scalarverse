/**
 * Scalarverse — Extrapolation Envelope (ExE) and Novelty Detector (ND).
 *
 * Everything before this module evaluated a STATE: this run, this window, this
 * register, this mandate. The trajectory was never a first-class object, and so
 * the system could say what is true now and not what is about to be.
 *
 * ── The line this module must not cross ──────────────────────────────────
 *
 * The obvious way to build a forecasting engine is to fit a model to the history
 * and let it project the next cycle. That would make the projection a claim
 * about the world, and the whole repository — the negative space N1 in
 * particular — exists because the system has no warrant for that claim: no
 * intervention, no control arm, no identified mechanism. A forecast of that kind
 * would be the first artefact in the product with nothing behind it.
 *
 * So the forecast here is made of a different material. It is a REFERENCE CLASS
 * forecast: it projects a trajectory using the system's own past recorded states
 * as the reference distribution, and it refuses whenever that reference class
 * cannot support the projection. What it produces is:
 *
 *   1. a rate of change of the MEASURED SIGNAL — a property of the observation
 *      series, not of the world (Vector_Slope);
 *   2. a rate of change of the FAILURE LANDSCAPE — which deficits were active in
 *      which cycles (Vector_Shear); and
 *   3. an ADMISSIBILITY verdict, which is the part that actually carries the
 *      warranty. Every projection ships with the conditions under which it
 *      would be withdrawn.
 *
 * Three facts decide admissibility and each one names what it blocks:
 *
 *   stationarity   the slope is only meaningful if the series is not better
 *                  described as a level shift or as noise
 *   stationarity   and only if the observations are not serially correlated in a
 *                  way that makes n=5 look like n=50
 *   stability      shear is only meaningful if deficit membership changes at a
 *                  rate the register can still describe
 *
 * ── Why a forecast may not become a promise ──────────────────────────────
 *
 * The extrapolation is REAL: it is computed, it is cited, it is reproducible.
 * It is also BOUNDED, and the bound is not a disclaimer bolted on at the end —
 * it is a gate that can suppress the whole vector, and a modification to the
 * operational contract (the projection is quoted at the service tier that
 * licensed it, and the remedy for a missed projection is a re-run, never a
 * penalty). docs/ExE.md is the specification; the negative space N1 is the
 * reason the bound exists at all.
 *
 * Schema: scalarverse.exe/1, scalarverse.nd/1. Spec: docs/ExE.md.
 */
import { DEFICIT_CLASSES, buildTaxonomy } from './ftx.js';
import { SERVICE_TIERS, BREACH_KINDS } from './tca.js';
import { NEGATIVE_SPACE } from './sct.js';

export const EXE_SCHEMA_ID = 'scalarverse.exe/1';
export const ND_SCHEMA_ID = 'scalarverse.nd/1';

/* ────────────────────────────────────────────────────────────────────────
 * Declared constants. Every threshold in this module is a judgement, is
 * exported, and is pinned by a test on both sides of the value.
 * ──────────────────────────────────────────────────────────────────────── */

export const EXE_DEFAULTS = {
  /** Minimum cycles in the reference class before any vector is produced. */
  minCycles: 4,
  /** The horizon is one measurement cycle. Two would be extrapolation twice. */
  horizonCycles: 1,
  /**
   * Stationarity: the slope's share of the total variance of the series. Below
   * this, the level-shift term explains as much as the trend does and the slope
   * is not reportable.
   */
  stationarityFloor: 0.5,
  /**
   * Serial correlation of the residual series. A first-order autocorrelation
   * above this inflates the effective sample size and widens the band until it
   * can no longer exclude zero.
   */
  autocorrFloor: 0.5,
  /**
   * Shear: the share of the window over which deficit membership may change and
   * still be described by the register. Beyond it the landscape is changing
   * faster than the taxonomy can name it.
   */
  shearFloor: 0.5,
  /**
   * Step dominance: the largest single-cycle change as a share of the total
   * movement. A linear series spends its movement evenly (1/(n-1) per step); a
   * series where one cycle carries this much of the movement is a LEVEL SHIFT
   * with noise around it, and a level shift extrapolates to "still at the new
   * level", not to a trajectory.
   */
  stepDominanceFloor: 0.7,
  /** A zone is an edge band of this width, in units of the projected SE. */
  edgeSe: 1.0,
  /**
   * Novelty distance. How far, in projected standard errors, the observed state
   * must lie outside the envelope before it is called novel rather than noise.
   */
  noveltySigma: 3.0,
  /** Below this many cycles a leaving-one-out residual is not estimable. */
  minResidualDf: 2,
};

/* ────────────────────────────────────────────────────────────────────────
 * Small numeric helpers.
 * ──────────────────────────────────────────────────────────────────────── */

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const variance = (a) => {
  if (a.length < 2) return null;
  const m = mean(a);
  return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1);
};
const num = (x, d = 6) => (typeof x === 'number' && Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const r2 = (x) => num(x, 4);

/** Least-squares slope of y on its own index. Null under three points. */
export function olsSlope(ys) {
  const n = ys.length;
  if (n < 3) return null;
  const xs = ys.map((_, i) => i);
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  return sxx > 0 ? sxy / sxx : null;
}

/** Least-squares intercept at the last observed index (the projection origin). */
function levelAtEnd(ys, slope) {
  const n = ys.length;
  const my = mean(ys);
  const mx = (n - 1) / 2;
  return my + slope * ((n - 1) - mx);
}

/** Lag-1 autocorrelation of a series' residuals about its fitted line. */
export function residualAutocorr(ys, slope) {
  const n = ys.length;
  if (n < 4 || slope === null) return null;
  const my = mean(ys);
  const mx = (n - 1) / 2;
  const res = ys.map((y, i) => y - (my + slope * (i - mx)));
  let numr = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    den += res[i] ** 2;
    if (i > 0) numr += res[i] * res[i - 1];
  }
  return den > 1e-15 ? numr / den : 0;
}

/**
 * Bias-correct the residual autocorrelation.
 *
 * Residuals taken about a FITTED line are not free: least squares imposes
 * sum(r)=0 and sum(i·r)=0, which forces the first-order serial correlation of
 * the residuals negative even when the series itself is white noise. The bias is
 * about −(1+2ρ)/n, so at the sample sizes this module actually sees (n = 4…8) it
 * is between −0.17 and −0.33 — the same order as the floor it is compared to.
 *
 * Ignoring it would make the gate systematically LENIENT, which is the wrong
 * direction for a check whose job is to refuse a forecast. The correction below
 * is the standard first-order approximation; it is applied once, it is exported,
 * and the raw value stays visible so a reader can disagree with the adjustment.
 */
export function correctSerialBias(rho, n) {
  if (rho === null || !(n > 2)) return rho;
  return rho + (1 + 2 * rho) / n;
}

/**
 * Leave-one-out residuals.
 *
 * The in-sample residual understates the error of a forecast by construction —
 * it is computed on the points that set the line. Leaving each cycle out and
 * predicting it from the rest is the cheapest honest estimate of the error the
 * NEXT cycle will carry, and it is the only error the projection quotes.
 */
export function looResiduals(ys) {
  const n = ys.length;
  const out = [];
  if (n < EXE_DEFAULTS.minCycles) return out; // df would be negative
  for (let k = 0; k < n; k++) {
    const rest = ys.filter((_, i) => i !== k);
    const s = olsSlope(rest);
    if (s === null) continue;
    const my = mean(rest);
    const mx = (rest.length - 1) / 2;
    // Predict the held-out point on its own index within the reduced series:
    // it sits where it would have sat, so the gap is a real extrapolation.
    const idx = k;
    out.push(ys[k] - (my + s * (idx - mx)));
  }
  return out;
}

const se = (res) => (res.length >= EXE_DEFAULTS.minResidualDf ? Math.sqrt(res.reduce((s, r) => s + r * r, 0) / (res.length - 1)) : null);

/* ────────────────────────────────────────────────────────────────────────
 * VECTOR_SLOPE — the rate of expected change in μ_TSF
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * Project the measured signal one cycle forward.
 *
 * The slope is quoted WITH its admissibility, and the three checks are
 * conjunctive: any failure suppresses the projection without suppressing the
 * description. A reader is always told what the series did; they are told what
 * it will do only when the series can support being told.
 */
export function vectorSlope(history, { defaults = EXE_DEFAULTS } = {}) {
  const D = { ...EXE_DEFAULTS, ...defaults };
  const usable = history
    .filter((h) => h.signal && typeof h.signal.mu === 'number' && h.signal.available !== false)
    .map((h) => ({ cycle: h.cycle, mu: h.signal.mu, ci95: h.signal.ci95, psi: h.signal.psi, verdict: h.signal.verdict }));

  const ys = usable.map((u) => u.mu);
  const n = ys.length;
  const base = {
    kind: 'slope',
    unit: 'TSF per cycle',
    cycles: n,
    series: ys,
    horizonCycles: D.horizonCycles,
  };

  if (n < D.minCycles) {
    return {
      ...base,
      available: false,
      admissible: false,
      reason: `reference class has ${n} usable cycle(s); ${D.minCycles} are required before a rate of change is described`,
      checks: { cycles: false, stationarity: false, noLevelShift: false, autocorrelation: false, estimable: false },
      whyNot: [`${D.minCycles} cycles are required for a rate of change and a leave-one-out band; this reference class has ${n}`],
      vector: null,
    };
  }

  const slope = olsSlope(ys);
  const level = levelAtEnd(ys, slope);
  const projected = level + slope * D.horizonCycles;

  // ── Check 1: stationarity. Share of variance the trend explains. A series
  // whose trend explains less than half of its spread is at least as well
  // described by a level shift, and a level shift is not a trajectory.
  const ssTot = ys.reduce((s, y) => s + (y - mean(ys)) ** 2, 0);
  const fitted = ys.map((_, i) => mean(ys) + slope * (i - (n - 1) / 2));
  const ssRes = ys.reduce((s, y, i) => s + (y - fitted[i]) ** 2, 0);
  const trendShare = ssTot > 1e-15 ? 1 - ssRes / ssTot : 0;

  // ── Check 2: autocorrelation. An AR(1)-like residual inflates the effective
  // sample size; the band is widened by the standard correction, and if the
  // corrected band still contains zero the slope is not distinguishable from
  // flat and is not reported as a direction.
  const rhoRaw = residualAutocorr(ys, slope);
  const rho = rhoRaw === null ? null : correctSerialBias(rhoRaw, n);
  // Effective sample size under AR(1): inflation applies only to positive
  // autocorrelation. Clamped at n, because five cycles can never be more than
  // five cycles however anti-correlated they are.
  const nEff = rho === null || rho <= 0 ? n : Math.max(2, n * (1 - rho) / (1 + rho));

  // ── The error the projection quotes is the leave-one-out error.
  const residuals = looResiduals(ys);
  const s = se(residuals);
  const inflation = rho !== null && rho > 0 ? Math.sqrt((1 + rho) / Math.max(1e-6, 1 - rho)) : 1;
  const seProjected = s === null ? null : s * Math.sqrt(1 + D.horizonCycles) * inflation;
  const band = seProjected === null ? null : [projected - 1.96 * seProjected, projected + 1.96 * seProjected];

  // ── Check 3: is this a trajectory or a level shift? The trend share can be
  // high for a step, because a step has a large projection onto a line. What
  // separates them is WHERE the movement sits: a trend spreads it across every
  // cycle, a shift concentrates it in one.
  const steps = ys.slice(1).map((y, i) => Math.abs(y - ys[i]));
  const totalStep = steps.reduce((a, b) => a + b, 0);
  const stepDominance = totalStep > 1e-15 ? Math.max(...steps) / totalStep : 0;

  // ── Check 4: the band must be estimable AND have width. A reference class
  // with no residual variation yields a zero-width band, which is a claim of
  // certainty that four identical cycles cannot support.
  const checks = {
    cycles: n >= D.minCycles,
    stationarity: trendShare >= D.stationarityFloor,
    noLevelShift: stepDominance <= D.stepDominanceFloor,
    estimable: seProjected !== null && seProjected > 1e-9,
    // ONE-SIDED. Positive autocorrelation inflates the error of a forecast and
    // makes the band a fiction; NEGATIVE autocorrelation shrinks it and makes
    // the band conservative. Refusing on |rho| would refuse exactly when the
    // projection is safest, which is the wrong direction for a gate to fail.
    autocorrelation: rho === null ? true : rho <= D.autocorrFloor,
  };
  const admissible = Object.values(checks).every(Boolean);

  const why = [];
  if (!checks.stationarity) why.push(`the trend explains ${(trendShare * 100).toFixed(1)}% of the series variance, below the ${(D.stationarityFloor * 100).toFixed(0)}% floor — a level shift describes this series at least as well as a trajectory`);
  if (!checks.autocorrelation) why.push(`bias-corrected residual autocorrelation is ${rho.toFixed(2)} (raw ${rhoRaw.toFixed(2)}), above ${D.autocorrFloor} — consecutive cycles carry each other's error, and the band would be a fiction`);
  if (!checks.noLevelShift) why.push(`one cycle carries ${(stepDominance * 100).toFixed(0)}% of the total movement, above the ${(D.stepDominanceFloor * 100).toFixed(0)}% floor — this is a level shift with noise around it, and a level shift extrapolates to a flat line at the new level rather than to a trajectory`);
  if (!checks.estimable) why.push(seProjected === null
    ? 'no leave-one-out residual is estimable, so no band can be quoted and no projection may be made'
    : 'the reference class has no residual variation, so the band would have zero width — four identical cycles are not evidence of certainty');

  // A refused vector describes the series and carries NO projection. The
  // numbers are not hidden behind a flag; they are absent, so no caller can
  // read a forecast the checks declined to make.
  return {
    ...base,
    available: true,
    admissible,
    checks,
    slope: num(slope),
    levelAtEnd: num(level),
    projected: admissible ? num(projected) : null,
    band: admissible && band ? [num(band[0]), num(band[1])] : null,
    excludesZero: admissible && band ? band[0] > 0 || band[1] < 0 : null,
    trendShare: r2(trendShare),
    stepDominance: r2(stepDominance),
    autocorr: rho === null ? null : r2(rho),
    autocorrRaw: rhoRaw === null ? null : r2(rhoRaw),
    effectiveN: r2(nEff),
    seProjected: admissible ? num(seProjected) : null,
    residualDf: residuals.length,
    direction: Math.abs(slope) < 1e-9 ? 'flat' : slope > 0 ? 'increasing' : 'decreasing',
    interpretation: admissible
      ? `The measured magnitude is moving ${Math.abs(slope) < 1e-9 ? 'nowhere' : (slope > 0 ? 'up' : 'down')} by ${Math.abs(slope).toFixed(3)} TSF per cycle over ${n} cycles; the next cycle projects to ${projected.toFixed(3)} with a leave-one-out band of [${band[0].toFixed(3)}, ${band[1].toFixed(3)}].`
      : `The series is described but not projected: ${why.join('; ')}.`,
    bound: 'This is the rate of change of a measured index over a reference class of past runs, not a forecast of the world. It cannot say why the movement happens (N4), whether any action caused it (N1), or what any holder will experience (N5). It is quoted only while the series is stationary and its cycles are independent.',
    because: usable.map((u) => `cycle:${u.cycle}`),
    whyNot: admissible ? [] : why,
  };
}

/* ────────────────────────────────────────────────────────────────────────
 * VECTOR_SHEAR — how fast the FTX landscape is moving
 * ──────────────────────────────────────────────────────────────────────── */

const CLASS_IDS = DEFICIT_CLASSES.map((c) => c.id);

/**
 * The failure landscape as a per-cycle incidence vector over the five deficit
 * classes, plus a shear rate.
 *
 * "How fast are the failure modes evolving" has a precise reading here: the
 * landscape is a SET of active deficits, and a set changes either by a deficit
 * entering (an incident) or leaving (a repair). Shear is the total variation of
 * the incidence vector per cycle — half the L1 distance between consecutive
 * cycles, which is the share of the landscape that changed.
 */
export function vectorShear(history, { defaults = EXE_DEFAULTS } = {}) {
  const D = { ...EXE_DEFAULTS, ...defaults };
  const rows = history
    .filter((h) => Array.isArray(h.constraints))
    .map((h) => ({ cycle: h.cycle, active: new Set(h.constraints) }));

  // The class of each register entry, read from the taxonomy's own membership
  // table rather than retyped here: a deficit that moves between classes must
  // move the shear with it, and a second copy of the mapping would not.
  const classOf = new Map();
  for (const c of buildTaxonomy().classes) for (const id of c.memberIds) classOf.set(id, c.id);

  const vectors = rows.map((r) => Object.fromEntries(CLASS_IDS.map((c) => {
    let count = 0;
    for (const id of r.active) if (classOf.get(id) === c) count++;
    return [c, count];
  })));

  const n = rows.length;
  const base = { kind: 'shear', unit: 'share of landscape changed per cycle', cycles: n, incidence: vectors };

  if (n < D.minCycles) {
    return {
      ...base,
      available: false,
      admissible: false,
      reason: `reference class has ${n} cycle(s) with constraint sets; ${D.minCycles} are required`,
      checks: { cycles: false, describable: false },
      whyNot: [`${D.minCycles} cycles are required to describe how the landscape moves; this reference class has ${n}`],
      vector: null,
    };
  }

  // Total variation per transition: half the L1 distance between incidence
  // vectors, normalised by the number of classes so a five-class landscape and
  // a two-class one are on the same scale.
  const perStep = [];
  for (let i = 1; i < n; i++) {
    let l1 = 0;
    for (const c of CLASS_IDS) l1 += Math.abs(vectors[i][c] - vectors[i - 1][c]);
    perStep.push({ from: rows[i - 1].cycle, to: rows[i].cycle, share: num(l1 / (2 * CLASS_IDS.length), 4) });
  }
  const shear = mean(perStep.map((p) => p.share));

  // Entries and repairs, named. A landscape that churns without any entry or
  // repair is not moving, it is being re-described.
  const events = [];
  for (let i = 1; i < n; i++) {
    for (const id of rows[i].active) if (!rows[i - 1].active.has(id)) events.push({ cycle: rows[i].cycle, kind: 'entered', deficit: id });
    for (const id of rows[i - 1].active) if (!rows[i].active.has(id)) events.push({ cycle: rows[i].cycle, kind: 'left', deficit: id });
  }

  // The projection: the same trend-over-reference-class construction as the
  // slope, applied to cumulative churn rather than to a level.
  const cum = [0];
  for (const p of perStep) cum.push(cum[cum.length - 1] + p.share);
  const slopeCum = olsSlope(cum);
  const projectedChurn = slopeCum === null ? null : num(cum[cum.length - 1] + slopeCum, 4);

  const checks = {
    cycles: n >= D.minCycles,
    describable: shear <= D.shearFloor,
  };
  const admissible = checks.cycles && checks.describable;
  const why = [];
  if (!checks.describable) {
    why.push(`the landscape changes by ${(shear * 100).toFixed(1)}% per cycle on average, above the ${(D.shearFloor * 100).toFixed(0)}% floor — deficit membership is moving faster than the register can characterise it, and a class that changes every cycle is not a class`);
  }

  return {
    ...base,
    available: true,
    admissible,
    checks,
    shear: num(shear),
    perStep,
    events,
    entries: events.filter((e) => e.kind === 'entered').length,
    repairs: events.filter((e) => e.kind === 'left').length,
    projectedCumulativeChurn: projectedChurn,
    churnPerCycle: num(slopeCum, 4),
    direction: shear === 0 ? 'static' : 'drifting',
    interpretation: admissible
      ? `Across ${n} cycles the deficit landscape changed by ${(shear * 100).toFixed(1)}% per cycle: ${events.length} membership change(s), ${events.filter((e) => e.kind === 'entered').length} entering and ${events.filter((e) => e.kind === 'left').length} repaired. The register still describes it.`
      : `The landscape is not described as a trajectory: ${why.join('; ')}.`,
    bound: 'Shear measures how fast the SET of active deficits changes, not how severe they are and not why they change. A static landscape is not a safe one; a quiet register is the register working, not the world being quiet.',
    because: rows.map((r) => `cycle:${r.cycle}`),
    whyNot: admissible ? [] : why,
  };
}

/* ────────────────────────────────────────────────────────────────────────
 * THE DUAL VECTOR
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * ExE = (Vector_Slope, Vector_Shear).
 *
 * The pair is not a summary of two numbers; it is a statement about the STATE
 * SPACE with two independent failure modes: the signal moving (slope) and the
 * apparatus's own description of its failures moving (shear). Either one alone
 * can be admissible while the other is not, and the envelope is defined only
 * when BOTH are — that is the meet again, for the same reason as in the AM.
 */
export function buildExE(history, { defaults = EXE_DEFAULTS } = {}) {
  const D = { ...EXE_DEFAULTS, ...defaults };
  const slope = vectorSlope(history, { defaults: D });
  const shear = vectorShear(history, { defaults: D });
  const defined = slope.admissible === true && shear.admissible === true;

  return {
    schema: EXE_SCHEMA_ID,
    horizonCycles: D.horizonCycles,
    cycles: Math.max(slope.cycles, shear.cycles),
    slope,
    shear,
    defined,
    standing: defined
      ? 'Both vectors are admissible; the envelope is defined for one cycle and is withdrawn at the next unless its checks pass again.'
      : 'At least one vector is inadmissible, so no envelope is defined. The series is described either way: a forecast that cannot be made is still a fact about the reference class.',
    bound: 'ExE is a one-cycle reference-class projection over recorded runs. It is not a model of the world, it does not identify a mechanism, and it is void the moment its own stationarity check fails.',
  };
}

/** Verify the envelope. */
export function verifyExE(exe) {
  const errors = [];
  if (!exe || typeof exe !== 'object') return ['exe: expected an object'];
  if (exe.schema !== EXE_SCHEMA_ID) errors.push(`exe: schema is ${exe.schema}, expected ${EXE_SCHEMA_ID}`);
  for (const k of ['slope', 'shear']) {
    const v = exe[k];
    if (!v) { errors.push(`exe: the ${k} vector is missing — the envelope is a pair, not a series`); continue; }
    // An inadmissible vector may not carry a number that reads as a forecast.
    if (v.admissible === false && (v.projected !== undefined && v.projected !== null)) {
      errors.push(`exe: ${k} is inadmissible but still reports a projection — a forecast the checks refused must not be readable`);
    }
    if (v.admissible === false && (v.projectedCumulativeChurn !== undefined && v.projectedCumulativeChurn !== null)) {
      errors.push(`exe: ${k} is inadmissible but still reports a projection`);
    }
    if (v.admissible === true && !v.bound) errors.push(`exe: ${k} is admissible with no bound`);
    if (v.admissible === false && !(v.whyNot || []).length) errors.push(`exe: ${k} is inadmissible and does not say why — a refusal without a reason is a bug report`);
    if (!v.checks) errors.push(`exe: ${k} carries no checks`);
  }
  // The pair rule.
  const bothAdmissible = exe.slope && exe.shear && exe.slope.admissible === true && exe.shear.admissible === true;
  if (exe.defined === true && !bothAdmissible) errors.push('exe: the envelope claims to be defined while a vector is inadmissible — it is a meet, not a mean');
  if (exe.defined === false && bothAdmissible) errors.push('exe: both vectors are admissible but no envelope is defined');
  if (!exe.bound) errors.push('exe: the envelope carries no bound');
  if (!exe.standing) errors.push('exe: the envelope does not state its standing');
  return errors;
}

/* ────────────────────────────────────────────────────────────────────────
 * NOVELTY DETECTOR
 * ──────────────────────────────────────────────────────────────────────── */

/** Ordinal states. A detector that only says "novel / not novel" hides its own error. */
export const ND_STATES = ['insufficient', 'inside', 'edge', 'novel'];

export const ND_DEFAULTS = {
  /** A state must be outside by this many projected SEs to be novel. */
  noveltySigma: EXE_DEFAULTS.noveltySigma,
  /** Inside this many SEs of the boundary it is "edge": in-envelope, unverified. */
  edgeSe: EXE_DEFAULTS.edgeSe,
};

/**
 * The detector.
 *
 * It fires when the observed state lies outside the envelope the ExE defines —
 * above it OR below it, because neither side is good news. A state that is
 * better than predicted is not evidence of a favourable development; it is
 * evidence that the envelope is wrong, and an envelope that is wrong cannot be
 * trusted to certify anything. This is the asymmetry that matters: a projection
 * can fail to predict a state, and it can never CONFIRM that a new state is
 * real. Novelty is a coverage failure, never a finding.
 */
export function noveltyDetector(state, exe, { defaults = ND_DEFAULTS } = {}) {
  const D = { ...ND_DEFAULTS, ...defaults };
  const base = { schema: ND_SCHEMA_ID, state: null, status: 'insufficient', distance: null, sigma: D.noveltySigma };

  if (!exe || exe.defined !== true) {
    return {
      ...base,
      status: 'insufficient',
      reason: exe && exe.standing ? `no envelope is defined, so nothing can be outside it: ${exe.standing}` : 'no envelope was supplied',
      interpretation: 'Novelty is a relation to an envelope. With no admissible envelope there is no distance to measure, and the module reports that rather than a default "normal".',
    };
  }

  const mu = state && state.signal ? state.signal.mu : null;
  if (typeof mu !== 'number') {
    return { ...base, status: 'insufficient', reason: 'the observed state carries no measured signal', interpretation: 'Nothing was measured, so nothing can be new.' };
  }

  const s = exe.slope;
  const projected = s.projected;
  const sigmaP = s.seProjected;
  if (typeof projected !== 'number' || typeof sigmaP !== 'number' || !(sigmaP > 0)) {
    return { ...base, status: 'insufficient', reason: 'the envelope has no projection error, so no distance is defined' };
  }

  const distance = mu - projected;
  const sSigma = distance / sigmaP;
  const outside = Math.abs(sSigma) > D.noveltySigma;
  const edge = !outside && Math.abs(sSigma) >= D.edgeSe;

  // Is the state also outside the historical range itself? A state inside the
  // projection band but outside every observed value is still an extrapolation
  // of a value never seen.
  const histMin = Math.min(...s.series);
  const histMax = Math.max(...s.series);
  const outsideHistory = mu < histMin || mu > histMax;

  // A state inside the projection band but outside EVERY value the reference
  // class has ever recorded is still an extrapolation of something never seen,
  // so it is `edge` and not `inside`: in-envelope, unverified.
  const status = outside ? 'novel' : (edge || outsideHistory) ? 'edge' : 'inside';

  return {
    schema: ND_SCHEMA_ID,
    state: num(mu),
    projected,
    sigmaP: num(sigmaP),
    distance: num(distance),
    distanceInSigma: num(sSigma, 2),
    status,
    fired: outside,
    outsideBand: outside,
    outsideHistory,
    cannot: 'A novelty signal cannot distinguish an emergent event from a broken instrument, an instrument that has been re-scaled, or a reference class that was always too small. It says only that the state is not covered — never that it is real, and never what it means.',
    historyRange: [num(histMin), num(histMax)],
    sigma: D.noveltySigma,
    checks: {
      envelopeDefined: true,
      distanceMeasured: true,
      outsideBand: outside,
      outsideHistory,
    },
    /**
     * The classification of a fired event. `emergent` and `breakdown` are
     * separated because they demand different responses: an emergent event is
     * new information, a breakdown is the instrument failing.
     */
    kind: outside ? (outsideHistory ? 'emergent-or-breakdown' : 'band-only') : outsideHistory ? 'in-band-extrapolation' : null,
    interpretation: outside
      ? `The state is ${Math.abs(sSigma).toFixed(1)}σ from the projection (${mu.toFixed(3)} against ${projected.toFixed(3)} ± ${(1.96 * sigmaP).toFixed(3)}), outside the ${D.noveltySigma}σ envelope${outsideHistory ? ' and outside every value the reference class has ever recorded' : ''}.`
      : status === 'edge'
        ? outsideHistory
          ? `The state is inside the band (${Math.abs(sSigma).toFixed(1)}σ) but outside every value the reference class has recorded, so it is an extrapolation of something never seen: unverified rather than predicted.`
          : `The state is in-envelope but within ${D.edgeSe}σ of its boundary: unverified rather than predicted.`
        : `The state lies inside the envelope, ${Math.abs(sSigma).toFixed(1)}σ from the projection.`,
    escalation: outside ? 'T2' : status === 'edge' ? 'T1' : null,
    because: ['exe:slope', `cycle:${s.cycles}`],
  };
}

/** Verify the detector. */
export function verifyND(nd) {
  const errors = [];
  if (!nd || typeof nd !== 'object') return ['nd: expected an object'];
  if (nd.schema !== ND_SCHEMA_ID) errors.push(`nd: schema is ${nd.schema}, expected ${ND_SCHEMA_ID}`);
  if (!ND_STATES.includes(nd.status)) errors.push(`nd: status ${nd.status} is not one of ${ND_STATES.join(', ')}`);
  if (nd.status === 'novel' && nd.fired !== true) errors.push('nd: a novel state that did not fire the detector');
  if (nd.fired === true && nd.status !== 'novel') errors.push('nd: the detector fired but the state is not novel');
  // The refusal travels with NON-COVERAGE, not only with a full firing: an
  // in-band extrapolation is also being read as a prediction it is not.
  if (nd.escalation === 'T2' && !nd.cannot) errors.push('nd: a novelty event with no refusal attached reads as a discovery');
  if (nd.status === 'edge' && !nd.cannot) errors.push('nd: an unverified state with no refusal attached reads as predictable');
  if (nd.status !== 'insufficient' && typeof nd.distanceInSigma !== 'number') errors.push('nd: a measured state with no distance');
  if (nd.status === 'insufficient' && !nd.reason) errors.push('nd: insufficient with no reason');
  if (nd.status === 'inside' && nd.outsideHistory === true) {
    errors.push('nd: a state inside the band but outside the whole observed history must not read as predictable');
  }
  if (nd.status === 'novel' && nd.outsideBand !== true) errors.push('nd: a novel state that is inside the projected band');
  return errors;
}

/* ────────────────────────────────────────────────────────────────────────
 * INTEGRATION INTO THE WARRANTY
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * What a projection is allowed to change in the operational contract.
 *
 * The brief asks that ExE and ND "modify the operational contract", not merely
 * appear in a report. The mechanism chosen is deliberately narrow, because a
 * forecast is the weakest thing the system produces and the easiest to sell:
 *
 *   · a projection is issued ONLY at the tier that licensed the reference class
 *     (S2 — a projection is a judgment, not an instrument reading);
 *   · a fired ND obliges a Tier-2 disposition: someone must say whether the
 *     state was new or the instrument was broken, and may not simply re-run;
 *   · miss the window and the breach is B5 PROJECTION_MISSED, whose remedy is a
 *     re-run AND a published calibration record — never a penalty, never money;
 *   · an inadmissible envelope issues no obligation at all. The system owes
 *     nothing for a forecast it refused to make, and says so.
 *
 * This is the rule that keeps the forecasting engine inside the warranty: the
 * contract changes WHO must answer and HOW FAST, and never converts a
 * projection into a promise.
 */
export const EXE_CONTRACT = {
  issuingTier: 'S2',
  why: 'A projection is a judgment about what the next cycle will carry, drawn from a reference class. It is not an instrument reading, so it is not sold at S1, whose remit is the instrument\'s account of its own limits.',
  noveltyObligation: {
    tier: 'T2',
    duty: 'disposition',
    windowHours: 72,
    mayNotBe: 'a re-run',
    why: 'A fired detector says the reference class does not cover the state. Re-running the same configuration reproduces the same non-coverage; someone has to rule on whether the state was new or the instrument was broken, and a machine cannot make that ruling.',
  },
  breachedRemedy: 'RE-CALIBRATION: the missed projection is re-issued with the observed value, and the calibration record — projection, observation, residual, and whether the envelope should be re-declared — is published in the artefact. Not a sanction, not a credit, not a price.',
  inadmissibleStanding: 'An inadmissible envelope issues no obligation: the system does not owe a disposition for a forecast it declined to make. Refusal is not delivery, and it is not billed as one.',
};

/** The fifth breach kind. Declared here and merged into the contract by buildTCA. */
export const PROJECTION_BREACH = {
  id: 'B5',
  kind: 'PROJECTION_MISSED',
  triggers: ['T2'],
  detection: 'an issued projection past its 72h window with no calibration record',
  severity: 'procedural',
  remedy: 'the projection and the observed value are re-issued together as a calibration record, with the residual between them published; making a missed forecast costly is how a forecaster learns to forecast less boldly, and a forecaster that forecasts less boldly is the failure this breach exists to detect',
};

/**
 * The contract as modified by a projection.
 *
 * `modifyContract()` returns a COPY of the service tiers with the projection
 * obligations attached to the tiers that carry them, so nothing in this module
 * mutates TCA's constants. The verifier checks that no tier gained the power to
 * change a verdict.
 */
export function modifyContract({ exe = null, nd = null } = {}) {
  const tiers = structuredClone(SERVICE_TIERS);
  const defined = !!(exe && exe.defined === true);

  const obligations = [];
  if (defined) {
    const s2 = tiers.find((t) => t.id === 'S2');
    const s1 = tiers.find((t) => t.id === 'S1');
    obligations.push({
      id: 'O-PROJ-1',
      tier: 'S2',
      obligation: 'issue the projection with its band and its calibration record, or decline it',
      carries: `Vector_Slope ${exe.slope.projected} ± ${(1.96 * exe.slope.seProjected).toFixed(3)} over ${exe.horizonCycles} cycle`,
      windowHours: s2 ? s2.responseWindowHours : null,
    });
    // S1 must be explicitly told it does not carry it — an absence that is not
    // stated is an absence a client will assume away.
    obligations.push({
      id: 'O-PROJ-2',
      tier: 'S1',
      obligation: 'none regarding the projection',
      carries: 'the projection is not sold at S1; a client on Standard Monitoring receives the observed state and no forecast',
      windowHours: s1 ? s1.responseWindowHours : null,
    });
  }
  if (nd && nd.fired === true) {
    obligations.push({
      id: 'O-ND-1',
      tier: EXE_CONTRACT.noveltyObligation.tier,
      obligation: EXE_CONTRACT.noveltyObligation.duty,
      carries: `a fired novelty event at ${nd.distanceInSigma}σ; the 72h disposition may not be a re-run`,
      windowHours: EXE_CONTRACT.noveltyObligation.windowHours,
    });
  }

  return {
    schema: 'scalarverse.exe-contract/1',
    issued: defined,
    tiers,
    obligations,
    breachKinds: [...BREACH_KINDS.filter((b) => b.kind !== PROJECTION_BREACH.kind), PROJECTION_BREACH],
    structuralRule: 'A projection changes who must answer and how fast. It never changes what the system will do, and it never converts a projection into a promise.',
    standing: defined
      ? `The contract is modified: S2 owes a projection with its band and its calibration record within ${SERVICE_TIERS.find((t) => t.id === 'S2').responseWindowHours}h.`
      : 'No envelope is defined, so the contract is unmodified: no projection obligation was created, and none is owed.',
    inadmissibleStanding: EXE_CONTRACT.inadmissibleStanding,
  };
}

/** Verify the contract modification. */
export function verifyModifiedContract(c) {
  const errors = [];
  if (!c || typeof c !== 'object') return ['exe-contract: expected an object'];
  if (!Array.isArray(c.tiers) || c.tiers.length !== SERVICE_TIERS.length) errors.push('exe-contract: the tier set changed — a projection may not add or remove a tier');
  for (const t of c.tiers || []) {
    // The structural rule, enforced on the contract this module produces.
    const text = JSON.stringify(t).toLowerCase();
    if (/faster verdict|better verdict|priority verdict|changes the verdict/.test(text)) errors.push(`${t.id}: claims a projection changes a verdict`);
    for (const m of ['refund', 'credit', 'rebate', 'discount', 'money back']) {
      if (String(t.remedyOnBreach || '').toLowerCase().includes(m)) errors.push(`${t.id}: remedies a projection breach with money`);
    }
  }
  if (c.issued === true && !c.obligations.length) errors.push('exe-contract: an issued projection with no obligation — the brief asks that it modify the contract');
  if (c.issued === false && c.obligations.length) errors.push('exe-contract: obligations exist without an issued projection');
  const b5 = (c.breachKinds || []).find((b) => b.kind === 'PROJECTION_MISSED');
  if (!b5) errors.push('exe-contract: no breach kind for a missed projection');
  else {
    // The remedy must OWE a calibration record and must not price the miss.
    if (!/calibration record/i.test(b5.remedy)) errors.push('exe-contract: the projection remedy does not owe a calibration record');
    if (/(\bpenalty\b|\bfine\b|forfeit|damages|liable for|\bcredit\b|refund)/i.test(b5.remedy)) errors.push('exe-contract: the projection remedy turns a missed forecast into a cost');
    if (!/calibration/i.test(b5.remedy)) errors.push('exe-contract: the projection remedy does not require a calibration record');
  }
  for (const o of c.obligations || []) {
    if (!o.tier || !o.obligation) errors.push('exe-contract: an obligation with no tier or no duty');
    if (o.id === 'O-ND-1' && /re-run/i.test(o.obligation)) errors.push('exe-contract: the novelty disposition was allowed to be a re-run');
  }
  if (!c.structuralRule || !/never converts a projection into a promise/.test(c.structuralRule)) {
    errors.push('exe-contract: the structural rule is missing or does not refuse the conversion of a projection into a promise');
  }
  return errors;
}

/* ────────────────────────────────────────────────────────────────────────
 * THE REFERENCE CLASS — what L5 is allowed to be, stated once
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * A forecast is a claim about the future. The negative space (SCT N1) says the
 * system cannot identify the effect of an action, because it has no
 * intervention. A one-cycle reference-class projection is a weaker object and
 * is therefore permissible — but only if it is labelled as the weaker object,
 * which this table does.
 */
export const REFERENCE_CLASS = {
  forecasts: [
    'the rate of change of a measured index over recorded runs',
    'the rate of change of the active-deficit set over recorded runs',
    'whether a new state lies inside or outside the band those two imply',
  ],
  doesNotForecast: [
    { id: 'N1', cannot: 'the effect of an action on the next cycle' },
    { id: 'N4', cannot: 'why the series moves as it does' },
    { id: 'N5', cannot: 'anything about any individual holder or position' },
    { id: 'N2', cannot: 'how the act of publishing the projection changes the series' },
  ],
  why: 'The projection is made of the system\'s own recorded states, so its error is measurable and its failure is falsifiable. A forecast made of a model of the world would carry no such property, and the system has no warrant to build one.',
  falsifier: 'The suite fails if an envelope is reported as defined while a stationarity check failed, if a forecast is issued with no band, or if a projection breach is remedied with money.',
};

/**
 * Assemble everything, from a history of graphs or from a set of facts.
 *
 * `history` items are either full graphs (translated here) or already-derived
 * fact objects; both are accepted so the CLI can use live runs and an auditor
 * can replay a recorded archive.
 */
export function buildL5(history, { state = null, current = null, defaults = EXE_DEFAULTS } = {}) {
  const raw = buildExE(history, { defaults });
  const exe = current ? withDesignCheck(raw, history, current) : raw;
  const observed = state || (history.length ? history[history.length - 1].facts || history[history.length - 1] : null);
  const nd = noveltyDetector(observed, exe);
  const contract = modifyContract({ exe, nd });
  const problems = [...verifyExE(exe), ...verifyND(nd), ...verifyModifiedContract(contract)];
  return {
    schema: EXE_SCHEMA_ID,
    level: 'L5',
    exe,
    nd,
    contract,
    referenceClass: REFERENCE_CLASS,
    levels: {
      L0: 'the signal, measured',
      L1: 'the working set that carries it',
      L2: 'what it is over',
      L3: 'the window it may be read within',
      L4: 'the record of who answered',
      L5: 'the trajectory, and its refusals',
    },
    standing: exe.defined
      ? 'State and trajectory are both reported; the trajectory is bounded by a check that can suppress it, and does.'
      : 'The state is reported and the trajectory is refused; the refusal is the L5 result.',
    admissible: problems.length === 0,
  };
}

/** A text rendering. */
export function l5Brief(l5) {
  const L = [];
  const { exe, nd, contract } = l5;
  L.push(`ExE ${EXE_SCHEMA_ID} — extrapolation envelope over ${exe.cycles} cycle(s), horizon ${exe.horizonCycles}`);
  L.push('');
  L.push('  Vector_Slope   ' + (exe.slope.admissible ? '[ADMISSIBLE]' : '[REFUSED]'));
  if (exe.slope.available) {
    L.push(`     series     ${exe.slope.series.map((x) => x.toFixed(3)).join(' → ')}`);
    L.push(`     slope      ${exe.slope.slope} TSF/cycle (${exe.slope.direction}), trend share ${exe.slope.trendShare}`);
    L.push(`     autocorr   ${exe.slope.autocorr === null ? 'n/a' : exe.slope.autocorr} (effective n ${exe.slope.effectiveN})`);
    if (exe.slope.admissible) {
      L.push(`     projection ${exe.slope.projected} ± ${(1.96 * exe.slope.seProjected).toFixed(3)} (95%, leave-one-out, ${exe.slope.residualDf} df)`);
    } else {
      for (const w of exe.slope.whyNot) L.push(`     refused    ${w}`);
    }
  } else {
    L.push(`     refused    ${exe.slope.reason}`);
  }
  L.push('');
  L.push('  Vector_Shear   ' + (exe.shear.admissible ? '[ADMISSIBLE]' : '[REFUSED]'));
  if (exe.shear.available) {
    L.push(`     shear      ${(exe.shear.shear * 100).toFixed(1)}% of the landscape per cycle`);
    L.push(`     events     ${exe.shear.events.length} membership change(s): ${exe.shear.entries} entered, ${exe.shear.repairs} repaired`);
    if (!exe.shear.admissible) for (const w of exe.shear.whyNot) L.push(`     refused    ${w}`);
  } else {
    L.push(`     refused    ${exe.shear.reason}`);
  }
  L.push('');
  L.push('  Envelope       ' + (exe.defined ? 'DEFINED' : 'NOT DEFINED') + ' — ' + exe.standing);
  L.push('');
  L.push(`  ND ${ND_SCHEMA_ID} — ${nd.status.toUpperCase()}`);
  if (nd.status !== 'insufficient') {
    L.push(`     observed   ${nd.state} against ${nd.projected} ± ${(1.96 * nd.sigmaP).toFixed(3)} → ${nd.distanceInSigma}σ`);
    L.push(`     history    [${nd.historyRange[0]}, ${nd.historyRange[1]}]`);
  }
  L.push(`     ${nd.interpretation}`);
  if (nd.status === 'novel') L.push(`     cannot     ${nd.cannot}`);
  L.push('');
  L.push('  Contract       ' + (contract.issued ? 'MODIFIED' : 'UNMODIFIED') + ' — ' + contract.standing);
  for (const o of contract.obligations) L.push(`     ${o.tier}  ${o.id}  ${o.obligation}`);
  L.push(`     ${EXE_CONTRACT.inadmissibleStanding}`);
  L.push('');
  L.push('  admissible     ' + (l5.admissible ? 'both vectors carry their checks, their bounds, and the contract change' : 'FAILED'));
  return L.join('\n');
}

/* ────────────────────────────────────────────────────────────────────────
 * HARVEST — turning recorded artefacts into a reference class
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * Compare the reference class to the state it is being asked to project from.
 *
 * A projection is only meaningful over cycles drawn from ONE design. A history
 * whose cycles were configured differently — a different state count, a
 * different sample, a different overlay — is not a time series, it is an
 * anthology, and a slope fitted through it describes the configuration changes
 * rather than the signal. The reference class therefore declares its own design
 * and refuses when the current run does not match it.
 */
export function compareDesign(history, current) {
  const designs = [...new Set(history.map((h) => h.design).filter(Boolean))];
  const cur = current ? current.design || null : null;
  return {
    designs,
    current: cur,
    homogeneous: designs.length <= 1,
    matches: !cur || designs.length === 0 || (designs.length === 1 && designs[0] === cur),
    why: designs.length > 1
      ? `the reference class mixes ${designs.length} designs (${designs.join(', ')}); a slope through it describes the configuration changes, not the signal`
      : cur && designs.length === 1 && designs[0] !== cur
        ? `the reference class was recorded under ${designs[0]} and the current run is ${cur}; a projection across designs is not a projection`
        : null,
  };
}

/**
 * Add the design check to an envelope, in place of nothing.
 *
 * Kept separate from `buildExE` so the pure mathematical object stays pure: the
 * design comparison needs the CURRENT run, and the envelope is a function of the
 * history alone.
 */
export function withDesignCheck(exe, history, current) {
  const d = compareDesign(history, current);
  const out = { ...exe, design: d };
  if (!d.matches) {
    out.defined = false;
    out.standing = `No envelope is defined: ${d.why}.`;
    out.slope = { ...out.slope, admissible: false, projected: null, band: null, excludesZero: null, seProjected: null, whyNot: [...(out.slope.whyNot || []), d.why] };
  }
  return out;
}

/** The negative space, re-exported so the L5 layer cites the same boundary. */
export { NEGATIVE_SPACE };
