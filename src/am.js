/**
 * Scalarverse — Aggregation Model (AM) and Interaction Protocol (IP).
 *
 * The whole apparatus now speaks in graphs, deficit classes, tiers, revisions
 * and causal rungs. A reader who is too busy, too sceptical, or too specialised
 * to learn that vocabulary still has to be able to act — and the aggregation
 * must not launder the warranty on the way down.
 *
 * ── The rule the whole interface rests on ───────────────────────────────
 *
 * An aggregation is admissible only if it is MONOTONE in its inputs: if any
 * input worsens, the aggregate cannot improve. That single property is what
 * makes a summary safe, because it means the summary can never be more
 * optimistic than the evidence underneath it. It is also the property this
 * repository has spent eleven layers insisting on — the CAH is a minimum, the
 * DCQ is a geometric mean, and a `HOLD` silences an `ACT`.
 *
 * So the three views aggregate by MEET, not by average:
 *
 *   Confidence  the weakest of (signal present, interval usable, window usable)
 *   Liability   the worst severity among active constraints
 *   Covenant    the strongest unresolved governance obligation
 *
 * A mean would let three good inputs hide one fatal one — exactly the failure
 * the register calls E03, reproduced in the interface.
 *
 * ── Three layers, three questions ───────────────────────────────────────
 *
 *   L1 Confidence  THE WHAT   "is there anything here, and how sure?"   (L0 + L3)
 *   L2 Liability   THE WHY    "what can go wrong with it?"              (FTX + DAM)
 *   L3 Covenant    THE HOW    "how does this system correct itself?"    (FLIP)
 *
 * Every view carries its `bound` — the sentence that limits it — and the
 * interface refuses to render a view without one. A view without its bound is
 * the dashboard value the graph already refuses to admit.
 *
 * Schema: scalarverse.am/1, scalarverse.ip/1. Spec: docs/AM.md.
 */
import { buildKGS, minimalInstance, verifyKGS } from './kgs.js';
import { translate, verifyDirectives, GRADES, DTE_DEFAULTS } from './dte.js';
import { assignAuthority } from './dam.js';
import { buildTaxonomy } from './ftx.js';
import { propose, replay, ratify, PARAMETER_REGISTRY, NON_CALIBRABLE, RATIFYING_ROLES } from './flip.js';
import { SERVICE_TIERS } from './tca.js';
import { CORE_THESIS } from './sct.js';
import { NEGATIVE_SPACE } from './sct.js';

export const AM_SCHEMA_ID = 'scalarverse.am/1';
export const IP_SCHEMA_ID = 'scalarverse.ip/1';

/**
 * Ordinal scales. A meet needs an order, and the order must be explicit or the
 * "weakest input" is whatever the implementation happened to sort by.
 */
export const CONFIDENCE_RANKS = ['unavailable', 'dominated', 'conditional', 'usable', 'strong'];
export const LIABILITY_RANKS = ['none', 'low', 'moderate', 'high', 'severe'];
export const COVENANT_RANKS = ['resolved', 'attention', 'open', 'blocked'];

/**
 * The meet over an ordered scale.
 *
 * Not `Math.min` and not a string comparison: the ranks are names, and their
 * order is the array order. Getting this wrong is silent — a lexicographic
 * comparison would have ranked "strong" below "dominated" and reported the
 * opposite of the truth.
 */
export const worst = (ranks, scale) => ranks.reduce((a, b) => (scale.indexOf(b) < scale.indexOf(a) ? b : a));

/**
 * D1–D5 into the three risk domains a user can reason about.
 *
 * The mapping is not cosmetic. Instrument and arithmetic deficits are properties
 * of the MEASUREMENT; inference and decision deficits are properties of the
 * PROCESS; governance deficits are properties of the OVERSIGHT. A user can act
 * on those three things differently — ignore, re-engage, escalate — and cannot
 * act on "D3".
 */
export const RISK_DOMAINS = [
  {
    id: 'instrumental',
    name: 'Instrumental risk',
    deficits: ['D1', 'D2'],
    question: 'Can this instrument see the thing at all, and can its arithmetic reach the answer?',
    userAction: 'Read the number as a bound, not a target. Nothing can be done about it in the session — it is a property of the instrument.',
    tier: 'T1',
  },
  {
    id: 'process',
    name: 'Process drift',
    deficits: ['D3', 'D4'],
    question: 'Has a judgment entered the number, and is it the one you would have made?',
    userAction: 'Re-engage: ask the specialist to re-scope, or supply the evidence that would change the judgment. This is the only domain where an in-session action changes the output.',
    tier: 'T2',
  },
  {
    id: 'oversight',
    name: 'Oversight failure',
    deficits: ['D5'],
    question: 'Is the apparatus itself still current, and does anyone have to answer for it?',
    userAction: 'Escalate. The system cannot certify itself and will not pretend to; a person or a body must ratify.',
    tier: 'T3',
  },
];

const DOMAIN_BY_DEFICIT = Object.fromEntries(RISK_DOMAINS.flatMap((d) => d.deficits.map((x) => [x, d.id])));

/** One plain sentence per grade — what the user is being told. */
export const GRADE_PLAIN = {
  ACT: 'Fine to proceed.',
  CONDITION: 'Proceed only with the stated condition.',
  HOLD: 'Do not act on this. The reason is given.',
  ESCALATE: 'Someone above the operating unit has to decide.',
};

const num = (x, d = 3) => (typeof x === 'number' && Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const wordsOf = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

/* ────────────────────────────────────────────────────────────────────────
 * LAYER 1 — the Confidence View (the WHAT)
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The single immediate metric of potential.
 *
 * It is NOT a score. A score implies the parts add up; these parts are
 * conjunctive, so the view reports the WEAKEST gate and names which one it is.
 * Three states: `usable` (all gates pass), `conditional` (the number is real but
 * one gate limits what may be done), `dominated` (the uncertainty exceeds the
 * estimate and nothing may be reported).
 */
export function confidenceView(facts) {
  const s = facts.signal;
  const w = facts.window;

  const gates = [
    {
      id: 'signal',
      label: 'A signal exists',
      passed: !!(s && s.available),
      reading: s && s.available
        ? `measured ${s.mu} with a 95% interval of [${s.ci95 ? s.ci95.lower : '?'}, ${s.ci95 ? s.ci95.upper : '?'}]`
        : 'no estimate was produced for this run',
    },
    {
      id: 'volatility',
      label: 'The interval is narrower than the estimate',
      passed: !!(s && s.verdict === 'ESTIMATE'),
      reading: s && s.verdict === 'ESTIMATE'
        ? `ψ = ${s.psi} against a threshold of 1.0`
        : 'the uncertainty dominates the signal (ψ > threshold), so no magnitude is reportable',
    },
    {
      id: 'window',
      label: 'A window was produced',
      passed: !!(w && w.available),
      reading: w && w.available
        ? `${(w.sampleShare !== null ? (w.sampleShare * 100).toFixed(1) : '?')}% of the generated sample`
        : 'the run produced no window',
    },
  ];

  const failed = gates.filter((g) => !g.passed);
  let state;
  if (!gates[0].passed) state = 'unavailable';
  else if (!gates[1].passed) state = 'dominated';
  else if (failed.length) state = 'conditional';
  else state = 'usable';

  // The meet: the view's rank is the weakest gate's rank. Built from the gates,
  // never averaged, so a strong interval cannot lift a missing window.
  const rank = worst(gates.map((g) => {
    if (!g.passed) return g.id === 'volatility' ? 'dominated' : 'unavailable';
    return g.id === 'window' ? 'usable' : 'strong';
  }), CONFIDENCE_RANKS);
  const ord = CONFIDENCE_RANKS.indexOf(rank);

  return {
    layer: 'confidence',
    question: 'Is there anything here, and how sure is it?',
    state,
    rank: CONFIDENCE_RANKS[Math.max(0, ord)] || rank,
    headline: state === 'usable'
      ? `${num(s.mu)} ± ${num(s.ci95 ? (s.ci95.upper - s.ci95.lower) / 2 : null)} in-sample`
      : state === 'conditional'
        ? `${num(s.mu)} — usable with a condition`
        : state === 'dominated'
          ? 'No magnitude is reportable'
          : 'No estimate for this run',
    gates,
    weakestGate: failed.length ? failed[0].id : null,
    allGatesPassed: failed.length === 0,
    /**
     * The bound. The Confidence View is the most dangerous view in the product
     * precisely because it is the one people read first, and read alone.
     */
    bound: 'This is a magnitude over a generated sample, not a probability and not a location. It says how unusual the arrangement is, not where anything is or what it might be worth.',
    because: [s && s.id, w && w.id].filter(Boolean),
  };
}

/* ────────────────────────────────────────────────────────────────────────
 * LAYER 2 — the Liability View (the WHY)
 * ──────────────────────────────────────────────────────────────────────── */

/** Severity ordering for the meet. A user reads the WORST thing that is true. */
const SEVERITY_RANK = { critical: 3, high: 2, medium: 1, low: 0 };

export function liabilityView(facts, dam) {
  // Every active constraint, bucketed into the domain a user can act on.
  const active = (facts.activeConstraints || []).map((c) => {
    const cls = domainClass(c.id);
    return {
      id: c.id,
      limitation: c.limitation,
      severity: c.severity,
      domain: DOMAIN_BY_DEFICIT[cls] || 'instrumental',
      domainName: (RISK_DOMAINS.find((d) => d.id === DOMAIN_BY_DEFICIT[cls]) || {}).name || 'Instrumental risk',
      plain: plainConstrain(c),
    };
  });

  const domains = RISK_DOMAINS.map((d) => {
    const rows = active.filter((a) => a.domain === d.id);
    const worstSeverity = rows.reduce((acc, r) => (SEVERITY_RANK[r.severity] > SEVERITY_RANK[acc] ? r.severity : acc), 'low');
    const directives = (dam ? dam.effective : []).filter((r) => d.deficits.includes(r.deficitClass));
    const blocked = (dam ? dam.vetoed : []).filter((r) => d.deficits.includes(r.deficitClass));
    // A domain with a veto or an escalation is at least `high`, whatever the
    // severity table says: a suspended action is a serious fact about the run.
    const hasEscalate = directives.some((r) => r.grade === GRADES.ESCALATE);
    const hasHold = directives.some((r) => r.grade === GRADES.HOLD);
    let level = rows.length ? (worstSeverity === 'critical' ? 'severe' : worstSeverity === 'high' ? 'high' : worstSeverity === 'medium' ? 'moderate' : 'low') : 'none';
    if (hasEscalate) level = 'severe';
    else if (hasHold && LIABILITY_RANKS.indexOf(level) < LIABILITY_RANKS.indexOf('high')) level = 'high';
    if (blocked.length) level = 'severe';
    return {
      id: d.id,
      name: d.name,
      question: d.question,
      level,
      constraints: rows.map((r) => ({ id: r.id, limitation: r.limitation, plain: r.plain, severity: r.severity })),
      directives: directives.map((r) => ({ id: r.mandateId, grade: r.grade, plain: GRADE_PLAIN[r.grade], disposition: r.disposition })),
      vetoed: blocked.map((r) => ({ id: r.mandateId, by: r.vetoedBy })),
      userAction: d.userAction,
      authority: d.tier,
    };
  });

  // THE MEET. The profile's level is the worst domain, never a blend: a reader
  // who is told "moderate on balance" stops reading, and the one fatal domain
  // goes unseen.
  const level = domains.reduce((acc, d) => (LIABILITY_RANKS.indexOf(d.level) > LIABILITY_RANKS.indexOf(acc) ? d.level : acc), 'none');
  const worstDomain = domains.find((d) => d.level === level) || null;
  const plain = active.map((a) => a.plain).filter(Boolean);

  return {
    layer: 'liability',
    question: 'What can go wrong with it, and is anyone answerable?',
    level,
    headline: level === 'none'
      ? 'No limitation is attached to this output, which the schema treats as an error rather than a clean bill'
      : `${level.charAt(0).toUpperCase() + level.slice(1)} — ${worstDomain ? worstDomain.name.toLowerCase() : 'risk'} is the binding constraint`,
    domains,
    worstDomain: worstDomain ? worstDomain.id : null,
    plain,
    bound: 'These are the limitations that are ACTIVE on this run, not the whole register. A domain reading "none" means no constraint of that kind is attached to this output — not that the risk is absent.',
    because: [...new Set(active.map((a) => `urn:scalarverse:err:${a.id}`))],
  };
}

/** Which deficit class a constraint belongs to, read from the taxonomy. */
let _classIndex = null;
function domainClass(entryId) {
  if (!_classIndex) {
    const t = buildTaxonomy();
    _classIndex = new Map(t.classes.flatMap((c) => c.memberIds.map((m) => [m, c.id])));
  }
  return _classIndex.get(entryId) || null;
}

/**
 * One plain sentence per constraint. A user should be able to read the Liability
 * View without opening the register, and should want to open the register after.
 */
export function plainConstrain(c) {
  const map = {
    E01: 'The model has a fixed family of shapes: outside data can re-weight what is inside it, and cannot reveal anything new.',
    E02: 'The composite is a minimum, so one weak component holds the whole score down. It is honest at the cost of almost never reading "go".',
    E03: 'A precise interval is not a discovery. The impressive number is computed and is not allowed to set the headline.',
    E04: 'The obvious statistic here is spectacular and meaningless; significance is earned against a re-anchored null instead.',
    E05: 'The default direction points at confirmation rather than insight, which is backwards for this project\'s purpose.',
    E06: 'Weights can reorder results within a closed range and cannot reach past a gate.',
    E07: 'A missing feed is reported as absent, never as zero — a quiet market and no market look identical in the data.',
    E08: 'The system cannot see individual wallets, balances or holders. This is a design contract, not a coverage gap.',
    E09: 'A deviation can be real and still too small, or too uniform, to act on.',
    E10: 'Switching behaviour can make a recommendation depend on when it was asked; damped switching locks the mode instead.',
    E11: 'A power-law fit on a small sweep can have the wrong sign, so the law gate must pass before the mode may be adopted.',
    E12: 'One number for a non-specialist discards the terms behind it; the exclusions travel with the object.',
    E13: 'Portability is a project, not a config change: five of eight seams must be re-implemented per asset class.',
    E14: 'A risk register can drift from the code; every entry cites its mechanism and the suite fails if a citation stops resolving.',
  };
  return map[c.id] || c.limitation;
}

/* ────────────────────────────────────────────────────────────────────────
 * LAYER 3 — the Covenant View (the HOW)
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * Where the user sees the system's self-correction.
 *
 * Two buttons, and the distinction between them is the entire governance model:
 *
 *   DATA OBSERVATION     "the model is fine, the world moved"  → new evidence
 *   RULE CHANGE PROPOSAL "the rule is wrong"                   → FLIP
 *
 * A user who cannot tell these apart will file the second as the first on every
 * occasion, and the distinction is what stops a threshold being quietly tuned
 * with a data request.
 */
export const REQUEST_KINDS = [
  {
    id: 'observation',
    label: 'Data observation',
    what: 'New evidence for the model to weigh. The rules do not change.',
    path: 'a new run, with the new stream or scale attached',
    changesRules: false,
    who: 'anyone with a run to submit',
    cost: 'nothing already issued changes meaning; the previous artefacts keep theirs',
    example: 'A new transaction stream contradicts the current window.',
  },
  {
    id: 'rule-change',
    label: 'Rule change proposal',
    what: 'A revision to a generative parameter, within its declared range.',
    path: 'propose → replay → ratify (FLIP)',
    changesRules: true,
    who: RATIFYING_ROLES.join(', '),
    cost: 'every artefact issued under the old value is re-interpreted under the new one — this is why the range is closed and the replay is mandatory',
    example: 'The positional tolerance is too loose for our risk appetite.',
  },
];

export function covenantView({ revisions = [], parameters = null } = {}) {
  const current = Object.fromEntries(PARAMETER_REGISTRY.map((p) => [p.id, p.current]));
  for (const r of revisions) if (r && r.parameter) current[r.parameter] = r.to;

  const moved = PARAMETER_REGISTRY.filter((p) => current[p.id] !== p.current);
  const obligations = revisions.filter((r) => r.status === 'RATIFIED' || r.ratifiedBy).length;

  // The meet here is over unresolved obligations: a system with an unreplayed
  // proposal open is not `resolved`, whatever else is true.
  const rank = revisions.some((r) => r.status === 'PENDING_RATIFICATION') ? 'open'
    : revisions.length ? 'attention' : 'resolved';

  return {
    layer: 'covenant',
    question: 'How does this system correct itself, and who may change the rules?',
    state: rank,
    headline: rank === 'resolved'
      ? `Rules in force: ${PARAMETER_REGISTRY.length} calibratable, ${moved.length} moved by ratification`
      : rank === 'attention'
        ? `${revisions.length} ratified revision(s) in the chain`
        : 'A rule-change proposal is awaiting ratification',
    requests: REQUEST_KINDS,
    calibratable: PARAMETER_REGISTRY.map((p) => ({ id: p.id, current: current[p.id], range: p.range, deficit: p.deficit, layer: p.layer })),
    refusedAtEveryTier: NON_CALIBRABLE.map((n) => ({ id: n.id, why: n.why })),
    revisions: revisions.length,
    obligations,
    /**
     * The bound on this view: self-correction is real and is not autonomy. No
     * parameter is fitted to data; what changes is strictness, chosen by a body
     * that signed for it.
     */
    bound: 'The system corrects its RULES, never its measurements. A revision is bounded by a declared range, replayed against past decisions, and ratified by a named body — it is governed learning, not machine learning.',
    // Provenance does not vanish when no revision exists: the parameters in
    // force are cited by module, so the view is always traceable to code.
    because: [
      ...revisions.map((r) => r.revisionId).filter(Boolean),
      ...PARAMETER_REGISTRY.map((p) => p.module),
      'scalarverse.flip/1',
    ],
  };
}

/* ────────────────────────────────────────────────────────────────────────
 * THE AGGREGATED INTERFACE
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * Build the three views from a graph.
 *
 * Returns the views, the inputs they came from, and `admissible` — a boolean
 * that says whether the aggregation is legitimate. It is false when a view
 * lacks its bound or its provenance, and the renderer refuses to draw a view
 * when it is.
 */
export function aggregate(graph, { revisions = [], dte = null, dam = null } = {}) {
  const d = dte || translate(graph);
  const a = dam || assignAuthority(d);
  const v = {
    schema: AM_SCHEMA_ID,
    thesis: CORE_THESIS.sentence,
    layers: {
      confidence: confidenceView(d.facts),
      liability: liabilityView(d.facts, a),
      covenant: covenantView({ revisions }),
    },
    source: { graphRun: d.facts.graphRun, directives: d.live.length, assigned: a.effective.length, vetoed: a.vetoed.length },
  };
  v.admissible = verifyAM(v).length === 0;
  return v;
}

/**
 * Verify the aggregation.
 *
 * The two failure modes of a summarising layer are (a) launching the warranty and
 * (b) becoming the thing that is read instead of the system. Both are checked.
 */
export function verifyAM(v) {
  const errors = [];
  if (!v || typeof v !== 'object') return ['am: expected an object'];
  if (v.schema !== AM_SCHEMA_ID) errors.push(`am: schema is ${v.schema}, expected ${AM_SCHEMA_ID}`);
  if (!v.layers) return [...errors, 'am: no layers'];

  for (const key of ['confidence', 'liability', 'covenant']) {
    const l = v.layers[key];
    if (!l) { errors.push(`am: layer ${key} is missing — the interface has three questions and cannot drop one`); continue; }
    // (a) The warranty. A view without its bound is the dashboard value the KGS
    // refuses to admit, one abstraction layer up.
    if (!l.bound || wordsOf(l.bound) < 10) errors.push(`am: ${key} view has no bound — a summary without its limit is the thing this system replaces`);
    if (!Array.isArray(l.because) || !l.because.length) errors.push(`am: ${key} view has no provenance`);
    if (!l.question) errors.push(`am: ${key} view asks no question`);
    if (!l.headline) errors.push(`am: ${key} view has no headline`);
  }

  // (b) Monotonicity, checked structurally: each view's rank is the worst of its
  // inputs, so a view cannot be better than what it summarises.
  const cv = v.layers.confidence;
  if (Array.isArray(cv.gates)) {
    const anyFailed = cv.gates.some((g) => !g.passed);
    if (anyFailed && cv.state === 'usable') errors.push('am: confidence view reads usable while a gate failed — the aggregation is not a meet');
    if (!anyFailed && cv.state !== 'usable') errors.push('am: confidence view reads conditional while every gate passed — the aggregation is lossy');
    if (cv.allGatesPassed !== !anyFailed) errors.push('am: confidence view disagrees with its own gates');
  }

  const lv = v.layers.liability;
  if (lv && Array.isArray(lv.domains)) {
    const worstDomainLevel = lv.domains.reduce((acc, d) => (LIABILITY_RANKS.indexOf(d.level) > LIABILITY_RANKS.indexOf(acc) ? d.level : acc), 'none');
    if (lv.level !== worstDomainLevel) errors.push(`am: liability level ${lv.level} is not the worst domain (${worstDomainLevel}) — a blend hides the fatal domain`);
  }

  // The thesis must travel with the fragment: a view assembled from these three
  // layers is still governed by one sentence.
  if (!v.thesis || wordsOf(v.thesis) < 20) errors.push('am: no thesis attached — the fragment has lost the claim it is a fragment of');
  return errors;
}

/* ────────────────────────────────────────────────────────────────────────
 * INTERACTION PROTOCOL
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The user journey, as data.
 *
 * Each step names what the user SEES, what they may DO, and what the system
 * REFUSES. The refusals are not error states; they are the points where the
 * interface declines to be more helpful than the evidence.
 */
export const IP_STEPS = [
  {
    id: 'I1',
    name: 'Arrival — the one sentence',
    sees: 'The thesis, and a single state word for the run.',
    mayDo: ['read the three views', 'open the full artefact'],
    refuses: 'It will not show a number before the bound that limits it.',
    time: '10 seconds',
  },
  {
    id: 'I2',
    name: 'The Confidence View',
    sees: 'The magnitude, the interval, the window coverage, and which gate — if any — is the binding one.',
    mayDo: ['expand a gate to see its input', 'compare with a previous run'],
    refuses: 'It will not show a magnitude when uncertainty dominates, and it will not combine gate states into a score.',
    time: '30 seconds',
  },
  {
    id: 'I3',
    name: 'The Liability View',
    sees: 'Three risk domains at their own level, the worst named first, each with a plain sentence and the authority who owns it.',
    mayDo: ['read the plain sentence', 'open the register entry', 'note the owning tier'],
    refuses: 'It will not average the domains into a single risk score, and it will not report "none" as safety.',
    time: '1 minute',
  },
  {
    id: 'I4',
    name: 'A HOLD — the branch',
    sees: 'What is held, why, which authority owns it, and the TCA tier that covers the delay.',
    mayDo: ['accept the hold', 'ask the owning specialist to re-scope (Tier 2)', 'file a rule-change proposal (Tier 3)', 'demand the remedy if the window has passed'],
    refuses: 'It will not let the user lift a hold. A hold is lifted by evidence or by a ratified rule change, never by a click.',
    time: 'the session',
  },
  {
    id: 'I5',
    name: 'Observation or rule change — the fork',
    sees: 'The two request kinds, side by side, with what each costs.',
    mayDo: ['submit new evidence (observation)', 'propose a bounded parameter change (rule change)'],
    refuses: 'It will not accept a rule change from anyone who is not a ratifying role, and it will not accept either without provenance.',
    time: '2 minutes',
  },
  {
    id: 'I6',
    name: 'Replay — what the change would have done',
    sees: 'How many recorded decisions would have differed under the proposed value, with the affected mandates listed.',
    mayDo: ['read the replay', 'withdraw the proposal', 'pass it to the ratifying body'],
    refuses: 'It will not ratify without a replay, and it will not replay a graph-layer parameter without a rebuild.',
    time: '1 minute, plus computation',
  },
  {
    id: 'I7',
    name: 'Ratification and the chain',
    sees: 'The dated ratification, the revision id, and the value now in force.',
    mayDo: ['re-run the affected artefacts', 'export the chain'],
    refuses: 'It will not back-date a revision, and it will not install one without a named ratifying body.',
    time: 'as long as the body takes',
  },
  {
    id: 'I8',
    name: 'The remedy — the TCA tie-back',
    sees: 'Which service tier covered the delay, whether its window was met, and the remedy if it was not.',
    mayDo: ['claim the annotation, re-run, or escalation remedy', 'quote the breach record'],
    refuses: 'It will not offer a refund, and it will not withdraw an unbounded artefact quietly: withdrawal is recorded.',
    time: '5 minutes',
  },
];

/**
 * Map a HOLD to the concrete next action and its contract consequence.
 *
 * This is the join the brief asks for: the DAM says who owns the hold, the TCA
 * says what the user is owed while it stands, and FLIP says what would change it.
 */
export function routeHold({ dam, tcaTier = null, elapsedHours = null, revisions = [] } = {}) {
  if (!dam || !Array.isArray(dam.effective)) {
    return { ok: false, reason: 'no assignment to route from' };
  }
  const holds = dam.effective.filter((r) => r.grade === GRADES.HOLD || r.grade === GRADES.ESCALATE);
  if (!holds.length) return { ok: true, holds: [], reading: 'No hold is live; there is nothing to route.' };

  const svc = SERVICE_TIERS.find((s) => s.id === tcaTier) || null;
  const routes = holds.map((h) => {
    const domain = DOMAIN_BY_DEFICIT[h.deficitClass];
    const tier = RISK_DOMAINS.find((d) => d.id === domain) || null;
    const serviceTier = SERVICE_TIERS.find((s) => s.authorityTier === (tier ? tier.tier : null)) || null;
    const covered = svc && serviceTier ? (SERVICE_TIERS.indexOf(svc) >= SERVICE_TIERS.indexOf(serviceTier)) : false;
    const breached = covered && typeof elapsedHours === 'number' && svc ? elapsedHours > svc.responseWindowHours : false;
    return {
      mandateId: h.mandateId,
      grade: h.grade,
      domain: domain || null,
      domainName: tier ? tier.name : null,
      owner: h.authority,
      tier: h.tier,
      nextAction: h.grade === GRADES.HOLD
        ? 'Ask the owning specialist to re-scope, or supply the evidence the HOLD names. A rule change (Tier 3) is the only route that alters the rule rather than the evidence.'
        : 'Escalate to the oversight body. A specialist may prepare the case and may not rule on it.',
      contract: {
        serviceTier: svc ? svc.id : null,
        requiredServiceTier: serviceTier ? serviceTier.id : null,
        covered,
        windowHours: svc ? svc.responseWindowHours : null,
        elapsedHours,
        breached,
        remedy: breached ? svc.remedyOnBreach : null,
        reading: !svc
          ? 'No service tier was supplied, so no contract consequence is being asserted. The hold stands either way.'
          : covered
            ? breached
              ? `The window for ${svc.id} (${svc.responseWindowHours}h) has passed with the hold open. The remedy is owed: ${svc.remedyOnBreach.split(':')[0].toLowerCase()}.`
              : `Within the ${svc.id} window (${svc.responseWindowHours}h). No remedy is owed yet.`
            : `This hold is owned at ${serviceTier ? serviceTier.id : 'a higher tier'}, and the engagement is ${svc.id}. The contract does not cover this disposition — the hold is reported and unowned, and the absence of a disposition is recorded.`,
      },
    };
  });

  return {
    ok: true,
    holds: routes,
    breached: routes.filter((r) => r.contract.breached).length,
    uncovered: routes.filter((r) => !r.contract.covered).length,
    reading: `${routes.length} live hold(s). ${routes.filter((r) => r.contract.covered).length} covered by the engagement `
      + `(${routes.filter((r) => r.contract.breached).length} past its window), ${routes.filter((r) => !r.contract.covered).length} not covered. `
      + 'A hold is not a queue item: it is a statement that the evidence does not support the action, and the contract decides who owes the user an answer to it.',
  };
}

/** Verify the interaction protocol. */
export function verifyIP({ steps = IP_STEPS, kinds = REQUEST_KINDS } = {}) {
  const errors = [];
  if (!Array.isArray(steps) || steps.length < 6) errors.push('ip: fewer than six steps — a journey that skips the refusal points is a funnel');
  for (const s of steps) {
    if (!s.id || !s.name) errors.push('ip: step without an id or name');
    if (!Array.isArray(s.mayDo) || !s.mayDo.length) errors.push(`${s.id}: the user may do nothing — that is a wall, not a step`);
    if (!s.refuses) errors.push(`${s.id}: no refusal — every step in this interface declines to be more helpful than the evidence`);
    if (!s.sees) errors.push(`${s.id}: shows nothing`);
  }
  // The fork must be two-sided and must say which one changes the rules.
  if (kinds.length !== 2) errors.push('ip: request kinds must be exactly two — observation or rule change');
  const rule = kinds.find((k) => k.changesRules);
  const obs = kinds.find((k) => !k.changesRules);
  if (!rule || !obs) errors.push('ip: the fork must distinguish observation from rule change');
  if (rule && !/re-interpret/i.test(rule.cost)) errors.push('ip: a rule change must state that it re-interprets past artefacts');
  if (obs && /re-interpret/i.test(obs.cost)) errors.push('ip: an observation must not claim to re-interpret anything');
  // The HOLD step must exist and must not offer to lift the hold.
  const holdStep = steps.find((s) => /hold/i.test(s.name));
  if (!holdStep) errors.push('ip: no step for a HOLD — the branch the whole protocol exists for');
  else if (!/will not let the user lift a hold/i.test(holdStep.refuses)) errors.push('ip: the HOLD step must refuse to let the user lift it');
  return errors;
}

/* ──────────────────────────────────────────────────────────────────────── */

/** Everything, assembled, for the CLI. */
export function buildAM({ graph = null, revisions = [] } = {}) {
  const g = graph || minimalInstance();
  const views = aggregate(g, { revisions });
  return {
    ...views,
    protocol: { schema: IP_SCHEMA_ID, steps: IP_STEPS, requestKinds: REQUEST_KINDS },
    counts: { layers: 3, riskDomains: RISK_DOMAINS.length, steps: IP_STEPS.length, calibratable: PARAMETER_REGISTRY.length },
  };
}

/** The interaction protocol as a standalone artefact. */
export function buildIP({ dam = null, tcaTier = null, elapsedHours = null } = {}) {
  const route = dam ? routeHold({ dam, tcaTier, elapsedHours }) : null;
  return {
    schema: IP_SCHEMA_ID,
    steps: IP_STEPS,
    requestKinds: REQUEST_KINDS,
    holds: route,
    counts: { steps: IP_STEPS.length, requestKinds: REQUEST_KINDS.length, refusals: IP_STEPS.length },
  };
}

/** A text rendering of the journey. */
export function ipBrief(ip) {
  const L = [];
  for (const s of ip.steps) {
    L.push(`  ${s.id}  ${s.name}`);
    L.push(`      sees:    ${s.sees}`);
    L.push(`      may do:  ${s.mayDo.join('; ')}`);
    L.push(`      refuses: ${s.refuses}`);
  }
  L.push('');
  L.push('  the fork');
  for (const k of ip.requestKinds) {
    L.push(`     ${k.label.padEnd(22)} ${k.path}`);
    L.push(`     ${''.padEnd(22)} ${k.what}`);
    L.push(`     ${''.padEnd(22)} cost: ${k.cost}`);
  }
  if (ip.holds) {
    L.push('');
    L.push('  live holds, routed');
    if (!ip.holds.holds.length) L.push('     ' + ip.holds.reading);
    for (const h of ip.holds.holds) {
      L.push(`     ${h.mandateId}  [${h.grade}]  ${h.domainName || ''}  → ${h.owner}`);
      L.push(`        ${h.contract.reading}`);
    }
  }
  return L.join('\n');
}

/** A text rendering — the interface, described in the medium the terminal has. */
export function amBrief(am) {
  const L = [];
  L.push(`AM ${AM_SCHEMA_ID} — three views over one sentence`);
  L.push('  « ' + am.thesis + ' »');
  L.push('');

  const c = am.layers.confidence;
  L.push(`  L1 CONFIDENCE — the what` + ' '.repeat(20) + `[${c.state.toUpperCase()}]`);
  L.push(`     ${c.headline}`);
  for (const g of c.gates) L.push(`     ${g.passed ? '✓' : '✗'} ${g.label} — ${g.reading}`);
  L.push(`     bound: ${c.bound}`);
  L.push('');

  const l = am.layers.liability;
  L.push(`  L2 LIABILITY — the why` + ' '.repeat(23) + `[${l.level.toUpperCase()}]`);
  L.push(`     ${l.headline}`);
  for (const d of l.domains) {
    L.push(`     ${d.name.padEnd(18)} ${d.level.padEnd(9)} ${d.constraints.map((x) => x.id).join(',') || '—'}`);
    if (d.level !== 'none') L.push(`        ${d.userAction}`);
  }
  L.push(`     bound: ${l.bound}`);
  L.push('');

  const v = am.layers.covenant;
  L.push(`  L3 COVENANT — the how` + ' '.repeat(24) + `[${v.state.toUpperCase()}]`);
  L.push(`     ${v.headline}`);
  for (const r of v.requests) L.push(`     · ${r.label.padEnd(20)} ${r.path}${r.changesRules ? '   ← re-interprets the archive' : ''}`);
  L.push(`     refused at every tier: ${v.refusedAtEveryTier.map((n) => n.id).join(', ')}`);
  L.push(`     bound: ${v.bound}`);
  L.push('');

  L.push('  admissibility  ' + (am.admissible ? 'all three views carry a bound and a provenance' : 'FAILED — a view is missing its bound'));
  return L.join('\n');
}
