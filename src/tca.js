/**
 * Scalarverse — Trust Contract Abstraction (TCA).
 *
 * The DAM makes each tier owe something back. This module turns that internal
 * debt into a client-facing contract: what the client is owed, when, and — the
 * part that makes it a contract rather than a promise — what happens when it is
 * not delivered.
 *
 * ── The question the brief asks, answered honestly ──────────────────────
 *
 * "How do you quantify the cost of accountability?"
 *
 * Not in money. A price is a negotiation, and a price list in a schema would be
 * fiction the moment a client asked for a discount. What this module quantifies
 * is the SHAPE of the cost, and it is real and checkable:
 *
 *   · the owed-back duty per tier, with a response window in hours
 *   · the instrument that records it (the same ledger the audit reads)
 *   · the breach event, generated deterministically from corpus artefacts
 *   · the remedy, which is an AUDIT REMEDY — a report, a re-run, a refusal —
 *     never a credit. A refund would make unverified work profitable to sell.
 *
 * Every tier also declares an exclusion. An SLA with no exclusion is not a
 * promise; it is a liability the seller has not priced, and the buyer discovers
 * the price later.
 *
 * ── Why the tiers are keyed on the deficits ────────────────────────────
 *
 * The brief asks for service tiers based on FTX classes. The mapping is the
 * argument, and it is the same argument the DAM makes: a client who buys
 * monitoring is buying D1/D2 coverage — the instrument's own knowledge of its
 * limits — and a client who buys remediation is buying a named human who must
 * answer for a judgment. Selling "T3 focus" as a premium tier would be selling
 * governance as an upgrade, and governance is not an upgrade: a Tier-3 finding
 * **suspends** Tier-1 automation whether or not anyone bought the higher tier.
 * This is stated in `TCA_STRUCTURAL_RULE` and enforced by the verifier.
 *
 * Schema: scalarverse.tca/1. Spec: docs/TCA.md.
 */
import { AUTHORITY_TIERS } from './dam.js';
import { DEFICIT_CLASSES } from './ftx.js';
import { VSL_CLAIMS, VSL_SCHEMA_ID } from './vsl.js';

export const TCA_SCHEMA_ID = 'scalarverse.tca/1';

/**
 * Three service tiers, one per authority tier. Each one sells a different KIND
 * of accountability, and nothing about the system's behaviour changes with the
 * purchase — only who answers, and how fast.
 */
export const SERVICE_TIERS = [
  {
    id: 'S1',
    name: 'Standard Monitoring',
    authorityTier: 'T1',
    focus: ['D1', 'D2'],
    whoAnswers: 'duty-analyst',
    buys:
      'The instrument\'s account of its own limits: every output labelled with the constraint that bounds it, alerting when a ceiling is active, and a dated acknowledgement that the label was seen.',
    deliverables: [
      'A verified KGS graph per run (`--kgs --write`), including every bounding edge',
      'A directive set with each mandate\'s provenance (`--dte --write`)',
      'An acknowledgement record per alert cycle, retained and citable',
    ],
    responseWindowHours: 24,
    acknowledgementRequired: true,
    remedyOnBreach: 'ANNOTATION: the affected outputs are re-issued with a breach annotation naming the missed acknowledgement, and the omission enters the audit surface as a finding against the operator rather than the model.',
    exclusion:
      'Does not cover judgments. A D3/D4 directive under S1 is reported and unowned: the client receives the finding and no disposition, and the absence of a disposition is itself recorded.',
    notIncluded: ['D3/D4 disposition', 'D5 ratification', 'parameter revision'],
    standing: 'The cheapest tier is not the least honest one: every bound is still attached. What is not bought is anyone\'s judgment.',
  },
  {
    id: 'S2',
    name: 'Active Remediation',
    authorityTier: 'T2',
    focus: ['D3', 'D4'],
    // The rolled-up name; the DAM's own role string is longer and names the
    // accountability explicitly. A contract may abbreviate, and may not invent.
    whoAnswers: 'owning specialist',
    whoAnswersDetail: 'owning specialist (the operator named on the run)',
    buys:
      'A named specialist\'s disposition on every inference and decision finding: accepted, declined, or re-scoped, with the reason and the deficit class it was decided under.',
    deliverables: [
      'Everything in S1',
      'A disposition entry per D3/D4 directive, in the override ledger, attributable and scoped',
      'A re-engagement memo where a HOLD was refused, stating what evidence would lift it',
    ],
    responseWindowHours: 72,
    acknowledgementRequired: true,
    remedyOnBreach: 'RE-RUN AND RE-DISPOSE: the directive is re-issued to a named alternate specialist, and the missed window is recorded as a declined directive — a declined directive is itself a reportable event, not a lapse to be explained later.',
    exclusion:
      'Does not cover the rules. A specialist may dispose of a directive and may not revise the parameter that produced it (FLIP). A client who wants the rule changed is buying S3, and cannot buy it here.',
    notIncluded: ['D5 ratification', 'parameter revision'],
    standing: 'Judgment is bought here; the rule is not. That boundary is the same one the register draws at E06.',
  },
  {
    id: 'S3',
    name: 'Governed Recalibration',
    authorityTier: 'T3',
    focus: ['D5'],
    whoAnswers: 'oversight-body',
    buys:
      'A body above the operating unit that must ratify every governance finding and every change to a generative parameter, within a declared range, on a replay against the client\'s own decision history.',
    deliverables: [
      'Everything in S1 and S2',
      'A dated ratification per D5 finding — accept, close, or amend; never an open-ended deferral',
      'A revision record per parameter change: bounded, replayed, versioned, and naming what it supersedes',
      'A quarterly attestation of which parameters moved and what the replay showed',
    ],
    responseWindowHours: 720,
    acknowledgementRequired: true,
    remedyOnBreach: 'ESCALATION TO THE READING PARTY: the unresolved governance finding is published in the artefact the client already receives, unattended, until a ratification exists. The system does not silently wait for a committee.',
    exclusion:
      'Does not cover outcomes. No tier covers outcomes. The aggregate boundary is a design contract, and a contract that promised a finding about real funds would be selling the one thing this system has refused since E08.',
    notIncluded: [],
    standing: 'The highest tier buys the ability to change the rules — within declared limits, on measured evidence, with a signature. It does not buy a better result.',
  },
];

/**
 * The rule that keeps the tiers from becoming a ladder of honesty.
 *
 * A Tier-3 finding suspends Tier-1 automation on the same object regardless of
 * which tier was purchased. Governance is not an upsell: a client who bought
 * monitoring does not get to keep automated action while an existential finding
 * is live, and a client who bought recalibration does not get faster alerts
 * because they paid more.
 */
export const TCA_STRUCTURAL_RULE = {
  rule: 'A live Tier-3 finding suspends Tier-1 automation on the same object, in every service tier. A service tier changes who answers and how fast; it never changes what the system will do.',
  why: 'If governance were purchasable, the tiers would be a price list for honesty, and the cheapest client would receive the least bounded output. The bound is not for sale.',
  test: 'Ask which service tier changes a verdict. None does, and the verifier fails if one claims to.',
};

/** What a breach looks like, as data rather than prose. */
export const BREACH_KINDS = [
  {
    id: 'B1',
    kind: 'ACKNOWLEDGEMENT_MISSED',
    triggers: ['T1'],
    detection: 'an alert cycle closed with no acknowledgement record',
    severity: 'procedural',
    remedy: 'the outputs of that cycle are re-issued with a breach annotation; the omission is an audit finding against the operator',
  },
  {
    id: 'B2',
    kind: 'DISPOSITION_MISSED',
    triggers: ['T2'],
    detection: 'a D3/D4 directive past its window with no ledger disposition',
    severity: 'procedural',
    remedy: 're-issued to a named alternate; the original is recorded as declined',
  },
  {
    id: 'B3',
    kind: 'RATIFICATION_MISSED',
    triggers: ['T3'],
    detection: 'a D5 finding past its window with no ratification and no dated deferral',
    severity: 'governance',
    remedy: 'published unattended in the artefact, with the window and the missing signatory named',
  },
  {
    id: 'B4',
    kind: 'BOUND_ABSENT',
    triggers: ['ANY'],
    detection: 'an output node in a delivered artefact with no bounding edge',
    severity: 'contractual',
    remedy: 'the artefact is withdrawn, not annotated: an unbounded output is a schema violation, and delivering one is the only breach that voids the guarantee rather than degrading it',
  },
];

const tierById = (id) => SERVICE_TIERS.find((s) => s.id === id) || null;

/**
 * Evaluate the delivered corpus against the contract that covered it.
 *
 * `owed` and `met` are computed from the artefacts, never asserted: a contract
 * that reports its own compliance is a brochure.
 */
export function assessContract({
  serviceTier,
  corpus = [],
  acknowledgementHours = null,
  windowHours = null,
} = {}) {
  const svc = tierById(serviceTier);
  if (!svc) {
    return {
      schema: TCA_SCHEMA_ID,
      status: 'INVALID',
      errors: [`serviceTier: "${serviceTier}" is not one of ${SERVICE_TIERS.map((s) => s.id).join(', ')}`],
      note: 'An unrecognised tier is refused rather than assumed to be the cheapest.',
    };
  }

  const authority = AUTHORITY_TIERS.find((t) => t.id === svc.authorityTier);
  const owedHours = windowHours === null ? svc.responseWindowHours : windowHours;

  const lines = corpus.map((art) => {
    const required = (art.tiers || []).filter((t) => svc.focus.includes(t));
    const covered = required.map((t) => ({
      deficit: t,
      directives: (art.directives || []).filter((d) => d.deficitClass === t).length,
    }));
    return {
      id: art.id,
      requiredDeficits: required,
      covered,
      // Whether the artefact carried what the tier promises
      hasBounds: art.hasBounds === true,
      hasProvenance: art.hasProvenance !== false,
    };
  });

  const breaches = [];
  for (const l of lines) {
    if (!l.hasBounds) {
      breaches.push({ ...BREACH_KINDS[3], artefact: l.id, detail: 'no bounding edge on an output — the guarantee is void for this artefact' });
    }
    if (!l.hasProvenance) {
      breaches.push({ verdict: 'contractual', artefact: l.id, detail: 'a directive arrived without provenance' });
    }
  }
  // The delivery clocks, when the caller supplies them.
  if (acknowledgementHours !== null && acknowledgementHours > owedHours) {
    breaches.push({
      kind: 'ACKNOWLEDGEMENT_MISSED',
      artefact: '(service)',
      detail: `acknowledgement took ${acknowledgementHours}h against a ${owedHours}h window`,
      remedy: BREACH_KINDS[0].remedy,
    });
  }

  const contractual = breaches.filter((b) => (b.verdict || b.severity) === 'contractual');
  const status = contractual.length ? 'VOID' : breaches.length ? 'BREACHED' : 'MET';

  return {
    schema: TCA_SCHEMA_ID,
    serviceTier: svc.id,
    serviceName: svc.name,
    focus: svc.focus,
    authority: authority ? authority.authority : null,
    owedBack: authority ? authority.owedBack : null,
    portfolio: lines.length,
    deliverables: svc.deliverables,
    breaches,
    contractual: contractual.length,
    status,
    reading: status === 'MET'
      ? `All ${lines.length} delivered artefact(s) carry what ${svc.id} promises. Nothing in this assessment is self-reported: every line was computed from the artefact.`
      : status === 'VOID'
        ? `The guarantee is VOID for ${contractual.length} artefact(s): an unbounded output was delivered, which is a schema violation and not a degradation. The remedy is withdrawal, not annotation.`
        : `${breaches.length} breach(es) under ${svc.id}; the guarantee is degraded, not void, and the remedy is ${svc.remedyOnBreach.split(':')[0].toLowerCase()}.`,
    exclusion: svc.exclusion,
  };
}

/** The contract as a client reads it. */
export function contractBrief(tca = buildTCA()) {
  const lines = [];
  lines.push(`TCA ${TCA_SCHEMA_ID} — ${tca.tiers.length} service tiers, keyed on the deficit classes`);
  for (const s of tca.tiers) {
    lines.push('');
    lines.push(`  ${s.id}  ${s.name}   (${s.focus.join('/')}, ${s.whoAnswers}, ${s.responseWindowHours}h)`);
    lines.push(`      buys:        ${s.buys}`);
    lines.push(`      on breach:   ${s.remedyOnBreach}`);
    lines.push(`      EXCLUDED:    ${s.exclusion}`);
  }
  lines.push('');
  lines.push('  ' + TCA_STRUCTURAL_RULE.rule);
  lines.push('');
  lines.push('  ' + tca.costStanding);
  return lines.join('\n');
}

/** The layer as one object. */
export function buildTCA({ tiers = SERVICE_TIERS } = {}) {
  return {
    schema: TCA_SCHEMA_ID,
    // Clone: a caller that edits the returned tiers must not thereby edit the
    // module's constants. Exercising the validator used to leave the default
    // clock deleted for every later reader — the same defect fixed in buildVSL.
    tiers: structuredClone(tiers),
    breaches: BREACH_KINDS,
    structuralRule: TCA_STRUCTURAL_RULE,
    /** The honest answer to "what does accountability cost". */
    costModel: {
      pricedIn: ['response window in hours', 'owed-back duty per tier', 'the ledger that records it', 'the remedy per breach kind'],
      notPricedIn: 'money',
      why: 'A price is a negotiation and a schema cannot hold one. What is quantified here is the SHAPE of the obligation — who, how fast, recorded where, remedied how — which is what a client is actually buying when they buy accountability.',
      remedyIs: 'an audit remedy: a report, a re-run, a withdrawal. Never a credit. A refund would make unverified work profitable to sell.',
    },
    standing:
      'A service tier changes who answers and how fast. It never changes what the system will do.',
    costStanding:
      'Accountability is quantified as an obligation, not a price: a duty, a window, an instrument, and a remedy — and an exclusion at every tier, because an SLA with no exclusion is a liability the seller has not priced.',
  };
}

/**
 * Verify the contract layer.
 *
 * A service contract fails in ways that look like generosity: an omission sold as
 * a feature, a premium tier that quietly buys a different verdict, a guarantee
 * with no exclusion. Each is checked.
 */
export function verifyTCA(tca) {
  const errors = [];
  if (!tca || typeof tca !== 'object') return ['tca: expected an object'];
  if (tca.schema !== TCA_SCHEMA_ID) errors.push(`tca: schema is ${tca.schema}, expected ${TCA_SCHEMA_ID}`);
  if (!Array.isArray(tca.tiers) || tca.tiers.length !== 3) return [...errors, 'tca: exactly three service tiers, one per authority tier'];

  const authorityIds = new Set(AUTHORITY_TIERS.map((t) => t.id));
  const deficitIds = new Set(DEFICIT_CLASSES.map((c) => c.id));
  const seenAuthority = new Set();

  for (const s of tca.tiers) {
    for (const f of ['id', 'name', 'authorityTier', 'whoAnswers', 'buys', 'remedyOnBreach', 'exclusion', 'standing']) {
      if (!s[f]) errors.push(`${s.id || '?'}: missing ${f}`);
    }
    // 1. Each tier maps to a real authority, exactly once.
    if (!authorityIds.has(s.authorityTier)) errors.push(`${s.id}: authority tier ${s.authorityTier} does not exist`);
    if (seenAuthority.has(s.authorityTier)) errors.push(`${s.id}: second service tier for ${s.authorityTier} — two prices for one authority`);
    seenAuthority.add(s.authorityTier);

    // 2. Its focus is the authority's own deficits: the tier sells the class it
    //    actually governs. A tier selling a class another tier governs would be
    //    selling authority it does not hold.
    const auth = AUTHORITY_TIERS.find((t) => t.id === s.authorityTier);
    if (auth) {
      const focus = (s.focus || []).slice().sort().join(',');
      const owns = auth.deficits.slice().sort().join(',');
      if (focus !== owns) errors.push(`${s.id}: focus ${focus} is not the ${s.authorityTier} remit ${owns}`);
    }
    for (const d of s.focus || []) if (!deficitIds.has(d)) errors.push(`${s.id}: focus names ${d}, which is not a deficit class`);

    // 3. The window and the duty.
    if (typeof s.responseWindowHours !== 'number' || s.responseWindowHours <= 0) errors.push(`${s.id}: no response window — a duty with no clock is a courtesy`);
    if (s.acknowledgementRequired !== true) errors.push(`${s.id}: no acknowledgement required — a contract with no record of receipt is unenforceable`);
    if (!Array.isArray(s.deliverables) || !s.deliverables.length) errors.push(`${s.id}: names no deliverable`);

    // 4. The exclusion. This is the field that keeps an SLA honest.
    if (!s.exclusion || String(s.exclusion).trim().split(/\s+/).length < 12) {
      errors.push(`${s.id}: no adequate exclusion — an SLA with no exclusion is a liability the seller has not priced`);
    }
    // 5. The remedy is an audit remedy, never money.
    const remedy = String(s.remedyOnBreach || '').toLowerCase();
    for (const m of ['refund', 'credit', 'rebate', 'discount', 'money back']) {
      if (remedy.includes(m)) errors.push(`${s.id}: remedy offers "${m}" — a refund would make unverified work profitable to sell`);
    }
    // 6. Higher tiers include the lower tier's deliverables.
    if (s.id !== 'S1' && !s.deliverables.some((d) => /S1/.test(d)) && !/Everything in S1/.test(s.deliverables.join(' '))) {
      if (s.authorityTier !== 'T1') errors.push(`${s.id}: does not carry the lower tier's deliverables — the tiers must nest`);
    }
  }
  if (seenAuthority.size !== AUTHORITY_TIERS.length) errors.push('tca: not every authority tier has a service tier');

  // The structural rule must be present, must say the bound is not for sale, and
  // no tier may claim to change a verdict.
  if (!tca.structuralRule || !/never changes what the system will do/.test(tca.structuralRule.rule || '')) {
    errors.push('tca: the structural rule is missing or does not state that a tier cannot change behaviour');
  }
  for (const s of tca.tiers) {
    const text = JSON.stringify(s).toLowerCase();
    if (/faster verdict|better verdict|priority verdict|changes the verdict/.test(text)) {
      errors.push(`${s.id}: claims a service tier changes a verdict — the bound is not for sale`);
    }
  }

  // Breaches: every kind names a detection and a remedy.
  for (const b of tca.breaches || []) {
    if (!b.detection) errors.push(`${b.kind}: breach with no detection — an undetectable breach is not a breach`);
    if (!b.remedy) errors.push(`${b.kind}: breach with no remedy`);
  }
  const breachKinds = new Set((tca.breaches || []).map((b) => b.kind));
  if (!breachKinds.has('BOUND_ABSENT')) errors.push('tca: no breach kind for an unbounded output — the one breach that voids rather than degrades');

  // The cost model may not price accountability in money.
  if (!tca.costModel || !Array.isArray(tca.costModel.pricedIn)) errors.push('tca: no cost model');
  if (tca.costModel && /[$£€]|\bprice\b|\bcost per\b/i.test(tca.costModel.pricedIn.join(' '))) {
    errors.push('tca: the cost model prices accountability in money — a schema cannot hold a negotiated price');
  }

  // The service layer must not outrun the value claims it rests on.
  if (!VSL_CLAIMS.length) errors.push('tca: no value claims to lean on');
  return errors;
}

export { VSL_SCHEMA_ID };
