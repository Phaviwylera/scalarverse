/**
 * Scalarverse — Compliance and Auditing Hook (CAH).
 *
 * ── The problem ───────────────────────────────────────────────────────────
 *
 * The Covenant and the narrative are only worth what a third party can verify
 * about them. An investor, an auditor or a regulator is not going to read
 * keccak256 or a Bayesian credible interval, and should not have to. But they
 * must be able to answer one question with evidence rather than trust:
 *
 *   "Is this thing still the thing you told me it was?"
 *
 * That is a question about three separable facts, and conflating them is how
 * audits get passed without anything being checked:
 *
 *   Audit(ERR)            is the liability ledger COMPLETE and does it still
 *                         describe code that exists?
 *   Consistency(MVN)      is the pitch still BOUND to the covenant that backs it?
 *   ProcessState(codebase) is the deployment GATED — has a human actually
 *                         accepted these liabilities in writing?
 *
 * ── The trust rule that matters ───────────────────────────────────────────
 *
 *   T_score is NOT an average.
 *
 * Each component can be true independently, and the conjunction is what a
 * regulator actually needs. A perfect ledger on an ungoverned deployment is a
 * well-documented liability, not a trustworthy system. A gated deployment whose
 * narrative has drifted from its covenant is quoting something the code no
 * longer supports. So T_score is the MINIMUM, capped by whichever component is
 * weakest — the same anti-rescue rule as DCQ, for the same reason.
 *
 * ── Why an auditor can verify this without understanding the math ─────────
 *
 * The response carries a `verify` block: the exact rule used, every component
 * value, and a `recompute` string showing the arithmetic. A third party with a
 * calculator and the response body can confirm T_score was derived and not
 * asserted. That is the whole design goal: the audit result is checkable by
 * someone who does not trust the auditor.
 *
 * ── What T_score is NOT ───────────────────────────────────────────────────
 *
 * It is not a probability, not a security rating, not a valuation, and not a
 * certification. It does not say the system is correct — only that it is still
 * governed, still documented, and still saying what it used to say. A system can
 * score 1.0 here and be measuring nothing at all; that is a different failure,
 * bounded by ERR itself, and priced by the DCQ.
 *
 * Schema: scalarverse.cah/1. Spec: docs/CAH.md.
 */
import { ERR_ENTRIES, SEVERITY, verifyRegister } from './err.js';
import { registerAdvice } from './vpc.js';
import { verifyCovenant, MC_ARTICLES, MVN } from './mc.js';
import { runReadiness } from './dcl.js';

export const CAH_SCHEMA_ID = 'scalarverse.cah/1';

export const CAH_DEFAULTS = {
  /** Component values at or above this are treated as fully met. */
  passAt: 0.95,
  /** Below this the hook returns REFUSE rather than a low number. */
  minTrust: 0.34,
  /** Drift is measured against this, not against an absolute ideal. */
  defaultDriftTolerance: 0.15,
};

/** What a QuerySet may name. Anything else is rejected, not ignored. */
export const CAH_QUERY_SCOPES = ['governance', 'register', 'narrative', 'deployment', 'all'];

/**
 * Audit(ERR) — is the ledger complete AND still describing the codebase?
 *
 * Two failure modes, deliberately scored separately:
 *   coverage   the register has the shape it claims (a control and a residual
 *              on every entry, critical entries acknowledged by design)
 *   citation   each entry cites code that still exists
 *
 * A register can be complete and stale, or current and thin. Averaging those
 * two would let either one hide the other.
 */
export function auditRegister({ entries = ERR_ENTRIES, exists = () => true } = {}) {
  const errors = verifyRegister(entries, exists);
  const cited = errors.filter((e) => /does not exist|stale/.test(e));
  const shaped = errors.filter((e) => !/does not exist|stale/.test(e));

  const critical = entries.filter((e) => e.severity === SEVERITY.CRITICAL);

  // SURFACING, not "binding". An earlier version of this scored a critical
  // limitation as unbound unless it had a hard gate or a cap — which penalised
  // E01 (frozen topology) for being a DISCLOSURE. That is the register being
  // honest: frozen topology is structurally unfixable, so disclosure plus an
  // informed operator is the only available control (M08). Scoring it as a
  // defect would create pressure to relabel disclosures as gates, which is a
  // worse register that reads better. The check is therefore whether every
  // critical limitation actually REACHES the operator through the advice a
  // consumer receives — a real failure mode, with no perverse incentive.
  const surfaced = new Set(registerAdvice(entries).map((a) => a.id));
  const unsurfaced = critical.filter((e) => !surfaced.has(e.id));

  const n = Math.max(1, entries.length);
  const citationScore = 1 - cited.length / n;
  const shapeScore = 1 - shaped.length / n;
  const surfaceScore = 1 - unsurfaced.length / Math.max(1, critical.length);

  // Geometric across the three: a ledger that cites nothing current is not
  // rescued by having the right number of fields.
  const score = Math.pow(Math.max(0, citationScore * shapeScore * surfaceScore), 1 / 3);

  return {
    component: 'Audit(ERR)',
    score: Number(score.toFixed(6)),
    factors: {
      citation: { value: Number(citationScore.toFixed(4)), stale: cited, why: 'every entry cites code that still exists' },
      shape: { value: Number(shapeScore.toFixed(4)), errors: shaped, why: 'every entry declares a control and a residual' },
      surfacing: {
        value: Number(surfaceScore.toFixed(4)),
        unsurfaced: unsurfaced.map((e) => e.id),
        why: 'every critical limitation reaches the operator through the advice a consumer receives — disclosure counts, silence does not',
      },
    },
    detail: `register of ${entries.length}: ${critical.length} critical, ${cited.length} stale citations, ${shaped.length} shape errors, ${unsurfaced.length} unsurfaced critical`,
  };
}

/**
 * Consistency(MVN) — is the pitch still bound to the covenant behind it?
 *
 * Scored as a fraction of the covenant's own checks that pass, so the number
 * moves when the narrative drifts rather than when someone edits a comment.
 */
export function consistencyNarrative({ exists = () => true } = {}) {
  const errors = verifyCovenant({ exists });
  // Each check is one assertion the covenant makes about itself. Count the
  // distinct checks the verifier is capable of failing, not the messages, so
  // one broken citation cannot look like twelve broken promises.
  const kinds = new Set(errors.map(classifyCovenantError));
  const totalChecks = 5; // enforcement · citation · tension-rule · narrative-coverage · vocabulary
  const failed = kinds.size;
  const score = Math.max(0, 1 - failed / totalChecks);
  return {
    component: 'Consistency(MVN)',
    score: Number(score.toFixed(6)),
    factors: {
      checks: totalChecks,
      failed: [...kinds],
      errors,
      why: 'each narrative sentence names the articles backing it, and each article names the code enforcing it',
    },
    detail: errors.length
      ? `${kinds.size} of ${totalChecks} covenant checks failing: ${[...kinds].join(', ')}`
      : `all ${totalChecks} covenant checks pass: ${MC_ARTICLES.length} articles, ${MVN.sentences.length} narrative sentences`,
  };
}

function classifyCovenantError(e) {
  if (/slogan|no mechanism/.test(e)) return 'enforcement';
  if (/does not exist|stale/.test(e)) return 'citation';
  if (/shrug|unresolved|not reconciled/.test(e)) return 'tension-rule';
  if (/backs no sentence|claims nothing|not an article|both cited|pitchSurplus/.test(e)) return 'narrative-coverage';
  if (/cannot honour|stem/.test(e)) return 'vocabulary';
  return 'other';
}

/**
 * ProcessState(codebase) — is the deployment actually gated?
 *
 * This is the component an external auditor cares about most and can verify
 * least: it is satisfied by an artifact a named human signed. So the score is
 * the fraction of the deployment checklist that clears, and an UNSIGNED
 * deployment cannot score, however good the rest of the system is.
 */
export function processState({ config = {} } = {}) {
  let readiness;
  try {
    readiness = runReadiness(config);
  } catch (err) {
    return {
      component: 'ProcessState(codebase)',
      score: 0,
      factors: { error: String(err && err.message || err) },
      detail: 'the deployment gate could not be evaluated',
    };
  }
  const items = readiness.items || [];
  const passed = items.filter((i) => i.pass).length;
  const n = Math.max(1, items.length);
  // A checklist with no items is not a passing checklist.
  const score = items.length ? Number((passed / n).toFixed(6)) : 0;
  return {
    component: 'ProcessState(codebase)',
    score,
    factors: {
      passed,
      total: items.length,
      decision: readiness.decision,
      failed: items.filter((i) => !i.pass).map((i) => ({ id: i.id, reason: i.reason })),
      why: 'the deployment gate is satisfied by named human attestation, not by configuration',
    },
    detail: `${passed}/${items.length} deployment checks clear · ${readiness.decision}`,
  };
}

/**
 * The hook itself.
 *
 * `querySet`       — the operational focus: which components are in scope
 * `driftTolerance` — the acceptable degradation of the process
 *
 * Drift is the fall from a recorded baseline, not the distance from a perfect
 * system. A deployment that has always scored 0.80 and still scores 0.80 has
 * not drifted, and saying otherwise would train the operator to ignore the flag.
 */
export function audit({
  querySet = { scope: 'all' },
  driftTolerance,
  baseline = null,
  config = {},
  exists = () => true,
  entries = ERR_ENTRIES,
  /** The override ledger. Attempted deviations must be visible to the auditor. */
  overrideLedger = [],
  now = new Date().toISOString(),
} = {}) {
  const D = CAH_DEFAULTS;
  const tol = typeof driftTolerance === 'number' ? driftTolerance : D.defaultDriftTolerance;

  // --- input validation: refuse, never silently ignore --------------------
  const errors = [];
  const scope = querySet && querySet.scope ? String(querySet.scope) : 'all';
  if (!CAH_QUERY_SCOPES.includes(scope)) {
    errors.push(`querySet.scope: "${scope}" is not one of ${CAH_QUERY_SCOPES.join(', ')}`);
  }
  if (typeof driftTolerance !== 'undefined' && (typeof driftTolerance !== 'number' || !Number.isFinite(driftTolerance))) {
    errors.push('driftTolerance: must be a finite number');
  } else if (typeof driftTolerance === 'number' && (driftTolerance < 0 || driftTolerance > 1)) {
    errors.push('driftTolerance: must lie in [0,1] — it is a share of allowed degradation');
  }
  if (errors.length) {
    return {
      schema: CAH_SCHEMA_ID,
      at: now,
      status: 'REJECTED',
      tScore: null,
      errors,
      note: 'The hook refuses a malformed query rather than guessing at its intent.',
    };
  }

  const components = {
    audit: auditRegister({ entries, exists }),
    consistency: consistencyNarrative({ exists }),
    process: processState({ config }),
  };

  const inScope = {
    governance: ['audit', 'consistency'],
    register: ['audit'],
    narrative: ['consistency'],
    deployment: ['process'],
    all: ['audit', 'consistency', 'process'],
  }[scope];
  const selected = inScope.map((k) => components[k]);

  // The trust rule: a CONJUNCTION, so the weakest selected component sets it.
  const tScore = Number(Math.min(...selected.map((c) => c.score)).toFixed(6));
  const weakest = selected.reduce((a, b) => (b.score < a.score ? b : a));

  // --- drift against the caller's own baseline ---------------------------
  let drift = null;
  if (baseline && typeof baseline.tScore === 'number') {
    const fall = Number((baseline.tScore - tScore).toFixed(6));
    drift = {
      baselineT: baseline.tScore,
      currentT: tScore,
      fall,
      tolerance: tol,
      exceeded: fall > tol,
      reading: fall > tol
        ? `DRIFT: T fell ${fall.toFixed(3)} from the recorded baseline of ${baseline.tScore.toFixed(3)}, beyond the ${tol.toFixed(3)} tolerance — the process degraded; investigate before trusting the current state.`
        : fall > 0
          ? `Movement within tolerance: T fell ${fall.toFixed(3)}, inside the ${tol.toFixed(3)} allowed. Not a finding.`
          : fall < 0
            ? `T improved by ${Math.abs(fall).toFixed(3)} over the baseline. An improvement is not evidence of correctness — check that the baseline was not itself recorded during a degradation.`
            : `T is unchanged from the baseline.`,
    };
  } else if (baseline) {
    drift = { tolerance: tol, exceeded: false, reading: 'A baseline was supplied without a numeric tScore and was ignored rather than trusted.' };
  }

  // --- overrides: an attempted deviation lowers the reported trust ---------
  // A structural override cannot be granted (it is a statement about the
  // instrument, not a setting), but the ATTEMPT is real information for an
  // auditor: it says someone wanted a number the system cannot give. That is
  // recorded, and it caps the reading — a system being pushed toward a use it
  // forbids is not a system to certify at its face value.
  const overrides = summarizeLedger(overrideLedger);
  const tFinal = overrides.structural > 0
    ? Number((Math.min(tScore, D.minTrust)).toFixed(6))
    : Number((tScore - 0.05 * overrides.granted).toFixed(6));

  const status = drift && drift.exceeded
    ? 'DRIFT_EXCEEDED'
    : tFinal >= D.passAt ? 'TRUSTED'
      : tFinal >= D.minTrust ? 'DEGRADED' : 'REFUSE';

  return {
    schema: CAH_SCHEMA_ID,
    at: now,
    status,
    tScore: tFinal,
    /** The score before the override ledger was applied, so the difference is visible. */
    tScoreBeforeOverrides: tScore,
    overrides,
    querySet: { scope, inScope },
    driftTolerance: tol,
    components,
    weakest: weakest.component,
    drift,
    /**
     * Everything an external party needs to re-derive the answer themselves.
     * `recompute` is deliberately arithmetic a person can do by hand.
     */
    verify: {
      rule: 'T_score = min(score of each in-scope component) — a conjunction, not an average',
      inScope: inScope.map((k) => ({ key: k, component: components[k].component, score: components[k].score })),
      recompute: `min(${inScope.map((k) => components[k].score).join(', ')}) = ${tScore}`
        + (overrides.structural > 0
          ? ` then capped to ${D.minTrust} by ${overrides.structural} attempted structural override(s) = ${tFinal}`
          : overrides.granted > 0
            ? ` then −0.05 × ${overrides.granted} granted override(s) = ${tFinal}`
            : ''),
      passAt: D.passAt,
      bands: { TRUSTED: `>= ${D.passAt}`, DEGRADED: `>= ${D.minTrust} and < ${D.passAt}`, REFUSE: `< ${D.minTrust}` },
      independentlyCheckable: [
        'Audit(ERR): open any cited file in the response — each register entry names its evidence path',
        'Consistency(MVN): re-run verifyCovenant() — the response lists every failing check',
        'ProcessState: the failed checklist items are enumerated with reasons, each traceable to a person or an artifact',
      ],
    },
    overrideNote: overrides.structural > 0
      ? `${overrides.structural} attempt(s) were logged to override a STRUCTURAL constraint. Those attempts were recorded and were not effective; they cap this reading at ${D.minTrust}. An override can suppress a label; it cannot supply a measurement.`
      : overrides.granted > 0
        ? `${overrides.granted} scoped override(s) are in force, each lowering this reading by 0.05. A scoped override changes a strictness setting, not a measurement.`
        : 'No overrides are in force.',
    doesNotMean: [
      'Not a probability, a security rating, a valuation, or a certification.',
      'Not evidence that the system is correct, only that it is still governed, documented and self-consistent.',
      'A system can score 1.0 here while measuring nothing — that failure is bounded by ERR and priced by the DCQ, not by this hook.',
    ],
    standing: 'The process is the profit: this verifies the process, not the outcome.',
  };
}

/** Count the ledger by effect, without importing the override module's full surface. */
function summarizeLedger(ledger) {
  if (!Array.isArray(ledger) || ledger.length === 0) {
    return { entries: 0, structural: 0, granted: 0, invalid: 0, headline: 'no overrides recorded' };
  }
  const structural = ledger.filter((l) => l.status === 'REFUSED_STRUCTURAL').length;
  const granted = ledger.filter((l) => l.status === 'GRANTED_SCOPED').length;
  const invalid = ledger.filter((l) => l.status === 'INVALID' || l.status === 'UNKNOWN_CONSTRAINT').length;
  return {
    entries: ledger.length,
    structural,
    granted,
    invalid,
    header: ledger.filter((l) => l.status === 'REFUSED_STRUCTURAL').map((l) => ({ operator: l.operator, constraint: l.constraint, at: l.at })),
    headline: structural
      ? `${structural} attempted structural override(s) recorded; ${granted} scoped override(s) granted`
      : `${granted} scoped override(s) granted, ${invalid} invalid request(s)`,
  };
}

/** One-line human summary, for a regulator reading a single row of a log. */
export function cahSummary(result) {
  if (!result || result.tScore === null) return `CAH ${result?.status || 'UNKNOWN'} — no score returned`;
  return `CAH ${result.status} · T=${result.tScore.toFixed(3)} · weakest ${result.weakest}${result.drift && result.drift.exceeded ? ' · DRIFT EXCEEDED' : ''}`;
}
