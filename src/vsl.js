/**
 * Scalarverse — Value Statement Layer (VSL) and Sales Narrative Skeleton (SNS).
 *
 * The product is not the window. The product is the claim that the process which
 * produced the window can be inspected, bounded, and refused. This module states
 * that claim in three sentences and compresses it into two paragraphs — under the
 * same audit the Covenant applies to any other pitch (M12: *every sentence of
 * the narrative names the articles that back it, and a claim no article supports
 * fails the suite*).
 *
 * ── Why this is not a marketing module ──────────────────────────────────
 *
 * A value proposition is where a rigorous system most often lies, because the
 * compression is the point: three sentences cannot carry fourteen limitations,
 * and the temptation is to drop the limitations rather than the salesmanship.
 *
 * Each claim here therefore carries four things, and the verifier requires all
 * four:
 *
 *   because       the modules and schema ids that make it TRUE
 *   demonstrate   a command a sceptic can run before believing it
 *   falsifier     the specific check that would show the claim FALSE
 *   doesNotClaim  the nearest thing a reader will infer, which is not on offer
 *
 * The falsifier is what makes the claim survive complexity. A buyer cannot audit
 * a proof, but they can ask "what would break this?" and get a file, a function
 * and an assertion.
 *
 * ── The word we do not use ──────────────────────────────────────────────
 *
 * The brief calls the product "the guarantee of the process itself". The Covenant
 * forbids the stem (`FORBIDDEN_STEMS` in src/mc.js), and the reason is not
 * squeamishness: a guarantee is an unconditional promise with an obligor, and
 * this system's whole thesis is that its obligations are CONDITIONAL and stated.
 * What is on offer is a **warranty**: bounded, dated, with a named remedy and a
 * stated exclusion. The distinction is not cosmetic — it is the same distinction
 * between a confidence score and an audit.
 *
 * Schema: scalarverse.vsl/1. Spec: docs/VSL.md.
 */
import { FORBIDDEN_STEMS, FORBIDDEN_CLAIMS, MC_ARTICLES } from './mc.js';

export const VSL_SCHEMA_ID = 'scalarverse.vsl/1';
export const SNS_SCHEMA_ID = 'scalarverse.sns/1';

/**
 * The three historical failures, and which layer answers each. The mapping is
 * the argument: it is not "we are transparent", it is "opacity is a provenance
 * problem, and provenance is a graph".
 */
export const FAILURES = [
  {
    id: 'F1',
    name: 'opacity',
    statement: 'A system that cannot show its work cannot be argued with. The user receives a number and no way to ask where it came from or what it excludes.',
    answeredBy: 'KGS',
    why: 'Opacity is a provenance problem, and provenance is a graph. Every derived node names what generated it and what bounds it, and the schema refuses a node that does not.',
  },
  {
    id: 'F2',
    name: 'instability',
    statement: 'A system whose answer moves when the question is rephrased, or when a weight is nudged, produces a recommendation that depends on when it was asked.',
    answeredBy: 'FTX + DAM',
    why: 'Instability is either an unclassified ceiling or an unowned decision. FTX names the ceiling by pipeline stage; DAM assigns the decision to a named authority with a stated duty, so neither can drift anonymously.',
  },
  {
    id: 'F3',
    name: 'hallucination',
    statement: 'A fluent assertion with no referent. The system produces a claim that nothing in its own record supports, and the fluency is the disguise.',
    answeredBy: 'FLIP',
    why: 'Hallucination is assertion without a generative constraint. Here every output cites the constraint that produced it, every omission is a node with a reason, and the only way to change a rule is a bounded, replayed, ratified revision — so nothing enters the record by fluency.',
  },
];

/**
 * The three claims. Written to be quotable, and built to be checked.
 */
export const VSL_CLAIMS = [
  {
    id: 'V1',
    failure: 'F1',
    headline: 'Every number arrives with its provenance and its bound.',
    claim: 'Each output carries the id of the measurement that produced it and the id of the limitation that bounds what it may mean, in one queryable graph. An output without a bounding edge is rejected before it is published.',
    because: ['src/kgs.js:buildKGS', 'src/kgs.js:verifyKGS', 'scalarverse.kgs/1'],
    demonstrate: 'node src/atf-cli.js --kgs --minimal',
    falsifier: 'A graph whose output node has no `boundedBy` edge is still accepted. The test asserting an output `is bounded by at least one constraint` would fail.',
    doesNotClaim: 'That the model is simple, or that a number with provenance is correct. Provenance makes a claim arguable; it does not make it true.',
    articles: ['M08', 'M12'],
  },
  {
    id: 'V2',
    failure: 'F2',
    headline: 'The system cannot be talked up, and it cannot act outside its authority.',
    claim: 'Fourteen limitations are classified by the stage that introduces them, and each directive is routed to a named authority that owes a stated duty — acknowledgement, disposition, or ratification — with a live governance finding suspending automation on the same object.',
    because: ['src/ftx.js:buildTaxonomy', 'src/dam.js:assignAuthority', 'src/dam.js:verifyDAM', 'scalarverse.ftx/1', 'scalarverse.dam/1'],
    demonstrate: 'node src/atf-cli.js --dam --minimal',
    falsifier: 'A composite is averaged instead of conjoined, or a directive reaches an authority whose duty is unstated. The assertions on `owes something back` and on `an ACT surviving a HOLD that governs it is caught` would fail.',
    doesNotClaim: 'That the answer is stable across different questions. The window depends on the sample it was cut from, and the system says which sample.',
    articles: ['M02', 'M03', 'M11'],
  },
  {
    id: 'V3',
    failure: 'F3',
    headline: 'Nothing enters the record by fluency; a rule changes only by measurement.',
    claim: 'Every derived value cites the generative constraint that produced it, every deliberate absence is a node carrying its reason, and a change to a threshold requires a bounded proposal, a replay against past decisions, and a dated ratification that names what it supersedes.',
    because: ['src/kgs.js:minimalInstance', 'src/flip.js:replay', 'src/flip.js:verifyRevisions', 'scalarverse.flip/1'],
    demonstrate: 'node src/atf-cli.js --flip --minimal',
    falsifier: 'A parameter is revised without a replay, or outside its declared range. The assertion that `a ratification without a replay is refused` would fail.',
    doesNotClaim: 'That the system cannot be wrong. It can be wrong about placement, it reports the interval that would show it, and the aggregate boundary means it has never observed a balance at all.',
    articles: ['M01', 'M04', 'M07', 'M12'],
  },
];

/** Words the narrative may not use. Imported from the Covenant, not restated. */
export const SNS_FORBIDDEN = [...FORBIDDEN_CLAIMS, ...FORBIDDEN_STEMS];

/**
 * The two-paragraph pitch.
 *
 * Sentence-level citation, because a paragraph-level citation lets a false
 * sentence hide inside a true one. The last sentence of paragraph 2 is a
 * REFUSAL, and it is not decoration: it is the difference between this pitch and
 * every other pitch the reader has heard.
 */
export const SNS = {
  schema: SNS_SCHEMA_ID,
  audience: 'A buyer who has already been sold a confidence score and watched it fail.',
  question: 'Why does this system deserve to be trusted over a black box?',
  paragraphs: [
    {
      slot: 1,
      role: 'the shift — from what is claimed to how it is earned',
      sentences: [
        { text: 'Every AI system you have bought arrived with a number and an assurance; this one arrives with the graph that produced the number, the limitation that bounds it, and the name of the person who must act on it.', claims: ['V1', 'V2'] },
        { text: 'That is the product: not a better answer, an answer you can argue with, because each output is a node you can walk backwards from to the measurement and sideways to the constraint that says what it may not mean.', claims: ['V1'] },
      ],
    },
    {
      slot: 2,
      role: 'the proof — what makes the claim checkable, and what it refuses',
      sentences: [
        { text: 'The claims are not ours to assert and yours to trust: every limitation is classified, every decision is routed to an authority that owes a stated duty, and every change to a rule is replayed against decisions already made — the audit trail is the delivery mechanism, not a document about it.', claims: ['V2', 'V3'] },
        { text: 'What we do not offer is a promise about outcomes: the system resolves informational debt, and its warranty covers the process rather than the result.', claims: ['V3'] },
      ],
    },
  ],
  meta: 'Two paragraphs, six sentences, one refusal. A pitch that omitted the refusal would be shorter and would not survive the first technical question.',
};

const words = (s) => String(s).trim().split(/\s+/).filter(Boolean).length;

/**
 * Is `phrase` inside an assert(...) call?
 *
 * Scans forward from each occurrence to the next `assert(` on the preceding
 * line boundary, which is the only way to tell an assertion's message from a
 * string that merely sits in the file.
 */
export function insideAssertion(source, phrase) {
  let from = 0;
  for (;;) {
    const at = source.indexOf(phrase, from);
    if (at < 0) return false;
    // the start of the statement containing this occurrence
    const stmtStart = Math.max(source.lastIndexOf(';', at), source.lastIndexOf('{', at), source.lastIndexOf('}', at)) + 1;
    if (source.slice(stmtStart, at).includes('assert(')) return true;
    // ...or the message is an argument on its own line of a multi-line assert
    const lineStart = source.lastIndexOf('\n', at) + 1;
    let back = lineStart;
    for (let i = 0; i < 4 && back > 0; i++) {
      if (source.slice(back, at).includes('assert(')) return true;
      back = source.lastIndexOf('\n', back - 2) + 1;
    }
    from = at + phrase.length;
  }
}

/** Build the layer as one object, with the claim-to-failure mapping checked. */
export function buildVSL({ claims = VSL_CLAIMS, failures = FAILURES, sns = SNS } = {}) {
  // A builder must not hand out its module-level arrays. The first version did,
  // and a test that edited one claim silently edited every later build — the
  // suite passed the assertion it was written for and corrupted the ones after
  // it, which is precisely the class of bug this repository exists to catch.
  claims = structuredClone(claims);
  failures = structuredClone(failures);
  sns = structuredClone(sns);
  const cited = new Set(claims.map((c) => c.failure));
  return {
    schema: VSL_SCHEMA_ID,
    claims,
    failures,
    sns,
    coverage: {
      failures: failures.length,
      answered: failures.filter((f) => cited.has(f.id)).length,
      unaddressed: failures.filter((f) => !cited.has(f.id)).map((f) => f.id),
    },
    standing:
      'Three claims, each with the modules that make it true, a command that demonstrates it, and the check that would show it false. '
      + 'A claim without its falsifier is a slogan, and this layer does not carry one.',
  };
}

/**
 * Verify the layer.
 *
 * The checks fall into two families: whether a claim is BACKED (it names live
 * modules and a real falsifier), and whether the narrative is HONEST (it cites
 * its claims, stays inside its budget, and uses no word the Covenant forbids).
 */
export function verifyVSL(vsl, { exists = () => true, tests = null } = {}) {
  const errors = [];
  if (!vsl || typeof vsl !== 'object') return ['vsl: expected an object'];
  if (vsl.schema !== VSL_SCHEMA_ID) errors.push(`vsl: schema is ${vsl.schema}, expected ${VSL_SCHEMA_ID}`);
  if (!Array.isArray(vsl.claims) || vsl.claims.length !== 3) return [...errors, 'vsl: exactly three claims are permitted — a fourth dilutes each of the first three'];

  const ids = new Set();
  for (const c of vsl.claims) {
    if (ids.has(c.id)) errors.push(`${c.id}: duplicate claim id`);
    ids.add(c.id);

    // 1. Each claim addresses exactly one historical failure, and the mapping is
    //    the argument — two claims answering one failure leaves one unanswered.
    if (!vsl.failures.some((f) => f.id === c.failure)) errors.push(`${c.id}: answers failure "${c.failure}", which is not defined`);

    // 2. Backing resolves. A claim citing a module that does not exist is the
    //    oldest failure in marketing.
    if (!Array.isArray(c.because) || c.because.length < 2) errors.push(`${c.id}: fewer than two backing references`);
    for (const ref of c.because || []) {
      if (/^scalarverse\./.test(ref)) continue; // schema id: checked below
      const path = String(ref).split(':')[0];
      if (!exists(path)) errors.push(`${c.id}: cites ${path}, which does not exist`);
    }

    // 3. The falsifier names a real assertion, when the suite is available.
    if (!c.falsifier || words(c.falsifier) < 8) errors.push(`${c.id}: no falsifier — a claim nothing could break is a slogan`);
    if (tests) {
      /**
       * Falsifiers quote the assertion they name in backticks or single quotes.
       *
       * Three parsing traps here, and two of them made this check lie:
       *   1. `{12,}` on a greedy class skips a SHORT quoted term (`boundedBy`)
       *      and then matches from its closing backtick to the next one, so the
       *      "phrase" spans half a sentence. Match any length, then filter.
       *   2. A backtick is also the CLI's flag prefix (`--kgs`), so a falsifier
       *      naming a command yields fragments that appear in the suite and the
       *      check passes while verifying nothing.
       *   3. A one-character class ([`']) pairs the closing backtick of one
       *      phrase with the opening quote of the next.
       */
      const quoted = [
        ...(String(c.falsifier || '').match(/`[^`]+`/g) || []),
        ...(String(c.falsifier || '').match(/'[^']+'/g) || []),
      ].filter((m) => m.length >= 14 && !m.includes('--'));
      // A phrase counts as an assertion only if it appears INSIDE an assert(...)
      // call — which is not the same as on a line containing one. Multi-line
      // asserts put the message on the following line, so a line filter rejected
      // real assertions. Checking the whole file failed the other way: a control
      // phrase written in a test is itself in the file, so the check always
      // passed. The claim is that the assertion exists, so the assertion is what
      // gets searched.
      const suite = String(tests);
      for (const m of quoted) {
        const phrase = m.slice(1, -1);
        if (!suite.includes(phrase)) { errors.push(`${c.id}: falsifier names "${phrase}", which is not in the suite at all — the falsifier is decorative`); continue; }
        if (!insideAssertion(suite, phrase)) {
          errors.push(`${c.id}: falsifier names "${phrase}", which the suite mentions but never asserts — the falsifier is decorative`);
        }
      }
    }

    // 4. The bound. This is the field that keeps a value proposition from
    //    becoming an over-claim.
    if (!c.doesNotClaim || words(c.doesNotClaim) < 10) errors.push(`${c.id}: no stated non-claim — the reader will infer something, and it should not be left to them`);

    // 5. The claim is quotable or it is a paragraph.
    if (words(c.headline) > 16) errors.push(`${c.id}: headline is ${words(c.headline)} words — it will not be quoted`);
    if (words(c.claim) > 60) errors.push(`${c.id}: claim is ${words(c.claim)} words — it is an argument, not a claim`);

    // 6. It may not use a word the Covenant forbids.
    const text = `${c.headline} ${c.claim} ${c.doesNotClaim}`.toLowerCase();
    for (const bad of SNS_FORBIDDEN) {
      if (text.includes(bad)) errors.push(`${c.id}: uses "${bad}", which this system cannot honour`);
    }
  }

  // Every failure must be answered. An unanswered historical failure is the one
  // a buyer asks about first.
  for (const f of vsl.failures) {
    if (!vsl.claims.some((c) => c.failure === f.id)) errors.push(`${f.id} (${f.name}): no claim answers it`);
  }
  // ...and the mapping must be one-to-one, or a claim is doing two jobs badly.
  const perFailure = new Map();
  for (const c of vsl.claims) perFailure.set(c.failure, (perFailure.get(c.failure) || 0) + 1);
  for (const [f, n] of perFailure) if (n > 1) errors.push(`${f}: answered by ${n} claims — one claim per failure, or the argument is muddled`);

  // The Covenant articles each claim leans on must exist.
  const articleIds = new Set(MC_ARTICLES.map((a) => a.id));
  for (const c of vsl.claims) {
    for (const a of c.articles || []) {
      if (!articleIds.has(a)) errors.push(`${c.id}: leans on article ${a}, which the Covenant does not contain`);
    }
    if (!c.articles || !c.articles.length) errors.push(`${c.id}: leans on no Covenant article — the pitch is outside the audit`);
  }

  errors.push(...verifySNS(vsl.sns, vsl.claims));
  return errors;
}

/**
 * Verify the narrative skeleton.
 *
 * Four sentences of sales copy, checked as hard as a schema: paragraph count is
 * fixed, each sentence cites claims that exist, the budget is enforced, and the
 * refusal must actually be present. That last check is the one that matters. A
 * narrative without an exclusion is the thing this whole repository exists to
 * replace.
 */
export function verifySNS(sns, claims = VSL_CLAIMS) {
  const errors = [];
  if (!sns || typeof sns !== 'object') return ['sns: expected an object'];
  if (sns.schema !== SNS_SCHEMA_ID) errors.push(`sns: schema is ${sns.schema}, expected ${SNS_SCHEMA_ID}`);
  if (!Array.isArray(sns.paragraphs) || sns.paragraphs.length !== 2) return [...errors, 'sns: exactly two paragraphs — a third is a white paper'];

  const claimIds = new Set(claims.map((c) => c.id));
  const cited = new Set();
  let total = 0;
  for (const p of sns.paragraphs) {
    if (!Array.isArray(p.sentences) || !p.sentences.length) { errors.push(`paragraph ${p.slot}: empty`); continue; }
    const pWords = p.sentences.reduce((n, s) => n + words(s.text), 0);
    total += pWords;
    if (pWords > 90) errors.push(`paragraph ${p.slot}: ${pWords} words — the eye leaves before the argument lands`);
    for (const s of p.sentences) {
      if (!Array.isArray(s.claims) || !s.claims.length) errors.push(`paragraph ${p.slot}: an uncited sentence — in this system that is an unbacked claim`);
      for (const c of s.claims || []) {
        if (!claimIds.has(c)) errors.push(`paragraph ${p.slot}: cites ${c}, which is not a value claim`);
        cited.add(c);
      }
    }
  }
  if (total > 170) errors.push(`sns: ${total} words — an elevator pitch that needs a lift`);
  for (const c of claimIds) if (!cited.has(c)) errors.push(`${c}: no sentence of the narrative cites it — the layer is not being sold`);

  // The refusal must be in the pitch, not in an annex.
  const all = JSON.stringify(sns).toLowerCase();
  if (!/do not offer|does not establish|cannot establish|cannot claim/.test(all)) {
    errors.push('sns: no refusal sentence — a narrative without an exclusion is the thing this system replaces');
  }
  for (const bad of SNS_FORBIDDEN) {
    if (all.includes(bad)) errors.push(`sns: uses "${bad}", which this system cannot honour`);
  }
  return errors;
}

/** The narrative as plain text, which is what a human actually sends. */
export function narrativeText(sns = SNS) {
  return sns.paragraphs.map((p) => p.sentences.map((s) => s.text).join(' ')).join('\n\n');
}

/** The three claims as a reader meets them. */
export function vslBrief(vsl = buildVSL()) {
  const lines = [];
  lines.push(`VSL ${VSL_SCHEMA_ID} — ${vsl.claims.length} claims answering ${vsl.failures.length} historical failures`);
  for (const f of vsl.failures) {
    const c = vsl.claims.find((x) => x.failure === f.id);
    lines.push('');
    lines.push(`  ${f.id} ${f.name}  →  answered by ${f.answeredBy}`);
    lines.push(`      the failure: ${f.statement}`);
    lines.push(`      ${c ? c.id + '  ' + c.headline : '(unanswered)'}`);
    if (!c) continue;
    lines.push(`      claim:       ${c.claim}`);
    lines.push(`      because:     ${c.because.join(', ')}`);
    lines.push(`      demonstrate: ${c.demonstrate}`);
    lines.push(`      falsifier:   ${c.falsifier}`);
    lines.push(`      NOT claimed: ${c.doesNotClaim}`);
  }
  lines.push('');
  lines.push('  ' + vsl.standing);
  return lines.join('\n');
}

/** The pitch as it would be read aloud. */
export function snsBrief(sns = SNS) {
  const lines = [];
  lines.push(`SNS ${SNS_SCHEMA_ID} — the question: ${sns.question}`);
  lines.push('');
  for (const p of sns.paragraphs) {
    lines.push(`  [${p.slot}] ${p.role}`);
    for (const s of p.sentences) lines.push(`      ${s.text}   (${s.claims.join(', ')})`);
    lines.push('');
  }
  lines.push('  ' + sns.meta);
  return lines.join('\n');
}
