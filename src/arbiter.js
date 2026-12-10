/**
 * Scalarverse — Mode Arbiter Unit (MAU) and the Cascading Falsification Strategy.
 *
 * The system carries two operational mandates that can disagree:
 *   · POWER-LAW  — the resolution curve is predictive (R², β>0, monotone, n≥3),
 *                  so a minimal mass m* can be interpolated and prescribed.
 *   · IROI       — the curve is not predictive, so the only sound move is to
 *                  buy information where it is cheapest.
 *
 * ── Two findings that shaped this implementation ────────────────────────
 *
 * (1) The brief asks for a switch driven by "real-time meta-parameters rather
 *     than static thresholds". The gate itself IS static (R², β, monotonicity),
 *     and measurement shows it FLIPS between independent cycles: a 12-trial
 *     experiment at n=6000 produced reliable-law 4/12 times (33%), with β
 *     ranging from −1.35 to +1.24. Switching on the current cycle's value would
 *     therefore oscillate, which is the very "perpetual decision latency" the
 *     brief wants to end.
 *
 *     The cure is not more reactivity but damping. The MAU commits to a mode
 *     only after `switchAfter` consecutive cycles propose it, will not re-switch
 *     within `minDwell` cycles, and — if it still oscillates — LOCKS the current
 *     mode and emits a calibration prescription. Latency is bounded by
 *     construction: the machine cannot sit endlessly undecided.
 *
 * (2) Action Set 2 asks the system to instruct the user to "manually inject
 *     high-certainty, low-probability seed data points". This module does not do
 *     that, for the same reason the ATF refused key ingestion: every scalar in
 *     this system is session-generated, and accepting externally supplied
 *     points would convert the engine into a channel for foreign data on a path
 *     that can reach the signer.
 *
 *     The falsification is instead performed with ANALYTICAL injections that no
 *     external party supplies: void interiors and the extreme boundary poles of
 *     the manifold. These are chosen to be maximally adversarial to the model's own
 *     assumptions and cost nothing to obtain. The Defensive Risk Brief tells the
 *     user what to verify THEMSELVES and states the refusal explicitly.
 *
 * ── HWI (undefined in the brief) ────────────────────────────────────────
 * The brief escalates when "no HWI above a pre-set operational threshold" is
 * found but never defines HWI. Defined here as **High-Weight Information**: an
 * IROI candidate whose information yield ranks in the top `hwiQuantile` of the
 * field AND whose gap-filling coverage is at or above the field median. Both
 * conditions are required because either one alone is trivially satisfiable
 * (a ridge-core point maximizes the first; an empty cell maximizes the second).
 *
 * Schema: scalarverse.arbiter/1. Spec: docs/ARBITER.md.
 */
import { computeOmega, omegaConfidence, OMEGA_DEFAULTS } from './mse.js';
import { quantile } from './metrics.js';

export const ARBITER_SCHEMA_ID = 'scalarverse.arbiter/1';

export const ARBITER_DEFAULTS = {
  /** Consecutive agreeing cycles required before a mode change is committed. */
  switchAfter: 2,
  /** Cycles a committed mode must serve before it may change again. */
  minDwell: 3,
  /** Switch count within the window that marks the arbiter as oscillating. */
  oscillationLimit: 2,
  /** Cycles considered when counting oscillation. Must span several switch
   *  periods to be meaningful: with blocks of B cycles the machine switches
   *  every ~B*(switchAfter) cycles, so a window shorter than that can never
   *  observe two switches and the lock would be dead code. It is deliberately
   *  long enough to catch FAST oscillation (blocks of 2) while letting slow
   *  alternation (blocks of 4+) run — a machine that changes mode every eight
   *  cycles is not stalling, it is tracking. */
  oscillationWindow: 12,
  /** HWI: top-decile information yield... */
  hwiQuantile: 0.90,
  /** ...and at-or-above-median coverage. */
  minCoverageQuantile: 0.50,
  /** Mass of adversarial points as a fraction of the sample (see deviationTest). */
  adversarialFraction: 0.03,
  /** A deviation test is "fragile" when the excess over the null exceeds this many CI widths. */
  deviationSignificance: 1.0,
  /** CI level below which escalation goes straight to the Risk Brief. */
  briefCICeiling: 0.90,
};

export const ARBITER_MODES = ['POWER-LAW', 'IROI'];

/** Escalation levels of the Cascading Falsification Strategy. */
export const CASCADE_LEVELS = {
  C0: 'nominal — HWI present, no escalation',
  C1: 'deviation test — analytical adversarial injection',
  C2: 'defensive risk brief — user-verifiable assumptions',
};

/**
 * Static gate on the resolution curve. Kept explicit so the arbiter's input is
 * auditable; the arbiter's job is to DAMP the noise in this signal, not to
 * replace it with a different static rule.
 */
export function lawGate(powerLaw) {
  const r2 = powerLaw?.r2 ?? 0;
  const beta = powerLaw?.beta ?? 0;
  const mono = powerLaw?.monotonicity ?? 0;
  const n = powerLaw?.n ?? 0;
  const reasons = [];
  if (!(r2 >= 0.9)) reasons.push(`R² ${r2.toFixed(3)} < 0.9`);
  if (!(beta > 0)) reasons.push(`β ${beta.toFixed(3)} ≤ 0`);
  if (!(mono >= 0.999)) reasons.push(`monotonicity ${(100 * mono).toFixed(0)}% < 100%`);
  if (!(n >= 3)) reasons.push(`only ${n} ladder points`);
  return { reliable: reasons.length === 0, reasons, r2, beta, monotonicity: mono, n };
}

/**
 * HWI — High-Weight Information points.
 * An IROI candidate qualifies when its information yield is in the top
 * `hwiQuantile` of the field AND its coverage is at or above the median.
 */
export function findHWI({ selection, fieldInfoYield, fieldCoverage, opts = {} }) {
  const D = { ...ARBITER_DEFAULTS, ...opts };
  const aBar = quantile(fieldInfoYield, D.hwiQuantile);
  const bBar = quantile(fieldCoverage, D.minCoverageQuantile);
  const qualifying = selection.candidates.filter(
    (c) => c.objectives.A_infoYield >= aBar && c.objectives.B_coverage >= bBar,
  );
  return {
    definition: 'infoYield ≥ Q(hwiQuantile) AND coverage ≥ Q(minCoverageQuantile)',
    bars: { infoYield: aBar, coverage: bBar },
    threshold: { hwiQuantile: D.hwiQuantile, minCoverageQuantile: D.minCoverageQuantile },
    count: qualifying.length,
    points: qualifying.map((c) => ({
      rank: c.rank, index: c.index,
      infoYield: c.objectives.A_infoYield, coverage: c.objectives.B_coverage,
      entropy: c.entropy, locality: c.locality,
    })),
  };
}

/**
 * The Mode Arbiter Unit.
 *
 * Pure function of (measurement, history) → (committed mode, actions, log).
 * Keeps no internal state itself, so a run is reproducible from its history.
 *
 *   measurement: { powerLaw, ciLevel, hwiCount, verdict }
 *   history:     [ { mode, turnover } ... ] oldest→newest, committed modes
 */
export function arbitrate({ measurement, history = [], opts = {} }) {
  const D = { ...ARBITER_DEFAULTS, ...opts };
  const gate = lawGate(measurement.powerLaw);
  const proposed = gate.reliable ? 'POWER-LAW' : 'IROI';

  // consecutive agreement with the last committed mode's PROPOSAL, not its value
  const last = history.length ? history[history.length - 1] : null;
  const currentMode = last ? last.mode : null;
  const streak = (() => {
    let s = 1;                      // this cycle proposes `proposed`
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].proposed !== proposed) break;
      s++;
    }
    return s;
  })();
  const dwell = last ? (last.dwell ?? 0) + 1 : 0;

  const switches = history.filter((h) => h.turnover).length;
  const recent = history.slice(-D.oscillationWindow);
  const recentSwitches = recent.filter((h) => h.turnover).length;
  // Oscillation is judged BEFORE this cycle, so a machine that has already
  // flipped too often locks instead of flipping once more. (Checking after the
  // fact would let the lock be pre-empted by the proposal it is meant to stop.)
  let oscillating = recentSwitches >= D.oscillationLimit;

  const log = [];
  let mode = currentMode || proposed;
  let turnover = false;

  if (!currentMode) {
    // cold start: adopt the proposal immediately — there is nothing to protect
    mode = proposed;
    log.push(`cold start → ${mode} (${gate.reliable ? 'curve is predictive' : 'curve is not predictive: ' + gate.reasons.join('; ')})`);
  } else if (proposed === currentMode) {
    log.push(`holding ${mode} (${streak} agreeing cycle${streak === 1 ? '' : 's'})`);
  } else if (dwell < D.minDwell) {
    log.push(`proposal ${proposed} deferred — dwell ${dwell}/${D.minDwell} in ${mode}`);
  } else if (streak < D.switchAfter) {
    log.push(`proposal ${proposed} pending — ${streak}/${D.switchAfter} consecutive cycles`);
  } else if (oscillating) {
    log.push(`LOCKED in ${mode} — arbiter oscillating (${recentSwitches} switches in last ${D.oscillationWindow}); requesting calibration rather than another switch`);
  } else {
    mode = proposed;
    turnover = true;
    log.push(`switched ${currentMode} → ${proposed} after ${streak} cycles (${gate.reliable ? 'curve now predictive' : gate.reasons.join('; ')})`);
  }

  // Recompute oscillation state INCLUDING this cycle's decision
  const nextHistory = [...history, { mode, proposed, turnover, dwell: turnover ? 0 : dwell }];
  const recentNext = nextHistory.slice(-D.oscillationWindow);
  oscillating = recentNext.filter((h) => h.turnover).length >= D.oscillationLimit;

  const actions = [];
  if (oscillating) actions.push('calibrate-resolution-ladder');
  if (mode === 'POWER-LAW' && gate.reliable) actions.push('prescribe-minimal-mass');
  if (mode === 'IROI') actions.push('maximize-information-yield');

  return {
    schema: ARBITER_SCHEMA_ID,
    mode,
    previousMode: currentMode,
    proposed,
    turnover,
    gate,
    streak,
    dwell,
    oscillating,
    switches,
    actions,
    log,
    history: nextHistory,
    deviation: gate.reliable ? null : {
      // the deviation from the predictive model that the brief asks us to log
      logged: true,
      reasons: gate.reasons,
      metrics: { r2: gate.r2, beta: gate.beta, monotonicity: gate.monotonicity, points: gate.n },
      note: 'IROI mode carries a standing deviation from the power-law model. This record is the audit trail.',
    },
  };
}

// ────────────────────────────────────────────────────────── the cascade ──

/**
 * Analytical adversarial injection set. Deliberately NOT user-supplied data:
 * these are the points the model is least able to explain, derived from the
 * manifold's own geometry.
 */
export function adversarialPoints(model, n) {
  const pts = [];
  const voids = (model && model.voids) || [];
  // void interiors — the projection pushes every real point OUT of these, so
  // mass placed inside is maximally inconsistent with the model's own rule
  for (const v of voids) {
    pts.push({ x: v.center[0], y: v.center[1], z: v.center[2], kind: 'void-interior' });
    for (const ax of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      pts.push({
        x: v.center[0] + ax[0] * v.radius * 0.5,
        y: v.center[1] + ax[1] * v.radius * 0.5,
        z: v.center[2] + ax[2] * v.radius * 0.5,
        kind: 'void-interior',
      });
    }
  }
  // extreme boundary poles of the projected hypersphere — the boundary of 𝓜 itself
  for (const s of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [Math.SQRT1_2, Math.SQRT1_2, 0], [-Math.SQRT1_2, -Math.SQRT1_2, 0]]) {
    pts.push({ x: s[0], y: s[1], z: s[2], kind: 'manifold-corner' });
  }
  return pts;
}

function withPoints(positions, luminosity, pts, fill) {
  const out = new Float32Array(positions.length + pts.length * 3);
  out.set(positions, 0);
  pts.forEach((p, i) => {
    out[positions.length + i * 3] = p.x;
    out[positions.length + i * 3 + 1] = p.y;
    out[positions.length + i * 3 + 2] = p.z;
  });
  const lum = new Float32Array(luminosity.length + pts.length);
  lum.set(luminosity, 0);
  for (let i = 0; i < pts.length; i++) lum[luminosity.length + i] = fill;
  return { positions: out, luminosity: lum };
}

/**
 * C1 — the deviation test. Injects the analytical adversarial set and asks
 * whether Ω̄ moves by more than the confidence interval can absorb. If it does,
 * the statistic is assumption-fragile and the cascade escalates to C2.
 */
export function deviationTest({ positions, luminosity, model, seed = 20261210, opts = {} }) {
  const D = { ...ARBITER_DEFAULTS, ...opts };
  const n = luminosity.length;
  const base = computeOmega({ positions, luminosity });
  const ci = omegaConfidence(base.omega, { seed });
  const width = Math.max(ci.hi95 - ci.lo95, 1e-12);

  let meanL = 0;
  for (let i = 0; i < n; i++) meanL += luminosity[i];
  meanL /= Math.max(1, n);

  // A handful of points among thousands cannot move a mean — measured: 12
  // adversarial points in 4000 shifted Ω̄ by 0.47 CI widths, i.e. the test could
  // never fail. The injection is therefore sized as a FRACTION OF THE SAMPLE
  // (D.adversarialFraction), which is what "an injection that could plausibly
  // matter" actually means at this scale.
  const m = Math.max(1, Math.round(n * D.adversarialFraction));
  const templates = adversarialPoints(model, n);
  const adv = [];
  for (let i = 0; i < m; i++) adv.push(templates[i % templates.length]);

  const injected = withPoints(positions, luminosity, adv, meanL);
  const shifted = computeOmega({ positions: injected.positions, luminosity: injected.luminosity });
  const delta = shifted.scalar.Omega - base.scalar.Omega;
  const widths = Math.abs(delta) / width;

  // Null control: the SAME mass at ordinary interior points. It separates
  // "the statistic is fragile" from "the statistic moves whenever mass is added".
  const rnd = lcgLocal(seed ^ 0x5bf03635);
  const nullPts = [];
  for (let i = 0; i < m; i++) {
    const j = (rnd() * n) | 0;
    nullPts.push({ x: positions[j * 3], y: positions[j * 3 + 1], z: positions[j * 3 + 2], kind: 'interior-null' });
  }
  const nullInj = withPoints(positions, luminosity, nullPts, meanL);
  const nullShift = computeOmega({ positions: nullInj.positions, luminosity: nullInj.luminosity });
  const nullWidths = Math.abs(nullShift.scalar.Omega - base.scalar.Omega) / width;

  const excess = widths - nullWidths;
  const fragile = excess >= D.deviationSignificance;

  return {
    baseline: { Omega: base.scalar.Omega, interval: [ci.lo95, ci.hi95], width },
    shifted: { Omega: shifted.scalar.Omega },
    delta,
    deltaWidths: widths,
    injected: m,
    massFraction: Number((m / (n + m)).toFixed(4)),
    kinds: adv.reduce((acc, p) => { acc[p.kind] = (acc[p.kind] || 0) + 1; return acc; }, {}),
    nullControl: { deltaWidths: nullWidths, injected: m },
    excess,
    fragile,
    interpretation: fragile
      ? `Adversarial injection moved Ω̄ ${widths.toFixed(2)} CI widths against ${nullWidths.toFixed(2)} for the interior null — an excess of ${excess.toFixed(2)} widths. The divergence statistic depends on assumptions the model cannot justify.`
      : `Adversarial injection moved Ω̄ ${widths.toFixed(2)} CI widths against ${nullWidths.toFixed(2)} for an equal-mass interior null (excess ${excess.toFixed(2)}, below the ${D.deviationSignificance} bar). The statistic survives.`,
  };
}

/** Deterministic LCG local to this module (keeps the null control reproducible). */
function lcgLocal(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Action Set 2 — the Cascading Falsification Strategy.
 *
 *   C0  HWI present                              → nominal, no escalation
 *   C1  no HWI, CI healthy                       → deviation test (analytical)
 *   C2  no HWI and CI weak, or C1 came back fragile → Defensive Risk Brief
 *
 * The brief never instructs the operator to supply seed data. It names the
 * assumptions at risk, tells the user what to verify themselves, and records
 * the refusal with its reason.
 */
export function cascade({ mode, hwi, ciLevel, deviation, opts = {} }) {
  const D = { ...ARBITER_DEFAULTS, ...opts };
  const steps = [];

  if (mode !== 'IROI') {
    return {
      level: 'C0',
      escalated: false,
      steps: [{ level: 'C0', outcome: 'not applicable — POWER-LAW mode', detail: 'The cascade only fires under an IROI mandate.' }],
      brief: null,
    };
  }

  if (hwi && hwi.count > 0) {
    steps.push({ level: 'C0', outcome: 'nominal', detail: `${hwi.count} HWI point(s) clear the operational threshold (infoYield ≥ ${hwi.bars.infoYield.toFixed(2)}, coverage ≥ ${hwi.bars.coverage.toFixed(2)}).` });
    return { level: 'C0', escalated: false, steps, brief: null };
  }

  steps.push({ level: 'C0', outcome: 'no HWI', detail: 'No IROI candidate clears both the information-yield and coverage bars.' });

  const ciWeak = ciLevel < D.briefCICeiling;
  if (ciWeak) {
    steps.push({ level: 'C1', outcome: 'skipped', detail: `CI ${(100 * ciLevel).toFixed(1)}% < ${(100 * D.briefCICeiling).toFixed(0)}% — a deviation test cannot resolve what the estimate is too loose to see.` });
    steps.push({ level: 'C2', outcome: 'escalated', detail: 'Defensive Risk Brief issued directly.' });
    return { level: 'C2', escalated: true, steps, brief: buildBrief({ ciWeak: true, deviation: null }) };
  }

  steps.push({ level: 'C1', outcome: deviation ? (deviation.fragile ? 'fragile' : 'survived') : 'not run', detail: deviation ? deviation.interpretation : 'No deviation test supplied.' });

  if (deviation && deviation.fragile) {
    steps.push({ level: 'C2', outcome: 'escalated', detail: 'Deviation test breached the significance bar — Defensive Risk Brief issued.' });
    return { level: 'C2', escalated: true, steps, brief: buildBrief({ ciWeak: false, deviation }) };
  }

  steps.push({ level: 'C1', outcome: 'held', detail: 'Statistic survived the deviation test; escalate to C2 only if a repeat breaches it.' });
  return { level: 'C1', escalated: false, steps, brief: null };
}

function buildBrief({ ciWeak, deviation }) {
  const assumptions = [
    {
      assumption: 'Grid independence of H(𝒟)',
      atRisk: 'The 27-cell entropy neighbourhood is set by B. If Ω̄ depends on B, every headline number is a discretization artifact.',
      verify: 'Recompute Ω with B doubled (the P3 prescription) and compare against the bootstrap interval.',
    },
    {
      assumption: 'Neighbourhood independence of LI',
      atRisk: 'LI is r_k-normalized at fixed k. A boundary ranking that inverts under k means the ATF candidate ordering is an artifact.',
      verify: 'Recompute with k doubled (the P4 prescription) and check whether the boundary ranking survives.',
    },
    {
      assumption: 'Stability of the effect estimate',
      atRisk: 'The SIH effect changes sign across injection masses in a large fraction of samples. A non-monotone resolution ladder means the effect is not being measured, it is being sampled.',
      verify: 'Dense calibration ladder (the P0 prescription); if still non-monotone, the SIH statistic itself needs revision.',
    },
  ];
  if (ciWeak) {
    assumptions.push({
      assumption: 'Sampling adequacy',
      atRisk: 'The bootstrap interval is too wide to separate the statistic from noise at this sample size.',
      verify: 'Increase n (the P5 prescription) before drawing any conclusion from Ω̄.',
    });
  }

  return {
    kind: 'scalarverse.defensive-risk-brief/1',
    title: 'Defensive Risk Brief',
    trigger: ciWeak ? 'IROI mode with no HWI and a CI below the operational ceiling' : 'IROI mode with no HWI and a fragile deviation test',
    assumptionsAtRisk: assumptions,
    whatToDo: [
      'Run the C1 deviation test again on an independent probe stream; a single breach may be sampling.',
      'Apply the calibration prescriptions from the IROI panel before trusting any m*.',
      'Treat every Ω-derived number as conditional until the assumption checks above pass.',
    ],
    refused: {
      request: 'Instruct the operator to manually inject high-certainty, low-probability seed data points.',
      reason: 'This engine accepts no externally supplied points. Every scalar is session-generated because the same state can reach the offline signer; admitting foreign data would convert a provenance-gated tool into a channel for it.',
      alternative: 'The C1 test already performs an adversarial deviation check using analytical injections (void interiors and manifold corners) that nobody supplies and that cost nothing.',
    },
    disclaimer: 'This brief is a statement about model assumptions, not financial risk. It does not recommend any action involving funds.',
  };
}

/**
 * Full MAU cycle: arbitrate, then run the cascade appropriate to the mode.
 */
export function runArbiterCycle({
  measurement, history = [], selection, fieldInfoYield, fieldCoverage,
  positions, luminosity, model, ciLevel, seed = 20261210, opts = {},
}) {
  const D = { ...ARBITER_DEFAULTS, ...opts };
  const decision = arbitrate({ measurement, history, opts });

  let hwi = null;
  let deviation = null;
  if (selection && fieldInfoYield && fieldCoverage) {
    hwi = findHWI({ selection, fieldInfoYield, fieldCoverage, opts });
  }
  if (decision.mode === 'IROI' && positions && luminosity) {
    if (hwi && hwi.count === 0 && ciLevel >= D.briefCICeiling) {
      deviation = deviationTest({ positions, luminosity, model, seed, opts });
    }
  }
  const cascadeResult = cascade({ mode: decision.mode, hwi, ciLevel, deviation, opts });

  return { schema: ARBITER_SCHEMA_ID, decision, hwi, deviation, cascade: cascadeResult };
}
