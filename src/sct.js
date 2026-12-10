/**
 * Scalarverse — Synthesis of the Core Thesis (SCT), Negative Space (NS), and
 * Exit Condition (EC).
 *
 * Everything before this module is a mechanism: a graph, a taxonomy, a routing
 * table, a revision protocol, a contract. This module is the one sentence those
 * mechanisms exist to make true, the space where that sentence does not apply,
 * and the point at which building more of them stops paying.
 *
 * ── The three parts, and why they are one artefact ──────────────────────
 *
 *   SCT  what the system asserts, in one sentence an outsider can hold
 *   NS   what it cannot assert, stated causally, because that is where a
 *        measurement pretending to be a claim does its damage
 *   EC   when to stop, given that the foundation the sentence rests on cannot
 *        be improved without becoming a different sentence
 *
 * A thesis with no negative space is a slogan. A negative space with no exit
 * condition is an invitation to keep refining until the foundation moves, which
 * is the one change that silently rewrites what every past artefact meant.
 *
 * ── The constraint that makes the thesis executable ─────────────────────
 *
 * The sentence may not contain a single internal name. No KGS, no FTX, no
 * `scalarverse`. If the claim cannot be made without its architecture's
 * vocabulary, then it is not a claim about the world — it is a claim about the
 * architecture, and an outsider cannot check it. `verifyThesis()` enforces this,
 * which turns "self-contained" from an aspiration into a test.
 *
 * Schema: scalarverse.sct/1. Spec: docs/SCT.md.
 */
import { ERR_ENTRIES } from './err.js';
import { buildTaxonomy, verifyFTX } from './ftx.js';
import { MC_ARTICLES, MVN, FORBIDDEN_STEMS, FORBIDDEN_CLAIMS } from './mc.js';
import { minimalInstance, verifyKGS } from './kgs.js';
import { buildVSL, verifyVSL } from './vsl.js';
import { AUTHORITY_TIERS, TIER_BY_DEFICIT } from './dam.js';
import { PARAMETER_REGISTRY, NON_CALIBRABLE } from './flip.js';
import { DEFICIT_CLASSES } from './ftx.js';
import { buildExE, modifyContract, verifyExE, verifyModifiedContract } from './exe.js';

export const SCT_SCHEMA_ID = 'scalarverse.sct/1';

/* ────────────────────────────────────────────────────────────────────────
 * ACT I — the assertion
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The thesis. One sentence, and each clause is load-bearing:
 *
 *   "does not claim to know what is true"      the refusal, stated first
 *   "the structure that generated it"          provenance (KGS), in plain words
 *   "the limit of what it may mean"            the bound, in plain words
 *   "the name of who must answer for it"       conditionality (TCA), in plain words
 *   "a warranty with stated exclusions"        the offer, and its shape
 *   "never a promise without one"              warranty over guarantee
 */
export const CORE_THESIS = {
  schema: SCT_SCHEMA_ID,
  sentence:
    'This system does not claim to know what is true; it claims that every statement it produces arrives with the structure that generated it, the limit of what it may mean, and the name of who must answer for it — and on that basis it offers a warranty with stated exclusions, never a promise without one.',
  /** What each clause carries, and the words that carry it. Verified, not asserted. */
  carries: [
    { layer: 'KGS', role: 'structural provenance', phrase: 'the structure that generated it' },
    { layer: 'KGS', role: 'the bound', phrase: 'the limit of what it may mean' },
    { layer: 'TCA', role: 'conditional commitment', phrase: 'the name of who must answer for it' },
    { layer: 'TCA', role: 'the warranty shape', phrase: 'a warranty with stated exclusions' },
    { layer: 'VSL', role: 'warranty over guarantee', phrase: 'never a promise without one' },
    { layer: 'SCT', role: 'the refusal, stated first', phrase: 'does not claim to know what is true' },
  ],
  /** Everything a reader needs that is not in the sentence, in one place. */
  selfContainedMeans: 'An outsider can check this claim without learning our vocabulary: ask for the structure, ask for the limit, ask who answers. All three either arrive or the claim has failed in front of them.',
  /** The limit of the thesis itself. */
  doesNotClaim:
    'It does not claim the statement is true, or useful, or better than an alternative. It claims the statement is ARGUABLE — that a reader can locate its production and its bound and then disagree with it precisely.',
};

/** Names the thesis may not contain: an outsider cannot decode them. */
export const INTERNAL_NAMES = [
  'KGS', 'FTX', 'DAM', 'FLIP', 'VSL', 'TCA', 'SCT', 'NS', 'EC', 'DCL', 'MVN', 'ERR',
  'scalarverse', 'Tier 1', 'Tier 3', 'deficit class', 'boundedBy', 'jsonld',
];

/**
 * Verify the thesis.
 *
 * The checks are the whole argument for calling this a synthesis rather than a
 * summary: it is ONE sentence, it is SELF-CONTAINED, it CARRIES the three
 * mechanisms, and it REFUSES more than it asserts.
 */
export function verifyThesis(thesis = CORE_THESIS) {
  const errors = [];
  if (!thesis || typeof thesis !== 'object') return ['thesis: expected an object'];
  if (thesis.schema !== SCT_SCHEMA_ID) errors.push(`thesis: schema is ${thesis.schema}, expected ${SCT_SCHEMA_ID}`);
  const s = String(thesis.sentence || '');

  // 1. ONE sentence. Two sentences is a position paper.
  const terminators = (s.match(/[.?!](\s|$)/g) || []).length;
  if (terminators !== 1) errors.push(`thesis: ${terminators} sentence terminators — the foundational assertion is one sentence`);
  if (!/[.?!]$/.test(s.trim())) errors.push('thesis: does not end with a terminator');

  // 2. Brief. A thesis nobody can repeat is not a thesis.
  const w = s.trim().split(/\s+/).filter(Boolean).length;
  if (w < 35) errors.push(`thesis: ${w} words — too short to carry provenance, condition and warranty`);
  if (w > 70) errors.push(`thesis: ${w} words — too long to be repeated from memory by the person who has to defend it`);

  // 3. Self-contained: no internal name may appear.
  for (const name of INTERNAL_NAMES) {
    // word-boundary-ish match so "EC" does not fire inside "EXCEPTION"
    const re = new RegExp(`(^|[^A-Za-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z]|$)`, 'i');
    if (re.test(s)) errors.push(`thesis: contains the internal name "${name}" — an outsider cannot check a claim that needs our vocabulary`);
  }

  // 4. It CARRIES the three mechanisms, in the words it declares.
  if (!Array.isArray(thesis.carries) || thesis.carries.length < 5) errors.push('thesis: declares fewer than five carried elements');
  const layers = new Set();
  for (const c of thesis.carries || []) {
    layers.add(c.layer);
    if (!c.phrase || !s.includes(c.phrase)) {
      errors.push(`thesis: claims to carry ${c.role} (${c.layer}) via "${c.phrase}", which is not in the sentence`);
    }
  }
  for (const required of ['KGS', 'TCA', 'VSL']) {
    if (!layers.has(required)) errors.push(`thesis: carries nothing from ${required}`);
  }

  // 5. It REFUSES before it offers. The refusal is what makes the rest auditable.
  if (!/does not claim|cannot claim|refus/i.test(s)) errors.push('thesis: asserts without a refusal — the refusal is what makes the assertion checkable');

  // 6. It may not use a word the Covenant forbids.
  for (const bad of [...FORBIDDEN_STEMS, ...FORBIDDEN_CLAIMS]) {
    if (s.toLowerCase().includes(bad)) errors.push(`thesis: uses "${bad}", which this system cannot honour`);
  }

  // 7. It must state its own limit.
  if (!thesis.doesNotClaim || String(thesis.doesNotClaim).trim().split(/\s+/).length < 12) {
    errors.push('thesis: no stated limit on the thesis itself');
  }
  return errors;
}

/* ────────────────────────────────────────────────────────────────────────
 * ACT II — the negative space, stated causally
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * What the warranty does not cover.
 *
 * The brief asks for this "in terms of causality, not just data", and the
 * distinction is the load-bearing one. A data limitation says *we have not
 * measured X*. A causal limitation says *no measurement of the kind we perform
 * can identify X, because X is not a property of a single observed world*.
 *
 * So the space is ordered by the causal ladder, and each rung names the causal
 * QUANTITY it cannot identify — not the table it does not have.
 */
export const NEGATIVE_SPACE = [
  {
    id: 'N1',
    rung: 'counterfactual',
    causalQuantity: 'the effect of an action',
    cannot:
      'It cannot tell you what would have happened had you acted. It observes one world and reports how unusual that world is; a counterfactual requires a second world that was never observed.',
    whyStructural:
      'This is not a sample-size problem. No amount of additional data from the same world yields the world where you acted differently, so the deficit is in the logic of the inference, not in its coverage.',
    wouldRequire: 'An intervention: a randomised or otherwise identified assignment of the action, with a control arm observed under the same conditions.',
    warrantyCannotCover:
      'To warrant a counterfactual the warranty would have to promise a claim about an unobserved world. That promise is not hard to keep — it is unkeepable, because there is nothing to check it against.',
    language: ['would cause', 'will cause', 'the effect of', 'would have happened', 'if you act'],
  },
  {
    id: 'N2',
    rung: 'reflexivity',
    causalQuantity: 'the effect of the reading on the thing read',
    cannot:
      'It cannot separate the population it measured from the population that changed because the measurement was published. A reader who acts on the window alters the aggregate the next window is computed from.',
    whyStructural:
      'The system is inside the system it measures. An observing instrument that is also an input has no fixed point to report, and no re-run recovers it: the second run measures the first run\'s consequences.',
    wouldRequire: 'A design in which the report cannot reach the reported population — which is not a data problem but an institutional one, and outside the instrument.',
    warrantyCannotCover:
      'A warranty on a reflexive quantity would have to promise that the act of reading has no effect. That is a promise about the reader, not about the system, and no process can make it.',
    language: ['the market will', 'participants will react', 'once published', 'as readers act'],
  },
  {
    id: 'N3',
    rung: 'attribution',
    causalQuantity: 'which decision produced which outcome',
    cannot:
      'It cannot attribute an outcome to a decision. It produces a ranked order and a liability ledger; it does not assign treatments, and without assignment an outcome cannot be credited or blamed on a specific act.',
    whyStructural:
      'Attribution requires variation the system did not control and did not choose. Correlational rank and causal credit are different objects, and the first does not contain the second even in principle.',
    wouldRequire: 'Instrumented action: every decision logged with a counterfactual comparison group, which makes the client\'s operations the experiment.',
    warrantyCannotCover:
      'A warranty on attribution would have to promise that a result followed from our advice, and the system never observed the advice being taken — only the order it printed. That promise is unkeepable for a reason inside the claim, not merely hard to verify after the fact.',
    language: ['we caused', 'led to the', 'as a result of our', 'attributable to the window', 'our recommendation produced'],
  },
  {
    id: 'N4',
    rung: 'mechanism',
    causalQuantity: 'the mechanism behind the co-variation',
    cannot:
      'It cannot tell you the mechanism behind a deviation. The null it uses destroys location while preserving magnitude and shape, so it can say a deviation is not an artefact of geometry — and nothing about the process that produced it.',
    whyStructural:
      'A permutation null tests whether an arrangement is special, not what generates the arrangement. Every mechanism consistent with the same arrangement produces the same statistic.',
    wouldRequire: 'Competing mechanistic models with distinguishable predictions, and a design that separates them — not a better null.',
    warrantyCannotCover:
      'A warranty on mechanism would have to promise an explanation. Explanations are underdetermined by the statistic, so the promise would be true or false for reasons the system cannot see.',
    language: ['because of', 'driven by', 'the reason is', 'explained by', 'due to the'],
  },
  {
    id: 'N5',
    rung: 'individual',
    causalQuantity: 'what happens to any one holder',
    cannot:
      'It cannot say what happened, will happen, or should happen to any individual. The aggregate boundary is a design contract, not a coverage gap: the pipeline has never observed a balance and cannot be made to.',
    whyStructural:
      'Individual causation requires individual units. The system reads aggregate stream profiles; a per-holder causal claim is not a finer-grained version of what it does, it is a different instrument.',
    wouldRequire: 'Individual-level observation — which the system refuses on principle, and which a warranty could not make acceptable by being more precise about it.',
    warrantyCannotCover:
      'A warranty covering an individual-level claim would have to promise a finding about real funds. That is the one thing this system has refused since its first register entry, and a warranty is not a way around a refusal.',
    language: ['this wallet', 'that holder', 'their funds', 'you will find', 'the address'],
  },
];

/**
 * Causal verbs and markers. A client-facing statement containing one of these is
 * outside the warranty — not because the sentence is false, but because the
 * system cannot be the one that made it true.
 *
 * This is the operational form of the negative space: it can be run over a
 * document, which is what makes the boundary enforceable rather than announced.
 */
export const CAUSAL_MARKERS = NEGATIVE_SPACE.flatMap((n) => n.language);

/** The ladder as a fixed list, so a caller cannot shrink it by omission. */
export const CAUSAL_LADDER = ['counterfactual', 'reflexivity', 'attribution', 'mechanism', 'individual'];

/** Is a statement inside the warranty, or outside it? */
export function outsideWarranty(text) {
  const low = String(text || '').toLowerCase();
  const hits = CAUSAL_MARKERS.filter((m) => low.includes(m.toLowerCase()));
  return {
    outside: hits.length > 0,
    markers: hits,
    reading: hits.length
      ? `Outside the warranty: the statement is phrased causally (${hits.join(', ')}). The system's claims are statements of measurement; a causal claim is not a stronger version of one, it is a different kind of claim and needs evidence this instrument does not produce.`
      : 'Inside the warranty: the statement is phrased as a measurement or a bound, which is the only kind of claim this system produces.',
  };
}

/** Verify the negative space is complete, ordered, and does not drift into data. */
export function verifyNegativeSpace(ns = NEGATIVE_SPACE) {
  const errors = [];
  if (!Array.isArray(ns) || ns.length < 4) return ['ns: at least four rungs of the causal ladder are required'];
  // Missing rungs are found by comparing against the full ladder, not by
  // iterating over the caller's list — which could only ever confirm itself.
  for (const r of CAUSAL_LADDER) {
    if (!ns.some((n) => n.rung === r)) errors.push(`ns: the "${r}" rung is missing — the negative space is not the causal ladder if a rung is absent`);
  }
  for (const n of ns) {
    for (const f of ['cannot', 'whyStructural', 'wouldRequire', 'warrantyCannotCover']) {
      if (!n[f] || String(n[f]).trim().split(/\s+/).length < 8) errors.push(`${n.id}: missing or thin ${f}`);
    }
    // causalQuantity is a NOUN PHRASE ("the effect of an action"), not prose —
    // holding it to a word count would force it to stop being a label.
    if (!n.causalQuantity || !/^(the|which|what) /i.test(n.causalQuantity)) {
      errors.push(`${n.id}: causalQuantity must name a causal quantity as a phrase`);
    }
    // A data limitation dressed as a causal one is the failure this section exists
    // to prevent: it makes the boundary look temporary.
    if (/not enough data|more data|larger sample|insufficient sample|more observations/i.test(n.cannot || '')) {
      errors.push(`${n.id}: describes a data limitation, not a causal one — the boundary would look like a coverage gap`);
    }
    if (!Array.isArray(n.language) || !n.language.length) errors.push(`${n.id}: names no language that would breach it`);
    // The warranty phrase must be about unkeepability, not difficulty.
    if (!/unkeepable|cannot promise|not about the system|way around a refusal|nothing to check|promise about the reader|underdetermined|different instrument/i.test(n.warrantyCannotCover || '')) {
      errors.push(`${n.id}: does not say why the promise is unkeepable rather than merely hard`);
    }
  }
  return errors;
}

/* ────────────────────────────────────────────────────────────────────────
 * ACT III — the exit condition
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The axiomatic set: what the thesis rests on, and what may not be refined.
 *
 * Each of these is not a parameter but a premise. Changing one does not improve
 * the system; it produces a different system under the same name, and every
 * artefact issued before the change is retroactively re-interpreted under
 * premises it was not produced under.
 */
export const FOUNDATION = [
  {
    id: 'A1',
    axiom: 'The aggregate boundary (E08, src/edfp.js validateObservation)',
    whyUnbounded: 'It is the premise that makes an individual-level claim impossible. Relax it and every past artefact is retroactively re-interpreted as a statement about data the system said it never had.',
  },
  {
    id: 'A2',
    axiom: 'The audit is a conjunction (E02, src/cah.js audit minimum rule)',
    whyUnbounded: 'Every historical trust score was computed as a minimum. An average re-scores the entire archive upward, retroactively, without a single new measurement.',
  },
  {
    id: 'A3',
    axiom: 'The permutation null defines significance (E04, src/edfp.js permutation null)',
    whyUnbounded: 'Every published significance was earned against that null. Re-tuning it retroactively changes which past findings were findings, without a single new observation.',
  },
  {
    id: 'A4',
    axiom: 'The intent gate (src/tsw.js checkIntent)',
    whyUnbounded: 'Every refused framing was refused by it. Bypassing it retroactively makes the refusal record unfalsifiable: the archive would contain outputs the gate would have refused.',
  },
  {
    id: 'A5',
    axiom: 'A number without a bounding edge is not admissible (KGS)',
    whyUnbounded: 'The graph is what makes an artefact citable. Remove the rule and the archive is retroactively a set of numbers with no recoverable meaning.',
  },
  {
    /**
     * Added by the L5 layer (docs/ExE.md). A forecast is the first artefact the
     * system produces whose subject is not a record, and it is therefore the
     * first place a projection could be re-read as a promise. Anchoring the
     * refusal here means no later tier, parameter or contract can convert one
     * without re-interpreting every forecast already issued as something it
     * never claimed to be.
     */
    id: 'A6',
    axiom: 'A projection is never a promise (src/exe.js EXE_CONTRACT)',
    whyUnbounded: 'Every forecast already issued was phrased as a one-cycle reference-class projection with a stated band and a withdrawable envelope. Converting one into a commitment retroactively re-interprets the archive of past forecasts as promises nobody made, in the direction that only fails after the fact.',
  },
];

/**
 * The saturation criteria. Each is MEASURABLE against the live modules, which is
 * what separates an exit condition from a feeling.
 */
export const EC_CRITERIA = [
  {
    id: 'EC1',
    name: 'The register is fully classified',
    measures: 'every limitation has a class, and no class is empty',
    check: () => {
      const t = buildTaxonomy();
      return { met: t.coverage.complete && verifyFTX(t).length === 0, detail: `${t.coverage.classified}/${t.coverage.total} entries in ${t.classes.length} classes` };
    },
  },
  {
    id: 'EC2',
    name: 'Every output is bounded',
    measures: 'no output node can exist in a delivered graph without a bounding edge',
    check: () => {
      const g = minimalInstance();
      const outputs = g['@graph'].filter((n) => /^tsw:|^vpc:|^tsf:/.test(n.type));
      return { met: verifyKGS(g).length === 0 && outputs.every((n) => (n.boundedBy || []).length > 0), detail: `${outputs.length} output node(s), all bounded` };
    },
  },
  {
    id: 'EC3',
    name: 'Every claim is falsifiable',
    measures: 'each value claim names an assertion whose failure would break it',
    check: () => {
      const v = buildVSL();
      const errs = verifyVSL(v);
      return { met: errs.length === 0, detail: `${v.claims.length} claims, ${v.claims.filter((c) => c.falsifier).length} with falsifiers` };
    },
  },
  {
    id: 'EC4',
    name: 'Every calibratable parameter is bounded',
    measures: 'no threshold can be moved without a declared range and a stated cost',
    check: () => ({
      met: PARAMETER_REGISTRY.every((p) => p.range[0] < p.current && p.current < p.range[1] && p.atLowerBound && p.atUpperBound),
      detail: `${PARAMETER_REGISTRY.length} parameters, ${NON_CALIBRABLE.length} refused at every tier`,
    }),
  },
  {
    id: 'EC5',
    name: 'Every authority owes something back',
    measures: 'no tier may act without a recorded duty',
    check: () => ({
      met: AUTHORITY_TIERS.every((t) => t.owedBack && t.owedBack.kind && t.cannotDispatch),
      detail: AUTHORITY_TIERS.map((t) => t.id).join(', '),
    }),
  },
  {
    id: 'EC6',
    name: 'Every deficit has a home',
    measures: 'the taxonomy and the routing agree about the whole register',
    check: () => {
      // Every class has a tier, and every tier's classes are defined ones.
      const classesRouted = DEFICIT_CLASSES.every((c) => TIER_BY_DEFICIT[c.id]);
      const routesResolve = Object.keys(TIER_BY_DEFICIT).every((d) => DEFICIT_CLASSES.some((c) => c.id === d));
      const everyEntryHasAClass = ERR_ENTRIES.every((e) => DEFICIT_CLASSES.some((c) => buildTaxonomy().classes.find((x) => x.id === c.id).memberIds.includes(e.id)));
      return {
        met: classesRouted && routesResolve && everyEntryHasAClass,
        detail: `${DEFICIT_CLASSES.length} classes, ${Object.keys(TIER_BY_DEFICIT).length} routed, ${ERR_ENTRIES.length} entries placed`,
      };
    },
  },
  {
    id: 'EC7',
    name: 'The thesis is self-contained',
    measures: 'the foundational sentence survives an outsider reading it',
    check: () => ({
      met: verifyThesis().length === 0,
      detail: `${String(CORE_THESIS.sentence).split(/\s+/).length} words, no internal names`,
    }),
  },
  {
    id: 'EC8',
    name: 'The negative space is causally stated',
    measures: 'the boundary is a limit of inference, not of coverage',
    check: () => ({
      met: verifyNegativeSpace().length === 0,
      detail: `${NEGATIVE_SPACE.length} rungs of the causal ladder`,
    }),
  },
  {
    /**
     * L5's criterion. A forecasting layer is the one addition that could end the
     * exit condition: a system that predicts can always be refined toward
     * predicting more. This criterion says what would have to be true for the
     * layer to be finished — every projection withdrawable, every refusal
     * attached, and nothing the layer produces convertible into a promise.
     */
    id: 'EC9',
    name: 'Every projection is withdrawable and bounded',
    measures: 'the forecast layer cannot issue an unconditional claim',
    check: () => {
      const cycle = (mu) => ({ cycle: 'c', signal: { available: true, mu }, constraints: ['E08'] });
      const exe = buildExE([0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cycle(m)));
      const refused = buildExE([0.30, 0.30, 0.30, 0.60].map((m) => cycle(m)));
      const contract = modifyContract({ exe });
      const clean = verifyExE(exe).length === 0 && verifyExE(refused).length === 0 && verifyModifiedContract(contract).length === 0;
      const withdrawable = exe.defined === true && refused.defined === false && refused.slope.projected === null;
      return {
        met: clean && withdrawable,
        detail: `envelope withdraws on a level shift; ${contract.obligations.length} contract obligation(s), none of them a promise`,
      };
    },
  },
];

/**
 * Refinement thresholds.
 *
 * `gain` is the share of the remaining unmet criterion space a proposal would
 * address, in [0,1]. It is a judgement expressed as a number, not a measurement,
 * and it is labelled as one.
 */
export const EC_DEFAULTS = {
  /** Below this share of remaining space, a refinement is housekeeping. */
  refinementFloor: 0.02,
  /** A proposal touching the foundation is never justified by its own gain. */
  foundationDistanceFloor: 0,
};

/**
 * Decide whether a proposed refinement is worth making.
 *
 * Three verdicts, and the third is the point:
 *   TAMPERING  it touches the foundation; gain is irrelevant, because the change
 *              retroactively re-interprets every artefact already issued
 *   REFINE     measurable gain above the floor, and no axiom in reach
 *   SATURATED  gain below the floor; the criterion space is as covered as it pays
 *              to cover it
 */
export function assessRefinement({ id = '(unnamed)', gain = 0, foundationDistance = 1, touchesFoundation = false, description = '' } = {}) {
  const D = EC_DEFAULTS;
  const base = { schema: SCT_SCHEMA_ID, id, gain, foundationDistance, description };

  if (touchesFoundation || foundationDistance <= D.foundationDistanceFloor) {
    return {
      ...base,
      verdict: 'TAMPERING',
      refine: false,
      because: 'The proposal reaches an axiom. Its gain is not the relevant quantity: changing a premise re-interprets every artefact issued under it, so the cost is paid by the archive rather than by the change.',
      theCost: 'Retroactive re-interpretation of the existing record. A system that can rewrite what its past outputs meant is a system whose outputs never meant anything in particular.',
    };
  }
  if (gain < D.refinementFloor) {
    return {
      ...base,
      verdict: 'SATURATED',
      refine: false,
      because: `Gain ${gain} is below the refinement floor ${D.refinementFloor}: the remaining space is smaller than the risk of touching a working mechanism.`,
      theCost: 'The mechanism is exercised again for a change smaller than the noise in its own measurements.',
    };
  }
  return {
    ...base,
    verdict: 'REFINE',
    refine: true,
    because: `Gain ${gain} clears the floor and no axiom is in reach. This is what the exit condition permits: refinement at the edges, never at the foundation.`,
    theCost: 'A bounded change, replayed and ratified, with the range still closed.',
  };
}

/** Assess the whole system against the saturation criteria. */
export function assessSaturation({ criteria = EC_CRITERIA, proposals = [] } = {}) {
  const results = criteria.map((c) => {
    let r;
    try { r = c.check(); } catch (err) { r = { met: false, detail: 'check threw: ' + (err && err.message) }; }
    return { id: c.id, name: c.name, measures: c.measures, met: r.met === true, detail: r.detail };
  });
  const met = results.filter((r) => r.met).length;
  const verdicts = proposals.map(assessRefinement);
  const tampering = verdicts.filter((v) => v.verdict === 'TAMPERING');
  const refinable = verdicts.filter((v) => v.verdict === 'REFINE');

  return {
    schema: SCT_SCHEMA_ID,
    criteria: results,
    met,
    total: results.length,
    saturated: met === results.length,
    proposals: verdicts,
    tampering: tampering.length,
    refinable: refinable.length,
    standing: tampering.length
      ? `${tampering.length} proposal(s) reach an axiom. The exit condition is not satisfied by refusing them: it is satisfied by the system having nothing left at the foundation worth changing — and a proposal that would change it anyway is the one thing the criteria exist to stop.`
      : met === results.length
        ? 'Saturated: every criterion is met, and every remaining refinement is at the edges. Further work on the mechanism lowers the return below the risk of touching a working premise.'
        : `Not yet saturated: ${results.length - met} criterion(s) unmet (${results.filter((r) => !r.met).map((r) => r.id).join(', ')}). The exit condition is not a mood; it is this list going empty.`,
  };
}

/** Verify the exit condition itself is well formed. */
export function verifyEC({ criteria = EC_CRITERIA, foundation = FOUNDATION } = {}) {
  const errors = [];
  if (!Array.isArray(criteria) || criteria.length < 6) errors.push('ec: fewer than six measurable criteria — an exit condition you cannot check is a preference');
  for (const c of criteria) {
    if (!c.id || !c.name || !c.measures) errors.push(`${c.id || '?'}: incomplete criterion`);
    if (typeof c.check !== 'function') errors.push(`${c.id}: has no check — a criterion that cannot be evaluated is a slogan`);
    try {
      const r = c.check();
      if (typeof r.met !== 'boolean') errors.push(`${c.id}: check did not return a boolean`);
      if (!r.detail) errors.push(`${c.id}: check returned no detail, so a failure would be unarguable`);
    } catch (err) {
      errors.push(`${c.id}: check threw (${err && err.message})`);
    }
  }
  if (!Array.isArray(foundation) || foundation.length < 4) errors.push('ec: fewer than four axioms — the foundation is under-specified');
  for (const a of foundation) {
    if (!a.id || !a.axiom) errors.push('axiom: incomplete');
    if (!a.whyUnbounded || !/retroactive|re-interpret|never meant|no recoverable|entire archive|past findings/i.test(a.whyUnbounded)) {
      errors.push(`${a.id}: does not state why changing it is unbounded rather than merely costly`);
    }
  }
  // The projection refusal is part of the refusal surface too. A foundation that
  // protects the measurements and not the forecasts would let a later tier
  // convert a projection into a promise without touching an axiom.
  if (!foundation.some((a) => /never a promise|EXE_CONTRACT/.test(a.axiom || ''))) {
    errors.push('ec: the projection refusal is not represented in the foundation — the axiom set is smaller than the refusal surface');
  }
  // Every non-calibratable parameter must appear in the foundation, or the
  // foundation is smaller than the refusal surface it is supposed to protect.
  for (const n of NON_CALIBRABLE) {
    if (!foundation.some((a) => (a.axiom || '').includes(n.module))) {
      // not every refusal is an axiom; warn only when the refusal touches a measurement
      if (/aggregateOnly|checkIntent|permutationNull|conjunction/.test(n.id)) {
        errors.push(`ec: refusal ${n.id} is not represented in the foundation — the axiom set is smaller than the refusal surface`);
      }
    }
  }
  return errors;
}

/* ──────────────────────────────────────────────────────────────────────── */

/** The whole artefact, as one object. */
export function buildSCT() {
  const sat = assessSaturation();
  return {
    schema: SCT_SCHEMA_ID,
    thesis: CORE_THESIS,
    negativeSpace: NEGATIVE_SPACE,
    exit: {
      criteria: EC_CRITERIA.map(({ id, name, measures }) => ({ id, name, measures })),
      foundation: FOUNDATION,
      defaults: EC_DEFAULTS,
      saturation: sat,
    },
    counts: {
      thesisWords: String(CORE_THESIS.sentence).split(/\s+/).length,
      negativeSpaceRungs: NEGATIVE_SPACE.length,
      axioms: FOUNDATION.length,
      criteria: EC_CRITERIA.length,
    },
    standing: 'A thesis with no negative space is a slogan; a negative space with no exit condition is an invitation to refine until the foundation moves. Neither is offered here.',
  };
}

/** A briefing a reader can hold. */
export function sctBrief(sct = buildSCT()) {
  const lines = [];
  lines.push(`SCT ${SCT_SCHEMA_ID}`);
  lines.push('');
  lines.push('  THE ASSERTION');
  lines.push('    ' + sct.thesis.sentence);
  lines.push('');
  lines.push('      carries: ' + sct.thesis.carries.map((c) => `${c.layer}:${c.role}`).join(' · '));
  lines.push('      limit:   ' + sct.thesis.doesNotClaim);
  lines.push('');
  lines.push('  THE NEGATIVE SPACE — the un-warrantyable, by causal rung');
  for (const n of sct.negativeSpace) {
    lines.push('');
    lines.push(`    ${n.id}  ${n.rung}  — cannot identify: ${n.causalQuantity}`);
    lines.push(`        ${n.cannot}`);
    lines.push(`        why structural: ${n.whyStructural}`);
    lines.push(`        un-warrantyable because: ${n.warrantyCannotCover}`);
  }
  lines.push('');
  lines.push('  THE EXIT CONDITION');
  lines.push('    axioms (not refinable): ' + sct.exit.foundation.map((a) => a.id + ' ' + a.axiom).join(' · '));
  for (const c of sct.exit.saturation.criteria) {
    lines.push(`    ${c.met ? '✓' : '✗'} ${c.id}  ${c.name.padEnd(34)} ${c.detail}`);
  }
  lines.push('');
  lines.push('    ' + sct.exit.saturation.standing);
  return lines.join('\n');
}
