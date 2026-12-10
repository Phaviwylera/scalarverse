/**
 * Scalarverse — Action Trigger Function (ATF) and the inductive cascade.
 *
 * The ATF is the Decision Engine: it converts the epistemic state (Ω field,
 * bootstrap CI, SIH verdict) into one of three discrete, prioritized actions —
 * COMMIT / INVESTIGATE / MONITOR — and, for COMMIT, stages a mandate.
 *
 * ── Three corrections to the specification, made explicit ──────────────
 *
 * (1) "CI within 90% of the theoretical maximum prior width" conflates two
 *     different numbers. The bootstrap interval HALF-WIDTH and the CONFIDENCE
 *     LEVEL 1 − W/(2Ω̄) both get called "CI" in the spec, and the phrase is
 *     self-contradictory: an interval that stays at 90% of the prior width is
 *     one that has barely shrunk, i.e. WEAK evidence, not strong. This module
 *     therefore gates on both quantities under distinct names:
 *
 *       CONF_LEVEL   = 1 − (u95 − l95)/(2Ω̄)          confidence level
 *       SHRINKAGE    = 1 − (u95 − l95)/priorWidth     fraction of the prior
 *                                                     interval explained away
 *
 *     COMMIT requires CONF_LEVEL ≥ minConfidence AND SHRINKAGE ≥ minShrinkage.
 *
 * (2) "Prioritizing the top 5 points with the highest LI_i" contradicts the
 *     definition of the Locality Index. LI_i = exp(−r_k/r_med) is LARGEST in
 *     the interior of a density ridge — the most ordinary, most local region —
 *     and SMALLEST at the boundary ∂𝓜. Ranking by highest LI therefore selects
 *     the points *furthest* from the boundary mass the action is supposed to
 *     be about. Two orderings are supported:
 *
 *       targeting: 'boundary'  (default) — ascending LI, i.e. closest to ∂𝓜
 *       targeting: 'interior'            — descending LI, the literal reading
 *
 *     The default follows the stated INTENT ("strongest proximity to boundary
 *     mass"); the literal reading is available and reported when used.
 *
 * (3) Action Set 2 asks the pipeline to ingest the top candidate's PRIVATE KEY
 *     into the offline signer. This module does not do that, by design:
 *       · the signing module's provenance gate re-derives keys from the sample
 *         INDEX and never accepts key material as an input — passing a private
 *         key in would delete that invariant;
 *       · every scalar here is randomly generated and holds nothing, so an
 *         auto-executed transfer transfers nothing;
 *       · the SIH effect is ~1e-4 in Ω units, so auto-executing on it would be
 *         executing on noise.
 *     The cascade is therefore implemented as a STAGED MANDATE bound to a
 *     sample index, requiring one explicit human confirmation before the
 *     existing 'signTransfer' path is invoked. The state machine below names
 *     that gate as AWAITING_CONFIRMATION and refuses to skip it.
 *
 * Schema: scalarverse.atf/1. Normative spec: docs/ATF.md.
 */
import { quantile } from './metrics.js';

export const ATF_SCHEMA_ID = 'scalarverse.atf/1';

/** Hard-coded decision thresholds. Every number here is auditable. */
export const ATF_THRESHOLDS = {
  commit: {
    /** SIH verdict required for a high-urgency alert. */
    sihVerdict: 'supported',
    /** Bootstrap confidence level 1 − W/(2Ω̄). */
    minConfidence: 0.90,
    /** Fraction of the prior interval width explained away. */
    minShrinkage: 0.90,
    /** Prior interval width in Ω units (the MSE §4.3 prior). */
    priorWidth: 0.25,
    /**
     * |effect| expressed in standard deviations of the Ω field. A trigger
     * whose effect is a rounding error against the field's own dispersion is
     * not signal; this floor is what stops the engine executing on noise.
     */
    minEffectSigma: 0.5,
    /** Candidates carried into the mandate. */
    topK: 5,
  },
  investigate: {
    sihVerdicts: ['ambiguous', 'underpowered'],
    /** Probe mass scaled to the observed uncertainty. */
    probeCount: 48,
  },
  monitor: {
    sihVerdicts: ['null', 'underpowered'],
    /** Probe cadence for passive acquisition, minutes. */
    cadenceMinutes: 30,
  },
  /** A "high-LI point" must clear both an absolute and a field-relative bar. */
  locality: {
    absoluteMin: 0.80,
    quantile: 0.90,
  },
  minCandidates: 5,
};

/** Degenerate-input contract: the ATF states its own ignorance. */
export const ATF_UNDETERMINED = 'MONITOR';

/** Discrete action states, in priority order. */
export const ATF_ACTIONS = ['COMMIT', 'INVESTIGATE', 'MONITOR'];

/** The state machine from Theory Generator to Execution Trigger. */
export const ATF_STATES = [
  'THEORY',               // Ω field + CI exist
  'SIGNAL',               // ATF evaluated → an action
  'PRIORITIZED',          // candidates ranked (COMMIT / INVESTIGATE only)
  'MANDATE_STAGED',       // COMMIT: intent bound to a sample index
  'AWAITING_CONFIRMATION',// human gate — cannot be skipped
  'EXECUTION_TRIGGER',    // confirmed: signTransfer(index) invoked
  'DATA_ACQUISITION',     // INVESTIGATE: probe plan emitted
  'MONITORING',           // MONITOR: passive cadence
  'COMPLETED',
  'ABORTED',
];

const LEGAL = {
  THEORY: ['SIGNAL'],
  SIGNAL: ['PRIORITIZED', 'DATA_ACQUISITION', 'MONITORING'],
  PRIORITIZED: ['MANDATE_STAGED', 'DATA_ACQUISITION'],
  MANDATE_STAGED: ['AWAITING_CONFIRMATION', 'ABORTED'],
  AWAITING_CONFIRMATION: ['EXECUTION_TRIGGER', 'ABORTED'],
  EXECUTION_TRIGGER: ['COMPLETED'],
  DATA_ACQUISITION: ['COMPLETED'],
  MONITORING: ['COMPLETED'],
  COMPLETED: [],
  ABORTED: [],
};

/** Validate a transition. Throws on an illegal edge — the machine is strict. */
export function assertTransition(from, to) {
  if (!ATF_STATES.includes(from)) throw new Error('atf: unknown state ' + from);
  if (!ATF_STATES.includes(to)) throw new Error('atf: unknown state ' + to);
  if (!(LEGAL[from] || []).includes(to)) {
    throw new Error(`atf: illegal transition ${from} → ${to}`);
  }
  return to;
}

/** The full sequence a COMMIT run walks, for documentation and audit. */
export function commitSequence() {
  return ['THEORY', 'SIGNAL', 'PRIORITIZED', 'MANDATE_STAGED', 'AWAITING_CONFIRMATION', 'EXECUTION_TRIGGER', 'COMPLETED'];
}

function sd(values) {
  const n = values.length;
  if (!n) return 0;
  let m = 0;
  for (let i = 0; i < n; i++) m += values[i];
  m /= n;
  let s = 0;
  for (let i = 0; i < n; i++) { const d = values[i] - m; s += d * d; }
  return Math.sqrt(s / Math.max(1, n - 1));
}

/**
 * Rank candidate points by proximity to the boundary of 𝓜.
 *   targeting 'boundary' (default) → ascending LI (nearest ∂𝓜 first)
 *   targeting 'interior'           → descending LI (literal spec reading)
 */
export function rankCandidates({ locality, omega, targeting = 'boundary', topK = 5 }) {
  const n = locality.length;
  const idx = Array.from({ length: n }, (_, i) => i);
  const dir = targeting === 'interior' ? -1 : 1;
  idx.sort((a, b) => (dir * (locality[a] - locality[b])) || (a - b));
  return idx.slice(0, Math.max(1, topK)).map((i, rank) => ({
    rank: rank + 1,
    index: i,
    locality: locality[i],
    boundaryProximity: 1 - locality[i],
    omega: omega ? omega[i] : null,
  }));
}

/**
 * Evaluate the Action Trigger Function.
 *
 * Inputs:
 *   sih    — a stressTestSIH() result (verdict, effect, power, resolution…)
 *   omega  — an MSE computeOmega() result (for the Ω field, LI, thresholds)
 *   ci     — omegaConfidence() result (falls back to omega.scalar.confidenceInterval)
 *   opts   — { targeting, thresholds, generatedAt }
 *
 * Returns a fully audit-able decision; never throws on weak evidence, it
 * reports MONITOR with a reason instead.
 */
export function evaluateATF({ sih, omega, ci, opts = {} }) {
  const T = { ...ATF_THRESHOLDS, ...(opts.thresholds || {}) };
  const targeting = opts.targeting === 'interior' ? 'interior' : 'boundary';
  const generatedAt = opts.generatedAt || new Date().toISOString();

  if (!omega || !omega.omega || !omega.omega.length) {
    throw new Error('atf: no Ω field — enumerate the manifold before deciding');
  }
  if (!sih) {
    return {
      schema: ATF_SCHEMA_ID,
      generated_at: generatedAt,
      action: ATF_UNDETERMINED,
      urgency: 'low',
      rationale: ['No SIH verdict on record. The engine does not act on an untested hypothesis.'],
      diagnostics: { sihVerdict: null },
      candidates: [],
      mandate: null,
      stateTransition: ['THEORY', 'SIGNAL', 'MONITORING'],
      thresholds: T,
      targeting,
    };
  }

  const confidence = ci || omega.scalar.confidenceInterval || null;
  const presence = confidence ? (confidence.hi95 - confidence.lo95) : Infinity;
  const Omega = omega.scalar.Omega;
  const confLevel = confidence ? confidence.confidence : 0;
  const shrinkage = confidence ? 1 - presence / T.commit.priorWidth : 0;

  const fieldSd = sd(omega.omega);
  const effectSigma = fieldSd > 0 ? Math.abs(sih.effect) / fieldSd : 0;

  // ── locality diagnostics ────────────────────────────────────────────────
  const li = omega.components.locality;
  const liFieldQ90 = quantile(li, T.locality.quantile);
  const liBar = Math.max(T.locality.absoluteMin, liFieldQ90);
  let highLICount = 0;
  for (let i = 0; i < li.length; i++) if (li[i] >= liBar) highLICount++;
  const highLIIdentified = highLICount >= T.minCandidates;

  const diagnostics = {
    sihVerdict: sih.verdict,
    effect: sih.effect,
    effectSigma,
    power: sih.power,
    resolution: sih.resolution,
    confidenceLevel: confLevel,
    shrinkage,
    intervalWidth: confidence ? presence : null,
    priorWidth: T.commit.priorWidth,
    omegaMean: Omega,
    omegaSd: fieldSd,
    omegaVariance: fieldSd * fieldSd,
    liBar,
    liFieldQ90,
    highLICount,
    highLIIdentified,
  };

  const rationale = [];
  const fail = (cond, msg) => { if (!cond) rationale.push(msg); return cond; };

  // ── COMMIT (high urgency) ───────────────────────────────────────────────
  const commitPass =
    fail(sih.verdict === T.commit.sihVerdict, `SIH verdict is "${sih.verdict}", COMMIT requires "${T.commit.sihVerdict}".`) &
    fail(confLevel >= T.commit.minConfidence, `Confidence level ${(100 * confLevel).toFixed(1)}% < ${(100 * T.commit.minConfidence).toFixed(0)}% required.`) &
    fail(shrinkage >= T.commit.minShrinkage, `Interval shrinkage ${(100 * shrinkage).toFixed(1)}% < ${(100 * T.commit.minShrinkage).toFixed(0)}% required — the posterior has not separated from the prior.`) &
    fail(effectSigma >= T.commit.minEffectSigma, `Effect is ${effectSigma.toFixed(2)}σ of the Ω field < ${T.commit.minEffectSigma}σ — signal is within the field's own dispersion.`) &
    fail(highLIIdentified, `Only ${highLICount} point(s) clear the locality bar (need ${T.minCandidates}).`);

  const candidates = rankCandidates({
    locality: li, omega: omega.omega, targeting, topK: T.commit.topK,
  });

  if (commitPass) {
    rationale.length = 0;
    rationale.push('SIH supported at adequate power with a resolved effect and a separated posterior.');
    return {
      schema: ATF_SCHEMA_ID,
      generated_at: generatedAt,
      action: 'COMMIT',
      urgency: 'high',
      rationale,
      diagnostics,
      candidates,
      mandate: {
        kind: 'scalarverse.atf.mandate/1',
        sample_index: candidates[0].index,
        provenance: 'session-sample',
        key_material: 'none — the signer re-derives from the index (provenance gate)',
        requires: 'explicit human confirmation',
        confirmation_token: 'CONFIRM-' + candidates[0].index,
        note: 'Staged intent only. No key is ingested and nothing is signed until confirmation.',
      },
      stateTransition: commitSequence(),
      thresholds: T,
      targeting,
    };
  }

  // ── INVESTIGATE (medium urgency) ───────────────────────────────────────
  if (T.investigate.sihVerdicts.includes(sih.verdict) || !highLIIdentified) {
    if (sih.verdict === 'underpowered' && !highLIIdentified) {
      rationale.push('Underpowered with no high-LI points: acquisition, not action.');
    } else if (T.investigate.sihVerdicts.includes(sih.verdict)) {
      rationale.push('Hypothesis undecided at this power: the cheapest next step is new data, not a mandate.');
    } else {
      rationale.push('Verdict was decisive but no candidate clears the locality bar.');
    }
    return {
      schema: ATF_SCHEMA_ID,
      generated_at: generatedAt,
      action: 'INVESTIGATE',
      urgency: 'medium',
      rationale,
      diagnostics,
      candidates,
      mandate: {
        kind: 'scalarverse.atf.acquisition/1',
        probe_count: T.investigate.probeCount,
        target: 'boundary-shells',
        purpose: 'raise power φ before any commitment',
      },
      stateTransition: ['THEORY', 'SIGNAL', 'PRIORITIZED', 'DATA_ACQUISITION', 'COMPLETED'],
      thresholds: T,
      targeting,
    };
  }

  // ── MONITOR (low urgency) ──────────────────────────────────────────────
  rationale.push('SIH null: the boundary hypothesis is not supported at this power. Passive observation only.');
  return {
    schema: ATF_SCHEMA_ID,
    generated_at: generatedAt,
    action: 'MONITOR',
    urgency: 'low',
    rationale,
    diagnostics,
    candidates: [],
    mandate: null,
    stateTransition: ['THEORY', 'SIGNAL', 'MONITORING', 'COMPLETED'],
    thresholds: T,
    targeting,
  };
}
