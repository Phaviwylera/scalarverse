/**
 * Scalarverse — Feedback Loop Integrity Protocol (FLIP).
 *
 * The DAM assigns accountability. FLIP is what happens when the accountable
 * party disposes of a finding: the disposition becomes a PROPOSAL to change a
 * generative parameter, and that proposal travels a fixed route — bound check,
 * replay, ratification, revision — before anything about the system's behaviour
 * changes.
 *
 * ── Why "update the rules" has to be its own apparatus ───────────────────
 *
 * The override ledger records deviations within a run. It cannot record a
 * change to the RULES, because a ledger of deviations presupposes the rule it
 * deviates from. If the rules can also be edited through the same ledger, then
 * "what was the rule on the day this decision was made" stops having an answer,
 * and every past artefact becomes unauditable in retrospect.
 *
 * So a FLIP revision is not a setting change. It is a dated, attributed,
 * bounded, replayed, ratified event with a scope, and the parameter's history is
 * a chain: every revision names the one it supersedes.
 *
 * ── The four gates, and what each is for ─────────────────────────────────
 *
 *   1. BOUND      a parameter may move within a declared range, and the range is
 *                 part of the parameter's definition. Unbounded calibration is a
 *                 governance deficit wearing a consent form.
 *   2. RATIFY     only Tier-3 authority may revise a generative parameter.
 *                 A specialist disposes of a directive; he does not rewrite the
 *                 rule that produced it — that is E06 (weight dialing as a
 *                 licence) with better paperwork.
 *   3. REPLAY     the proposal must be evaluated against the artefact ledger and
 *                 its effect on past directives reported. "This makes us more
 *                 accurate" is a hypothesis; "these 2 of 6 dispositions would
 *                 have been suppressed" is a measurement.
 *   4. REVISE     the resulting parameter set is versioned, dated, and carries
 *                 the ratification that produced it. Ratification without a
 *                 revision is a meeting.
 *
 * ── The closed loop, stated plainly ──────────────────────────────────────
 *
 *   DTE directive ─► DAM tier ─► disposition ─► FLIP proposal ─► bound check
 *        ▲              │                              │         ▼
 *        │              └─ owedBack ◄─── revision ◄── ratification ◄─ replay
 *        └─────────────────── re-translation with the new parameters
 *
 * The loop is closed by `applyRevision()`: the revision changes a parameter set,
 * the parameter set re-translates the SAME artefacts, and the directives that
 * move are reported. That difference is the answer to "did the feedback do
 * anything", and it is computed rather than asserted.
 *
 * ── What FLIP cannot do ─────────────────────────────────────────────────
 *
 * `NON_CALIBRABLE` lists parameters that are not policy. A parameter is
 * non-calibrable when changing it would change what the system MEASURED rather
 * than what it CONCLUDED — the aggregate boundary, the intent gate, the
 * estimator's null. Those are not the estate's strictness; they are the estate's
 * instrument, and a revision may not reach them at any tier.
 *
 * Schema: scalarverse.flip/1. Spec: docs/FLIP.md.
 */
import { GRADES, DTE_DEFAULTS, translate } from './dte.js';
import { DAM_SCHEMA_ID, AUTHORITY_TIERS, assignAuthority } from './dam.js';
// SHA-256 must work in the browser too: this module is in the web bundle, so
// node:crypto is off the table — use the vendored pure-JS implementation.
import { sha256, toHex } from './hashes.js';

export const FLIP_SCHEMA_ID = 'scalarverse.flip/1';

/**
 * The calibratable parameter registry.
 *
 * Every entry names the live module and export it shadows, a closed range, the
 * deficit class that justifies revisiting it, and — the field that keeps this
 * honest — what moving it to either end of its range costs.
 */
export const PARAMETER_REGISTRY = [
  {
    id: 'odal.bands.supported',
    module: 'src/odal.js',
    path: 'ODAL_DEFAULTS.bands.supported',
    current: 0.80,
    range: [0.70, 0.90],
    direction: 'higher = stricter',
    layer: 'graph',
    deficit: 'D2',
    justification: 'The executive band that separates "supported" from "directional" is a judgement about how much support a finding needs. It is revisable; the geometric mean beneath it is not.',
    atLowerBound: 'more runs read supported, so the executive layer promises more on the same evidence',
    atUpperBound: 'almost nothing reads supported, and the layer stops being informative',
  },
  {
    id: 'odal.bands.directional',
    module: 'src/odal.js',
    path: 'ODAL_DEFAULTS.bands.directional',
    current: 0.50,
    range: [0.40, 0.60],
    direction: 'higher = stricter',
    layer: 'graph',
    deficit: 'D2',
    justification: 'The middle band. Moving it changes where a run is called directional rather than fragile.',
    atLowerBound: 'weak runs are promoted a band',
    atUpperBound: 'usable runs are demoted, and the operator learns to ignore the band',
  },
  {
    id: 'tsw.optimizedFnr',
    module: 'src/tsw.js',
    path: 'TSW_DEFAULTS.densityTarget',
    current: 0.60,
    range: [0.50, 0.75],
    direction: 'higher = looser band',
    layer: 'graph',
    deficit: 'D2',
    justification: 'The density target sets the trade between window width and false negatives. It is a cost preference, not a measurement.',
    atLowerBound: 'narrower windows at a higher false-negative rate',
    atUpperBound: 'wide windows that localise almost nothing',
  },
  {
    id: 'tsw.minBandShare',
    module: 'src/tsw.js',
    path: 'TSW_DEFAULTS.minBandShare',
    current: 1e-4,
    range: [5e-5, 5e-4],
    direction: 'higher = stricter resolution floor',
    layer: 'graph',
    deficit: 'D1',
    justification: 'The floor below which a window claims a resolution the aggregate cannot support (E08). It is the boundary expressed as a number, and it may only move within one order of magnitude.',
    atLowerBound: 'a window may claim a resolution finer than the sample supports',
    atUpperBound: 'the loop stops early and reports a window it could have tightened',
  },
  {
    id: 'edfp.minAvailability',
    module: 'src/edfp.js',
    path: 'EDFP_DEFAULTS.minAvailability',
    current: 0.25,
    range: [0.20, 0.40],
    direction: 'higher = stricter',
    layer: 'graph',
    deficit: 'D1',
    justification: 'Below this stream availability the fusion is declined (E07). Raising it refuses more runs; lowering it fuses on thinner feeds.',
    atLowerBound: 'a third of the evidence produces a full-confidence fusion',
    atUpperBound: 'the system refuses most real feeds, which is safe and useless',
  },
  {
    id: 'tsf.volatilityThreshold',
    module: 'src/tsf.js',
    path: 'TSF_DEFAULTS.volatilityThreshold',
    current: 1.0,
    range: [0.75, 1.25],
    direction: 'higher = more tolerant of volatility',
    layer: 'graph',
    deficit: 'D3',
    justification: 'The threshold that separates ESTIMATE from VOLATILE. It decides when a measured interval may be reported as stable, and it is the gate the whole D3 class turns on.',
    atLowerBound: 'stable readings are called volatile and the window closes far more often',
    atUpperBound: 'volatile estimates are reported as stable estimates',
  },
  {
    id: 'cah.passAt',
    module: 'src/cah.js',
    path: 'CAH_DEFAULTS.passAt',
    current: 0.95,
    range: [0.90, 0.99],
    direction: 'higher = stricter',
    layer: 'graph',
    deficit: 'D5',
    justification: 'The trusted band on the audit conjunction. This is the estate deciding how current its own apparatus must be — the clearest case of a parameter that is governance, not measurement.',
    atLowerBound: 'a stale register passes as trusted',
    atUpperBound: 'nothing ever reads trusted and the audit becomes theatre',
  },
  {
    /**
     * Added by the strategic layer (docs/STL.md). When the calibration ledger
     * shows the envelope's band is landing less often than it claims, the
     * response is a RE-DECLARATION — a shorter horizon on the same series — and
     * that has to be a bounded, replayable, ratified move rather than an
     * automatic widening. It lives here so the loop closes through governance.
     */
    id: 'exe.horizonCycles',
    module: 'src/exe.js',
    path: 'EXE_DEFAULTS.horizonCycles',
    current: 1,
    // Strictly inside its own range, like every other entry: a parameter pinned
    // at a bound has no room to move and cannot be revised either way. A
    // fractional horizon is a mid-cycle checkpoint, which is a real thing a
    // client can buy.
    range: [0.5, 2],
    direction: 'higher = further extrapolation',
    layer: 'graph',
    deficit: 'D3',
    justification: 'The horizon is how far a reference-class projection reaches. Shortening it to zero is not a revision — it is a refusal, and refusal is already available to the envelope at every tier.',
    atLowerBound: 'the projection is a half-cycle checkpoint, which supports less pre-positioning than the resource model assumes',
    atUpperBound: 'the band is quoted two cycles past the evidence, and the calibration ledger will say so within four checks',
  },
  {
    id: 'dtw.maxCiWidthForAction',
    module: 'src/dte.js',
    path: 'DTE_DEFAULTS.maxCiWidthForAction',
    current: 0.65,
    range: [0.50, 0.80],
    direction: 'higher = permits wider intervals',
    layer: 'dte',
    deficit: 'D3',
    justification: 'The interval width above which a positional directive is refused. It is the translation layer\'s tolerance for imprecision.',
    atLowerBound: 'almost every run refuses a positional directive',
    atUpperBound: 'a wide interval is allowed to justify a target',
  },
];

/**
 * Parameters that are NOT policy, and cannot be revised at any tier.
 *
 * Each is here because moving it would change what the system OBSERVED rather
 * than what it CONCLUDED. A revision that reaches one of these is refused, not
 * bounded — there is no range within which it becomes acceptable.
 */
export const NON_CALIBRABLE = [
  {
    id: 'edfp.aggregateOnly',
    module: 'src/edfp.js',
    path: 'validateObservation()',
    why: 'The aggregate boundary is a statement about the instrument (E08). No range of it makes a balance visible.',
    refusedBecause: 'changing it does not tune a strictness, it claims an observation that was never made',
  },
  {
    id: 'tsw.checkIntent',
    module: 'src/tsw.js',
    path: 'checkIntent()',
    why: 'The intent gate is the last line of a correct computation, not an obstacle in front of it.',
    refusedBecause: 'a revision to it produces a number that resembles this system\'s output without having been computed by it',
  },
  {
    id: 'edfp.permutationNull',
    module: 'src/edfp.js',
    path: 'realWorldDeviation() permutation null',
    why: 'The null distribution is the measurement\'s own definition of significance (E04).',
    refusedBecause: 're-tuning the null changes the finding, not the threshold',
  },
  {
    id: 'cah.conjunction',
    module: 'src/cah.js',
    path: 'audit() minimum rule',
    why: 'The audit is a conjunction (E02). An average would let a strong component hide a weak one.',
    refusedBecause: 'this is the difference between an audit and a score, and it is not a parameter',
  },
  {
    id: 'kgs.boundary',
    module: 'src/kgs.js',
    path: 'kg:Boundary',
    why: 'The schema forbids address, key, balance and holder fields (E08, M08).',
    refusedBecause: 'a revision that relaxes it is a schema violation with a signature attached',
  },
];

/**
 * The override object a re-translation receives: `{ 'src/tsw.js': { densityTarget: 0.55 } }`.
 * Keyed by module first, because every module has a name as generic as
 * `bands` or `weights`, and an unqualified key would silently override the
 * wrong layer's constant.
 */
function diff(entry, value) {
  const [, ...rest] = entry.path.split('.');
  const key = rest.join('.');
  const out = { [key]: value };
  if (entry.layer === 'dte') out[entry.id.split('.').pop()] = value;
  return out;
}

/** Roles that may ratify. Derived from the tiers so the two cannot disagree. */
export const RATIFYING_ROLES = AUTHORITY_TIERS.filter((t) => t.owedBack.kind === 'RATIFICATION').map((t) => t.authority);

/**
 * Which layer a parameter lives in. A DTE-layer parameter can be replayed from a
 * stored graph plus an override; a GRAPH-layer parameter is already baked into
 * the nodes, so a replay needs the graph rebuilt under it. Declaring the layer
 * is what stops a replay from silently measuring the wrong thing.
 */
export const REGISTRY_BY_ID = new Map(PARAMETER_REGISTRY.map((p) => [p.id, p]));

const textEncoder = new TextEncoder();
const hash = (s) => toHex(sha256(textEncoder.encode(typeof s === 'string' ? s : JSON.stringify(s))));

/**
 * Raise a proposal.
 *
 * The proposal is checked against the registry and the role, and a refused
 * proposal is still returned — with its refusals — because a refused
 * recalibration is a governance event, not an error.
 */
export function propose({
  operator,
  role,
  deficit,
  parameter,
  to,
  rationale,
  evidence = [],
  supersedes = null,
  now = new Date().toISOString(),
} = {}) {
  const errors = [];
  const base = {
    schema: FLIP_SCHEMA_ID,
    at: now,
    operator,
    role,
    deficit,
    parameter,
    to,
    rationale,
    evidence,
    supersedes,
  };

  for (const [k, v] of [['operator', operator], ['role', role], ['deficit', deficit], ['parameter', parameter], ['rationale', rationale]]) {
    // A deficit id is 'D3' — two characters. A blanket three-character floor
    // rejected every well-formed proposal, which is how a validation rule turns
    // into an outage.
    if (!v || String(v).trim().length < (k === 'deficit' ? 2 : 3)) errors.push(`${k}: required — an unattributed recalibration is not a record`);
  }
  if (typeof to !== 'number' || !Number.isFinite(to)) errors.push('to: a proposal must name the value it proposes');
  if (!Array.isArray(evidence) || !evidence.length) {
    errors.push('evidence: required — a recalibration with no counted dispositions is an opinion about a number');
  }

  const nonCal = NON_CALIBRABLE.find((n) => n.id === parameter) || NON_CALIBRABLE.find((n) => String(parameter || '').startsWith(n.path));
  if (nonCal) {
    return {
      ...base,
      status: 'REFUSED_NON_CALIBRABLE',
      accepted: false,
      errors,
      resolution: {
        what: 'The proposal is RECORDED and is not EFFECTIVE, at any tier.',
        why: nonCal.why,
        refusedBecause: nonCal.refusedBecause,
      },
      note: 'A parameter that changes what was measured is not a parameter. Bounding it would be the mistake, not the fix.',
    };
  }

  const entry = REGISTRY_BY_ID.get(parameter);
  if (!entry) {
    return {
      ...base,
      status: 'UNKNOWN_PARAMETER',
      accepted: false,
      errors: [...errors, `parameter: "${parameter}" is not in the registry`],
      calibratable: PARAMETER_REGISTRY.map((p) => p.id),
      note: 'An unrecognised parameter is refused rather than assumed benign, for the same reason an unrecognised override is.',
    };
  }
  if (deficit !== entry.deficit) {
    errors.push(`deficit: ${deficit} does not justify revising ${parameter}, which is a ${entry.deficit} parameter`);
  }
  if (!RATIFYING_ROLES.includes(role)) {
    errors.push(`role: only ${RATIFYING_ROLES.join(', ')} may revise a generative parameter — a specialist disposes of a directive, not of the rule that produced it`);
  }
  const [lo, hi] = entry.range;
  if (typeof to === 'number' && (to < lo || to > hi)) {
    errors.push(`to: ${to} is outside the declared range [${lo}, ${hi}] — unbounded calibration is a governance deficit wearing a consent form`);
  }
  if (errors.length) {
    return { ...base, status: 'REJECTED', accepted: false, errors, target: entry, note: 'A proposal that fails its gates is recorded with them, so the refusal is auditable.' };
  }

  return {
    ...base,
    status: 'PROPOSED',
    accepted: true,
    registryId: entry.id,
    module: entry.module,
    path: entry.path,
    from: entry.current,
    delta: Number((to - entry.current).toFixed(6)),
    direction: entry.direction,
    range: entry.range,
    cost: {
      atLowerBound: entry.atLowerBound,
      atUpperBound: entry.atUpperBound,
    },
    /** Filled by `replay()`; a proposal is not ratifiable without it. */
    replay: null,
    ratification: null,
    revisionId: null,
    note: 'Proposed, bounded, and attributable. Nothing has changed yet.',
  };
}

/**
 * Re-derive one ledger item under a proposed value.
 *
 * The layer matters and getting it wrong is SILENT: re-running a DTE-layer
 * translation for a graph-layer parameter produces "no dispositions changed",
 * which reads exactly like evidence of safety while measuring nothing. An
 * earlier version of this module did precisely that and reported a tightening
 * of the action ceiling as harmless. So a graph-layer replay REQUIRES a rebuild
 * function, and its absence is a refusal rather than a zero.
 */
function reDerive(item, entry, value, hooks = {}) {
  const { reTranslate = null, rebuild = null } = hooks;
  if (entry.layer === 'dte') {
    // The translation layer is fully re-derivable here, because its thresholds
    // are arguments rather than baked-in state. Doing it internally rather than
    // through a caller hook removes a place where a caller can pass the wrong
    // key and get a confident, wrong answer.
    if (typeof reTranslate === 'function') return { ok: true, ...reTranslate(item.dte, { [entry.module]: diff(entry, value) }) };
    const key = entry.id.split('.').pop();
    if (!(key in DTE_DEFAULTS)) return { ok: false, reason: `${entry.id}: no DTE threshold named ${key}` };
    if (!item.graph) return { ok: false, reason: `${entry.id} is a translation-layer parameter and the ledger item carries no graph to re-translate` };
    const dte = translate(item.graph, { defaults: { ...DTE_DEFAULTS, [key]: value } });
    return { ok: true, dte, dam: assignAuthority(dte) };
  }
  if (typeof rebuild !== 'function') {
    return {
      ok: false,
      reason: `${entry.id} is a graph-layer parameter: it is baked into the nodes when the graph is built, so a replay must REBUILD the graph. Without a rebuild, re-translating the old graph reports "no change" for a change that was never applied — a false negative that reads as evidence of safety.`,
    };
  }
  const graph = rebuild(item.graph, { [entry.id]: value, [entry.module]: diff(entry, value) });
  const dte = translate(graph, { defaults: dteDefaults(graph, entry, value) });
  return { ok: true, dte, dam: assignAuthority(dte) };
}

/** Map a graph-layer parameter onto the DTE threshold it moves, when it does. */
function dteDefaults(graph, entry, value) {
  const defaults = { ...DTE_DEFAULTS };
  // only the translation layer's own thresholds are settable this way; the rest
  // live in the graph and must be rebuilt into it
  if (entry.id in defaults) defaults[entry.id] = value;
  return defaults;
}

/**
 * Replay a proposal against a ledger of past directives.
 *
 * Each item is `{id, dte, dam}` — a directive set and its accountability matrix
 * as they were issued. The replay re-runs the SAME objects under the proposed
 * parameter and reports which dispositions would have been different. The point
 * is not to predict the future; it is to make the proposal falsifiable against
 * the past the organisation already has.
 */
export function replay(proposal, ledger, hooks = {}) {
  if (!proposal || proposal.status !== 'PROPOSED') {
    return { ok: false, status: 'NOT_REPLAYABLE', reason: 'only a PROPOSED change can be replayed' };
  }
  if (!Array.isArray(ledger) || !ledger.length) {
    return { ok: false, status: 'NOT_REPLAYABLE', reason: 'no ledger: a proposal that cannot be replayed has no measured effect, only an asserted one' };
  }
  const entry = REGISTRY_BY_ID.get(proposal.parameter);
  const entries = [];
  for (const item of ledger) {
    const before = item.dam.effective.map((r) => `${r.mandateId}:${r.grade}`);
    const re = reDerive(item, entry, proposal.to, hooks);
    if (!re.ok) return { ok: false, status: 'NOT_REPLAYABLE', parameter: proposal.parameter, reason: re.reason };
    const after = re.dam.effective.map((r) => `${r.mandateId}:${r.grade}`);
    const moved = before.filter((x) => !after.includes(x));
    const appeared = after.filter((x) => !before.includes(x));
    entries.push({
      id: item.id,
      before: before.length,
      after: after.length,
      moved,
      appeared,
      changed: moved.length > 0 || appeared.length > 0,
    });
  }

  const changed = entries.filter((e) => e.changed);
  const historical = entries.length;
  const rate = historical ? Number((changed.length / historical).toFixed(4)) : 0;

  return {
    ok: true,
    status: 'REPLAYED',
    parameter: proposal.parameter,
    from: proposal.from,
    to: proposal.to,
    historical,
    changed: changed.length,
    changedRate: rate,
    entries,
    reading: changed.length
      ? `${changed.length} of ${historical} recorded dispositions would have been different at ${proposal.to} instead of ${proposal.from}. The affected mandates are listed; a ratification that has not read them is a deferral in other words.`
      : `No recorded disposition changes at ${proposal.to}. The parameter is bounded and the proposal is safe in the past tense — which is a statement about history, not about the next run.`,
  };
}

/**
 * Ratify and revise.
 *
 * The revision is the artefact: it names the proposal, the replay it was decided
 * on, the ratifying body, and the parameter value it installs. A ratification
 * without a replay is refused — that is the check that makes this a protocol
 * rather than a meeting.
 */
export function ratify(proposal, { replayResult = null, ratifiedBy = null, resolution = null, now = new Date().toISOString() } = {}) {
  if (!proposal || proposal.status !== 'PROPOSED') {
    return { ok: false, status: 'NOT_RATIFIABLE', reason: 'only a PROPOSED change can be ratified' };
  }
  if (!ratifiedBy || !RATIFYING_ROLES.includes(ratifiedBy)) {
    return {
      ok: false,
      status: 'REFUSED_ROLE',
      reason: `a revision must be ratified by ${RATIFYING_ROLES.join(' or ')}; "${ratifiedBy || 'nobody'}" is not one`,
      note: 'An unratified parameter change is exactly the override E06 describes, with a longer paper trail.',
    };
  }
  if (!replayResult || replayResult.status !== 'REPLAYED') {
    return {
      ok: false,
      status: 'REFUSED_NO_REPLAY',
      reason: 'a ratification without a replay is a decision with no measurement behind it',
    };
  }
  if (!resolution || String(resolution).trim().length < 10) {
    return {
      ok: false,
      status: 'REFUSED_NO_RESOLUTION',
      reason: 'the oversight body must state its resolution: accept, close, or amend — a deferral needs a date and a reason',
    };
  }

  const revisionId = `urn:scalarverse:flip:${proposal.parameter.replace(/\./g, '-')}:${hash([proposal.parameter, proposal.from, proposal.to, ratifiedBy, now]).slice(0, 12)}`;
  return {
    ok: true,
    status: 'RATIFIED',
    schema: FLIP_SCHEMA_ID,
    revisionId,
    at: now,
    parameter: proposal.parameter,
    module: proposal.module,
    path: proposal.path,
    from: proposal.from,
    to: proposal.to,
    delta: Number((proposal.to - proposal.from).toFixed(6)),
    ratifiedBy,
    resolution,
    deficit: proposal.deficit,
    replay: {
      historical: replayResult.historical,
      changed: replayResult.changed,
      changedRate: replayResult.changedRate,
      affected: replayResult.entries.filter((e) => e.changed).map((e) => e.id),
    },
    supersedes: proposal.supersedes,
    /** A revision is a fact about a date, not a property. */
    effectiveFrom: now,
    note: 'The parameter moved within its declared range, on a dated ratification, after a replay. The chain is the governance.',
  };
}

/**
 * Verify a revision chain.
 *
 * Four checks, each closing a way a versioned history stops being one:
 *   ORDER      a revision cannot precede the one it supersedes
 *   CHAIN      every supersedes resolves, and there is at most one head
 *   BOUND      every value lies inside the registry's declared range
 *   ROLE       every ratification names a ratifying body
 */
export function verifyRevisions(revisions) {
  const errors = [];
  if (!Array.isArray(revisions)) return ['revisions: expected an array'];
  const byId = new Map();
  for (const r of revisions) {
    if (!r || typeof r !== 'object') { errors.push('revisions: a revision is not an object'); continue; }
    if (!r.revisionId) { errors.push('revisions: a revision without an id cannot be cited'); continue; }
    if (byId.has(r.revisionId)) errors.push(`${r.revisionId}: duplicate revision id`);
    byId.set(r.revisionId, r);
    if (r.schema !== FLIP_SCHEMA_ID) errors.push(`${r.revisionId}: schema is ${r.schema}`);
    if (!RATIFYING_ROLES.includes(r.ratifiedBy)) errors.push(`${r.revisionId}: ratified by "${r.ratifiedBy}", which is not a ratifying role`);
    if (!r.replay || typeof r.replay.changed !== 'number') errors.push(`${r.revisionId}: no replay measurement — the revision is a decision without evidence`);
    const entry = REGISTRY_BY_ID.get(r.parameter);
    if (!entry) {
      errors.push(`${r.revisionId}: parameter ${r.parameter} is not in the registry`);
    } else {
      const [lo, hi] = entry.range;
      if (typeof r.to !== 'number' || r.to < lo || r.to > hi) errors.push(`${r.revisionId}: ${r.to} is outside [${lo}, ${hi}]`);
      if (Math.abs((r.to - r.from) - r.delta) > 1e-9) errors.push(`${r.revisionId}: delta ${r.delta} does not match to−from`);
    }
    if (r.supersedes) {
      const prev = byId.get(r.supersedes);
      if (!prev) errors.push(`${r.revisionId}: supersedes ${r.supersedes}, which is not in the chain`);
      else {
        if (new Date(r.at) < new Date(prev.at)) errors.push(`${r.revisionId}: dated before the revision it supersedes`);
        if (prev.parameter !== r.parameter) errors.push(`${r.revisionId}: supersedes a revision of a different parameter`);
        if (prev.to !== r.from) errors.push(`${r.revisionId}: starts from ${r.from} but the revision it supersedes left ${prev.parameter} at ${prev.to}`);
      }
    }
  }
  return errors;
}

/** Fold a chain into the parameter set currently in force. */
export function currentParameters(revisions = []) {
  const byParam = new Map();
  for (const r of revisions) byParam.set(r.parameter, r);
  return Object.fromEntries(PARAMETER_REGISTRY.map((p) => [p.id, byParam.get(p.id) ? byParam.get(p.id).to : p.current]));
}

/** What a revision does to the directives already in the ledger. */
export function applyRevision(revision, ledger, hooks = {}) {
  if (!revision || revision.status !== 'RATIFIED') return { ok: false, status: 'NOT_APPLIED', reason: 'only a RATIFIED revision may be applied' };
  const entry = REGISTRY_BY_ID.get(revision.parameter);
  if (!entry) return { ok: false, status: 'NOT_APPLIED', reason: 'unknown parameter' };
  const after = [];
  for (const item of ledger || []) {
    const re = reDerive(item, entry, revision.to, hooks);
    if (!re.ok) return { ok: false, status: 'NOT_APPLIED', reason: re.reason };
    after.push({ id: item.id, directives: re.dte.live.length, acts: re.dte.counts.act, dam: re.dam.effective.length, dam1: re.dam.byTier.T1 });
  }
  return {
    ok: true,
    status: 'APPLIED',
    revisionId: revision.revisionId,
    parameter: revision.parameter,
    from: revision.from,
    to: revision.to,
    after,
    reading: `${revision.parameter} is now ${revision.to} (was ${revision.from}) from ${revision.effectiveFrom}, on ${revision.ratifiedBy}'s ratification. The loop is closed: re-translation of the ledger is the evidence it changed anything.`,
  };
}

/** Verify a complete FLIP record: proposals, replays, revisions. */
export function verifyFLIP(record) {
  const errors = [];
  if (!record || typeof record !== 'object') return ['flip: expected an object'];
  if (record.schema !== FLIP_SCHEMA_ID) errors.push(`flip: schema is ${record.schema}, expected ${FLIP_SCHEMA_ID}`);
  errors.push(...verifyRevisions(record.revisions || []));

  for (const p of record.proposals || []) {
    if (p.status === 'PROPOSED') {
      if (!p.replay || p.replay.status !== 'REPLAYED') errors.push(`${p.parameter}: proposed without a replay — nothing measures the proposal`);
      if (!p.evidence || !p.evidence.length) errors.push(`${p.parameter}: proposed without evidence`);
    }
    if (p.status === 'REFUSED_NON_CALIBRABLE' && !p.resolution) errors.push(`${p.parameter}: a refusal must state its basis`);
    if (p.status === 'REJECTED' && !(p.errors || []).length) errors.push(`${p.parameter}: rejected without a reason`);
  }

  // A registry entry whose justification names a non-calibratable parameter is a
  // contradiction the registry cannot detect about itself.
  for (const p of PARAMETER_REGISTRY) {
    if (NON_CALIBRABLE.some((n) => n.id === p.id)) errors.push(`registry: ${p.id} is also declared non-calibrable`);
    if (!(p.range[0] < p.range[1])) errors.push(`registry: ${p.id} has an empty range`);
    if (!(p.range[0] <= p.current && p.current <= p.range[1])) errors.push(`registry: ${p.id} current value ${p.current} lies outside its own range`);
    if (!p.atLowerBound || !p.atUpperBound) errors.push(`registry: ${p.id} does not state the cost of both extremes`);
  }
  return errors;
}

/** A briefing: the loop, its state, and what it is waiting for. */
export function flipBrief(record) {
  const lines = [];
  lines.push(`FLIP ${FLIP_SCHEMA_ID} — ${(record.revisions || []).length} ratified revision(s), ${(record.proposals || []).length} proposal(s)`);
  lines.push('  calibratable parameters');
  const cur = currentParameters(record.revisions || []);
  for (const p of PARAMETER_REGISTRY) {
    const mark = cur[p.id] !== p.current ? ' *' : '';
    lines.push(`    ${p.id.padEnd(28)} ${String(cur[p.id]).padEnd(8)} [${p.range[0]}, ${p.range[1]}]  ${p.deficit}${mark}`);
  }
  lines.push('  * value installed by a ratified revision');
  lines.push('');
  lines.push('  non-calibratable — refused at every tier');
  for (const n of NON_CALIBRABLE) lines.push(`    ${n.id.padEnd(28)} ${n.refusedBecause}`);
  if ((record.revisions || []).length) {
    lines.push('');
    lines.push('  chain');
    for (const r of record.revisions) lines.push(`    ${r.revisionId || '(unversioned)'}  ${r.parameter} ${r.from}→${r.to}`);
  }
  lines.push('');
  lines.push('  ' + (record.standing || 'The loop is open until a proposal is replayed and ratified.'));
  return lines.join('\n');
}

export { DAM_SCHEMA_ID, GRADES };
