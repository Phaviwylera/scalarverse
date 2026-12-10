/**
 * Scalarverse — Unified Verdict Generator (UVG) and Fallback Mechanism (FM).
 *
 * The user does not want the roadmap. They want the destination: one sentence,
 * ranked by certainty, that says what to do.
 *
 * ── The question this module is asked, and the question it answers ────────
 *
 * The brief names the verdict's job as *"the answer to 'when will I get the
 * funds?'"*. The system cannot answer that, and it is not a gap in the
 * engineering — it is E08 (the pipeline has never observed a balance), N5 (no
 * per-holder causal claim is available at any sample size) and M07 (a found fund
 * is zero-sum: one holder's discovery is another's exposure). Those three are
 * axioms A1 and the refusal in A4. A verdict generator that answered the
 * question would be the first artefact in this repository produced by deleting
 * the reason the rest of it exists.
 *
 * So the module does not answer that question. It answers the strongest
 * question it *can*, and it says in the artefact which question it answered.
 * That substitution is the design, not a caveat:
 *
 *   ASKED      "when will I get the funds?"                      — refused
 *   ANSWERED   "what is the most enforceable commitment available
 *               about this state, who owes it, and by when?"     — computed
 *
 * ── Why the contract outranks the signal ─────────────────────────────────
 *
 * The brief is right that the contractual commitment outranks the signal
 * magnitude, and the reason is not modesty. A magnitude over a generated sample
 * is a claim nobody owes you anything for. A service tier is a named party, a
 * clock, a remedy and a record. When the two disagree, the enforceable statement
 * is the one a user can act on, so TCA is checked FIRST and a live breach
 * terminates the cascade before any vector is read.
 *
 * This is the same meet as everywhere else in the repository, applied to a new
 * pair: **the verdict may not be more confident than the most enforceable thing
 * that is true.** A beautiful trend does not upgrade a breached contract, and a
 * breached contract does not get downgraded by a beautiful trend.
 *
 * ── The fallback is not "we don't know" ─────────────────────────────────
 *
 * When the state is unresolvable the system must not answer "we don't know" and
 * stop. It answers the enforceable half — *who owes you an answer, by when, and
 * what happens if they miss* — which is the part that is true regardless of
 * whether the science resolved. That is the codified safe-failure state: **not
 * knowing is covered, and the coverage is cited.**
 *
 * What it may NOT be is silent. "Least human intervention" describes how the
 * remedy is delivered (automatically, on a clock), never a licence to proceed.
 *
 * Schema: scalarverse.uvg/1, scalarverse.fm/1. Spec: docs/UVG.md.
 */
import { GRADES } from './dte.js';
import { SERVICE_TIERS, BREACH_KINDS, assessContract, TCA_STRUCTURAL_RULE } from './tca.js';
import { RISK_DOMAINS } from './am.js';
import { DEFICIT_CLASSES, buildTaxonomy } from './ftx.js';
import { MODE_BY_ID, UNLICENSED, momentum, turbulence, strategicMode, CAPABILITY_REQUIREMENT } from './stl.js';
import { NEGATIVE_SPACE } from './sct.js';

export const UVG_SCHEMA_ID = 'scalarverse.uvg/1';
export const FM_SCHEMA_ID = 'scalarverse.fm/1';

/* ────────────────────────────────────────────────────────────────────────
 * THE QUESTION
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The substitution, as data. The verdict text is generated from it, and the
 * verifier checks that the refusal travels with every verdict — including the
 * ones a reader is most likely to quote.
 */
export const QUESTION = {
  asked: 'When will I get the funds?',
  refused: true,
  refusedBecause: [
    { id: 'E08', why: 'the pipeline has never observed a balance, a key or a holder; it reads aggregate stream profiles' },
    { id: 'N5', why: 'no per-holder causal claim is available at any sample size — it is a different instrument, not a finer reading of this one' },
    { id: 'M07', why: 'a found fund is zero-sum: one holder\'s discovery is another holder\'s exposure, so the aggregate is unchanged by the answer' },
  ],
  answered: 'What is the most enforceable commitment available about this state, who owes it, and by when?',
  why: 'A contract is enforceable and a magnitude is not. The system can name a party, a clock, a remedy and a record; it cannot name a date on which money moves, because it has never seen money move.',
  /** The words a verdict may not contain. Checked, not promised. */
  forbidden: ['you will receive', 'the funds will arrive', 'will be credited', 'payment date', 'you will be paid', 'expected value', 'expected return', 'probability of receiving'],
};

/**
 * Screen text against the refused question.
 *
 * The same discipline as `outsideWarranty()`: a boundary that is announced is
 * not a boundary. Every verdict this module emits is screened before it leaves,
 * and the suite fails if one carries a funds promise.
 */
export function refusesFundsQuestion(text) {
  const lower = String(text || '').toLowerCase();
  const hit = QUESTION.forbidden.find((p) => lower.includes(p.toLowerCase()));
  return hit ? { clean: false, phrase: hit, reading: `the verdict promises an outcome on funds ("${hit}"); the system can commit to a party and a clock, never to a payment` } : { clean: true, phrase: null };
}

/* ────────────────────────────────────────────────────────────────────────
 * THE VERDICT LADDER
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * Ranked by COMMITMENT, not by optimism. Rung 1 is the strongest thing the
 * system can say, and it is strong because it is enforceable rather than
 * because it is confident.
 */
export const VERDICTS = [
  {
    rank: 1,
    id: 'COVERED_BREACH',
    commitment: 'contractual, in remedy',
    headline: 'The answer to your question is owed to you, and the clock has run out.',
    means: 'A service tier covered this state and a breach is live. The remedy is specified, the party is named, and the remedy is already due — the user does not need to establish entitlement, only to cite the breach record.',
    enforceable: true,
    requiresHumanInLoop: false,
  },
  {
    rank: 2,
    id: 'COVERED_UNKNOWN',
    commitment: 'contractual, in coverage',
    headline: 'We do not know, and the not-knowing is covered.',
    means: 'The state cannot be resolved — the detector fired, or no envelope exists — and a service tier covers that. A named party owes an answer inside a stated window, and the remedy is specified if they miss it. The user is not being asked to wait on a promise; they are holding a dated obligation.',
    enforceable: true,
    requiresHumanInLoop: false,
  },
  {
    rank: 3,
    id: 'GATED_ACT',
    commitment: 'operational, withheld',
    headline: 'The evidence supports action, and the authority does not permit it yet.',
    means: 'A mode is licensed by the projection and a live finding gates it. The named condition is what has to move; until it does, the licensed action is preparation.',
    enforceable: false,
    requiresHumanInLoop: true,
  },
  {
    rank: 4,
    id: 'LICENSED_ACT',
    commitment: 'operational, licensed',
    headline: 'Execute the standing plan for one cycle.',
    means: 'The reference class is stationary enough that the standing plan still describes the next cycle, no novelty event fired, and nothing is gated. This is a statement about the plan, not about the world.',
    enforceable: false,
    requiresHumanInLoop: false,
  },
  {
    rank: 5,
    id: 'LICENSED_PREPARE',
    commitment: 'operational, tactical',
    headline: 'Do not commit; the evidence supports short, reversible steps.',
    means: 'The failure landscape is moving faster than the signal. The plan is not wrong, it is not specific enough, so commitments are shortened and the next cycle is bought better inputs.',
    enforceable: false,
    requiresHumanInLoop: false,
  },
  {
    rank: 6,
    id: 'UNLICENSED',
    commitment: 'none',
    headline: 'No projection exists, so there is no verdict to give about the trajectory.',
    means: 'The envelope was refused. The observed state stands and is reported; nothing about the next cycle is claimed. This is the one rung that answers nothing, and it exists so the other five are not guessed at.',
    enforceable: false,
    requiresHumanInLoop: true,
  },
];

export const VERDICT_BY_ID = Object.fromEntries(VERDICTS.map((v) => [v.id, v]));

/* ────────────────────────────────────────────────────────────────────────
 * THE RISK QUOTIENT
 * ──────────────────────────────────────────────────────────────────────── */

export const RQ_DEFAULTS = {
  /** Ordinal weight per deficit class. D1 is structural, D5 is governance. */
  deficitWeight: { D1: 0.9, D2: 0.5, D3: 0.8, D4: 0.6, D5: 1.0 },
  /** Weight of the static term (which deficits are live). */
  wStatic: 0.4,
  /** Weight of the dynamic term (the slope/shear profile). */
  wDynamic: 0.4,
  /** Weight of the novelty term. */
  wNovelty: 0.2,
};

/**
 * The Risk Quotient.
 *
 * A quotient, not a score, and it is written so a reader can check it with a
 * calculator: three terms in [0,1], three declared weights that sum to 1, and
 * the terms are printed beside the result. Nothing here is a probability and
 * nothing here is a price — it is an ordinal composite whose only defensible
 * reading is "higher means more must be answered for before acting".
 */
export function riskQuotient({ facts = null, stl = null, nd = null, dam = null } = {}, options = {}) {
  const D = { ...RQ_DEFAULTS, ...options };

  // ── Term 1: the static risk, from the deficits that are actually active.
  const active = (facts && facts.activeConstraints) || [];
  const ids = active.map((c) => c.id);
  const weights = ids.map((id) => D.deficitWeight[deficitClassOf(id)] ?? 0.5);
  const staticTerm = weights.length ? Math.max(...weights) : 0;
  const dominant = dominantClass(ids);
  const domain = RISK_DOMAINS.find((d) => d.deficits.includes(dominant));

  // ── Term 2: the dynamic risk, from the pair. Turbulence is worse than speed:
  // speed is a fact about the signal, turbulence is a fact about the apparatus's
  // ability to describe its own failures.
  const M = stl && typeof stl.momentum === 'number' ? stl.momentum : null;
  const H = stl && typeof stl.turbulence === 'number' ? stl.turbulence : null;
  const dynamicTerm = (M === null && H === null)
    ? 0.5 // no projection: neither calm nor turbulent, and refusing to score it as calm
    : Math.max(H === null ? 0 : Math.min(1, H), 0.35 * Math.min(1, M === null ? 0 : M));

  // ── Term 3: the novelty term. A coverage failure is a different kind of risk
  // from a described one, so it enters as its own term rather than a multiplier
  // on the others — an undiscovered fault is not merely more of a known one.
  const noveltyTerm = !nd ? 0.5
    : nd.fired === true ? 1
      : nd.status === 'edge' ? 0.6
        : nd.status === 'inside' ? 0
          : 0.5; // insufficient

  const rq = D.wStatic * staticTerm + D.wDynamic * dynamicTerm + D.wNovelty * noveltyTerm;
  const gates = dam && Array.isArray(dam.effective) ? dam.effective.filter((r) => r.grade === GRADES.HOLD || r.grade === GRADES.ESCALATE).length : 0;

  return {
    value: Number(rq.toFixed(3)),
    range: [0, 1],
    band: rq >= 0.75 ? 'severe' : rq >= 0.5 ? 'high' : rq >= 0.25 ? 'moderate' : 'low',
    terms: {
      static: { value: Number(staticTerm.toFixed(3)), weight: D.wStatic, from: ids, dominant, domain: domain ? domain.name : null, rule: 'the heaviest active deficit class' },
      dynamic: { value: Number(dynamicTerm.toFixed(3)), weight: D.wDynamic, momentum: M, turbulence: H, rule: 'max(turbulence, 0.35 × momentum); no projection scores 0.5, never 0' },
      novelty: { value: Number(noveltyTerm.toFixed(3)), weight: D.wNovelty, state: nd ? nd.status : 'absent', rule: 'fired 1.0, edge 0.6, insufficient 0.5, inside 0.0' },
    },
    arithmetic: `${D.wStatic}×${staticTerm.toFixed(2)} + ${D.wDynamic}×${dynamicTerm.toFixed(2)} + ${D.wNovelty}×${noveltyTerm.toFixed(2)} = ${rq.toFixed(3)}`,
    gates,
    /**
     * What it is not. This is checked by the verifier, because a composite
     * number in a decision interface is read as a probability within one
     * conversation.
     */
    notAProbability: 'It is an ordinal composite in [0,1], not a probability of anything. Two states one band apart are not twice as risky; the terms and the arithmetic are printed so the ordering can be argued with, and the ordering is all it is for.',
    notAPrice: 'No term is monetary and no term is a forecast of loss. Converting this to money requires a scale the system does not hold.',
  };
}

/**
 * The class of a register entry, read from the taxonomy's own membership table.
 *
 * `DEFICIT_CLASSES` carries the class definitions; the ENTRY-to-class map is
 * built by `buildTaxonomy()`. Reading `c.members` off the definitions returns
 * undefined and silently scores every state at the default weight — the same
 * defect as the earlier shear bug, in a place where it would have made the Risk
 * Quotient a constant.
 */
let _classIndex = null;
function deficitClassOf(entryId) {
  if (!_classIndex) {
    _classIndex = new Map();
    for (const c of buildTaxonomy().classes) for (const id of c.memberIds) _classIndex.set(id, c.id);
  }
  return _classIndex.get(entryId) || null;
}

function dominantClass(ids) {
  const counts = {};
  for (const id of ids) {
    const c = deficitClassOf(id);
    if (c) counts[c] = (counts[c] || 0) + 1;
  }
  const byWeight = Object.keys(counts).sort((a, b) => (RQ_DEFAULTS.deficitWeight[b] - RQ_DEFAULTS.deficitWeight[a]) || (counts[b] - counts[a]));
  return byWeight[0] || null;
}

/* ────────────────────────────────────────────────────────────────────────
 * THE CASCADE
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The four checks, in order. Each one is a terminal or a pass-through, and the
 * ORDER carries the argument: contractual commitment outranks the signal.
 *
 *   1  TCA breach      a live breach terminates before any vector is read
 *   2  ND fire         a state outside the envelope is unanswerable, and that
 *                      is covered rather than refused
 *   3  ExE admissible  no envelope, no trajectory
 *   4  STL mode        the operational statement, gated by authority
 */
export const CASCADE = [
  {
    step: 1,
    id: 'TCA',
    name: 'Contractual breach check',
    asks: 'Has a service tier been breached on this delivery?',
    terminalWhen: 'a breach is live',
    why: 'A breach is the only fact here that creates an obligation owed TO the user. It outranks every claim about the signal, because a claim about the signal creates no obligation at all.',
  },
  {
    step: 2,
    id: 'ND',
    name: 'Novelty detector',
    asks: 'Is the state outside the envelope the reference class defines?',
    terminalWhen: 'the detector fired, or no envelope exists to fire against',
    why: 'A fired event is a coverage failure. The answer is not "no" and not "unknown" — it is "not covered, and here is who owes you a disposition".',
  },
  {
    step: 3,
    id: 'ExE',
    name: 'Envelope admissibility',
    asks: 'Did both vectors survive their own checks?',
    terminalWhen: 'the envelope is undefined',
    why: 'Without an envelope there is no trajectory to be confident or diffident about. The observed state is still reported.',
  },
  {
    step: 4,
    id: 'STL',
    name: 'Strategic mode',
    asks: 'Which mode does the pair license, and does authority permit it?',
    terminalWhen: 'never — this step always terminates',
    why: 'The operational statement, fused with the DAM so a true projection under a live finding reads as preparation rather than permission.',
  },
];

/**
 * Evaluate the delivery against the contract that covered it.
 *
 * This is deliberately narrow: the verdict may only call a breach when an
 * assessment says so, and an assessment needs the artefacts. A caller without
 * them gets "unassessed", not "clean" — absence of evidence is not a pass.
 */
export function breachCheck({ tca = null, corpus = null } = {}) {
  if (!tca || !Array.isArray(corpus) || corpus.length === 0) {
    return {
      checked: false,
      live: false,
      status: 'UNASSESSED',
      reading: 'No delivery corpus was supplied, so no breach can be found and none can be ruled out. An unassessed contract is reported as unassessed: a check that passes because nothing was examined is the failure this system exists to prevent.',
    };
  }
  const a = assessContract({ serviceTier: tca, corpus });
  const live = a.status === 'BREACHED' || a.status === 'VOID';
  const svc = SERVICE_TIERS.find((s) => s.id === tca) || null;
  return {
    checked: true,
    live,
    status: a.status,
    tier: tca,
    service: svc ? svc.name : null,
    who: svc ? svc.whoAnswers : null,
    windowHours: svc ? svc.responseWindowHours : null,
    remedy: live ? (svc ? svc.remedyOnBreach : null) : null,
    breachKinds: a.breaches.map((b) => b.kind).filter(Boolean),
    reading: a.reading,
  };
}

/* ────────────────────────────────────────────────────────────────────────
 * THE FALLBACK MECHANISM
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The codified safe-failure state.
 *
 * Triggered when the cascade cannot produce a trajectory verdict. It answers
 * the enforceable half of the question and cites it, so the user leaves with an
 * obligation rather than a shrug.
 *
 * "The least human intervention" is read precisely: the remedy is delivered on
 * a clock, automatically, without the user having to establish entitlement —
 * **not** that the system proceeds without a person. A fallback that acted
 * silently would be the most dangerous state in the product, because it is the
 * one that runs when nobody understands what happened.
 */
export function fallback({ reason = null, tcaTier = null, facts = null } = {}) {
  const svc = SERVICE_TIERS.find((s) => s.id === tcaTier) || null;
  // With no tier bought, the system still owes the disclosure the schema
  // guarantees — and it says plainly that the CLOCK is the part that is not
  // covered, rather than pretending a contract exists.
  const covered = !!svc;
  return {
    schema: FM_SCHEMA_ID,
    state: 'SAFE_FAILURE',
    triggered: true,
    reason: reason || 'the cascade produced no trajectory verdict',
    verdictId: 'COVERED_UNKNOWN',
    answered: QUESTION.answered,
    refused: QUESTION.asked,
    coverage: covered
      ? {
        tier: svc.id,
        service: svc.name,
        who: svc.whoAnswers,
        windowHours: svc.responseWindowHours,
        remedy: svc.remedyOnBreach,
        entitlement: 'the user does not have to establish entitlement: the clock started when the output was delivered, and the breach record is the evidence',
      }
      : {
        tier: null,
        who: 'nobody has been named',
        windowHours: null,
        remedy: 'none is owed, because no service tier covers this delivery',
        entitlement: 'NOT COVERED — the disclosure below is guaranteed by the schema and the clock is not. A reader should treat the absence of a named party as the finding.',
      },
    /** What is true regardless of whether the science resolved. */
    guarantees: [
      'the observed state is reported, with its bound',
      'the refusal of the funds question is on the artefact, not in an annex',
      'the reason the verdict could not be resolved is named',
      covered ? 'a named party owes a disposition inside a stated window' : 'the absence of a named party is itself recorded',
    ],
    /** The one thing the fallback may not do, stated because it is the risk. */
    mayNotProceedSilently: 'The fallback delivers a remedy, not a permission. It never upgrades an unresolved state to an actionable one: an automatic answer that acted on its own would run exactly when nobody understands what happened.',
    humanIntervention: {
      toEstablishEntitlement: 'none — the clock and the breach record are automatic',
      toObtainTheAnswer: covered ? `a disposition from ${svc.whoAnswers} inside ${svc.responseWindowHours}h` : 'a service tier must be bought before a disposition is owed by anyone',
      toAct: 'a person, always — the fallback resolves the obligation, never the trajectory',
    },
    bound: 'Safe failure means the user is not left without recourse. It does not mean the system knows more than it said, and it does not mean the state is safe. A covered unknown is still unknown.',
  };
}

/* ────────────────────────────────────────────────────────────────────────
 * THE GENERATOR
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * Produce the tripartite declaration.
 *
 * Inputs are the assembled lower layers rather than raw data, so the verdict
 * cannot be computed from a state the system never validated: `l5` carries the
 * envelope and the detector, `stl` the mode, `facts` the deficits, `dam` the
 * authority, `tca` the contract.
 */
export function generateVerdict({ facts = null, stl = null, l5 = null, dam = null, tca = null, corpus = null } = {}) {
  const trace = [];
  const nd = l5 ? l5.nd : null;
  const exe = l5 ? l5.exe : null;

  // ── Step 1: the contract. Terminal on a live breach, before any vector.
  const breach = breachCheck({ tca, corpus });
  trace.push({ step: 1, id: 'TCA', checked: breach.checked, status: breach.status, live: breach.live });
  if (breach.live) {
    return finish({
      verdictId: 'COVERED_BREACH',
      breach, trace, facts, stl, l5, dam,
      because: ['tca:breach', ...(breach.breachKinds || [])],
      reading: `${breach.reading} The verdict is the remedy, and it is already owed: ${breach.remedy.split(':')[0].toLowerCase()}.`,
    });
  }

  // ── Step 2: the detector. A fired event is covered rather than refused.
  trace.push({ step: 2, id: 'ND', status: nd ? nd.status : 'absent', fired: !!(nd && nd.fired) });
  if (nd && nd.fired === true) {
    const fm = fallback({ reason: `the novelty detector fired at ${nd.distanceInSigma}σ: the reference class does not cover this state`, tcaTier: tca, facts });
    return finish({
      verdictId: 'COVERED_UNKNOWN',
      fallback: fm, breach, trace, facts, stl, l5, dam,
      because: ['nd:fired', 'exe:slope', fm.coverage.tier ? `tca:${fm.coverage.tier}` : 'tca:none'],
      reading: `${fm.coverage.tier ? 'A disposition is owed' : 'No disposition is owed'} and the trajectory is not claimed. ${nd.cannot}`,
    });
  }

  // ── Step 3: the envelope.
  const defined = !!(exe && exe.defined === true);
  trace.push({ step: 3, id: 'ExE', defined, reason: defined ? null : (exe ? 'undefined' : 'absent') });
  if (!defined) {
    const fm = fallback({
      reason: exe ? `no envelope is defined: ${exe.standing}` : 'no envelope was supplied to the generator',
      tcaTier: tca, facts,
    });
    return finish({
      verdictId: 'COVERED_UNKNOWN',
      fallback: fm, breach, trace, facts, stl, l5, dam,
      because: ['exe:undefined'],
      reading: fm.coverage.tier
        ? 'The observed state is reported and the trajectory is refused. The refusal is covered, so it is an obligation rather than a gap.'
        : 'The observed state is reported and the trajectory is refused. No tier covers the clock — that absence is the finding.',
    });
  }

  // ── Step 4: the mode, fused with authority.
  const resolved = stl || strategicMode({ exe, nd, dam });
  const gates = dam && Array.isArray(dam.effective) ? dam.effective.filter((r) => r.grade === GRADES.HOLD || r.grade === GRADES.ESCALATE) : [];
  const gated = !!dam && gates.length > 0;
  trace.push({ step: 4, id: 'STL', mode: resolved.mode.id, gated });

  const verdictId = resolved.mode.id === '0' ? 'UNLICENSED'
    : resolved.mode.id === 'C' ? 'COVERED_UNKNOWN'
      : gated ? 'GATED_ACT'
        : resolved.mode.id === 'A' ? 'LICENSED_ACT'
          : 'LICENSED_PREPARE';

  const fm = verdictId === 'COVERED_UNKNOWN'
    ? fallback({ reason: `Mode C: the detector fired at ${nd ? nd.distanceInSigma : '?'}σ`, tcaTier: tca, facts })
    : null;

  return finish({
    verdictId, breach, trace, facts, stl: resolved, l5, dam, fallback: fm,
    because: [`stl:${resolved.mode.id}`, ...(gated ? gates.map((g) => `dam:${g.mandateId}`) : [])],
    reading: verdictId === 'GATED_ACT'
      ? `Mode ${resolved.mode.id} is licensed and ${gates.length} live finding(s) withhold it. The condition to clear is on the artifact; until it clears, the action is preparation.`
      : resolved.interpretation,
  });
}

const cap = (s) => (typeof s === 'string' && s.length ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * The sentence the user reads.
 *
 * Assembled here rather than in the rungs, because it is the one string a
 * reader will quote — so it carries the party and the clock whenever either
 * exists, and it never carries a date on which money moves.
 */
function statementFor({ v, fm = null, breach = null }) {
  if (breach && breach.live) {
    const remedy = String(breach.remedy || '').split(':')[0];
    return `${v.headline} ${cap(breach.service)} (${breach.tier}) covers this delivery and the window has been missed; the remedy owed is ${String(remedy).toLowerCase()}, and it is due now.`;
  }
  if (fm) {
    return fm.coverage.tier
      ? `${v.headline} ${cap(fm.coverage.who)} owes you an answer inside ${fm.coverage.windowHours}h, and ${String(fm.coverage.remedy).split(':')[0].toLowerCase()} is owed if the window is missed.`
      : `${v.headline} Nobody has been named, and that absence is the finding.`;
  }
  return v.headline;
}

/** Assemble the declaration from the resolved rung. */
function finish({ verdictId, breach, trace, facts, stl, l5, dam, fallback: fm = null, because = [], reading = '' }) {
  const v = VERDICT_BY_ID[verdictId];
  const rq = riskQuotient({ facts, stl, nd: l5 ? l5.nd : null, dam });
  const modeId = stl ? stl.mode.id : (fm ? '?' : '0');
  const mandate = actionMandate({ verdictId, stl, fm, dam });

  const declaration = {
    schema: UVG_SCHEMA_ID,
    question: { asked: QUESTION.asked, refused: QUESTION.refused, answered: QUESTION.answered },
    verdict: {
      id: v.id,
      rank: v.rank,
      commitment: v.commitment,
      headline: v.headline,
      means: v.means,
      enforceable: v.enforceable,
      requiresHumanInLoop: v.requiresHumanInLoop,
      reading,
      /**
       * The sentence the user actually reads. Assembled once, screened by the
       * verifier, and never longer than a paragraph — a verdict a reader has to
       * scroll is a verdict that gets summarised by someone else.
       */
      statement: statementFor({ v, fm, breach }),
    },
    riskQuotient: rq,
    mandate,
    fallback: fm,
    contract: breach,
    cascade: trace,
    mode: modeId,
    because,
    /** The refusal travels with the verdict, in the verdict. */
    refuses: {
      question: QUESTION.asked,
      because: QUESTION.refusedBecause,
      cannot: 'The system can commit to a party, a clock and a remedy. It cannot commit to a date on which money moves, because it has never observed money move.',
    },
    bound: 'A verdict is a statement about what the evidence supports and what the contract owes for one cycle. It is not a prediction of an outcome, not an assessment of any holder, and not a promise of funds. A higher rung means more is enforceable, not that more is known.',
  };

  declaration.admissible = verifyUVG(declaration).length === 0;
  return declaration;
}

/**
 * The prescribed step.
 *
 * The mandate is the STL mode's own actions, not a paraphrase of them — a
 * generator that rewrote the mandate would be a second place for the strategy to
 * drift. Where the verdict and the mode disagree (a breach under Mode A) the
 * mandate takes the meet, and the disagreement is named.
 */
export function actionMandate({ verdictId, stl = null, fm = null, dam = null } = {}) {
  if (verdictId === 'COVERED_BREACH') {
    return {
      from: 'TCA',
      steps: ['cite the breach record', 'claim the remedy the tier specifies', 'do not act on the trajectory until the remedy is issued'],
      supersedes: true,
      why: 'A live breach is the only fact here that creates an obligation owed to the user, so it supersedes the strategy for the duration of the remedy. The strategy resumes when the contract is made whole.',
    };
  }
  if (verdictId === 'UNLICENSED') {
    return {
      from: 'none',
      steps: UNLICENSED.do.slice(),
      supersedes: false,
      why: 'No envelope, no mode, no plan change. The observed state stands and the absence of a projection is recorded as the result.',
    };
  }
  const mode = stl ? MODE_BY_ID[stl.mode.id] : null;
  // No mode: the verdict is contractual, so the mandate comes from the contract.
  // "No mandate was produced" is the one thing this function may not say — an
  // obligation with no prescribed step is a shrug with a rung number on it.
  if (!mode) {
    if (fm) {
      return {
        from: 'FM',
        steps: fm.coverage && fm.coverage.tier
          ? ['open the disposition on the clock the tier names', 'hold the trajectory', `claim ${String(fm.coverage.remedy || '').split(':')[0].toLowerCase()} if the window is missed`]
          : ['hold the trajectory', 'record that no party has been named as the finding', 'escalate the absence to the highest authority available'],
        supersedes: true,
        why: 'No mode exists to prescribe from, so the prescribed step is the obligation itself: open a disposition, hold the trajectory, and claim the remedy if the clock runs out.',
      };
    }
    return { from: 'none', steps: ['report the observed state', 'name the reason no mandate was produced'], supersedes: false, why: 'No mode and no coverage: nothing is owed, so nothing is prescribed beyond the record.' };
  }
  // A HALT IS THE AUTHORITY RESPONSE, so it must not be gated by one. The first
  // version applied the gate first and turned Mode C's "halt and convene Tier-3"
  // into "observe and prepare" — the exact inversion of what the halt means, and
  // the defect the STL layer already fixed for `blocked`.
  if (mode.id === 'C') {
    return {
      from: 'STL:C',
      steps: mode.do.slice(),
      supersedes: true,
      why: 'Mode C supersedes both the standing plan and any live finding: the halt is what the gate would have asked for, escalated. A reviewer who reads this as "blocked" has it backwards.',
      capabilities: CAPABILITY_REQUIREMENT.C,
    };
  }
  const gated = dam && Array.isArray(dam.effective) && dam.effective.some((r) => r.grade === GRADES.HOLD || r.grade === GRADES.ESCALATE);
  return {
    from: `STL:${mode.id}`,
    steps: gated ? ['observe', 'answer the live finding', 'prepare — do not commit'] : mode.do.slice(),
    supersedes: false,
    why: gated
      ? `Mode ${mode.id} is licensed and withheld. The first step is the finding, not the plan.`
      : `Mode ${mode.id}'s own actions, unedited.`,
    capabilities: CAPABILITY_REQUIREMENT[mode.id] || [],
  };
}

/* ────────────────────────────────────────────────────────────────────────
 * VERIFICATION
 * ──────────────────────────────────────────────────────────────────────── */

/** Verify the declaration. */
export function verifyUVG(d) {
  const errors = [];
  if (!d || typeof d !== 'object') return ['uvg: expected an object'];
  if (d.schema !== UVG_SCHEMA_ID) errors.push(`uvg: schema is ${d.schema}, expected ${UVG_SCHEMA_ID}`);

  // The tripartite shape.
  if (!d.verdict || !d.riskQuotient || !d.mandate) errors.push('uvg: the declaration is tripartite — verdict, risk quotient, mandate — and one is missing');
  if (d.verdict && !VERDICT_BY_ID[d.verdict.id]) errors.push(`uvg: verdict ${d.verdict.id} is not on the ladder`);

  // THE REFUSAL. A verdict without it is a funds promise with extra steps.
  if (!d.refuses || d.refuses.question !== QUESTION.asked) errors.push('uvg: the refused question is not on the artefact');
  if (!d.refuses || !Array.isArray(d.refuses.because) || d.refuses.because.length < 3) errors.push('uvg: the refusal cites fewer than the three structural reasons');
  const screen = refusesFundsQuestion(`${d.verdict ? d.verdict.headline : ''} ${d.verdict ? d.verdict.statement : ''} ${d.verdict ? d.verdict.means : ''}`);
  if (!screen.clean) errors.push(`uvg: ${screen.reading}`);

  // The risk quotient is a quotient, and says what it is not.
  const rq = d.riskQuotient;
  if (!rq || typeof rq.value !== 'number') errors.push('uvg: no risk quotient');
  else {
    if (rq.value < 0 || rq.value > 1) errors.push(`uvg: risk quotient ${rq.value} is outside its declared range`);
    if (!rq.arithmetic) errors.push('uvg: the risk quotient does not show its arithmetic — a composite a reader cannot check is a number to be trusted, not used');
    if (!rq.notAProbability) errors.push('uvg: the risk quotient does not refuse the probability reading');
    const sum = (rq.terms ? Object.values(rq.terms).reduce((s, t) => s + (t.weight || 0), 0) : 0);
    if (Math.abs(sum - 1) > 1e-9) errors.push(`uvg: the term weights sum to ${sum}, not 1 — the quotient is not normalised`);
  }

  // The mandate must name where it came from.
  if (!d.mandate || !Array.isArray(d.mandate.steps) || !d.mandate.steps.length) errors.push('uvg: the mandate prescribes nothing');
  if (d.mandate && !d.mandate.from) errors.push('uvg: the mandate does not say which layer prescribed it');

  // The cascade must have run in the declared order and stopped where it said.
  if (!Array.isArray(d.cascade) || !d.cascade.length) errors.push('uvg: no cascade trace');
  else {
    const steps = d.cascade.map((c) => c.step);
    if (steps.join(',') !== steps.slice().sort((a, b) => a - b).join(',')) errors.push('uvg: the cascade ran out of order');
    if (steps[0] !== 1) errors.push('uvg: the cascade did not begin with the contract');
  }

  // The fallback, when present, must be a safe failure and not a permission.
  if (d.verdict && d.verdict.id === 'COVERED_UNKNOWN' && !d.fallback) errors.push('uvg: an unanswerable verdict with no fallback — that is a shrug with a schema');
  if (d.fallback) {
    if (!d.fallback.mayNotProceedSilently) errors.push('uvg: the fallback does not refuse to proceed silently');
    if (!d.fallback.humanIntervention || !d.fallback.humanIntervention.toAct) errors.push('uvg: the fallback does not say what still needs a person');
    if (!Array.isArray(d.fallback.guarantees) || d.fallback.guarantees.length < 3) errors.push('uvg: the fallback guarantees too little to be a safe failure state');
  }

  // The contractual commitment outranks the signal.
  if (d.contract && d.contract.live === true && d.verdict && d.verdict.id !== 'COVERED_BREACH') {
    errors.push('uvg: a live breach did not terminate the cascade — the signal was allowed to outrank the contract');
  }
  if (d.verdict && d.verdict.id === 'COVERED_BREACH' && !(d.contract && d.contract.live)) {
    errors.push('uvg: a breach verdict with no live breach');
  }
  if (d.mandate && d.mandate.from === 'TCA' && d.verdict && d.verdict.id !== 'COVERED_BREACH') {
    errors.push('uvg: a TCA mandate on a verdict without a breach');
  }

  if (!d.bound) errors.push('uvg: no bound');
  return errors;
}

/** Everything, assembled, for the CLI. */
export function buildUVG({ facts = null, stl = null, l5 = null, dam = null, tca = null, corpus = null } = {}) {
  return {
    ...generateVerdict({ facts, stl, l5, dam, tca, corpus }),
    ladder: VERDICTS,
    cascadeDefinition: CASCADE,
    questionBank: QUESTION,
  };
}

/** A text rendering — the destination, then the reasoning behind it. */
export function uvgBrief(d) {
  const L = [];
  L.push(`UVG ${UVG_SCHEMA_ID}`);
  L.push('');
  L.push(`  ASKED     « ${QUESTION.asked} »  — REFUSED`);
  for (const r of QUESTION.refusedBecause) L.push(`            ${r.id}: ${r.why.slice(0, 96)}${r.why.length > 96 ? '…' : ''}`);
  L.push(`  ANSWERED  « ${QUESTION.answered} »`);
  L.push('');
  L.push(`  ┌─ ${d.verdict.id} (rung ${d.verdict.rank}/6, ${d.verdict.commitment})`);
  L.push(`  │  ${d.verdict.statement}`);
  L.push(`  │  ${d.verdict.means}`);
  L.push('  │');
  L.push(`  ├─ RISK QUOTIENT ${d.riskQuotient.value} [${d.riskQuotient.band}]`);
  L.push(`  │  ${d.riskQuotient.arithmetic}`);
  L.push(`  │  static ${d.riskQuotient.terms.static.value} (${d.riskQuotient.terms.static.dominant || '—'} · ${d.riskQuotient.terms.static.domain || '—'})`);
  L.push(`  │  dynamic ${d.riskQuotient.terms.dynamic.value} (momentum ${d.riskQuotient.terms.dynamic.momentum}, turbulence ${d.riskQuotient.terms.dynamic.turbulence})`);
  L.push(`  │  novelty ${d.riskQuotient.terms.novelty.value} (${d.riskQuotient.terms.novelty.state})`);
  L.push('  │');
  L.push(`  └─ MANDATE from ${d.mandate.from}`);
  for (const s of d.mandate.steps) L.push(`     · ${s}`);
  L.push(`     ${d.mandate.why}`);
  if (d.fallback) {
    L.push('');
    L.push('  FALLBACK — ' + FM_SCHEMA_ID);
    L.push(`     ${d.fallback.coverage.tier ? `${d.fallback.coverage.who} owes an answer inside ${d.fallback.coverage.windowHours}h` : 'no tier covers this delivery'}`);
    L.push(`     ${d.fallback.coverage.entitlement}`);
    for (const g of d.fallback.guarantees) L.push(`     ✓ ${g}`);
    L.push(`     ${d.fallback.mayNotProceedSilently}`);
  }
  L.push('');
  L.push('  cascade');
  for (const c of d.cascade) {
    L.push(`     ${c.step}. ${String(c.id).padEnd(4)} ${JSON.stringify(Object.fromEntries(Object.entries(c).filter(([k]) => !['step', 'id'].includes(k))))}`);
  }
  L.push('');
  L.push(`  bound: ${d.bound}`);
  return L.join('\n');
}

/** The negative space, cited rather than restated. */
export { NEGATIVE_SPACE, TCA_STRUCTURAL_RULE, BREACH_KINDS };
