/**
 * Scalarverse — DBR: the Declared Balance Reconciliation sidecar.
 *
 * ═══ WHAT THIS IS ════════════════════════════════════════════════════════
 *
 * A refusal-producing harness that consumes OPERATOR-SUPPLIED, PROVENANCE-
 * TAGGED balance and weight vectors and answers exactly one question:
 *
 *     do these two vectors agree with each other?
 *
 * It answers nothing else, and its output says so on every record.
 *
 * ═══ WHAT THIS IS NOT ════════════════════════════════════════════════════
 *
 * It is NOT a balance feed, a chain reader, a wallet tracker, or an oracle.
 * It never contacts a network, never resolves an address, and never sees a
 * key. Both vectors arrive as arguments. If the caller supplies nothing, the
 * module has nothing, and it says so rather than substituting a model.
 *
 * This distinction is not stylistic. `kgs.boundary` (schema) and
 * `edfp.aggregateOnly` (observation) are entries in `NON_CALIBRABLE`: no
 * authority tier may revise them, because a pipeline that reads per-wallet
 * balances is a different pipeline, not a stricter one (docs/FLIP.md §4).
 * A module that MANUFACTURED a balance would be a violation wearing a new
 * filename. A module that RECONCILES an operator's declared balance is a
 * sidecar, because the data enters from outside the instrument's boundary
 * and the instrument's records are not altered by it.
 *
 * The difference between those two sentences is the entire reason this file
 * can exist. `src/dbr.js` is deliberately UNWIRED — nothing in src/main.js,
 * src/worker-core.js, src/adapter.js or the UI imports it, and a test
 * asserts that. It runs only when an operator calls it, out of band.
 *
 * ═══ THE ALGEBRA, AND WHY IT NEEDS A GATE ════════════════════════════════
 *
 *   b_i    operator-declared balance of row i          b_i ≥ 0
 *   w_i    operator-declared weight of row i           w_i > 0, Σw = 1
 *   S      Σ b_i                                       the declared total
 *   s_i    b_i / S                                     the realized share
 *
 *     DBR_i        = s_i / (1/n)   =  n · b_i / S      (uniform reference)
 *     RatioProof_i = s_i / w_i                         (declared reference)
 *
 * DBR_i is "how many times the mean row does this row hold". It is a pure
 * shape statistic: mean(DBR) ≡ 1 and Σ DBR_i ≡ n for any input whatsoever,
 * so it can never be vacuous — and it can never be wrong, only descriptive.
 *
 * RatioProof_i is the actual test: the realized share against the share the
 * operator DECLARED. For a consistent input (b_i = B · w_i) it is exactly 1
 * on every row; for unrelated vectors it spans orders of magnitude. The
 * module refuses unless every row lands inside TargetTolerance [0.9, 1.1].
 *
 * ── The degeneracy, stated before someone finds it and calls it a bug ────
 *
 * RatioProof is scale-invariant and therefore VACUOUS whenever the balance
 * vector is derived from the reference vector it is being checked against.
 * Set b_i := B · w_i and every ratio is 1, for every input, always — with
 * no balance ever observed. `observerTautology()` in this module returns
 * that vector, so the claim is executable rather than asserted, and the
 * adjudicator (`OBSERVER`) that would rely on it is refused for exactly
 * this reason (docs/DBR.md §2).
 *
 * So a passing RatioProof proves ONE thing: the two vectors are mutually
 * consistent. It proves nothing about the world. That is why provenance is
 * a hard gate here rather than a comment, and why the record returned to
 * the caller carries `doesNotProve` next to every number it reports.
 *
 * ═══ THE THREE MODES, AND WHY ONLY ONE IS ADMISSIBLE ═════════════════════
 *
 *   SUSPENDED      compute + refuse + emit NO directive. The only mode the
 *                  module will run in. Its output is a reconciliation
 *                  record: an audit artefact, not an input to a decision.
 *
 *   OBSERVER       REFUSED — tautological. It would set
 *                  b_i := k · reference_i and then "confirm" the reference
 *                  against itself. `observerTautology(weights)` computes
 *                  precisely the RatioProof vector that mode would certify:
 *                  identically 1. It cannot fail, therefore it measures
 *                  nothing.
 *
 *   TRANSACTIONAL  REFUSED — forbidden upstream. It would require the
 *                  pipeline to observe per-wallet balances, which
 *                  `edfp.aggregateOnly` and `kgs.boundary` forbid at every
 *                  tier. `TRANSACTIONAL_BLOCKERS` names them, and the
 *                  refusal verifies they are still in NON_CALIBRABLE before
 *                  relying on them: if governance ever removed one, the
 *                  premise of this refusal would be void and the module
 *                  must fail loudly rather than keep citing a dead rule.
 *
 * A decision that no tier may revise is not enforced by a paragraph. Both
 * refusals are executable here, and the tests drive them.
 *
 * Schema: scalarverse.dbr/1. Spec: docs/DBR.md (ADR-001).
 */
import { NON_CALIBRABLE } from './flip.js';

export const DBR_SCHEMA_ID = 'scalarverse.dbr/1';

/** The modes, so a caller can name the one it is not allowed to use. */
export const DBR_MODE = Object.freeze({
  SUSPENDED: 'SUSPENDED',
  OBSERVER: 'OBSERVER',
  TRANSACTIONAL: 'TRANSACTIONAL',
});

/** Refusal codes. Every refusal is one of these — never a bare throw. */
export const DBR_REFUSAL = Object.freeze({
  /** provenance too weak, anchors not independent, or ratios out of tolerance */
  CONFLICTED_ANCHOR: 'CONFLICTED_ANCHOR',
  /** a mode other than SUSPENDED was requested */
  MODE_REFUSED: 'MODE_REFUSED',
  /** rows or provenance do not satisfy the contract */
  SCHEMA_MISMATCH: 'SCHEMA_MISMATCH',
  /** the balance and weight vectors claim the same origin: the proof is vacuous */
  NO_INDEPENDENT_ANCHOR: 'NO_INDEPENDENT_ANCHOR',
});

/**
 * Acceptable RatioProof band. Outside this, the declared balances do not
 * agree with the declared weights at the row, and the reconciliation fails.
 */
export const TARGET_TOLERANCE = Object.freeze({ min: 0.9, max: 1.1 });

/** The basis of a RatioProof band: symmetric in log space around 1. */
export const TOLERANCE_BASIS = 'symmetric ±10% around RatioProof = 1 (log-symmetric: 1/1.1 = 0.909…)';

/**
 * How much a provenance claim is worth. The ordering is the gate: only the
 * first two may support a reconciliation.
 *
 * MODEL_DERIVED is listed rather than omitted on purpose. This system's model
 * has no balance column (docs/LIVE_SYNC.md §7), so a "model-derived balance"
 * is a relabelled scalar — the exact substitution that produced E15. It must
 * be refusable BY NAME, not by crashing on an unknown string.
 */
export const PROVENANCE_STRENGTH = Object.freeze({
  ATTESTED_CHAIN: 'ATTESTED_CHAIN',
  ATTESTED_OPERATOR: 'ATTESTED_OPERATOR',
  MODEL_DERIVED: 'MODEL_DERIVED',
  UNATTESTED: 'UNATTESTED',
});

/** Provenance classes that may support a reconciliation. */
export const ADMISSIBLE_PROVENANCE = Object.freeze([
  PROVENANCE_STRENGTH.ATTESTED_CHAIN,
  PROVENANCE_STRENGTH.ATTESTED_OPERATOR,
]);

/**
 * The NON_CALIBRABLE entries TRANSACTIONAL mode would have to repeal.
 *
 * `aggregateOnly` is the observation boundary (the frame cannot see
 * individuals); `kgs.boundary` is the schema boundary (no balance field may
 * exist at all). Repealing either changes what the system OBSERVED, not what
 * it concluded — see docs/FLIP.md §4.
 */
export const TRANSACTIONAL_BLOCKERS = Object.freeze([
  'edfp.aggregateOnly',
  'kgs.boundary',
]);

/**
 * A refusal is an object, not a string, because the caller has to act on it.
 *
 * `code` is the contract; `reason` is the sentence an operator reads; `at`
 * names the row or the gate that produced it so the refusal is locatable in
 * the input rather than merely announced.
 */
export class DBRRefusal extends Error {
  constructor(code, reason, at = null) {
    super(code + ': ' + reason);
    this.name = 'DBRRefusal';
    this.code = code;
    this.reason = reason;
    this.at = at;
  }
}

const refuse = (code, reason, at) => { throw new DBRRefusal(code, reason, at); };

function requireFinite(value, name, at) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    refuse(DBR_REFUSAL.SCHEMA_MISMATCH, name + ' must be a finite number', at);
  }
}

/** Tolerance for a declared band; validated rather than trusted. */
function normalizeTolerance(tolerance) {
  if (tolerance == null) return { ...TARGET_TOLERANCE };
  const { min, max } = tolerance;
  requireFinite(min, 'tolerance.min', 'tolerance');
  requireFinite(max, 'tolerance.max', 'tolerance');
  if (!(min > 0 && min < 1 && max > 1)) {
    refuse(DBR_REFUSAL.SCHEMA_MISMATCH,
      'tolerance must bracket 1 (got [' + min + ', ' + max + ']) — a band that excludes 1 refuses every consistent input', 'tolerance');
  }
  return { min, max };
}

/**
 * Verify the NON_CALIBRABLE entries that justify the TRANSACTIONAL refusal
 * still exist. Called before refusing on that ground, so a governance change
 * cannot silently leave the refusal citing a repealed rule.
 */
export function transactionalBasis() {
  const present = new Set(NON_CALIBRABLE.map((n) => n.id));
  const missing = TRANSACTIONAL_BLOCKERS.filter((id) => !present.has(id));
  return { ok: missing.length === 0, missing, blockers: [...TRANSACTIONAL_BLOCKERS] };
}

/**
 * The OBSERVER tautology, made executable.
 *
 * Given any weight vector, return the RatioProof vector that a mode deriving
 * its balances from those weights would "measure". It is identically 1 — for
 * every input, at every scale — because the quantity and the normaliser it is
 * checked against are the same numbers. A test that cannot fail is not a test.
 *
 * @param {number[]} weights positive weights (need not be normalized)
 * @returns {{ ratios: number[], maxDeviation: number, vacuous: boolean }}
 */
export function observerTautology(weights) {
  if (!Array.isArray(weights) || weights.length < 2) {
    throw new TypeError('observerTautology: at least 2 weights are required');
  }
  for (const w of weights) {
    if (typeof w !== 'number' || !Number.isFinite(w) || w <= 0) {
      throw new RangeError('observerTautology: every weight must be finite and > 0');
    }
  }
  const total = weights.reduce((a, b) => a + b, 0);
  // Deriving balances from the same weights: b_i := total · w_i.
  const balances = weights.map((w) => total * w);
  const S = balances.reduce((a, b) => a + b, 0);
  const ratios = balances.map((b, i) => (b / S) / (weights[i] / total));
  const maxDeviation = ratios.reduce((m, r) => Math.max(m, Math.abs(r - 1)), 0);
  return {
    ratios,
    maxDeviation,
    // The band could only be breached by floating-point error.
    vacuous: maxDeviation < 1e-12,
  };
}

/**
 * Adjudicate an operator-supplied pair of vectors.
 *
 * @param {object}   input
 * @param {string}   [input.mode]        must be SUSPENDED (default)
 * @param {object}   input.provenance    { class, source, balanceAnchor, weightAnchor, observedAt }
 * @param {Array}    input.rows          [{ index, balance, weight }] — operator-supplied
 * @param {object}   [input.tolerance]   { min, max }, defaults to TARGET_TOLERANCE
 * @returns {object} a reconciliation record; verdict is RECONCILED or the call throws a DBRRefusal
 */
export function dbr({
  mode = DBR_MODE.SUSPENDED,
  provenance,
  rows,
  tolerance,
} = {}) {
  // ── gate 0: the mode ───────────────────────────────────────────────────
  if (mode === DBR_MODE.OBSERVER) {
    refuse(DBR_REFUSAL.MODE_REFUSED,
      'OBSERVER is tautological: it derives the balance vector from the reference it then confirms, '
      + 'so RatioProof is identically 1 for every input and the check cannot fail. '
      + 'observerTautology() returns that vector; docs/DBR.md §2 has the derivation.', 'mode');
  }
  if (mode === DBR_MODE.TRANSACTIONAL) {
    const basis = transactionalBasis();
    if (!basis.ok) {
      refuse(DBR_REFUSAL.MODE_REFUSED,
        'TRANSACTIONAL cited a non-calibratable boundary that no longer exists (' + basis.missing.join(', ')
        + '). The refusal\'s premise is void and this module will not repeat it: docs/FLIP.md §4.',
        'mode');
    }
    refuse(DBR_REFUSAL.MODE_REFUSED,
      'TRANSACTIONAL is forbidden upstream, not by preference: it requires the pipeline to observe '
      + 'per-wallet balances, which ' + TRANSACTIONAL_BLOCKERS.join(' and ')
      + ' forbid at every authority tier. Changing either changes what the system OBSERVED, '
      + 'not what it CONCLUDED (docs/DBR.md §3; docs/FLIP.md §4).', 'mode');
  }
  if (mode !== DBR_MODE.SUSPENDED) {
    refuse(DBR_REFUSAL.MODE_REFUSED,
      'unknown mode "' + mode + '"; the only admissible mode is ' + DBR_MODE.SUSPENDED, 'mode');
  }

  // ── gate 1: provenance ─────────────────────────────────────────────────
  if (!provenance || typeof provenance !== 'object') {
    refuse(DBR_REFUSAL.CONFLICTED_ANCHOR,
      'no provenance was supplied. A reconciliation without a stated origin is a pair of numbers '
      + 'with no claim attached, and this module will not manufacture the claim.', 'provenance');
  }
  const { class: provenanceClass, source, balanceAnchor, weightAnchor, observedAt } = provenance;

  if (!ADMISSIBLE_PROVENANCE.includes(provenanceClass)) {
    if (provenanceClass === PROVENANCE_STRENGTH.MODEL_DERIVED) {
      refuse(DBR_REFUSAL.CONFLICTED_ANCHOR,
        'provenance ' + PROVENANCE_STRENGTH.MODEL_DERIVED + ' is refused: this system\'s model holds no '
        + 'balance column (docs/LIVE_SYNC.md §7), so a model-derived balance is a relabelled scalar. '
        + 'That substitution is E15 (a proxy read as its referent), and this module exists downstream of it, '
        + 'not to repeat it.', 'provenance.class');
    }
    refuse(DBR_REFUSAL.CONFLICTED_ANCHOR,
      'provenance class "' + provenanceClass + '" is not admissible; accepted: '
      + ADMISSIBLE_PROVENANCE.join(', '), 'provenance.class');
  }
  if (typeof source !== 'string' || source.trim().length === 0) {
    refuse(DBR_REFUSAL.CONFLICTED_ANCHOR,
      'provenance.source must name where the vectors came from', 'provenance.source');
  }
  if (typeof observedAt !== 'string' || Number.isNaN(Date.parse(observedAt))) {
    refuse(DBR_REFUSAL.CONFLICTED_ANCHOR,
      'provenance.observedAt must be a parseable timestamp — an undated declaration cannot be reconciled '
      + 'against anything later', 'provenance.observedAt');
  }

  // Independence: the proof compares balances against weights. If both come
  // from the same anchor, the comparison is vacuous (the OBSERVER degeneracy
  // in a different disguise) and must be refused, not reported as a pass.
  if (typeof balanceAnchor !== 'string' || balanceAnchor.trim().length === 0
    || typeof weightAnchor !== 'string' || weightAnchor.trim().length === 0) {
    refuse(DBR_REFUSAL.NO_INDEPENDENT_ANCHOR,
      'both anchors are required: a RatioProof compares the balance vector against the weight vector, '
      + 'so each needs a stated origin. Missing one makes the comparison unanchored.', 'provenance');
  }
  if (balanceAnchor.trim() === weightAnchor.trim()) {
    refuse(DBR_REFUSAL.NO_INDEPENDENT_ANCHOR,
      'balanceAnchor and weightAnchor are the same origin ("' + balanceAnchor.trim() + '"). '
      + 'A vector checked against a reference derived from itself always passes — that is the OBSERVER '
      + 'tautology (docs/DBR.md §2), and it is refused here rather than merely documented.', 'provenance');
  }

  // ── gate 2: the rows ───────────────────────────────────────────────────
  if (!Array.isArray(rows) || rows.length < 2) {
    refuse(DBR_REFUSAL.SCHEMA_MISMATCH,
      'rows must be an array of at least 2 entries — a ratio needs a population to be a share of', 'rows');
  }
  const seen = new Set();
  const parsed = rows.map((row, i) => {
    const at = 'rows[' + i + ']';
    if (!row || typeof row !== 'object') refuse(DBR_REFUSAL.SCHEMA_MISMATCH, at + ' must be an object', at);
    const { index, balance, weight } = row;
    requireFinite(balance, at + '.balance', at);
    requireFinite(weight, at + '.weight', at);
    if (balance < 0) {
      refuse(DBR_REFUSAL.SCHEMA_MISMATCH, at + '.balance must be ≥ 0 (negative holdings are not a balance)', at);
    }
    if (weight <= 0) {
      refuse(DBR_REFUSAL.SCHEMA_MISMATCH,
        at + '.weight must be > 0 — a zero reference share makes RatioProof infinite, not large', at);
    }
    const id = index === undefined ? i : index;
    if (seen.has(id)) {
      refuse(DBR_REFUSAL.SCHEMA_MISMATCH, 'duplicate index ' + JSON.stringify(id) + ' at ' + at, at);
    }
    seen.add(id);
    return { index: id, balance, weight };
  });

  const band = normalizeTolerance(tolerance);
  const total = parsed.reduce((a, r) => a + r.balance, 0);
  if (!(total > 0)) {
    refuse(DBR_REFUSAL.SCHEMA_MISMATCH,
      'the declared balances sum to 0: every share is undefined and RatioProof cannot be formed', 'rows');
  }
  const weightSum = parsed.reduce((a, r) => a + r.weight, 0);
  const n = parsed.length;
  const uniform = 1 / n;

  // ── the arithmetic ─────────────────────────────────────────────────────
  const computed = parsed.map((r) => {
    const share = r.balance / total;
    const declaredShare = r.weight / weightSum;
    const dbrValue = share / uniform;             // n · b_i / S
    const ratioProof = share / declaredShare;     // s_i / w_i
    return {
      index: r.index,
      balance: r.balance,
      weight: r.weight,
      share,
      declaredShare,
      dbr: dbrValue,
      ratioProof,
      deviation: ratioProof - 1,
      withinTolerance: ratioProof >= band.min && ratioProof <= band.max,
    };
  });

  const ratios = computed.map((r) => r.ratioProof);
  const sorted = [...ratios].sort((a, b) => a - b);
  const ratioProofMedian = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const firstOut = computed.find((r) => !r.withinTolerance);

  // ── gate 3: the proof ──────────────────────────────────────────────────
  if (firstOut) {
    refuse(DBR_REFUSAL.CONFLICTED_ANCHOR,
      'declared balances do not agree with the declared weights: row ' + JSON.stringify(firstOut.index)
      + ' has RatioProof ' + firstOut.ratioProof.toFixed(6) + ', outside [' + band.min + ', ' + band.max
      + '] (realized share ' + firstOut.share.toFixed(6) + ' vs declared ' + firstOut.declaredShare.toFixed(6)
      + '). One of the two vectors is wrong, or they describe different populations; '
      + 'the reconciliation cannot tell which, and does not guess.', 'rows[' + computed.indexOf(firstOut) + ']');
  }

  // Fold rather than spread: Math.max(...ratios) passes one argument per row and
  // overflows the stack past ~100k rows, which in a reconciliation harness is an
  // input size, not an edge case.
  let ratioProofMin = Infinity, ratioProofMax = -Infinity;
  for (const r of ratios) {
    if (r < ratioProofMin) ratioProofMin = r;
    if (r > ratioProofMax) ratioProofMax = r;
  }
  const spread = ratioProofMax - ratioProofMin;

  return {
    schema: DBR_SCHEMA_ID,
    mode: DBR_MODE.SUSPENDED,
    verdict: 'RECONCILED',
    suspended: true,
    emitsDirective: false,
    provenance: {
      class: provenanceClass,
      source,
      balanceAnchor,
      weightAnchor,
      observedAt,
    },
    tolerance: { ...band, basis: TOLERANCE_BASIS },
    rows: computed,
    summary: {
      n,
      total,
      weightSum,
      ratioProofMin,
      ratioProofMax,
      ratioProofMedian,
      maxDeviation: computed.reduce((m, r) => Math.max(m, Math.abs(r.deviation)), 0),
      spread,
      withinTolerance: computed.filter((r) => r.withinTolerance).length,
      // DBR is a shape statistic: these two identities hold for ANY input.
      dbrMean: computed.reduce((a, r) => a + r.dbr, 0) / n,
      dbrSum: computed.reduce((a, r) => a + r.dbr, 0),
    },
    /** What a RECONCILED verdict establishes. One line, deliberately narrow. */
    proves: [
      'the two operator-supplied vectors describe the same population shape, within the declared tolerance',
      'each declared weight is consistent with the declared balance at that row',
    ],
    /** What it does not establish. Travels with the record (Covenant §5, E12). */
    doesNotProve: [
      'that either vector is true — the module reads no chain, resolves no address, and holds no key',
      'that any address holds funds: provenance is a claim by the supplier, checked for independence, not for accuracy',
      'that accumulation exists: a reconciliation is an audit artefact, never a possession measure (docs/PCI.md §1)',
      'that a decision should follow: this mode emits no directive, by construction',
    ],
    limitations: [
      'RatioProof is scale-invariant, so any common rescaling of the balances leaves the verdict unchanged',
      'the module cannot detect a consistently fabricated pair of vectors; it can only refuse a self-referential one',
      'tolerance is a judgement (±10%), not a law, and is echoed on every record',
    ],
  };
}

export default { dbr, observerTautology, transactionalBasis, DBR_SCHEMA_ID };
