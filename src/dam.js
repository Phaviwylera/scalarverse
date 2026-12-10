/**
 * Scalarverse — Decision Authority Matrix (DAM).
 *
 * The DTE issues directives. A directive is not a permission, and the missing
 * question is the one every organisation asks second: WHO may act on this, and
 * what happens if nobody does?
 *
 * The DAM answers it by mapping each directive's FTX deficit class to a tier of
 * authority. The mapping is not a preference table — it follows from what the
 * deficit is a deficit IN:
 *
 *   D1/D2  instrument, arithmetic     the system knows what it cannot measure or
 *                                     compute. Alerting is enough, because the
 *                                     instrument CAN detect its own limits.
 *   D3/D4  inference, decision        the trouble is in a judgment, and a
 *                                     judgment needs a judge. A specialist.
 *   D5     governance                 the apparatus is questioning itself, and
 *                                     only a body above the apparatus can answer.
 *
 * ── The two structural rules ─────────────────────────────────────────────
 *
 * VETO. The strongest grade in the set wins, and it applies to the SET, not to
 * the directive that happened to fire it. If an ESCALATE exists anywhere, no
 * Tier-1 automation may auto-act on the same object: an object under existential
 * review is not a healthy object. The veto is recorded with its cause, so it can
 * be lifted by name rather than by silence.
 *
 * DEADLOCK. A directive no tier may act on is not dropped — it is the most
 * important line in the report. `unassigned` lists it with the reason. A matrix
 * that silently discards what it cannot route reads as complete.
 *
 * ── What this module does not do ─────────────────────────────────────────
 *
 * It does not decide who the people are. Roles are declared identifiers
 * ("duty-analyst", "oversight-body"); the DAM says which role a mandate belongs
 * to and what that role owes when it takes it. An authority matrix that invented
 * a headcount would be fiction.
 *
 * Schema: scalarverse.dam/1. Spec: docs/DAM.md.
 */
import { GRADES, PATHWAY_ORDER } from './dte.js';
import { DEFICIT_CLASSES, FTX_SCHEMA_ID } from './ftx.js';

export const DAM_SCHEMA_ID = 'scalarverse.dam/1';

/**
 * The three tiers. `owedBack` is the load-bearing field: a tier that can act and
 * owes nothing is how a governed system becomes an ungoverned one.
 */
export const AUTHORITY_TIERS = [
  {
    id: 'T1',
    name: 'Informational',
    deficits: ['D1', 'D2'],
    action: 'monitoring / alerting',
    authority: 'duty-analyst',
    authorityKind: 'automated system, watched by a duty analyst',
    automated: true,
    /**
     * What the tier DOES with each grade it can receive. Not a whitelist: every
     * grade may arrive here, because grade and deficit class are orthogonal —
     * an arithmetic deficit can produce a HOLD and an instrument deficit can
     * produce a statement of fact. A tier that cannot dispose of a grade it can
     * receive is a deadlock, and the verifier treats it as one.
     */
    dispositions: {
      [GRADES.ACT]: 'publish it. A statement of fact is published, not routed, and it carries its bounding edge wherever it is quoted.',
      [GRADES.CONDITION]: 'acknowledge within the window and monitor. The alert repeats each cycle until acknowledged.',
      [GRADES.HOLD]: 'maintain the standing caveat and re-alert each cycle. Tier 1 may not lift a hold, and may not stop alerting because the hold is long-standing.',
      [GRADES.ESCALATE]: 'suspended: an existential finding on the same object suspends Tier-1 action until the oversight body disposes of it.',
    },
    responseWindowHours: 24,
    escalation: 'an unacknowledged Tier-1 alert escalates to the owning specialist at the next window boundary',
    owedBack: {
      kind: 'ACKNOWLEDGEMENT',
      text: 'that the alert was seen, and that the bounded output is labelled wherever it is quoted',
      to: 'the register, as a dated acknowledgement',
    },
    cannotDispatch: 'anything that changes a strictness setting, a threshold, or a weight',
  },
  {
    id: 'T2',
    name: 'Procedural',
    deficits: ['D3', 'D4'],
    action: 'manual review / re-engagement',
    authority: 'owning specialist (the operator named on the run)',
    authorityKind: 'named human, accountable by role',
    automated: false,
    dispositions: {
      [GRADES.ACT]: 'own it and execute within its declared scope, or decline it with a reason.',
      [GRADES.CONDITION]: 'review the condition and record whether it is met before the action is taken.',
      [GRADES.HOLD]: 'record the refusal and report it. A specialist may re-engage with the evidence, and may not lift the hold by deciding to.',
      [GRADES.ESCALATE]: 'hand it to the oversight body within the window; a specialist may prepare the case and may not rule on it.',
    },
    responseWindowHours: 72,
    escalation: 'past the window the directive is treated as declined, and a declined directive is itself a reportable event',
    owedBack: {
      kind: 'DISPOSITION',
      text: 'accepted, declined, or re-scoped — with the reason, and the deficit class it was decided under',
      to: 'the override ledger, as a scoped entry',
    },
    cannotDispatch: 'a change to a generative parameter; re-engagement is not recalibration',
  },
  {
    id: 'T3',
    name: 'Existential',
    deficits: ['D5'],
    action: 'system recalibration / charter review',
    authority: 'oversight-body',
    authorityKind: 'body above the operating unit; cannot be the operator',
    automated: false,
    dispositions: {
      [GRADES.ESCALATE]: 'ratify, close, or amend the charter. A deferral must carry a date or it is not a resolution.',
      [GRADES.HOLD]: 'hold the claim at charter level: the deficit is accepted as a permanent condition of the estate.',
      [GRADES.CONDITION]: 'review whether a charter clause is implicated; if not, return it to the specialist with that finding.',
      [GRADES.ACT]: 'note it and confirm it has no charter consequence. Silence is not confirmation.',
    },
    responseWindowHours: 720,
    escalation: 'no automatic escalation is defined — an existential gap with no owner is reported to whoever reads the artifact, and that is the escalation',
    owedBack: {
      kind: 'RATIFICATION',
      text: 'a formal resolution: accept the deficit, close it, or amend the charter — never a deferral without a date',
      to: 'the FLIP ledger, as a ratification or a revised parameter delta',
    },
    cannotDispatch: 'a change to a measurement; the charter governs what may be claimed, not what has been observed',
  },
];

/** Deficit class → tier. Derived from the tiers, so the two cannot disagree. */
export const TIER_BY_DEFICIT = Object.fromEntries(
  AUTHORITY_TIERS.flatMap((t) => t.deficits.map((d) => [d, t.id])),
);

const tierOf = (id) => AUTHORITY_TIERS.find((t) => t.id === id) || null;
const RANK = { T1: 1, T2: 2, T3: 3 };

/**
 * Assign accountability for a DTE result.
 *
 * `exists` is injected so the charter-citation check can be exercised without
 * touching disk; the CLI passes `existsSync`.
 */
export function assignAuthority(dte, { exists = () => true } = {}) {
  const assigned = [];
  const matrix = [];

  for (const m of dte.live) {
    const tierId = TIER_BY_DEFICIT[m.deficitClass];
    const tier = tierOf(tierId);
    const row = {
      mandateId: m.id,
      pathway: m.pathway,
      deficitClass: m.deficitClass,
      grade: m.grade,
      tier: tierId,
      tierName: tier ? tier.name : null,
      authority: tier ? tier.authority : null,
      action: tier ? tier.action : null,
      disposition: tier && tier.dispositions ? tier.dispositions[m.grade] || null : null,
      allowed: !!(tier && tier.dispositions && tier.dispositions[m.grade]),
      responseWindowHours: tier ? tier.responseWindowHours : null,
      owedBack: tier ? tier.owedBack : null,
      // The duty the actor owes is still owed when the grade is a HOLD; a
      // refusal is a decision and a decision is attributable.
      because: m.because,
    };
    matrix.push(row);
    // A directive exists to be disposed of. One that belongs to nobody is a
    // finding in its own right, so it is recorded rather than skipped.
    if (row.allowed) assigned.push(row);
  }

  // ── VETO ───────────────────────────────────────────────────────────────
  // The strongest grade governs the whole object, not just its own line.
  const existential = assigned.filter((r) => r.grade === GRADES.ESCALATE);
  const vetoed = [];
  for (const r of assigned) {
    if (r.tier !== 'T1' || !existential.length) continue;
    vetoed.push({
      ...r,
      vetoedBy: existential.map((x) => x.mandateId),
      reason: 'an object under existential review is not a healthy object: Tier-1 automation may not act while a Tier-3 finding is live on the same graph',
    });
  }
  const vetoedIds = new Set(vetoed.map((v) => v.mandateId));
  const effective = assigned.filter((r) => !vetoedIds.has(r.mandateId));

  // ── DEADLOCK ───────────────────────────────────────────────────────────
  const unassigned = matrix
    .filter((r) => !r.allowed)
    .map((r) => ({
      ...r,
      why: r.tier
        ? `tier ${r.tier} declares no disposition for a ${r.grade} mandate — nothing may happen to it, which is a deadlock`
        : `deficit class ${r.deficitClass} is not mapped to any tier — the matrix has a hole`,
    }));
  const routedIds = matrix.filter((r) => r.allowed).map((r) => r.mandateId);
  if (routedIds.length !== matrix.length) {
    unassigned.push({
      mandateId: '(routing)',
      why: 'an unmapped directive is not dropped, it is the most important line in the report',
    });
  }

  const byTier = Object.fromEntries(AUTHORITY_TIERS.map((t) => [t.id, effective.filter((r) => r.tier === t.id).length]));

  return {
    schema: DAM_SCHEMA_ID,
    ftx: FTX_SCHEMA_ID,
    dte: dte.schema,
    matrix,
    effective,
    vetoed,
    unassigned,
    byTier,
    vetoes: existential.length,
    standing: existential.length
      ? `Tier-3 authority is engaged: ${existential.length} existential finding(s) suspend every Tier-1 action on this object, and the suspension is recorded against the finding that caused it.`
      : 'No Tier-3 finding is live; Tier-1 automation may act on its own dispositions and owes an acknowledgement.',
  };
}

/** Grades that require a FLIP ratification before they may be disposed of. */
export const REQUIRES_RATIFICATION = [GRADES.ESCALATE];

/**
 * Verify the accountability matrix.
 *
 * Three classes of check, and each closes a way a governance layer fails
 * silently: a hole in the mapping, a disposition that disappears, and an
 * authority whose duty to report has been quietly removed.
 */
export function verifyDAM(dam, { dte = null } = {}) {
  const errors = [];
  if (!dam || typeof dam !== 'object') return ['dam: expected an object'];
  if (dam.schema !== DAM_SCHEMA_ID) errors.push(`dam: schema is ${dam.schema}, expected ${DAM_SCHEMA_ID}`);
  if (!Array.isArray(dam.matrix)) return [...errors, 'dam: no matrix'];

  // The tiers themselves must be complete: an authority with no bounded scope is
  // a licence, and an authority that owes nothing is how governance erodes.
  for (const t of AUTHORITY_TIERS) {
    for (const f of ['id', 'name', 'action', 'authority', 'authorityKind', 'escalation', 'cannotDispatch']) {
      if (!t[f]) errors.push(`${t.id}: missing ${f}`);
    }
    if (!Array.isArray(t.deficits) || !t.deficits.length) errors.push(`${t.id}: governs no deficit class`);
    if (!t.owedBack || !t.owedBack.kind || !t.owedBack.text) errors.push(`${t.id}: owes nothing back — a tier that can act and owes nothing is how a governed system becomes an ungoverned one`);
    if (!t.dispositions || typeof t.dispositions !== 'object') errors.push(`${t.id}: declares no dispositions`);
    else {
      for (const g of Object.values(GRADES)) {
        if (!t.dispositions[g]) errors.push(`${t.id}: no disposition for a ${g} mandate — a grade it can receive but cannot dispose of is a deadlock`);
      }
    }
    if (t.owedBack && t.owedBack.kind === 'RATIFICATION' && !/never a deferral/.test(t.owedBack.text)) {
      errors.push(`${t.id}: a ratification requirement must refuse an open-ended deferral`);
    }
  }

  // Every deficit class maps to exactly one tier, and every tier's classes exist.
  for (const c of DEFICIT_CLASSES) {
    if (!TIER_BY_DEFICIT[c.id]) errors.push(`${c.id}: not mapped to any tier — the matrix has a hole`);
  }
  for (const [d, tid] of Object.entries(TIER_BY_DEFICIT)) {
    if (!DEFICIT_CLASSES.some((c) => c.id === d)) errors.push(`${tid}: claims deficit ${d}, which the taxonomy does not define`);
  }
  const seen = new Set();
  for (const t of AUTHORITY_TIERS) {
    for (const d of t.deficits) {
      if (seen.has(d)) errors.push(`${d}: assigned to two tiers`);
      seen.add(d);
    }
  }

  // Every directive is either routed, vetoed with a cause, or listed as unassigned.
  if (dte) {
    const routed = new Set([...dam.effective.map((r) => r.mandateId), ...dam.vetoed.map((r) => r.mandateId)]);
    for (const m of dte.live) {
      if (!routed.has(m.id) && !dam.unassigned.some((u) => u.mandateId === m.id)) {
        errors.push(`${m.id}: disappeared between the directive set and the matrix — an unrouted directive is a finding, not a gap`);
      }
    }
    for (const m of dte.live) {
      const row = dam.matrix.find((r) => r.mandateId === m.id);
      if (row && row.deficitClass !== m.deficitClass) errors.push(`${m.id}: matrix class ${row.deficitClass} disagrees with the directive's ${m.deficitClass}`);
    }
  }

  // A veto must name its cause, and must be a Tier-1 action suspended by a Tier-3 one.
  for (const v of dam.vetoed || []) {
    if (!Array.isArray(v.vetoedBy) || !v.vetoedBy.length) errors.push(`${v.mandateId}: vetoed without naming the cause`);
    if (v.tier !== 'T1') errors.push(`${v.mandateId}: only Tier-1 authority may be vetoed — a veto over a specialist's judgment is a different instrument`);
    for (const id of v.vetoedBy || []) {
      const cause = dam.matrix.find((r) => r.mandateId === id);
      if (!cause) errors.push(`${v.mandateId}: vetoed by ${id}, which is not in the matrix`);
      else if (cause.tier !== 'T3' && cause.grade !== GRADES.ESCALATE) errors.push(`${v.mandateId}: vetoed by ${id}, which is not existential`);
    }
  }

  // A live existential finding must actually veto the Tier-1 actions. Only a
  // ROUTED escalate counts: an unrouted row is a deadlock, and deadlocks are
  // reported by `unassigned` rather than silently arming a veto.
  const existential = dam.matrix.filter((r) => r.allowed && r.grade === GRADES.ESCALATE);
  if (existential.length) {
    const t1 = dam.matrix.filter((r) => r.tier === 'T1' && r.allowed);
    for (const r of t1) {
      if (!dam.vetoed.some((v) => v.mandateId === r.mandateId)) {
        errors.push(`${r.mandateId}: Tier-1 action survives a live existential finding — the veto rule was not applied`);
      }
    }
  }

  // An unassigned entry must state why.
  for (const u of dam.unassigned || []) {
    if (!u.why) errors.push(`${u.mandateId}: unassigned without a reason — the gap has no owner`);
  }
  return errors;
}

/** The matrix as a table an executive reads once and keeps. */
export function authorityBrief(dam) {
  const lines = [];
  lines.push(`DAM ${DAM_SCHEMA_ID} — ${dam.effective.length} routed, ${dam.vetoed.length} vetoed, ${dam.unassigned.filter((u) => u.mandateId !== '(routing)').length} unassigned`);
  for (const t of AUTHORITY_TIERS) {
    const rows = dam.effective.filter((r) => r.tier === t.id);
    lines.push('');
    lines.push(`  ${t.id}  ${t.name}  — ${t.authority}`);
    lines.push(`      deficits ${t.deficits.join('/')} · action ${t.action} · window ${t.responseWindowHours}h`);
    lines.push(`      owes back: ${t.owedBack.kind} — ${t.owedBack.text}`);
    for (const r of rows) lines.push(`      · ${r.mandateId}  [${r.grade}]  ${r.deficitClass}`);
    if (!rows.length) lines.push('      (no live directive at this tier)');
  }
  if (dam.vetoed.length) {
    lines.push('');
    lines.push('  vetoed');
    for (const v of dam.vetoed) lines.push(`      · ${v.mandateId}  suspended by ${v.vetoedBy.join(', ')}`);
  }
  const real = dam.unassigned.filter((u) => u.mandateId !== '(routing)');
  if (real.length) {
    lines.push('');
    lines.push('  UNASSIGNED — no tier may act');
    for (const u of real) lines.push(`      · ${u.mandateId}  [${u.grade}]  ${u.why}`);
  }
  lines.push('');
  lines.push('  ' + dam.standing);
  return lines.join('\n');
}
