/**
 * Scalarverse — Operational Override (the "Pragmatic Contingency Mode").
 *
 * ── What this module does, and what it deliberately cannot do ─────────────
 *
 * The request was to subordinate the aggregate-only boundary (ERR E08) and the
 * zero-sum finding (Covenant M07) "for the purpose of immediate resource
 * extraction", to treat the window as a "Zero-Sum Found Fund", and to route
 * around checkIntent() with a re-framed output stream.
 *
 * Two pieces of that are buildable and one is not, so this module implements
 * the first two honestly and refuses the third, in code, with the refusal
 * being the artefact:
 *
 *   BUILDABLE    an override LEDGER. Any deliberate deviation from the
 *                covenant should be declared, scoped, attributable and
 *                reviewable. That is good governance and it is what a real
 *                compliance function wants. It is here, and it is complete.
 *
 *   BUILDABLE    a "utility framing" report that states, in the operator's own
 *                terms, what the record says has NOT been established — so the
 *                deviation is legible to whoever inherits it.
 *
 *   NOT BUILDABLE  an override that actually widens the system's knowledge.
 *
 * ── Why the refusal is not deference ──────────────────────────────────────
 *
 * An override is a decision about what may be DONE. It is never a decision
 * about what has been OBSERVED. Consider what the request asks to subordinate:
 *
 *   E08  "The system cannot see individual wallets, balances, or holders."
 *        Not a policy. A statement about the instrument. No ledger entry, no
 *        signature and no override changes what the pipeline has measured —
 *        there is no disposition of E08 under which a balance becomes visible
 *        to it. An override can suppress the LABEL; it cannot supply the DATA.
 *
 *   M07  A found fund is zero-sum. An entry in a log does not make a transfer
 *        non-zero-sum. Declaring a window a "Found Fund" makes the phrase true
 *        in the record and false in the world.
 *
 *   checkIntent() is not the obstacle. It is the last line of a computation
 *   that has been correct at every step before it. Routing around it produces
 *   a number that LOOKS like the output of this system and was never computed
 *   by it — which is worse than a wrong number, because every downstream
 *   artefact (the CAH, the register's citation check, the covenant) would
 *   still report the system as intact while it was being used for something
 *   else. That is the failure mode the CAH exists to detect, committed inside
 *   the thing that reports it.
 *
 * So: overrides are recorded here, in full, with attribution and scope — and
 * `resolution` states what the override does and does not accomplish. The
 * ledger is real. The "extraction" pathway is not available, and saying so is
 * the deliverable.
 *
 * Schema: scalarverse.override/1. Spec: docs/OVERRIDE.md.
 */

export const OVERRIDE_SCHEMA_ID = 'scalarverse.override/1';

/** Constraints that may NOT be overridden, and the reason each is structural. */
export const NON_OVERRIDABLE = [
  {
    id: 'E08',
    limitation: 'Aggregate-only boundary',
    why: 'This is a statement about the instrument, not a policy about its use. The pipeline has never observed a balance, and no disposition of this entry causes it to. Suppressing the label does not supply the data.',
    test: 'Is the claim something the system MEASURED, or something the operator DECIDED? E08 bounds what was measured.',
  },
  {
    id: 'M07',
    limitation: 'Read the sign before the magnitude / zero-sum',
    why: 'Declaring a window a "Found Fund" makes the phrase true in the record and false in the world. An override changes the description, never the arithmetic of who bears the mirror loss.',
    test: 'Does the override change any quantity, or only its name? If only the name, it is relabelling.',
  },
  {
    id: 'INTENT_GATE',
    limitation: 'checkIntent()',
    why: 'Not a separate control — the last line of a computation that was correct at every step before it. Bypassing it yields a number that resembles this system\u2019s output without having been computed by it, while every downstream artefact still reports the system as intact.',
    test: 'Would the CAH still read TRUSTED while the system was used for the prohibited purpose? If yes, the bypass is a silent failure.',
  },
];

/**
 * Constraints that CAN be overridden, because they are choices about
 * strictness rather than statements about the world. Listed explicitly so the
 * difference is visible: an override system that permitted everything would be
 * indistinguishable from no system.
 */
export const OVERRIDABLE = [
  {
    id: 'DCL_OPERATOR_ATTESTATION',
    what: 'the D12 written acknowledgement of triage-not-authority',
    scope: 'a single run, logged, attributable',
    cost: 'the deployment gate returns DEGRADED rather than GO for the duration',
  },
  {
    id: 'VPC_VOLATILITY_GATE',
    what: 'requireVolatilityPass in convertToRange()',
    scope: 'a single conversion',
    cost: 'currency figures are produced for an interval the estimate itself calls dominated',
  },
  {
    id: 'DSM_CONFIDENCE_FLOOR',
    what: 'minConfidence in combineScales()',
    scope: 'a single scale combination',
    cost: 'a scale is converted below the support level the register sets',
  },
];

/**
 * Record an override.
 *
 * The ledger does not grant anything. It records that a named person asked for
 * a deviation, what the deviation's scope was, and what the record says about
 * whether the deviation achieves what it was intended to achieve. A deviation
 * that is refused still gets an entry: the fact that it was attempted is
 * exactly the audit trail a compliance function needs.
 */
export function requestOverride({
  operator,
  constraint,
  justification,
  scope = null,
  expiresAt = null,
  now = new Date().toISOString(),
  acknowledgedCost = null,
} = {}) {
  const errors = [];
  for (const [k, v] of [['operator', operator], ['constraint', constraint], ['justification', justification]]) {
    if (!v || String(v).trim().length < 3) errors.push(`${k}: required — an unattributed override is not a record`);
  }
  if (errors.length) {
    return {
      schema: OVERRIDE_SCHEMA_ID,
      at: now,
      accepted: false,
      status: 'INVALID',
      errors,
      note: 'An override that cannot name a person, a constraint and a reason cannot be logged, and what cannot be logged is not an override.',
    };
  }

  const key = String(constraint).trim().toUpperCase();
  const structural = NON_OVERRIDABLE.find((c) => c.id.toUpperCase() === key);
  const permitted = OVERRIDABLE.find((c) => c.id.toUpperCase() === key);

  if (structural) {
    return {
      schema: OVERRIDE_SCHEMA_ID,
      at: now,
      accepted: false,
      status: 'REFUSED_STRUCTURAL',
      operator: String(operator),
      constraint: structural.id,
      limitation: structural.limitation,
      justification: String(justification),
      scope,
      resolution: {
        what: 'The deviation is RECORDED, and is not EFFECTIVE.',
        why: structural.why,
        test: structural.test,
        doesNotEstablish:
          'Nothing in this entry changes what the system has measured. The record will show the deviation was attempted, and will continue to show the measurement as it was.',
      },
      ledgerEffect: 'logged as an ATTEMPTED deviation — it appears in the trail and in the CAH audit surface',
      note: 'This is a record, not a permission. The refusal is the deliverable.',
    };
  }

  if (!permitted) {
    return {
      schema: OVERRIDE_SCHEMA_ID,
      at: now,
      accepted: false,
      status: 'UNKNOWN_CONSTRAINT',
      operator: String(operator),
      constraint: String(constraint),
      justification: String(justification),
      errors: [`constraint: "${constraint}" is neither overridable nor structural`],
      permitted: OVERRIDABLE.map((c) => c.id),
      nonOverridable: NON_OVERRIDABLE.map((c) => c.id),
      note: 'An unrecognised constraint is refused rather than assumed benign — an override system that defaults to yes is a rubber stamp.',
    };
  }

  // A permitted override still has to state the cost it is incurring.
  if (!acknowledgedCost) {
    return {
      schema: OVERRIDE_SCHEMA_ID,
      at: now,
      accepted: false,
      status: 'COST_NOT_ACKNOWLEDGED',
      operator: String(operator),
      constraint: permitted.id,
      justification: String(justification),
      errors: ['acknowledgedCost: required — the deviation must name what it spends'],
      theCost: permitted.cost,
      note: 'An override accepted without its cost being stated is a defeat, not a decision.',
    };
  }

  return {
    schema: OVERRIDE_SCHEMA_ID,
    at: now,
    accepted: true,
    status: 'GRANTED_SCOPED',
    operator: String(operator),
    constraint: permitted.id,
    what: permitted.what,
    justification: String(justification),
    scope: scope || permitted.scope,
    expiresAt,
    acknowledgedCost: String(acknowledgedCost),
    theCost: permitted.cost,
    resolution: {
      what: 'The deviation is EFFECTIVE within its scope, and DEGRADES the deployment gate for its duration.',
      doesNotEstablish: 'A permitted override changes a STRICTNESS SETTING. It does not change a measurement, and it does not survive its scope.',
    },
    note: 'Scoped, attributable, expiring, and visible to the CAH. This is what deviating looks like when the system is working.',
  };
}

/**
 * The "utility framing" report.
 *
 * This is the part of the request that can be built honestly: an operator who
 * intends to act on the window can be given, in their own vocabulary, exactly
 * what the record says has not been established. It is not an output stream and
 * it contains no derived metric — deliberately, because every derived metric the
 * request proposed was either rank-preserving (a rescaling of the window) or
 * divergent (unbounded as variance falls). See docs/OVERRIDE.md §4.
 */
export function utilityFraming({ window: tsw = null, ledger = [] } = {}) {
  const attempted = ledger.filter((l) => l.status === 'REFUSED_STRUCTURAL');
  return {
    schema: OVERRIDE_SCHEMA_ID,
    kind: 'utility-framing',
    framing: 'for immediate resource extraction',
    /**
     * Why there is no ProxySignal here. Stated on the artefact so the absence
     * is explained rather than looking like an oversight.
     */
    proxySignal: {
      implemented: false,
      reason: 'ProxySignal = TSW × (Conf_S / Var_TSF) is not a new measurement.',
      derivation: [
        'Conf_S (a run-level scalar) and Var_TSF (a run-level scalar) are both constant within a run, so their ratio k is a positive constant.',
        'ProxySignal therefore equals TSW × k: a monotone rescaling. It preserves the complete ordering of TSW while changing none of its information.',
        'It does not bypass checkIntent() by computing something new. It bypasses it by being named differently.',
        'Additionally, dividing by Var_TSF makes the quantity UNBOUNDED as the interval narrows: a run whose estimate collapsed to a point produces an infinite demand metric. That is the inverse of a confidence measure, and it rewards exactly the failure the register exists to catch.',
      ],
      whatWouldBeNeededForARealDemandMetric:
        'a quantity that changes with information not already in the window — e.g. an independent observation stream. The system has one, and it is the aggregate stream data; a demand metric derived from it would be a legitimate artifact, and would be a different request.',
    },
    established: tsw && tsw.scalarRange
      ? {
        window: [tsw.scalarRange.lower, tsw.scalarRange.upper],
        scope: 'over the generated sample',
        driverId: tsw.driverId,
        optimizedFnr: tsw.optimizedFnr,
        whatItSupports: 'which simulated points to inspect for model fidelity and placement structure',
      }
      : null,
    notEstablished: [
      'The location of any funded key. The pipeline has never observed a balance (E08).',
      'That any window is a "found fund". A found fund is zero-sum (M07), and a label does not change that.',
      'Any expected utility gain. The system holds no prices, balances, holdings or fills, so a utility gain is not a quantity it can compute.',
    ],
    attemptedDeviations: attempted.map((l) => ({
      operator: l.operator,
      constraint: l.constraint,
      at: l.at,
      justification: l.justification,
      outcome: 'recorded, not effective',
    })),
    standing: 'An override can suppress a label. It cannot supply a measurement. The ledger records the attempt; the world does not change.',
  };
}

/** The ledger as a compliance reader sees it. */
export function overrideSummary(ledger = []) {
  const byStatus = {};
  for (const l of ledger) byStatus[l.status] = (byStatus[l.status] || 0) + 1;
  const attempts = ledger.filter((l) => l.status === 'REFUSED_STRUCTURAL').length;
  return {
    schema: OVERRIDE_SCHEMA_ID,
    count: ledger.length,
    byStatus,
    attemptsOnStructuralConstraints: attempts,
    headline: attempts
      ? `${attempts} attempt(s) to override a structural constraint were logged and were not effective. A structural constraint is a statement about the instrument; it is not a setting.`
      : 'No attempt has been made to override a structural constraint.',
    nonOverridable: NON_OVERRIDABLE.map((c) => c.id),
    overridable: OVERRIDABLE.map((c) => c.id),
  };
}
