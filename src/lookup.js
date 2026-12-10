/**
 * Scalarverse — the injection protocol for the wallet lookup (IP_Lookup).
 *
 * The lookup was the simplest function in the product: an address goes in, a
 * sample index comes out. This module keeps that function and hangs the whole
 * interpretive stack off it, without letting the stack change what the lookup
 * *found*.
 *
 * ── The shape of the call ─────────────────────────────────────────────────
 *
 *   address
 *     │
 *     ├─ S0  normalise      parseEthAddress() / Bitcoin shape, EIP-55 checksum
 *     ├─ S1  retrieve       sampleIndexOf()  → HIT | MISS | INVALID
 *     ├─ S2  context        FTX class + ExE/ND pair + STL mode + DAM gates
 *     ├─ S3  verdict        buildUVG() — the cascade, contract first
 *     ├─ S4  resolve        ActionType, derived from the verdict and the mode
 *     └─ S5  fallback       on MISS or an unanswerable rung, the FM statement
 *
 * The order is the same cascade UVG already declares, with retrieval in front
 * of it. Retrieval is step 1 of the *pipeline* and step 1 of nothing else: a
 * MISS does not skip the interpretive layers, it triggers the fallback, because
 * "not part of this simulation" is a fact about the sample and says nothing
 * about who owes the user an answer.
 *
 * ── What a HIT is, and is not ─────────────────────────────────────────────
 *
 * A HIT means: this address is one the *current session's* population derives.
 * It is a provenance fact — the session generated it and can re-derive it. It is
 * not a statement about funds, a balance, or a chain. `E08` is unchanged by a
 * successful lookup, so `RetrievalStatus` carries the HIT and the verdict still
 * refuses the funds question. Finding the star is not finding the money.
 *
 * ── The ActionType is derived, never chosen ───────────────────────────────
 *
 * The brief names four enumerators. They are not a menu; each one is the
 * consequence of a rung and a mode, declared in ACTION_TYPES with the rule that
 * produces it, and `verifyLookup()` fails if an ActionType disagrees with the
 * verdict that produced it or with the sample it was computed over.
 *
 * Schema: scalarverse.lookup/1. Spec: docs/LOOKUP.md.
 */
import { parseEthAddress, deriveWallet, scalarHash16 } from './derivation.js';
import { randomScalars } from './population.js';
import { buildL5 } from './exe.js';
import { triangulate, allocate } from './stl.js';
import { buildUVG, UVG_SCHEMA_ID, FM_SCHEMA_ID, QUESTION, refusesFundsQuestion, VERDICT_BY_ID } from './uvg.js';
import { SERVICE_TIERS } from './tca.js';
import { DEFICIT_CLASSES, DEFICIT_MEMBERSHIP } from './ftx.js';
import { RISK_DOMAINS } from './am.js';

export const LOOKUP_SCHEMA_ID = 'scalarverse.lookup/1';

/* ────────────────────────────────────────────────────────────────────────
 * THE ACTION ENUMERATOR
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The four actions the interface may emit, and the rule that produces each.
 *
 * They are ordered by who is expected to do something: the system alone
 * (`MONITOR_IDLE`), the system with a human's scope (`AUTOMATE_REMEDY`, which is
 * a *bounded* automation — a remedy is executed, never a strategy), a person
 * (`MANUAL_INVESTIGATE`), and a body above the operating unit
 * (`HALT_OVERSEER`). The rule table is the whole design: an enumerator a caller
 * can pick is an enumerator that will be picked to please someone.
 */
export const ACTION_TYPES = [
  {
    id: 'MONITOR_IDLE',
    label: 'Monitor — no action this cycle',
    whoActs: 'the system',
    rule: 'LICENSED_ACT, or LICENSED_PREPARE with nothing to prepare for: the plan stands, the observation continues, nobody is asked for anything.',
    reverses: 'nothing — this is the state in which doing nothing is the licensed action',
  },
  {
    id: 'AUTOMATE_REMEDY',
    label: 'Execute the specified remedy automatically',
    whoActs: 'the system, inside the remedy the contract names',
    rule: 'COVERED_BREACH with a contract-backed remedy, or COVERED_UNKNOWN inside a covered window: the remedy is written down, so executing it is not a decision.',
    reverses: 'the delivery, not the trajectory — a remedy is re-issued, never extrapolated',
  },
  {
    id: 'MANUAL_INVESTIGATE',
    label: 'A person must answer the live finding',
    whoActs: 'a named person',
    rule: 'GATED_ACT (a licenced action withheld by a live finding) or LICENSED_PREPARE (the landscape moves faster than the signal).',
    reverses: 'the finding, by evidence — never by waiting',
  },
  {
    id: 'HALT_OVERSEER',
    label: 'Halt, and convene Tier-3 oversight',
    whoActs: 'a body above the operating unit',
    rule: 'a fired detector, Mode C, or a MISS the contract does not cover: the state is outside what the apparatus can describe, so no operating-unit action is licensed.',
    reverses: 'nothing at this level — only a ratification closes it',
  },
];

export const ACTION_TYPE_IDS = ACTION_TYPES.map((a) => a.id);
const ACTION_BY_ID = Object.fromEntries(ACTION_TYPES.map((a) => [a.id, a]));

/* ────────────────────────────────────────────────────────────────────────
 * S1 — THE LOOKUP ITSELF
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The address → sample-index function, factored out so it is testable without a
 * worker and without a GPU.
 *
 * `population` is `{ scalars, addresses }` as produced by `buildPopulation()`, or
 * any object with the same two shapes. Scanning is linear over the sample and
 * short-circuits on the first match; on a 6,000-point sample that is a few
 * milliseconds, and the protocol never pretends to be a database index.
 */
export function sampleIndexOf(address, population, { kind = null } = {}) {
  const raw = String(address ?? '').trim();
  const k = kind || (/^0x/i.test(raw) ? 'ethereum' : 'bitcoin');
  const addrs = (population && population.addresses) || [];
  const scalars = (population && population.scalars) || [];

  if (k === 'ethereum') {
    const parsed = parseEthAddress(raw);
    if (!parsed.ok) {
      return { status: 'INVALID', kind: k, reason: parsed.errors[0], canonical: parsed.canonical || null };
    }
    const needle = parsed.canonical.toLowerCase();
    for (let i = 0; i < addrs.length; i++) {
      if (String(addrs[i].ethereum).toLowerCase() === needle) {
        // The matched scalar IS the private key. It never enters the result:
        // a lookup log is not a key store, and a trace that carried it would
        // be the one place in the product that does.
        return { status: 'HIT', kind: k, index: i, starNumber: i + 1, scalarHash: scalarHash16(scalars[i]), canonical: parsed.canonical, checksummed: parsed.checksummed };
      }
    }
    return {
      status: 'MISS',
      kind: k,
      canonical: parsed.canonical,
      checksummed: parsed.checksummed,
      searched: addrs.length,
      // Stated as a scope, not as an absence of funds. A miss is a fact about
      // the sample; it is not evidence about the address.
      reason: `the address is not in this session's population of ${addrs.length} derived wallet(s) — a miss is scoped to the sample and is not a statement about the address`,
    };
  }

  if (!/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(raw)) {
    return { status: 'INVALID', kind: k, reason: 'address: expected a Bitcoin address starting 1 or 3 (25–34 base58 characters)' };
  }
  for (let i = 0; i < addrs.length; i++) {
    if (addrs[i].bitcoin === raw) {
      return { status: 'HIT', kind: k, index: i, starNumber: i + 1, scalarHash: scalarHash16(scalars[i]), canonical: raw, checksummed: true };
    }
  }
  return {
    status: 'MISS',
    kind: k,
    canonical: raw,
    searched: addrs.length,
    reason: `the address is not in this session's population of ${addrs.length} derived wallet(s) — a miss is scoped to the sample and is not a statement about the address`,
  };
}

/**
 * Derive a population of `n` wallets from a seed.
 *
 * The seed is not optional. An unseeded population cannot be re-derived, so a
 * lookup against it cannot be replayed, and a lookup that cannot be replayed is
 * an assertion. Passing `seed: null` throws rather than defaulting to entropy.
 */
export function buildPopulation({ n = 64, bits = 256, seed = 1 } = {}) {
  if (seed === null || seed === undefined) throw new Error('lookup: a population needs a seed; an unreplayable lookup is an assertion');
  const scalars = randomScalars(n, bits, seed);
  const addresses = scalars.map((s) => {
    const w = deriveWallet(s);
    return { ethereum: w.public_ethereum_address, bitcoin: w.bitcoin_address };
  });
  return { n, bits, seed, scalars, addresses };
}

/* ────────────────────────────────────────────────────────────────────────
 * S2 — THE CONTEXTUAL OVERLAY
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The dominant ExE vector state, as a word.
 *
 * Three outcomes, and the third is the one that matters: `REFUSED` is not a
 * quiet vector, it is a vector that declined to project. Collapsing it into
 * `CALM` is the failure this field exists to make impossible.
 */
export function vectorState({ exe = null, stl = null } = {}) {
  if (!exe || exe.defined !== true) {
    return { state: 'REFUSED', detail: exe ? exe.standing : 'no Extrapolation Envelope was computed for this lookup', slope: null, shear: null };
  }
  const M = stl ? stl.momentum : null;
  const H = stl ? stl.turbulence : null;
  const slope = exe.slope && exe.slope.admissible ? (exe.slope.direction || 'level') : 'REFUSED';
  const shear = exe.shear && exe.shear.admissible ? (exe.shear.shear > 0 ? 'MOVING' : 'STILL') : 'REFUSED';
  const modeId = stl ? stl.mode.id : null;
  const state = modeId === 'C' ? 'NOVEL'
    : modeId === '0' ? 'REFUSED'
      : modeId === 'B' ? 'TURBULENT'
        : modeId === 'A' ? 'TRENDING'
          : 'UNDETERMINED';
  return {
    state,
    slope,
    shear,
    momentum: M,
    turbulence: H,
    mode: modeId,
    detail: `Vector_Slope ${slope}, Vector_Shear ${shear}; the pair licenses Mode ${modeId}${stl ? ' — ' + stl.interpretation : ''}`,
  };
}

/** The dominant deficit class and the risk domain a user can reason about. */
export function dominantDeficit(facts) {
  const active = (facts && facts.activeConstraints) || [];
  if (!active.length) {
    return { class: null, domain: null, members: [], detail: 'no limitation is attached to this state, so no deficit class is dominant' };
  }
  // The classes are ordered by pipeline stage, so the earliest active class is
  // the dominant one: a D1 defect cannot be repaired by anything downstream.
  const order = DEFICIT_CLASSES.map((c) => c.id);
  const present = new Set(active.map((c) => deficitClassOf(c.id)).filter(Boolean));
  const cls = order.find((id) => present.has(id)) || null;
  const domain = RISK_DOMAINS.find((d) => d.deficits.includes(cls)) || null;
  return {
    class: cls,
    domain: domain ? domain.name : null,
    members: active.map((c) => c.id),
    userAction: domain ? domain.userAction : null,
    detail: cls ? `${cls} · ${domain ? domain.name : 'unmapped'} — ${domain ? domain.question : ''}` : 'no class resolved',
  };
}

/**
 * Which class a register entry belongs to, read from FTX's membership table
 * rather than restated here — a moved entry moves the overlay, which is the same
 * defect UVG's static term had before it read the taxonomy.
 */
const deficitClassOf = (id) => DEFICIT_MEMBERSHIP[id] || null;

/* ────────────────────────────────────────────────────────────────────────
 * S4 — RESOLUTION: the ActionType
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The ActionType, derived from the verdict and the mode.
 *
 * `verdictId` and `mode` are the only inputs; the retrieval status is passed in
 * so a MISS can force the halt, but nothing else about the address reaches this
 * function. That is deliberate: what an address *is* may change which rung you
 * are on, and never what kind of step it licenses.
 */
export function resolveAction({ verdictId, mode = null, retrievalStatus = 'HIT', fallback = null, mandate = null } = {}) {
  // A MISS is resolved by the contract, not by the sample's trajectory: the
  // remedy for a miss is written down and named, so executing it is not a
  // judgment. This branch comes FIRST because a miss is a fact the other four
  // rungs were not computed over — letting a GATED_ACT verdict decide what a
  // miss does would be reading the sample's risk onto an address it never held.
  const covered = !!(fallback && ((fallback.tier) || (fallback.coverage && fallback.coverage.tier)));
  if (retrievalStatus === 'MISS') {
    return covered
      ? actionFor('AUTOMATE_REMEDY', 'the miss is covered, so the corrective action the tier names runs on its clock without a person: ' + (fallback.automaticCorrectiveAction || 're-issue and re-dispose'))
      : actionFor('HALT_OVERSEER', 'the lookup missed and no service tier covers the miss: nobody has been named, so no operating-unit action is licensed');
  }
  if (verdictId === 'COVERED_BREACH') {
    return actionFor('AUTOMATE_REMEDY', 'a live breach is a written remedy and a named party: executing it requires no new judgment');
  }
  if (verdictId === 'COVERED_UNKNOWN') {
    return fallback && fallback.coverage && fallback.coverage.tier
      ? actionFor('AUTOMATE_REMEDY', 'the disposition is owed on a clock the contract names, so the system opens and tracks it without a person')
      : actionFor('HALT_OVERSEER', 'the state is unresolvable and uncovered: a body above the operating unit has to decide what the miss means');
  }
  if (verdictId === 'GATED_ACT' || verdictId === 'LICENSED_PREPARE') {
    return actionFor('MANUAL_INVESTIGATE', 'the evidence licenses action the authority withholds; a named person has to clear the finding');
  }
  if (verdictId === 'UNLICENSED') {
    return actionFor('HALT_OVERSEER', 'no envelope exists, so no operating-unit action is licensed; the absence is escalated rather than acted around');
  }
  if (verdictId === 'LICENSED_ACT') {
    return mode === 'A'
      ? actionFor('MONITOR_IDLE', 'the standing plan is licensed and unchanged: the action is to keep observing it')
      : actionFor('MANUAL_INVESTIGATE', 'the mandate names steps only a person may take: ' + (mandate ? mandate.steps.join('; ') : 'see the mandate'));
  }
  return actionFor('HALT_OVERSEER', `verdict ${verdictId} is not on the ladder, so nothing may be resolved from it`);
}

function actionFor(id, why) {
  const a = ACTION_BY_ID[id];
  if (!a) throw new Error(`lookup: ${id} is not a declared ActionType`);
  return { type: a.id, label: a.label, whoActs: a.whoActs, why, reverses: a.reverses };
}

/* ────────────────────────────────────────────────────────────────────────
 * S3 + S5 — THE CASCADE AND THE FALLBACK STATEMENT
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The hard-coded fallback declaration.
 *
 * The brief asks for a fallback with the values written down rather than computed
 * per call. They are written down here — and they are *read from* the service
 * tiers, not retyped, so the statement and the contract cannot drift. `S2` is the
 * default because it is the tier that buys a disposition: an S1 miss buys the
 * disclosure and nobody's judgment, which is a real answer and a weaker one.
 *
 * `sampleSetResponsibleParty` is the constant the brief names: with no address to
 * hold responsible — a MISS is a fact about the sample, so the party that owes
 * the answer is the party that produced the sample, not the address's owner.
 */
export function fallbackDeclaration({ tier = 'S2', retrievalStatus = 'MISS', reason = null } = {}) {
  const svc = SERVICE_TIERS.find((s) => s.id === tier) || null;
  if (!svc) {
    // The uncovered declaration states that the automation does not exist,
    // rather than leaving the field blank: a missing field reads as "not
    // applicable", and "nobody is obliged to act" is the finding.
    return {
      schema: FM_SCHEMA_ID,
      state: 'SAFE_FAILURE',
      triggered: true,
      tier: null,
      service: null,
      whoOwes: 'nobody has been named',
      whoOwesBecause: 'no service tier covers this delivery, so no party is obliged to answer for the sample',
      windowHours: null,
      windowStarts: null,
      remedy: 'none is owed, because no service tier covers this delivery',
      automaticCorrectiveAction: correctiveFor(null),
      entitlement: 'NOT COVERED — the absence of a named party is the finding',
      trigger: retrievalStatus === 'MISS' ? 'lookup:miss' : 'uvg:unresolved',
      reason: reason || 'the address is not in the sample, so no trajectory can be read from it',
      mayNotProceedSilently: 'The fallback delivers a remedy, not a permission. There is no remedy here and no party named, so nothing may proceed: the absence is what the record carries.',
      guarantees: [
        'the retrieval status is reported, including a MISS and its scope',
        'the refusal of the funds question is on the artefact',
        'the absence of a named party is recorded as the finding',
      ],
    };
  }
  return {
    schema: FM_SCHEMA_ID,
    tier: svc.id,
    service: svc.name,
    // "The default responsible party for the sample set": the tier's named role,
    // not the address's owner. A miss is a fact about the sample.
    whoOwes: svc.whoAnswers,
    whoOwesBecause: 'the miss is a fact about the sample this session produced, so the party that owes the answer is the party that produced the sample — never the address\'s owner',
    windowHours: svc.responseWindowHours,
    windowStarts: 'when this output was delivered',
    remedy: svc.remedyOnBreach,
    automaticCorrectiveAction: correctiveFor(svc.id),
    entitlement: 'the user does not have to establish entitlement: the clock started when the output was delivered, and this record is the evidence',
    trigger: retrievalStatus === 'MISS' ? 'lookup:miss' : 'uvg:unresolved',
    reason: reason || 'the address is not in the sample, so no trajectory can be read from it',
    mayNotProceedSilently: 'The fallback delivers a remedy, not a permission. A MISS does not license a strategy and does not license a search for the address: the corrective action is on the delivery, and the address itself is not pursued.',
  };
}

/**
 * What the system does automatically, per tier, on a miss.
 *
 * Each line is bounded by what the tier bought. S1 buys the acknowledgement, so
 * the correction is re-issuing the bound; S2 buys judgment, so the correction is
 * re-disposal by an alternate; S3 buys the rule, so the correction is a
 * ratification of the population parameters themselves.
 */
function correctiveFor(tierId) {
  if (tierId === 'S1') return 're-issue the output with the miss labelled as out-of-sample, and record the acknowledgement in the audit surface';
  if (tierId === 'S2') return 're-issue the lookup scope and route it to an alternate specialist for a disposition inside the window';
  if (tierId === 'S3') return 'publish the miss as a governed finding and table the population parameters for ratification';
  return 'none — no corrective action is automatic without a named tier';
}

/* ────────────────────────────────────────────────────────────────────────
 * THE PROTOCOL
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * IP_Lookup — address in, the three-layer status out.
 *
 * Every stage is recorded with what it consumed and what it produced, so the
 * output can be replayed from the trace alone. A stage that could not run is
 * recorded as `SKIPPED` with a reason rather than omitted: a missing stage reads
 * as a stage that passed.
 */
export function lookup({
  address,
  population = null,
  history = [],
  current = null,
  facts = null,
  dam = null,
  tca = 'S2',
  corpus = null,
  kind = null,
} = {}) {
  const trace = [];
  const step = (id, name, status, detail, data = null) => {
    trace.push({ id, name, status, detail, ...(data ? { data } : {}) });
    return data;
  };

  // ── S0: normalise.
  const raw = String(address ?? '').trim();
  if (!raw) {
    throw new Error('lookup: an address is required — the protocol has no default subject');
  }
  step('S0', 'normalise', 'OK', `supplied as ${/^0x/i.test(raw) ? 'an Ethereum address' : 'a Bitcoin address'}`);

  // ── S1: retrieve.
  const pop = population || buildPopulation({});
  const retrieval = sampleIndexOf(raw, pop, { kind });
  step('S1', 'retrieve', retrieval.status, retrieval.status === 'HIT'
    ? `sample index ${retrieval.index} (star #${retrieval.starNumber}) of ${pop.addresses.length}`
    : retrieval.reason, retrieval);

  if (retrieval.status === 'INVALID') {
    return {
      schema: LOOKUP_SCHEMA_ID,
      address: { supplied: raw, kind: retrieval.kind, canonical: null, valid: false },
      retrievalStatus: { status: 'INVALID', starNumber: null, reason: retrieval.reason },
      contextualOverlay: null,
      actionResolution: null,
      fallback: null,
      trace,
      admissible: false,
      errors: ['lookup: the address is malformed, so no stage past S1 ran — ' + retrieval.reason],
    };
  }

  // ── S2: the interpretive layers, over the sample state.
  const l5 = history.length >= 2 ? buildL5(history, { current: current || history[history.length - 1] }) : null;
  const stl = l5 ? triangulate({ exe: l5.exe, nd: l5.nd, dam }) : null;
  const dom = dominantDeficit(facts);
  const vec = vectorState({ exe: l5 ? l5.exe : null, stl });
  step('S2', 'context', l5 ? 'OK' : 'DEGRADED',
    l5 ? `${dom.class || 'no deficit'} · ${vec.state}` : 'no reference class was supplied, so the overlay is the deficit class and a refused vector, not a mode',
    { dominant: dom.class, domain: dom.domain, vector: vec.state });

  // ── S3: the verdict. Contract first, exactly as UVG declares.
  const declaration = buildUVG({ facts, stl, l5, dam, tca, corpus });
  step('S3', 'verdict', 'OK', `${declaration.verdict.id} (rung ${declaration.verdict.rank}/6)`, { verdictId: declaration.verdict.id, cascade: declaration.cascade });

  // ── S5 (built before S4, because the ActionType depends on coverage).
  const needsFallback = retrieval.status === 'MISS' || declaration.verdict.id === 'COVERED_UNKNOWN';
  const fm = needsFallback
    ? mergeFallback(fallbackDeclaration({
      tier: tca,
      retrievalStatus: retrieval.status,
      reason: retrieval.status === 'MISS'
        ? retrieval.reason
        : (declaration.fallback ? declaration.fallback.reason : 'the verdict could not be resolved'),
    }), declaration.fallback)
    : declaration.fallback || null;

  // ── S4: the resolution.
  const action = resolveAction({
    verdictId: declaration.verdict.id,
    mode: declaration.mode,
    retrievalStatus: retrieval.status,
    fallback: fm,
    mandate: declaration.mandate,
  });
  step('S4', 'resolve', 'OK', `${action.type} — ${action.whoActs}`, { actionType: action.type });

  const out = {
    schema: LOOKUP_SCHEMA_ID,
    bound: 'A lookup reports whether this session derives the address, what the current state\'s deficits and vectors say about the sample, and which step that licenses. It does not report a balance, a holding, or a date on which money moves; a HIT is a provenance fact and a MISS is a fact about the sample.',
    address: {
      supplied: raw,
      kind: retrieval.kind,
      canonical: retrieval.canonical || null,
      checksummed: retrieval.checksummed === undefined ? null : retrieval.checksummed,
      valid: true,
      // A HIT can be re-derived; the scalar is not echoed, because the scalar IS
      // the private key and a lookup log is not a key store.
      derivable: retrieval.status === 'HIT',
      scalarHash: retrieval.status === 'HIT' ? retrieval.scalarHash : null,
    },
    /** LAYER 1 — the simple lookup. */
    retrievalStatus: {
      status: retrieval.status,
      hit: retrieval.status === 'HIT',
      miss: retrieval.status === 'MISS',
      starNumber: retrieval.status === 'HIT' ? retrieval.starNumber : null,
      starIndex: retrieval.status === 'HIT' ? retrieval.index : null,
      sampleSize: pop.addresses.length,
      seed: pop.seed === undefined ? null : pop.seed,
      reason: retrieval.status === 'HIT'
        ? 'the address is one this session derives; the star is a provenance fact, not a balance'
        : retrieval.reason,
    },
    /** LAYER 2 — the overlay. */
    contextualOverlay: {
      dominantRiskDomain: {
        deficitClass: dom.class,
        domain: dom.domain,
        members: dom.members,
        userAction: dom.userAction,
        detail: dom.detail,
      },
      dominantVectorState: {
        state: vec.state,
        slope: vec.slope,
        shear: vec.shear,
        momentum: vec.momentum,
        turbulence: vec.turbulence,
        mode: vec.mode,
        detail: vec.detail,
      },
      riskQuotient: declaration.riskQuotient,
      mode: declaration.mode,
      interpretation: declaration.verdict.reading,
    },
    /** LAYER 3 — the resolution. */
    actionResolution: {
      verdictId: declaration.verdict.id,
      verdictRank: declaration.verdict.rank,
      verdictText: declaration.verdict.statement,
      verdictMeans: declaration.verdict.means,
      enforceable: declaration.verdict.enforceable,
      mandateFrom: declaration.mandate.from,
      mandateSteps: declaration.mandate.steps,
      mandateWhy: declaration.mandate.why,
      actionType: action.type,
      actionLabel: action.label,
      whoActs: action.whoActs,
      actionWhy: action.why,
      reverses: action.reverses,
    },
    fallback: fm,
    refuses: declaration.refuses,
    /** The full UVG declaration, so a reader can descend to the cascade. */
    verdict: {
      schema: declaration.schema,
      verdictId: declaration.verdict.id,
      cascade: declaration.cascade,
      because: declaration.because,
    },
    trace,
    resourceAllocation: stl ? allocate(stl) : null,
    admissible: false,
  };

  const problems = verifyLookup(out);
  out.admissible = problems.length === 0;
  out.errors = problems;
  return out;
}

/** The UVG fallback and the tier declaration merged into one FM block. */
function mergeFallback(decl, uvgFallback) {
  if (!uvgFallback) return { ...decl, state: 'SAFE_FAILURE', triggered: true, guarantees: genericGuarantees(decl) };
  return {
    ...uvgFallback,
    // The declaration's hard-coded values win on who/when/remedy: they are the
    // contract, and they are read from SERVICE_TIERS rather than retyped.
    tier: decl.tier,
    whoOwes: decl.whoOwes,
    whoOwesBecause: decl.whoOwesBecause,
    windowHours: decl.windowHours,
    remedy: decl.remedy,
    automaticCorrectiveAction: decl.automaticCorrectiveAction,
    trigger: decl.trigger,
  };
}

function genericGuarantees(decl) {
  return [
    'the retrieval status is reported, including a MISS and its scope',
    'the refusal of the funds question is on the artefact',
    decl.tier ? `${decl.whoOwes} owes a disposition inside ${decl.windowHours}h` : 'the absence of a named party is recorded',
  ];
}

/* ────────────────────────────────────────────────────────────────────────
 * THE SCHEMA, AS A SCHEMA
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The output schema, emitted rather than restated in prose.
 *
 * `verifyLookup()` is the enforcement; this is the contract a consumer can
 * validate against. Two renderings of one shape is one too many, so the doc
 * points here instead of copying it.
 */
export function lookupSchema() {
  const str = { type: 'string' };
  const num = { type: 'number' };
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: LOOKUP_SCHEMA_ID,
    title: 'Scalarverse wallet lookup status',
    type: 'object',
    required: ['schema', 'address', 'retrievalStatus', 'contextualOverlay', 'actionResolution', 'trace', 'bound', 'admissible'],
    additionalProperties: true,
    properties: {
      schema: { const: LOOKUP_SCHEMA_ID },
      bound: str,
      admissible: { type: 'boolean' },
      errors: { type: 'array', items: str },
      address: {
        type: 'object',
        required: ['supplied', 'kind', 'valid'],
        properties: {
          supplied: str,
          kind: { enum: ['ethereum', 'bitcoin'] },
          canonical: { type: ['string', 'null'] },
          checksummed: { type: ['boolean', 'null'] },
          valid: { type: 'boolean' },
          derivable: { type: 'boolean' },
          scalarHash: { type: ['string', 'null'], description: 'a keccak prefix; the scalar itself is never emitted' },
        },
      },
      retrievalStatus: {
        type: 'object',
        required: ['status', 'hit', 'miss'],
        properties: {
          status: { enum: ['HIT', 'MISS', 'INVALID'] },
          hit: { type: 'boolean' },
          miss: { type: 'boolean' },
          starNumber: { type: ['integer', 'null'], minimum: 1 },
          starIndex: { type: ['integer', 'null'], minimum: 0 },
          sampleSize: { type: 'integer', minimum: 0 },
          seed: { type: ['integer', 'null'] },
          reason: str,
        },
      },
      contextualOverlay: {
        type: 'object',
        required: ['dominantRiskDomain', 'dominantVectorState', 'riskQuotient'],
        properties: {
          dominantRiskDomain: {
            type: 'object',
            required: ['deficitClass', 'domain'],
            properties: {
              deficitClass: { enum: ['D1', 'D2', 'D3', 'D4', 'D5', null] },
              domain: { type: ['string', 'null'] },
              members: { type: 'array', items: str },
              userAction: { type: ['string', 'null'] },
              detail: str,
            },
          },
          dominantVectorState: {
            type: 'object',
            required: ['state', 'slope', 'shear'],
            properties: {
              state: { enum: ['TRENDING', 'TURBULENT', 'NOVEL', 'REFUSED', 'UNDETERMINED'] },
              slope: { enum: ['increasing', 'decreasing', 'level', 'REFUSED'] },
              shear: { enum: ['MOVING', 'STILL', 'REFUSED'] },
              momentum: { type: ['number', 'null'] },
              turbulence: { type: ['number', 'null'] },
              mode: { enum: ['A', 'B', 'C', '0', null] },
              detail: str,
            },
          },
          riskQuotient: {
            type: 'object',
            required: ['value', 'band', 'arithmetic', 'notAProbability'],
            properties: {
              value: { type: 'number', minimum: 0, maximum: 1 },
              band: { enum: ['low', 'moderate', 'high', 'severe'] },
              arithmetic: str,
              notAProbability: str,
            },
          },
          mode: { enum: ['A', 'B', 'C', '0', '?'] },
          interpretation: str,
        },
      },
      actionResolution: {
        type: 'object',
        required: ['verdictId', 'verdictText', 'mandateFrom', 'mandateSteps', 'actionType', 'whoActs'],
        properties: {
          verdictId: { enum: Object.keys(VERDICT_BY_ID) },
          verdictRank: { type: 'integer', minimum: 1, maximum: 6 },
          verdictText: str,
          verdictMeans: str,
          enforceable: { type: 'boolean' },
          mandateFrom: str,
          mandateSteps: { type: 'array', items: str, minItems: 1 },
          mandateWhy: str,
          actionType: { enum: ACTION_TYPE_IDS },
          actionLabel: str,
          whoActs: str,
          actionWhy: str,
          reverses: str,
        },
      },
      fallback: {
        type: ['object', 'null'],
        required: ['mayNotProceedSilently'],
        properties: {
          schema: { const: FM_SCHEMA_ID },
          state: { const: 'SAFE_FAILURE' },
          trigger: str,
          tier: { enum: ['S1', 'S2', 'S3', null] },
          whoOwes: str,
          whoOwesBecause: str,
          windowHours: { type: ['number', 'null'] },
          remedy: str,
          automaticCorrectiveAction: str,
          entitlement: str,
          mayNotProceedSilently: str,
        },
      },
      trace: {
        type: 'array',
        minItems: 4,
        items: {
          type: 'object',
          required: ['id', 'name', 'status'],
          properties: {
            id: { enum: ['S0', 'S1', 'S2', 'S3', 'S4'] },
            name: { enum: ['normalise', 'retrieve', 'context', 'verdict', 'resolve'] },
            status: { enum: ['OK', 'DEGRADED', 'SKIPPED'] },
            detail: str,
          },
        },
      },
      resourceAllocation: { type: ['object', 'null'] },
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────
 * VERIFICATION
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * Verify the composed output.
 *
 * The point of this function is that the layers cannot silently disagree. A
 * HIT with a HALT_OVERSEER action is caught, a MISS with a funds promise is
 * caught, and an ActionType that is not in ACTION_TYPES is caught.
 */
export function verifyLookup(out) {
  const errors = [];
  if (!out || typeof out !== 'object') return ['lookup: expected an object'];
  if (out.schema !== LOOKUP_SCHEMA_ID) errors.push(`lookup: schema is ${out.schema}, expected ${LOOKUP_SCHEMA_ID}`);

  const r = out.retrievalStatus;
  if (!r) errors.push('lookup: no RetrievalStatus — the simple layer is mandatory');
  else {
    if (!['HIT', 'MISS', 'INVALID'].includes(r.status)) errors.push(`lookup: retrieval status ${r.status} is not HIT, MISS or INVALID`);
    if (r.status === 'HIT' && !(Number.isInteger(r.starNumber) && r.starNumber > 0)) errors.push('lookup: a HIT without a star number is not a lookup');
    if (r.status === 'MISS' && r.starNumber !== null) errors.push('lookup: a MISS carries a star number — the two layers disagree');
    if (r.status === 'HIT' && r.hit !== true) errors.push('lookup: retrievalStatus.hit disagrees with its own status');
  }

  const o = out.contextualOverlay;
  if (!o) errors.push('lookup: no ContextualOverlay — the interpretive layer is mandatory');
  else {
    const d = o.dominantRiskDomain;
    if (!d || !('deficitClass' in d)) errors.push('lookup: the overlay does not name a dominant deficit class');
    else if (d.deficitClass !== null && !['D1', 'D2', 'D3', 'D4', 'D5'].includes(d.deficitClass)) errors.push(`lookup: ${d.deficitClass} is not a deficit class`);
    else if (d.deficitClass !== null && !d.domain) errors.push('lookup: a dominant class with no risk domain — a class a user cannot act on');
    const v = o.dominantVectorState;
    if (!v || !['TRENDING', 'TURBULENT', 'NOVEL', 'REFUSED', 'UNDETERMINED'].includes(v.state)) errors.push(`lookup: vector state ${v && v.state} is not one of the five declared states`);
  }

  const a = out.actionResolution;
  if (!a) errors.push('lookup: no ActionResolution — the layers must terminate in a step');
  else {
    if (!ACTION_BY_ID[a.actionType]) errors.push(`lookup: ${a.actionType} is not a declared ActionType`);
    if (!a.verdictText) errors.push('lookup: the resolution carries no verdict text');
    if (!refusesFundsQuestion(a.verdictText).clean) errors.push(`lookup: ${refusesFundsQuestion(a.verdictText).reading}`);
    if (!VERDICT_BY_ID[a.verdictId]) errors.push(`lookup: verdict ${a.verdictId} is not on the ladder`);

    // The ActionType must be the consequence of the verdict, not a choice.
    // Derived from the retrieval status and the coverage — never from the
    // action being checked, which would make the assertion a tautology.
    const expected = expectedAction(a.verdictId, !!(r && r.status === 'MISS'), !!(out.fallback && (out.fallback.tier || (out.fallback.coverage && out.fallback.coverage.tier))));
    if (Array.isArray(expected) ? !expected.includes(a.actionType) : expected !== a.actionType) {
      errors.push(`lookup: verdict ${a.verdictId} resolves to ${Array.isArray(expected) ? expected.join(' or ') : expected}, not ${a.actionType}`);
    }
    // A MISS resolves through the contract, never through the sample's trajectory.
    if (r && r.status === 'MISS' && !['AUTOMATE_REMEDY', 'HALT_OVERSEER'].includes(a.actionType)) {
      errors.push('lookup: a MISS resolved to a step about the trajectory');
    }
  }

  // A MISS must carry a fallback with a party, a clock and a remedy — or say
  // plainly that nobody is named.
  if (r && r.status === 'MISS') {
    if (!out.fallback) errors.push('lookup: a MISS with no fallback — "not part of this simulation" is not an answer');
    else {
      if (!out.fallback.whoOwes) errors.push('lookup: the fallback names no responsible party');
      if (!out.fallback.mayNotProceedSilently) errors.push('lookup: the fallback does not refuse to proceed silently');
      if (out.fallback.tier && !(typeof out.fallback.windowHours === 'number' && out.fallback.windowHours > 0)) errors.push('lookup: a covered fallback with no window');
      if (out.fallback.tier && !out.fallback.automaticCorrectiveAction) errors.push('lookup: a covered fallback with no corrective action');
    }
  }
  if (out.fallback && !out.fallback.mayNotProceedSilently) errors.push('lookup: the fallback does not refuse to proceed silently');

  // A HIT never licenses a halt on the strength of the hit alone: the halt must
  // come from the verdict.
  if (r && r.status === 'HIT' && a && a.actionType === 'HALT_OVERSEER' && !['COVERED_UNKNOWN', 'UNLICENSED'].includes(a.verdictId)) {
    errors.push('lookup: a HIT resolved to a halt on a verdict that does not halt');
  }

  // The trace must run in order and not skip a stage it claims to have run.
  if (!Array.isArray(out.trace) || out.trace.length < 4) errors.push('lookup: the trace does not record the protocol');
  else {
    const ids = out.trace.map((t) => t.id);
    if (ids.join(',') !== 'S0,S1,S2,S3,S4') errors.push(`lookup: the stages ran ${ids.join(',')}, expected S0,S1,S2,S3,S4`);
  }

  if (!out.bound) errors.push('lookup: no bound — a lookup without one reads as a balance');
  return errors;
}

/** The ActionType a verdict is *supposed* to produce. */
export function expectedAction(verdictId, isMiss = false, covered = false) {
  if (isMiss) return covered ? 'AUTOMATE_REMEDY' : 'HALT_OVERSEER';
  switch (verdictId) {
    case 'COVERED_BREACH': return 'AUTOMATE_REMEDY';
    case 'COVERED_UNKNOWN': return covered ? 'AUTOMATE_REMEDY' : 'HALT_OVERSEER';
    case 'GATED_ACT':
    case 'LICENSED_PREPARE': return 'MANUAL_INVESTIGATE';
    case 'UNLICENSED': return 'HALT_OVERSEER';
    // Mode-dependent: A → MONITOR_IDLE, anything else owes a person. Returned as
    // a pair so the verifier can check it instead of skipping the rung.
    case 'LICENSED_ACT': return ['MONITOR_IDLE', 'MANUAL_INVESTIGATE'];
    default: return 'HALT_OVERSEER';
  }
}

/** A text rendering of the composed status. */
export function lookupBrief(out) {
  const L = [];
  L.push(`LOOKUP ${LOOKUP_SCHEMA_ID}`);
  L.push('');
  L.push(`  ┌─ RETRIEVAL   ${out.retrievalStatus.status}${out.retrievalStatus.starNumber ? '  star #' + out.retrievalStatus.starNumber : ''}`);
  L.push(`  │  ${out.retrievalStatus.reason}`);
  if (out.contextualOverlay) {
    const o = out.contextualOverlay;
    L.push('  ├─ CONTEXT');
    L.push(`  │  dominant  ${o.dominantRiskDomain.deficitClass || '—'} · ${o.dominantRiskDomain.domain || '—'}`);
    L.push(`  │  vector    ${o.dominantVectorState.state} (slope ${o.dominantVectorState.slope}, shear ${o.dominantVectorState.shear})`);
    L.push(`  │  quotient  ${o.riskQuotient.value} [${o.riskQuotient.band}]  ${o.riskQuotient.arithmetic}`);
  }
  if (out.actionResolution) {
    const a = out.actionResolution;
    L.push('  └─ RESOLUTION');
    L.push(`     verdict   ${a.verdictId} (rung ${a.verdictRank}/6)`);
    L.push(`     ${a.verdictText}`);
    L.push(`     mandate   from ${a.mandateFrom}`);
    for (const s of a.mandateSteps) L.push(`       · ${s}`);
    L.push(`     ACTION    ${a.actionType} — ${a.actionLabel}`);
    L.push(`     who       ${a.whoActs}`);
    L.push(`     why       ${a.actionWhy}`);
  }
  if (out.fallback) {
    const f = out.fallback;
    L.push('');
    L.push('  FALLBACK — safe failure, cited');
    L.push(`     tier      ${f.tier || 'none'}`);
    L.push(`     who owes  ${f.whoOwes || f.coverage ? (f.whoOwes || f.coverage.who) : 'nobody has been named'}`);
    L.push(`     window    ${f.windowHours ? f.windowHours + 'h from delivery' : 'no clock is owed'}`);
    L.push(`     remedy    ${String(f.remedy || '').split(':')[0]}`);
    if (f.automaticCorrectiveAction) L.push(`     auto      ${f.automaticCorrectiveAction}`);
    L.push(`     ${f.mayNotProceedSilently}`);
  }
  L.push('');
  L.push(`  admissible  ${out.admissible ? 'yes' : 'NO — ' + (out.errors[0] || '')}`);
  return L.join('\n');
}

export { QUESTION, UVG_SCHEMA_ID, FM_SCHEMA_ID };
