/**
 * Scalarverse — Human Interface Specification (HIS).
 *
 * ── What this is ──────────────────────────────────────────────────────────
 *
 * A mandatory lexicon. Operational personnel use these four terms, in this
 * order of importance, and may not redefine them. The reason is not tidiness:
 *
 *   A system that reports "confidence 0.62" has told a non-expert nothing,
 *   and the non-expert will resolve the ambiguity with their own intuition —
 *   which is exactly the faculty the system was built to stop relying on.
 *
 * Each term names a PHENOMENON that the numbers already measure, in words that
 * survive being repeated by someone who has not read the specification. Each is
 * bound to the mechanism that produces it, so the glossary cannot drift from
 * the code (the same discipline as the register's E14 and the Covenant's M12).
 *
 * ── Why these four and not a dozen ────────────────────────────────────────
 *
 * Each term answers a question an operator asks out loud during a shift, and
 * each is a place where a naive reading produces a WRONG action:
 *
 *   Triage Speed      "how fast can it point me somewhere useful?"  → and why
 *                        speed is bounded by something other than compute
 *   Authority Gap     "how much of this may I actually use?"        → the
 *                        distance between what was measured and what is decided
 *   Capped Virtue     "why is my best number not the headline?"     → the
 *                        deliberate structure that discards its own outliers
 *   Zero-Sum Signal   "if I find something, does someone lose?"     → whether
 *                        the finding was ever about value at all
 *
 * A lexicon that defined twelve terms would be a glossary. Four that change
 * what an operator does are a language.
 *
 * Schema: scalarverse.his/1. Spec: docs/HIS.md.
 */
import { MC_ARTICLES } from './mc.js';

export const HIS_SCHEMA_ID = 'scalarverse.his/1';

export const HIS_TERMS = [
  {
    id: 'H01',
    term: 'Triage Speed',
    pronunciation: 'TREE-ahzh speed',
    oneLine: 'How quickly the system can point you at a place worth looking, and how far short of "found" that falls.',
    definition:
      'The rate at which the system converts a ranked keyspace into a short list of points worth a human look. It is a property of the ORDERING, not of the search: the interior can be ranked in milliseconds because the model already describes it.',
    whyItMatters:
      'Fast triage is not fast discovery. The ordering is quick exactly where the model is already confident, and it cannot be trusted to have found anything new outside that region.',
    naiveReading: 'Reading Triage Speed as search coverage — believing a fast ranking means the space was explored.',
    correctReading: 'A fast ranking is a fast RESTATEMENT of what the model already believes. Its speed is a function of how little it is claiming.',
    bounds: 'Bounded by the frozen-topology constraint (ERR E01): external data re-weights a fixed family of shapes and cannot create new structure.',
    use: 'Use it to decide how to spend the next hour of analyst attention. Never to decide that a search is complete.',
    mechanism: 'src/iroi.js:selectParetoCandidates (entropy headroom vs void-gap coverage), src/atf.js (state machine ordering)',
    err: ['E01', 'E02'],
    covenant: ['M06'],
  },
  {
    id: 'H02',
    term: 'Authority Gap',
    pronunciation: 'aw-THOR-ih-tee gap',
    oneLine: 'The distance between what the system measured and what you are permitted to do about it.',
    definition:
      'The difference between the confidence in an ESTIMATE and the support for the FINDING behind it. It is reported as a number on every executive view, and it is the single most misread quantity in the system.',
    whyItMatters:
      'A tight interval feels like permission. The gap is what remains of that feeling once the finding has been audited — precision is a statement about the measurement, significance is a statement about the divergence, and only the second one authorises anything.',
    naiveReading: 'Treating a small gap as clearance, and a large gap as an anomaly to be explained away.',
    correctReading: 'A LARGE gap is the normal, healthy state on real data. It means the instrument is separating two things that most tools merge. A gap near zero is the suspicious case: it suggests both readings came from the same construction.',
    bounds: 'Measured as the difference between the optimistic proxy score and the rigorous DCQ; the optimistic score is computed but may never set the headline (ERR E03).',
    use: 'Quote the gap, not the headline. When asked "how confident are you", the answer is the gap and the cap that produced it.',
    mechanism: 'src/odal.js:runHPA (gap), src/odal.js:executiveSummary (caps)',
    err: ['E03', 'E12'],
    covenant: ['M01', 'M03'],
  },
  {
    id: 'H03',
    term: 'Capped Virtue',
    pronunciation: 'kapt VUR-choo',
    oneLine: 'A strong result that the system deliberately refuses to headline, because a disqualifying condition outranks it.',
    definition:
      'Any component score that is genuinely high and still cannot raise the composite, because an independent condition has set a ceiling. The cap is a sentence, not a penalty: it names the condition that produced it.',
    whyItMatters:
      'This is the property that separates a trust instrument from a dashboard. Every competing tool lets its best number carry the headline; a capped virtue is the system declining to be flattered by its own strongest evidence.',
    naiveReading: 'Treating a cap as a bug to be tuned, or as a weighting scheme to be adjusted until the headline improves.',
    correctReading: 'The cap IS the output. "Capped at 35 by an assumption failure" is a complete and actionable finding — it says precisely which condition to repair, and no configuration will move the ceiling (ERR E06).',
    bounds: 'Caps: assumptions in question → 0.35 · null hypothesis → 0.30 · unstable mode → 0.45 · underpowered → 0.55.',
    use: 'Report the cap and its condition as the finding. Never report the uncapped component as though the ceiling were not there.',
    mechanism: 'src/odal.js:executiveSummary (caps array, binding = min), src/radv.js (gate conjunction)',
    err: ['E06', 'E02'],
    covenant: ['M02', 'M03', 'M11'],
  },
  {
    id: 'H04',
    term: 'Zero-Sum Signal',
    pronunciation: 'ZEER-oh sum SIG-nul',
    oneLine: 'A finding whose informational value is real while its economic value is exactly the negative of someone else\'s — and therefore not a finding about value at all.',
    definition:
      'A measured divergence that is genuine as information and neutral as economics. Any transfer it implies has a counterparty whose loss is the mirror of the gain, so the aggregate is unchanged and nothing was created.',
    whyItMatters:
      'Most apparent opportunities in a keyspace are zero-sum: one holder\'s discovery is another\'s exposure. A system that reported these as opportunities would be selling a redistribution and calling it a return.',
    naiveReading: 'Reading a zero-sum signal as alpha, and sizing to it.',
    correctReading: 'The system does not seek zero-sum signals; it resolves informational debt. The measurement of a divergence is the deliverable. The process is the profit — no value is moved, so no counterparty is created.',
    bounds: 'This is why the system holds no prices, balances, holdings or fills, and why no output is a position size. A zero-sum framing is not merely disclaimed; it is structurally unavailable.',
    use: 'When asked "who pays for this", the answer is "nobody — nothing was transferred". A claim that someone does pay is a claim about a different system.',
    mechanism: 'src/vpc.js:convertToRange (discounts toward zero, refuses a position size), src/radv.js:deploymentBrief (disclaimer)',
    err: ['E05', 'E08'],
    covenant: ['M07', 'M08'],
  },
];

/** Words the lexicon forbids, because a substitute reintroduces the ambiguity. */
export const HIS_FORBIDDEN_SUBSTITUTES = [
  { avoid: 'confidence', useInstead: 'Authority Gap', why: '"Confidence" merges precision with support — the exact conflation H02 exists to separate.' },
  { avoid: 'guaranteed', useInstead: 'Capped Virtue', why: 'A guarantee needs an obligor. A cap needs only an arithmetic rule.' },
  { avoid: 'opportunity', useInstead: 'Zero-Sum Signal', why: '"Opportunity" implies a counterparty and a transfer. Neither exists here.' },
  { avoid: 'signal strength', useInstead: 'Triage Speed', why: 'Strength suggests a magnitude that scales with evidence; triage speed is a property of the ordering.' },
  { avoid: 'accuracy', useInstead: 'Authority Gap', why: 'Accuracy is a property of a measurement against a truth. This system reports its distance from one.' },
];

/**
 * The mandatory reading order, and why it is mandatory.
 *
 * A lexicon whose terms can be read in any order is a glossary. The order here
 * is the order in which misreading compounds: get Triage Speed wrong and you
 * over-search; get Authority Gap wrong and you over-claim; get Capped Virtue
 * wrong and you over-tune; get Zero-Sum Signal wrong and you over-spend.
 */
export const HIS_READING_ORDER = ['H01', 'H02', 'H03', 'H04'];

/** A one-screen brief an operator can be handed on day one. */
export function hisBrief() {
  return {
    schema: HIS_SCHEMA_ID,
    terms: HIS_TERMS.map((t) => ({ id: t.id, term: t.term, oneLine: t.oneLine })),
    order: HIS_READING_ORDER,
    substitutes: HIS_FORBIDDEN_SUBSTITUTES,
    standing: 'Use these four terms. Do not invent synonyms: each substitute reintroduces precisely the ambiguity the term was coined to remove.',
  };
}

/** Full entry for one term, in the shape a training slide needs. */
export function defineTerm(name) {
  const key = String(name || '').trim().toLowerCase();
  const t = HIS_TERMS.find((x) => x.id.toLowerCase() === key || x.term.toLowerCase() === key);
  if (!t) {
    const known = HIS_TERMS.map((x) => x.term).join(', ');
    return { ok: false, error: `"${name}" is not a defined term. The lexicon is closed: ${known}.`, terms: HIS_TERMS.map((x) => x.term) };
  }
  return { ok: true, term: t };
}

/**
 * The lexicon's own drift test, in the same spirit as verifyCovenant().
 *
 * A glossary whose terms have stopped describing the code is worse than no
 * glossary, because operators keep using the words with confidence.
 */
export function verifyLexicon({ terms = HIS_TERMS, articles = MC_ARTICLES, entries = null } = {}) {
  const errors = [];
  const ids = new Set();
  const articleIds = new Set(articles.map((a) => a.id));
  const errIds = new Set((entries || []).map((e) => e.id));

  for (const t of terms) {
    if (!t.id) errors.push('term: missing id');
    for (const k of ['term', 'oneLine', 'definition', 'whyItMatters', 'naiveReading', 'correctReading', 'bounds', 'use', 'mechanism']) {
      if (!t[k] || String(t[k]).trim().length < 10) errors.push(`${t.id}: missing or thin ${k}`);
    }
    if (ids.has(t.id)) errors.push(`${t.id}: duplicate term id`);
    ids.add(t.id);

    // Every term must name a mechanism, or it is folklore.
    if (!/[:.(]/.test(String(t.mechanism)) || !/src\//.test(String(t.mechanism))) {
      errors.push(`${t.id}: mechanism names no source file — a term with no mechanism is folklore`);
    }
    // Every term must say what it is NOT, or a non-expert will supply their own reading.
    if (!t.naiveReading) errors.push(`${t.id}: no naiveReading — the term will be misread in the field`);

    for (const a of t.covenant || []) {
      if (!articleIds.has(a)) errors.push(`${t.id}: cites covenant article ${a}, which does not exist`);
    }
    if (!t.covenant || t.covenant.length === 0) errors.push(`${t.id}: cites no covenant article — the lexicon is unanchored`);
    if (entries) {
      for (const e of t.err || []) {
        if (!errIds.has(e)) errors.push(`${t.id}: cites register entry ${e}, which does not exist`);
      }
    }
  }

  for (const id of HIS_READING_ORDER) {
    if (!ids.has(id)) errors.push(`reading order references ${id}, which is not a defined term`);
  }
  if (HIS_READING_ORDER.length !== terms.length) {
    errors.push('the reading order must cover every term exactly once');
  }

  // The forbidden-substitute table must point at real terms.
  const names = new Set(terms.map((t) => t.term));
  for (const s of HIS_FORBIDDEN_SUBSTITUTES) {
    if (!names.has(s.useInstead)) errors.push(`substitute table points at "${s.useInstead}", which is not a defined term`);
    if (!s.why || s.why.length < 20) errors.push(`substitute "${s.avoid}" has no reason — a ban without a reason invites a new synonym`);
  }
  return errors;
}
