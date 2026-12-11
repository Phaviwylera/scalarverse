/**
 * Scalarverse — Failure Taxonomy (FTX).
 *
 * The register (`src/err.js`) is a LIST: fifteen entries, each with a control,
 * a residual and a citation. A list answers "what is on the books". It does not
 * answer "what kind of thing keeps going wrong", and an operator triaging a new
 * situation needs the second question answered.
 *
 * This module turns the list into a hierarchy without copying it. The classes
 * are defined by WHERE in the pipeline the deficit is introduced:
 *
 *     measure ──► compute ──► infer ──► decide ──► certify
 *        D1          D2         D3        D4         D5
 *
 * Each register entry is a MEMBER of exactly one class. Nothing is re-typed:
 * the severity, control kind, residual and evidence are read from `ERR_ENTRIES`
 * at build time, so a class cannot drift from the entry it describes. The
 * taxonomy is derived, and `verifyFTX()` fails the suite if the derivation
 * stops being a total, one-to-one classification.
 *
 * ── What "Structural Deficit" means here ─────────────────────────────────
 *
 * A Structural Deficit is a gap between what the system COMPUTES and what it may
 * LAWFULLY CLAIM, which is:
 *
 *   1. introduced by the method itself, not by a bug or a missing input;
 *   2. permanent — no additional sample, tuning, or override closes it; and
 *   3. already mitigated as far as the design permits, with a stated residual.
 *
 * Point 3 is what makes this a taxonomy rather than a complaint: every member
 * already carries a control. The deficit is what remains after the control, and
 * the residual is the deficit's measured size.
 *
 * ── Why the classes are ordered, not alphabetised ────────────────────────
 *
 * The order is the pipeline order, because that is the order in which a reader
 * meets the deficit: an instrument deficit D1 cannot be repaired downstream, and
 * a governance deficit D5 cannot repair anything upstream. A D1 member bounds
 * every output below it; a D5 member bounds only the trust placed in the
 * apparatus. The taxonomy says which direction the ceiling travels.
 *
 * Schema: scalarverse.ftx/1. Spec: docs/FTX.md.
 */
import { ERR_ENTRIES, SEVERITY, CONTROL_KINDS, ERR_SCHEMA_ID } from './err.js';

export const FTX_SCHEMA_ID = 'scalarverse.ftx/1';

/**
 * The five classes. `cannotClaim` is the operational sentence: the claim that
 * a member of this class permanently forbids, in words an executive can act on.
 */
export const DEFICIT_CLASSES = [
  {
    id: 'D1',
    order: 1,
    name: 'Instrument Deficit',
    stage: 'measure',
    cannotClaim: 'that the system observed something it has no instrument for.',
    statement: 'The measurement cannot reach the phenomenon. The deficit is in the projection, the sampling frame or the observation schema — before any statistic exists.',
    irremediable:
      'No quantity of data repairs an instrument that does not see the phenomenon. More rows from the same projection are more rows of the same projection.',
    residualBehaviour: 'Refuses or labels the output; the number can be produced, but not the claim.',
    ceilingTravels: 'downstream — bounds every output computed from it',
    imposes: ['STOP_CLAIM', 'SCOPE'],
  },
  {
    id: 'D2',
    order: 2,
    name: 'Arithmetic Deficit',
    stage: 'compute',
    cannotClaim: 'that the statistic reached a band the arithmetic forbids.',
    statement: 'The statistic cannot reach the claim even on perfect data. The bound is in the composition rule: a geometric mean, a null distribution, a fit on a saturated sweep.',
    irremediable:
      'A better sample improves precision; it does not move the ceiling. The ceiling is a property of the estimator, not of the evidence.',
    residualBehaviour: 'Caps or rescales the reading; caps are sentences, not penalties.',
    ceilingTravels: 'downstream — bounds the scores computed by it',
    imposes: ['SCOPE', 'DOCUMENT'],
  },
  {
    id: 'D3',
    name: 'Inference Deficit',
    order: 3,
    stage: 'infer',
    cannotClaim: 'that a precise estimate is a finding.',
    statement: 'The step from measured to inferred is where a true number becomes a false conclusion: significance read as materiality, a precise interval read as a discovery, a sign convention read backwards.',
    irremediable:
      'Every inference rule encodes an assumption about what a number means. Making the assumption explicit does not remove it; it makes it checkable.',
    residualBehaviour: 'Discloses the assumption alongside the value, and gates the action behind further tests.',
    ceilingTravels: 'sideways — bounds the interpretation, not the arithmetic',
    imposes: ['SCOPE', 'DOCUMENT'],
  },
  {
    id: 'D4',
    name: 'Decision Deficit',
    order: 4,
    stage: 'decide',
    cannotClaim: 'that the operator chose the reading and not the reverse.',
    statement: 'The place where an operator can legally move the answer: weights, headline selection, the executive summary that discards the four terms behind it.',
    irremediable:
      'A decision layer exists to compress. Compression that keeps every term is not compression. The choice is made by someone; the design can only make it visible.',
    residualBehaviour: 'Hard-gates the headline behind the evidence, and prints the terms next to the number.',
    ceilingTravels: 'inward — bounds the operator rather than the output',
    imposes: ['DOCUMENT', 'AUDIT'],
  },
  {
    id: 'D5',
    name: 'Governance Deficit',
    order: 5,
    stage: 'certify',
    cannotClaim: 'that the apparatus is current, portable, or self-certifying.',
    statement: 'The deficit in knowing whether the system still is what it says it is: a register can go stale, a profile can fail to port, a citation can outlive its code.',
    irremediable:
      'A check proves a file exists, not that the prose still describes it. Certification is a dated act, not a property.',
    residualBehaviour: 'Makes the staleness detectable on every run rather than discovered on audit.',
    ceilingTravels: 'inward — bounds the trust placed in the apparatus',
    imposes: ['AUDIT', 'ESCALATE'],
  },
];

/** Entry id → class id. The one table a human edits; everything else is read. */
export const DEFICIT_MEMBERSHIP = {
  E01: 'D1', // frozen topology — the projection cannot create structure
  E07: 'D1', // unobserved is not calm — the observation schema
  E08: 'D1', // aggregate-only — the frame cannot see individuals
  E02: 'D2', // DCQ ceiling — the composition rule
  E04: 'D2', // residual degeneracy — the naive standard error
  E11: 'D2', // power-law fit — the estimator on a small sweep
  E03: 'D3', // HPA optimism — a precise CI read as a discovery
  E05: 'D3', // sign inversion — a convention read backwards
  E09: 'D3', // confidence is not actionability
  E10: 'D3', // mode oscillation — a recommendation that depends on when it was asked
  E15: 'D3', // proxy inversion — a bridge assumed in the wrong direction
  E06: 'D4', // weight dialing — the operator moving the answer
  E12: 'D4', // executive simplification — the headline discarding its terms
  E13: 'D5', // portability — a profile that does not port
  E14: 'D5', // register staleness — a citation that outlives its code
};

/**
 * Build the taxonomy from the live register.
 *
 * `entries` defaults to `ERR_ENTRIES`; the tests pass the same array the CAH
 * audits, so the taxonomy and the audit cannot disagree about what exists.
 */
export function buildTaxonomy({ entries = ERR_ENTRIES } = {}) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const classes = DEFICIT_CLASSES.map((c) => {
    const members = entries
      .filter((e) => DEFICIT_MEMBERSHIP[e.id] === c.id)
      .map((e) => ({
        id: e.id,
        limitation: e.limitation,
        severity: e.severity,
        controlKind: e.controlKind,
        /** Read from the register, never restated: the residual IS the deficit. */
        residual: e.residual,
        evidence: e.evidence,
        isCritical: e.severity === SEVERITY.CRITICAL,
        isHardGate: e.controlKind === CONTROL_KINDS.HARD_GATE,
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
    return {
      ...c,
      members,
      memberIds: members.map((m) => m.id),
      criticalCount: members.filter((m) => m.isCritical).length,
      hardGateCount: members.filter((m) => m.isHardGate).length,
    };
  });

  const unclassified = entries.filter((e) => !DEFICIT_MEMBERSHIP[e.id]).map((e) => e.id);
  const phantom = Object.keys(DEFICIT_MEMBERSHIP).filter((k) => !byId.has(k));

  return {
    schema: FTX_SCHEMA_ID,
    register: entries.length,
    classes,
    coverage: {
      classified: entries.length - unclassified.length,
      total: entries.length,
      unclassified,
      phantom,
      complete: unclassified.length === 0 && phantom.length === 0,
    },
    /** Ordered by pipeline stage: the order a reader meets the deficits. */
    hierarchy: classes.map((c) => c.id),
    standingNote:
      'Every member already carries a control. The deficit is what remains after the control, and the residual is its measured size. A class with no members is not a clean class — it is an unexamined stage.',
  };
}

/**
 * Verify the taxonomy is a TOTAL, ONE-TO-ONE classification of the register.
 *
 * A taxonomy that silently drops an entry is worse than a list, because it
 * reads as exhaustive. Every check here exists to prevent that reading.
 */
export function verifyFTX(ftx, { entries = ERR_ENTRIES } = {}) {
  const errors = [];
  if (!ftx || typeof ftx !== 'object') return ['taxonomy: expected an object'];
  if (ftx.schema !== FTX_SCHEMA_ID) errors.push(`taxonomy: schema is ${ftx.schema}, expected ${FTX_SCHEMA_ID}`);
  if (!Array.isArray(ftx.classes) || !ftx.classes.length) return [...errors, 'taxonomy: no classes'];

  const known = new Set(entries.map((e) => e.id));
  const seen = new Map();

  for (const c of ftx.classes) {
    for (const f of ['id', 'name', 'stage', 'cannotClaim', 'statement', 'irremediable', 'residualBehaviour', 'ceilingTravels']) {
      if (!c[f]) errors.push(`${c.id || '?'}: missing ${f} — a class without it is a heading, not a class`);
    }
    if (!Array.isArray(c.imposes) || !c.imposes.length) errors.push(`${c.id}: declares no mandates it imposes`);
    if (!Array.isArray(c.members) || !c.members.length) {
      errors.push(`${c.id}: no members — an empty class is an unexamined stage, not a clean one`);
      continue;
    }
    for (const m of c.members) {
      if (seen.has(m.id)) errors.push(`${m.id}: classified twice (${seen.get(m.id)} and ${c.id}) — a deficit has one home`);
      seen.set(m.id, c.id);
      if (!known.has(m.id)) errors.push(`${c.id}: ${m.id} is not in the register — the taxonomy is describing a phantom`);
      if (!m.residual) errors.push(`${m.id}: member carries no residual — the deficit has no measured size`);
      if (!m.evidence) errors.push(`${m.id}: member carries no citation (ERR E14) — the entry can rot silently`);
    }
  }

  for (const e of entries) {
    if (!seen.has(e.id)) errors.push(`${e.id}: unclassified — a taxonomy that omits an entry reads as exhaustive, which is worse than a list`);
  }

  // The hierarchy must run in pipeline order; a class out of order teaches the
  // reader the ceiling travels the wrong way.
  const orders = ftx.classes.map((c) => c.order);
  if (orders.some((o, i) => i > 0 && o <= orders[i - 1])) errors.push('taxonomy: classes are not in pipeline order');

  return errors;
}

/**
 * A human-readable rendering. The audience is not going to read the JSON.
 */
export function taxonomyBrief(ftx = buildTaxonomy()) {
  const lines = [];
  lines.push(`FTX ${FTX_SCHEMA_ID} — ${ftx.register} known limitations, ${ftx.classes.length} structural classes`);
  lines.push('  ordered by pipeline stage — the ceiling travels downstream');
  for (const c of ftx.classes) {
    lines.push('');
    lines.push(`  ${c.id}  ${c.name}  (${c.stage}, ${c.members.length} members, ${c.criticalCount} critical)`);
    lines.push(`      cannot claim: ${c.cannotClaim}`);
    lines.push(`      members: ${c.memberIds.join(', ')}`);
  }
  lines.push('');
  lines.push('  ' + ftx.standingNote);
  return lines.join('\n');
}
