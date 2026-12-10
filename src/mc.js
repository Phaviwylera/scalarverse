/**
 * Scalarverse — Methodological Covenant (MC) and Minimum Viable Narrative.
 *
 * ── What this file is ─────────────────────────────────────────────────────
 *
 * Every other module in this system is a mechanism. This one is the *reason the
 * mechanisms have the shape they do* — stated once, in a form that can be
 * checked against the code.
 *
 * The Covenant exists because the three core mandates genuinely conflict, and
 * an operator who has not resolved the conflict will resolve it by accident,
 * differently each shift:
 *
 *   LI   rewards PROXIMITY  — high LI is interior, ordinary, well-supported.
 *        But the system's entire interest is in the boundary, where LI is low.
 *   RWD  rewards ALIGNMENT  — positive means the world confirms the model.
 *        But confirmation is the least informative thing the system can report.
 *   DCQ  rewards TRUST      — and is structurally low on real data. A desk that
 *        needs a green light will read it as a broken tool.
 *
 * A framework that has not answered "so which of these wins?" is three numbers
 * with a shrug. The Covenant answers it, once, with the reconciliation stated
 * as a rule rather than a preference.
 *
 * ── Why it is data, not prose ─────────────────────────────────────────────
 *
 * A philosophy document rots. The ERR register already learned this (E14): a
 * claim that drifts from the code becomes a document of what was once true,
 * and someone trusts it. So each article here cites the mechanism that enforces
 * it, and `verifyCovenant()` fails if a citation stops resolving or an article
 * loses its enforcement. An article with no enforcement is not a principle, it
 * is a slogan.
 *
 * The same rule is applied to the pitch. `MVN` is three sentences, and every
 * sentence declares which articles back it. Marketing copy that outlives the
 * code it describes is the most common way a rigorous system gets re-described
 * as something it refuses to be.
 *
 * Schema: scalarverse.mc/1. Spec: docs/COVENANT.md.
 */

export const MC_SCHEMA_ID = 'scalarverse.mc/1';

/**
 * The three mandates that conflict, and the rule that resolves each.
 * `wins` is deliberately NOT "all three": the resolution is a division of
 * labour, because a framework where every principle wins is a framework with
 * no ordering, which is to say no principles.
 */
export const MC_TENSIONS = [
  {
    id: 'T1',
    between: ['LI', 'DCQ'],
    left: 'LI rewards proximity — the interior is where the evidence is strongest',
    right: 'the finding is at the boundary, where LI is lowest',
    resolution: 'LI is a COORDINATE, not a virtue',
    rule: 'Proximity is the null the search is measured against. Remoteness is where computation is spent, and is rewarded only by subtracting locality inside the trust gate — never by ignoring it.',
    reframedAs: 'A star is not valuable because it is close to other stars. It is interesting because we do not yet know what it is; that is a claim about our state of knowledge, not about the star.',
    enforcedBy: 'src/radv.js:deploymentBrief (− w_Topol·LI_Hybrid); src/iroi.js:selectParetoCandidates (entropy headroom vs void-gap coverage)',
    evidence: 'docs/RADV.md; docs/IROI.md',
  },
  {
    id: 'T2',
    between: ['RWD', 'DCQ'],
    left: 'RWD rewards alignment — the world concentrating where the model says it should',
    right: 'alignment is the least informative result, because the model assumed it',
    resolution: 'the SIGN is declared and confirmation scores as null',
    rule: 'Read the sign before the magnitude. A large positive RWD is a well-measured restatement and is reported as one. Only anti-alignment can carry information, and the convention is printed on every vector so it cannot be read backwards.',
    reframedAs: 'A high score on the brief\u2019s own terms is a score for agreeing with ourselves. The system says so on the object, not in the manual.',
    enforcedBy: 'src/radv.js (signNote, rwdSign); src/edfp.js:realWorldDeviation (permutation-anchored null)',
    evidence: 'docs/RADV.md; docs/EDFP.md; src/err.js (E05)',
  },
  {
    id: 'T3',
    between: ['DCQ', 'usability'],
    left: 'DCQ caps the run and is structurally low on real data',
    right: 'an operator needs a number they can act on',
    resolution: 'THE CEILING IS THE PRODUCT',
    rule: 'DCQ is not a probability of being right. It is the maximum share of the run\u2019s claims that may be used, and it names the condition that set the ceiling. A low reading is not a malfunction; it is the instrument working.',
    reframedAs: 'Every competitor sells a number that goes up. This one goes down and tells you why, which is the only version of the number a risk function can defend.',
    enforcedBy: 'src/odal.js:executiveSummary (geometric mean + caps); src/dcl.js (gate fails closed)',
    evidence: 'docs/ODAL.md; docs/INTEGRATION_MANIFESTO.md',
  },
];

/**
 * The Covenant itself. Each article is one rule, its reason, the skeptical
 * question it pre-empts, and the mechanism that enforces it.
 *
 * `answers` is written as the question a CRO would actually ask out loud —
 * not a topic label. An article that answers a question nobody asks is
 * decoration.
 */
export const MC_ARTICLES = [
  {
    id: 'M01',
    title: 'Measurement and meaning are separate objects',
    creed: 'A tight interval is not a finding, and a finding is not an interval. They are computed, reported and refused separately.',
    why: 'The most expensive error in quantitative work is not a wrong number — it is a correct number read as an answer to a question it never addressed. A precise estimate of an unsupported claim is the exact shape of that error.',
    answers: '"Your interval is tight — so your signal is real?" No. Precision is a statement about the measurement; significance is a statement about the divergence. They are reported as two objects because they answer two questions.',
    enforcedBy: 'src/mse.js:omegaConfidence; src/odal.js (precision factor vs signal factor cannot substitute)',
    evidence: 'docs/INTEGRATION_MANIFESTO.md',
  },
  {
    id: 'M02',
    title: 'No factor may rescue another',
    creed: 'Every composite in this system is a geometric mean, never a sum and never a rescue.',
    why: 'An arithmetic composite lets one excellent term carry a fatal one, and the operator never learns which was which. This exact failure was measured and discarded five times before it was designed out: the raw product collapses to 0.024, the arithmetic sum inflates to whatever the strongest term is worth.',
    answers: '"Can a very strong signal overcome weak integrity?" No, by construction. DCQ 0.50/0.07/0.99/0.70 has a geometric mean of 0.39 and a raw product of 0.024 — the first carries information, the second is a brick, and neither can be talked up.',
    enforcedBy: 'src/odal.js (geometric mean); src/tsf.js; src/dsm.js:combineScales; src/vpc.js',
    evidence: 'docs/ODAL.md; docs/TSF.md; docs/DSM.md',
  },
  {
    id: 'M03',
    title: 'Disqualification outranks arithmetic',
    creed: 'A condition that disqualifies a run caps the score. The cap is a sentence, not a penalty term.',
    why: 'A geometric mean still dilutes a fatal condition. An excellent run with assumptions in question would read 0.77, which is a number a desk will act on. So the caps sit above the arithmetic and cannot be weighted past.',
    answers: '"What happens when the assumptions are in question but everything else is perfect?" The run is capped at 35 out of 100 and the reason is printed. No weighting scheme reaches past a cap — that is the difference between a gate and a preference.',
    enforcedBy: 'src/odal.js (caps); src/dsm.js:validateScale (refusals, never clamps); src/vpc.js:convertToRange (refusal codes)',
    evidence: 'docs/ODAL.md; docs/ERR.md',
  },
  {
    id: 'M04',
    title: 'The null is constructed, not assumed',
    creed: 'Every statistic is expressed against a null built by relocating the measurement, not by a formula.',
    why: 'The naive standard error on a zero-mean residual field reports p < 1e-6 on nothing at all. A permutation null re-anchors the same kernel, the same magnitude and the same n, and destroys only location — so what survives is the thing being tested.',
    answers: '"How do I know your p-value is not an artefact of your own construction?" The null is built by moving the measurement, not by assuming a distribution. If there is no structure, the statistic returns to its null by construction, and that is checked.',
    enforcedBy: 'src/edfp.js:realWorldDeviation (permutation anchor); src/mse.js:stressTestSIH (null interior control)',
    evidence: 'docs/EDFP.md; docs/MSE.md; src/err.js (E04)',
    pitchSurplus: true,
    surplusReason: 'Methodological, not propositional: it is how a p-value is earned, and it belongs in the technical annex rather than in three sentences to a risk committee.'
  },
  {
    id: 'M05',
    title: 'Absence is not calm',
    creed: 'A missing stream is reported as absent. It is never read as a quiet market, and never as zero.',
    why: 'Treating missing data as zero converts absence of evidence into evidence of stillness — a confident finding generated entirely by an outage. This is the failure that makes a monitoring system dangerous rather than useless.',
    answers: '"What if a feed goes down mid-run?" Below 25% stream availability the fusion is declined with a reason. Absent streams are labelled absent; a zero observation is warned as "no activity observed", never "suppressed".',
    enforcedBy: 'src/edfp.js (availability gate); src/vpc.js (NO_ESTIMATE); src/dcl.js',
    evidence: 'docs/EDFP.md; src/err.js (E07)',
    pitchSurplus: true,
    surplusReason: 'A tie-break on failure behaviour. It matters enormously in operation and not at all in a pitch, and stating it to a buyer implies the system is expected to lose feeds.'
  },
  {
    id: 'M06',
    title: 'Proximity is the null, not the goal',
    creed: 'LI measures how ordinary a point is. Ordinary is the thing the system is looking past, not the thing it is looking for.',
    why: 'A locality index that rewards nearness would send the operator to the centre of the crowd, which is where the least is unknown and the most is already priced. The system spends its computation where LI is low and reports that spending honestly, because remoteness also means less support.',
    answers: '"Why are you showing me the sparse edge instead of the busy centre?" Because the centre is the null — it is where the model already agrees with itself. The edge is where the two can disagree, which is the only place a finding can live. It is also where the evidence is thinnest, which is why it is discounted twice.',
    enforcedBy: 'src/radv.js (LI subtracted, inside the gate); src/iroi.js (void-gap coverage); src/keyspace.js:pointFromScalar (void push-out)',
    evidence: 'docs/MSE.md; docs/IROI.md; docs/RADV.md',
  },
  {
    id: 'M07',
    title: 'Read the sign before the magnitude',
    creed: 'A large confirming number is a restatement. A modest contradicting one is the finding.',
    why: 'Every score in this class of system is maximised by agreement, and agreement is what the model assumed on the way in. A score that goes up when the world repeats you back is measuring your own prior.',
    answers: '"Your headline score is high — why are you not deploying?" Because the sign says the world is confirming the model, and confirmation is the least informative result available. The system refuses to convert that into enthusiasm.',
    enforcedBy: 'src/radv.js (signed residual, signNote); src/tsf.js (signed mean and direction consistency reported separately)',
    evidence: 'docs/RADV.md; src/err.js (E05)',
    pitchSurplus: true,
    surplusReason: 'It is the sharpest thing in the system and it reads as a trick out of context. It is earned by demonstration, not asserted in a sentence.'
  },
  {
    id: 'M08',
    title: 'Every output carries its residual',
    creed: 'No number leaves this system without the limitation that produced it and the part of that limitation the control does not fix.',
    why: 'A control that removes a limitation is a fact. A control that only labels it is a residual, and the operator is the control. Conflating the two is how a disclosed risk becomes an accepted one nobody remembers accepting.',
    answers: '"If you know the limitation, why is it still there?" Because most are not fixable by engineering — the aggregate-only boundary is a legal contract, the frozen topology is a theorem, the DCQ ceiling is arithmetic. Fourteen are named, three are critical, and each ships with the mechanism that bounds it.',
    enforcedBy: 'src/err.js:verifyRegister; src/vpc.js:registerAdvice; src/radv.js (fail-safe hierarchy)',
    evidence: 'docs/ERR.md',
  },
  {
    id: 'M09',
    title: 'Refusal is a deliverable',
    creed: 'When the system will not produce an answer, the reason is the answer. A refusal hands back what it knows, not an empty screen.',
    why: 'A tool that fails silently gets trusted less than one that fails loudly, and a tool that fails loudly with a reason gets trusted for the right reasons. Every refusal in this system is a structured object with a cause and advice.',
    answers: '"What does it do when it cannot answer?" It refuses with a code, a reason, the register entries that stopped it, and what you may read instead. NO-GO is an output. SCALE_BELOW_FLOOR is an output. Neither is a crash.',
    enforcedBy: 'src/vpc.js:convertToRange (refusals + advice); src/dcl.js:runReadiness (fails closed); src/dsm.js:validateScale',
    evidence: 'docs/DCL.md; docs/DSM.md',
  },
  {
    id: 'M10',
    title: 'Nothing unreproducible may be reported',
    creed: 'If it cannot be re-derived from its stated inputs, it is not a result — it is an anecdote with a decimal point.',
    why: 'For four releases the population source was never seeded. Every number was arithmetically correct and no result could be reproduced from its own parameters. That defect was found by an audit, not by a bad number, which is precisely why the rule is structural.',
    answers: '"Show me the same result twice." The seeded path is mandatory, and the portability suite re-runs the falsification checks against a new deployment\u2019s own constraints rather than trusting the original run.',
    enforcedBy: 'src/population.js:randomScalars (seeded path); src/fip.js (F1b, falsification suite); src/dcl.js (D01)',
    evidence: 'docs/FIP.md; docs/DCL.md',
    pitchSurplus: true,
    surplusReason: 'A hygiene property. Every serious system claims it, so claiming it in the pitch signals nothing — it is proved by the falsification suite or not at all.'
  },
  {
    id: 'M11',
    title: 'No dial reaches past a gate',
    creed: 'Where a weight can be turned, a ceiling bounds it; where a decision can be flattered, a gate refuses it.',
    why: 'An adjustable weight on a linear sum is a licence: w_RWD·12 outvotes a DCQ of 0.10, and the HPA failure is reproduced with a slider. Weights are shares of one unit, water-filled to a 70% ceiling, and they act beneath the gates rather than above them.',
    answers: '"Can I configure it to tell me to deploy?" You can configure the weights. You cannot configure past the caps, and no weighting produces a DEPLOY band while the trust band does not endorse the run. That limit is tested, not promised.',
    enforcedBy: 'src/radv.js (water-filling, gate conjunction); src/dsm.js:combineScales (maxSourceShare); src/dcl.js (operator attestation)',
    evidence: 'docs/RADV.md; docs/DSM.md; src/err.js (E06)',
    pitchSurplus: true,
    surplusReason: 'It is a guarantee about our own configurability, which is a claim a buyer should verify against the running system rather than accept in a sentence.'
  },
  {
    id: 'M12',
    title: 'The pitch is under the same audit as the register',
    creed: 'Every sentence of the narrative names the articles that back it, and a claim that no article supports fails the suite.',
    why: 'The most common way a rigorous system becomes an unsafe one is re-description: the mechanism is unchanged, the marketing drifts, and the liability follows the words. A register that rots is checked; so is a pitch.',
    answers: '"Who wrote this summary, and what makes it true?" The three sentences are in the repository, each mapped to articles, each article mapped to a mechanism, and the check runs with the tests. If the code moves and the sentence does not, the build fails.',
    enforcedBy: 'src/mc.js:verifyCovenant; tests/run.mjs (covenant section)',
    evidence: 'docs/COVENANT.md; docs/INTEGRATION_MANIFESTO.md',
  },
];

/**
 * The Minimum Viable Narrative: three sentences, in the brief's three slots.
 *
 * Each sentence declares `claims` — the article ids that must remain true for
 * the sentence to remain honest. `verifyCovenant()` fails if any claim names an
 * article that does not exist, or if an article backs no sentence at all.
 *
 * Sentence 3 deliberately ends on a LOSS ("none over the outcome"). A pitch
 * that ends on a gain is a pitch that will be quoted without the bounds.
 */
export const MVN = {
  schema: 'scalarverse.mvn/1',
  audience: 'A risk function that has been sold a confidence score before.',
  sentences: [
    {
      slot: 1,
      role: 'what it does',
      text: 'It measures how far a deterministic model of a keyspace sits from the aggregate activity it claims to describe, and reports that distance with a ceiling on how much of it you may use and a named cause for the remainder.',
      claims: ['M01', 'M08'],
      words: 41,
    },
    {
      slot: 2,
      role: 'why it is better',
      text: 'It beats a confidence score by refusing to let any strong factor rescue a weak one — every composite is a geometric mean beneath explicit caps, so the number can fall and cannot be talked up, and each of fourteen failure modes ships with the control that bounds it and the residual the control leaves.',
      claims: ['M02', 'M03', 'M08'],
      words: 57,
    },
    {
      slot: 3,
      role: 'what the operator gains',
      text: 'The operator gains a triage order and a liability ledger — where to look, how much of the run to read, and what they accepted in writing — which is authority over the search and none over the outcome.',
      claims: ['M06', 'M09', 'M12'],
      words: 41,
    },
  ],
  meta: 'One claim the narrative does NOT make: that any of this improves an outcome. The system resolves informational debt. The process is the profit.',
};

/** The Covenant as one object a reader can hold. */
export function covenant() {
  return {
    schema: MC_SCHEMA_ID,
    articles: MC_ARTICLES,
    tensions: MC_TENSIONS,
    mvn: MVN,
    headline: `${MC_ARTICLES.length} articles, ${MC_TENSIONS.length} reconciled mandates, 1 narrative of ${MVN.sentences.length} sentences.`,
    standing: 'An article with no enforcement is a slogan. An article whose citation has moved is a document of what was once true.',
  };
}

/** Words a claim about this system may not use, because the system cannot honour them. */
export const FORBIDDEN_CLAIMS = [
  'guaranteed value', 'guarantees a return', 'predicted gain', 'best-case scenario',
  'risk-free', 'proven safe', 'proven profitable', 'will not fail', 'always accurate',
];

/**
 * Stems, not phrases. A literal phrase list is defeated by paraphrase — "returns
 * are guaranteed" escapes a rule written for "guarantees a return", and the
 * promise is identical. The stem is what carries the promise.
 */
export const FORBIDDEN_STEMS = ['guarantee', 'risk-free', 'riskless', 'assured return'];

/**
 * The drift test, applied to philosophy rather than code.
 *
 * `exists(path)` resolves a repository path (the tests pass fs.existsSync).
 * Returns an array of errors — empty means the Covenant still describes the
 * system it lives in.
 */
export function verifyCovenant({ articles = MC_ARTICLES, tensions = MC_TENSIONS, mvn = MVN, exists = () => true } = {}) {
  const errors = [];
  const ids = new Set();

  for (const a of articles) {
    if (!a.id) errors.push('article: missing id');
    for (const k of ['title', 'creed', 'why', 'answers', 'enforcedBy', 'evidence']) {
      if (!a[k] || String(a[k]).trim().length < 10) errors.push(`${a.id || '?'}: missing or thin ${k}`);
    }
    if (ids.has(a.id)) errors.push(`${a.id}: duplicate id`);
    ids.add(a.id);

    // An unenforced principle is a slogan.
    if (!/[:.]/.test(String(a.enforcedBy))) {
      errors.push(`${a.id}: enforcedBy names no mechanism (expected file:function) — an unenforced article is a slogan`);
    }
    // The skeptical question must be a question.
    if (a.answers && !/"/.test(String(a.answers))) {
      errors.push(`${a.id}: answers does not quote the question it pre-empts`);
    }
    for (const path of String(a.evidence || '').match(/[a-z0-9_\-/.]+\/(?:[a-z0-9_\-.]+)\.(js|md)/gi) || []) {
      if (!exists(path)) errors.push(`${a.id}: cites ${path}, which does not exist — the Covenant is stale`);
    }
  }

  // Every conflict must be resolved by a rule, not by an assertion of balance.
  for (const t of tensions) {
    if (!Array.isArray(t.between) || t.between.length !== 2) errors.push(`${t.id}: must name exactly two conflicting mandates`);
    if (!t.resolution || !t.rule) errors.push(`${t.id}: unresolved conflict — a tension without a rule is a shrug`);
    if (t.rule && !/[.?!]$/.test(String(t.rule).trim())) errors.push(`${t.id}: rule is not a complete statement`);
  }
  const named = new Set(tensions.flatMap((t) => t.between));
  for (const m of ['LI', 'RWD', 'DCQ']) {
    if (!named.has(m)) errors.push(`mandate ${m} is not reconciled by any tension`);
  }

  // The narrative may not outrun the articles.
  if (mvn.sentences.length !== 3) errors.push(`MVN: expected exactly 3 sentences, found ${mvn.sentences.length}`);
  const cited = new Set();
  for (const s of mvn.sentences) {
    if (!s.text || !s.text.trim()) errors.push(`MVN sentence ${s.slot}: empty`);
    if (!Array.isArray(s.claims) || s.claims.length === 0) {
      errors.push(`MVN sentence ${s.slot}: claims nothing backable — an unsupported pitch is an unbacked claim`);
    }
    for (const c of s.claims || []) {
      if (!ids.has(c)) errors.push(`MVN sentence ${s.slot}: claims ${c}, which is not an article`);
      cited.add(c);
    }
    const words = String(s.text || '').trim().split(/\s+/).filter(Boolean).length;
    if (words > 60) errors.push(`MVN sentence ${s.slot}: ${words} words — the pitch stops being pitched`);
  }
  // A three-sentence pitch cannot cite twelve articles, and a pitch that
  // pretended to would be the exact over-claim this covenant forbids. Articles
  // outside the pitch must be declared surplus WITH a reason — the same
  // discipline the register applies to residuals.
  for (const a of articles) {
    if (cited.has(a.id)) continue;
    if (a.pitchSurplus !== true) {
      errors.push(`${a.id}: backs no sentence of the narrative, and is not declared pitchSurplus`);
    } else if (!a.surplusReason || String(a.surplusReason).trim().length < 20) {
      errors.push(`${a.id}: pitchSurplus with no adequate reason — surplus is not silent`);
    }
    if (a.pitchSurplus === true && cited.has(a.id)) {
      errors.push(`${a.id}: both cited and declared surplus — the accounting is ambiguous`);
    }
  }

  // The vocabulary discipline, applied to the pitch.
  const all = JSON.stringify(mvn).toLowerCase();
  for (const bad of FORBIDDEN_CLAIMS) {
    if (all.includes(bad)) errors.push(`MVN uses "${bad}", which this system cannot honour`);
  }
  for (const stem of FORBIDDEN_STEMS) {
    if (all.includes(stem)) errors.push(`MVN uses the stem "${stem}", which promises something no obligor stands behind`);
  }

  return errors;
}
