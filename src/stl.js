/**
 * Scalarverse — Strategic Triangulation Layer (STL), Resource Allocation Model
 * (RAM), and Systemic Feedback Hook (SFH).
 *
 * L5 produces a dual vector and a novelty signal. A decision-maker cannot act
 * on a vector; they act on a *mode*, spend *capacity*, and — if the action
 * works — they expect the system to have learned something. This module is the
 * bridge, and it is the last place a forecast can turn into a promise by
 * accident.
 *
 * ── The three things this module refuses ─────────────────────────────────
 *
 *   1. IT REFUSES TO COMPARE TWO VECTORS IN DIFFERENT UNITS.
 *      The brief asks for "Slope dominates Shear". Slope is in TSF per cycle;
 *      shear is in share-of-landscape per cycle. One is not larger than the
 *      other in any meaningful sense — the comparison the brief implies is
 *      dimensionally empty. What IS comparable is each vector's distance from
 *      its own resolution: momentum (movement in projected standard errors) and
 *      turbulence (shear as a share of the shear floor, i.e. how close the
 *      landscape is to being indescribable). The modes are built on those two
 *      ratios, and the substitution is stated rather than smuggled.
 *
 *   2. IT REFUSES TO INVENT A MODE WHEN NO ENVELOPE EXISTS.
 *      "Slope dominates shear" presupposes both were computed. When either is
 *      refused, there is no mode — not Mode B ("volatile"), which a
 *      decision-maker will read as an instruction. The fourth state is
 *      UNLICENSED, and it is the only state in which the interface says
 *      nothing about what to do.
 *
 *   3. IT REFUSES TO LET A SUCCESSFUL ACTION IMPROVE THE FORECAST.
 *      The instinct is to feed a good outcome back as evidence the model was
 *      right. That trains the model toward actions that are easy to succeed at,
 *      and it makes the next observation a reading of the system *under your
 *      action* rather than of the system. SFH therefore splits feedback into a
 *      calibration ledger (did the projection land — the only input the envelope
 *      may take) and an outcome ledger (did the action work — which informs
 *      strategy and never the model).
 *
 * Schema: scalarverse.stl/1, scalarverse.ram/1, scalarverse.sfh/1. Spec: docs/STL.md.
 */
import { RISK_DOMAINS } from './am.js';
import { GRADES } from './dte.js';
import { SERVICE_TIERS } from './tca.js';
import { ND_STATES, EXE_DEFAULTS } from './exe.js';

export const STL_SCHEMA_ID = 'scalarverse.stl/1';
export const RAM_SCHEMA_ID = 'scalarverse.ram/1';
export const SFH_SCHEMA_ID = 'scalarverse.sfh/1';

/* ────────────────────────────────────────────────────────────────────────
 * Declared constants. Every threshold is a judgement, is exported, and is
 * pinned by a test on both sides of the value.
 * ──────────────────────────────────────────────────────────────────────── */

export const STL_DEFAULTS = {
  /**
   * Momentum: per-cycle movement in units of the projected error. Below 1.0 the
   * movement is smaller than the error of the projection that describes it.
   */
  momentumFloor: 1.0,
  /**
   * How far momentum must exceed turbulence (or vice versa) before the
   * difference is a decision rather than a coin flip.
   */
  dominanceMargin: 0.25,
};

export const RAM_DEFAULTS = {
  /** Review slots per cycle under the standard plan. The unit of intensity. */
  baseSlots: 2,
  /** Additional slots per unit of momentum. */
  perMomentum: 1,
  /** Additional slots per unit of turbulence — turbulence is dearer than speed. */
  perTurbulence: 3,
  /** Slots held unallocated when the detector has something to say. */
  noveltyReserveSlots: 2,
  /**
   * Extra slots a fired detector consumes. A halt REDUCES operational
   * commitments; it does not reduce capacity, and a model that let 'halt' read
   * as 'spend nothing' would answer the one state that most needs staff with the
   * smallest number in the table.
   */
  perNovelty: 2,
  /** Reserve as a share of the portfolio, by detector state. */
  reserveShare: { insufficient: 0.25, inside: 0, edge: 0.15, novel: 0.35 },
  /** The reserve may never exceed this share; beyond it there is no plan at all. */
  reserveCeiling: 0.5,
};

/* ────────────────────────────────────────────────────────────────────────
 * THE STRATEGIC TRIANGULATION LAYER
 * ──────────────────────────────────────────────────────────────────────── */

export const MODES = [
  {
    id: 'A',
    name: 'TREND_ADHERENCE',
    when: 'momentum dominates turbulence, with no novelty event',
    premise: 'The next cycle is expected to resemble the last one closely enough that the standing plan still describes it.',
    do: [
      'execute the standing operational plan without re-planning',
      'hold the standard review cadence',
      'spend no capacity on scenario work',
    ],
    doNot: 'treat the projection as a guarantee of the trend: the band is a one-cycle reference-class band and the next cycle withdraws it if its checks fail',
    review: 'at the standard cadence',
    authority: 'T2',
    failsWhen: 'the series is trending but the trend is the instrument settling rather than the phenomenon moving — the level-shift check catches the step, not the settle',
  },
  {
    id: 'B',
    name: 'STOCHASTIC_UNCERTAINTY',
    when: 'turbulence dominates momentum: the failure landscape is moving faster than the signal is',
    premise: 'The system is not predictable at the level the standing plan assumes. The plan is not wrong; it is not specific enough.',
    do: [
      'shift to tactical manoeuvring: short commitments, reversible steps',
      'staff the evidence-acquisition capability so the next cycle arrives with better inputs',
      'hold a reserve of capacity that is not committed to the standing plan',
    ],
    doNot: 'treat "volatile" as "dangerous": a moving landscape is a moving landscape, and the mode names the shape of the response, not its severity',
    review: 'at every cycle',
    authority: 'T2',
    failsWhen: 'the shear is the register being re-described rather than the world moving — which is why shear counts named entries and repairs, not edits',
  },
  {
    id: 'C',
    name: 'EMERGENCE_HALT',
    when: 'the novelty detector fires: the state is outside the envelope the reference class defines',
    premise: 'The reference class does not cover this state. Nothing the standing plan says about it is derived from anything observed.',
    do: [
      'halt commitments that depend on the projection',
      'convene Tier-3 oversight immediately',
      'hold an unallocated reserve for the disposition',
    ],
    doNot: 'treat the novelty event as a finding: it is a coverage failure, and it cannot distinguish an emergent event from a broken instrument',
    review: 'immediately, and before any further commitment',
    authority: 'T3',
    failsWhen: 'the halt is treated as an all-clear because the state turned out to be an instrument fault — the halt was still correct, and it is recorded as correct',
  },
];

export const UNLICENSED = {
  id: '0',
  name: 'UNLICENSED',
  when: 'no envelope is defined, or a vector was refused',
  premise: 'There is no projection to adhere to, move against, or halt for. The state is still reported; the strategy is not.',
  do: [
    'operate from the observed state alone, at the standing plan',
    'treat the absence of a projection as the result, and record it',
    'fix the reference class if it is the thing that failed',
  ],
  doNot: 'read this as Mode B. "No projection" and "volatile projection" demand opposite behaviours, and the one-word difference between them is the whole reason this state exists',
  review: 'at the standard cadence, on the observed state',
  authority: 'T2',
  failsWhen: 'never — this is the state the layer degrades into when it cannot license a mode, and it is a correct outcome',
};

export const MODE_BY_ID = Object.fromEntries([...MODES, UNLICENSED].map((m) => [m.id, m]));

/**
 * The dimensional substitution, stated as data so the tests can enforce it.
 */
export const DIMENSIONAL_NOTE = {
  problem: 'Vector_Slope is in TSF per cycle and Vector_Shear is in share-of-landscape per cycle. Neither is larger than the other, and a decision rule written as "slope > shear" compares a magnitude to a proportion.',
  substitution: 'Each vector is expressed as a ratio to its own resolution: momentum = |slope| / projected standard error; turbulence = shear / shear floor.',
  why: 'Both ratios are dimensionless and mean the same thing on any scale: how many units of its own noise the quantity has moved. The comparison is still a judgement, but it is a comparison between like quantities.',
  limit: 'It is not a significance test. Momentum above the floor says the movement exceeds the projection error; it does not say the movement is real, caused, or persistent.',
};

/** Momentum: per-cycle movement in units of the projected standard error. */
export function momentum(exe) {
  const s = exe && exe.slope;
  if (!s || s.admissible !== true) return null;
  if (typeof s.slope !== 'number' || typeof s.seProjected !== 'number' || !(s.seProjected > 0)) return null;
  return Math.abs(s.slope) / s.seProjected;
}

/** Turbulence: shear as a share of the floor at which the landscape stops being describable. */
export function turbulence(exe, { shearFloor = EXE_DEFAULTS.shearFloor } = {}) {
  const h = exe && exe.shear;
  if (!h || h.admissible !== true) return null;
  if (typeof h.shear !== 'number') return null;
  if (!(shearFloor > 0)) throw new Error('stl: shearFloor must be positive; turbulence is a ratio to it');
  return h.shear / shearFloor;
}

/**
 * Resolve a mode.
 *
 * Order matters and is not arbitrary: the novelty halt outranks the vector
 * comparison, because a state outside the envelope cannot be described by the
 * relationship between two vectors fitted inside it. And an undefined envelope
 * outranks everything, because it means the comparison was never made.
 */
export function strategicMode({ exe, nd = null, dam = null } = {}, options = {}) {
  // Flat overrides merged over the declared defaults. The first version took
  // `{ defaults }` and a caller passing `{ dominanceMargin }` had it silently
  // ignored — the floors stayed at their defaults and the mode never changed,
  // which is the worst kind of API: one that accepts an argument and drops it.
  const D = { ...STL_DEFAULTS, ...options };
  const base = {
    schema: STL_SCHEMA_ID,
    resolution: null,
    mode: null,
    momentum: null,
    turbulence: null,
    margin: D.dominanceMargin,
    momentumFloor: D.momentumFloor,
  };

  // ── Rule 0: no envelope, no mode.
  if (!exe || exe.defined !== true) {
    return {
      ...base,
      resolution: 'UNLICENSED',
      mode: UNLICENSED,
      because: [exe ? 'exe:undefined' : 'exe:absent'],
      interpretation: 'No envelope is defined, so no mode is licensed. The observed state stands and the strategy does not exist; reading this as volatility would be the error the state is named to prevent.',
    };
  }

  const M = momentum(exe);
  const H = turbulence(exe);

  // ── Rule 1: the detector outranks the comparison.
  if (nd && nd.fired === true) {
    return {
      ...base,
      momentum: M === null ? null : round(M),
      turbulence: H === null ? null : round(H),
      resolution: 'NOVELTY',
      mode: MODES.find((m) => m.id === 'C'),
      because: ['nd:fired', `exe:slope:${exe.slope.cycles}`, `exe:shear:${exe.shear.cycles}`],
      interpretation: `The detector fired at ${nd.distanceInSigma}σ. Mode C: halt, and convene Tier-3 oversight — this is the one mode where the standing plan is not merely imprecise but unsupported.`,
    };
  }

  if (M === null || H === null) {
    return {
      ...base,
      resolution: 'UNLICENSED',
      mode: UNLICENSED,
      because: ['exe:vector:unmeasurable'],
      interpretation: 'The envelope is defined but a ratio is not computable, so no comparison was made. The state stands; the strategy does not.',
    };
  }

  const delta = M - H;
  // A tie is not a decision. It resolves toward B, and the reason is a declared
  // asymmetry of loss rather than a preference for caution: executing a standing
  // plan under turbulence costs more than being tactical under a trend, because
  // the first fails silently and the second merely wastes some optionality.
  const tieResolves = 'B';
  const id = delta >= D.dominanceMargin ? 'A' : delta <= -D.dominanceMargin ? 'B' : tieResolves;
  const mode = MODES.find((m) => m.id === id);

  return {
    ...base,
    momentum: round(M),
    turbulence: round(H),
    delta: round(delta),
    resolution: delta >= D.dominanceMargin ? 'TREND' : delta <= -D.dominanceMargin ? 'TURBULENCE' : 'TIE',
    mode,
    gated: !!dam && gateOf(dam).length > 0,
    because: [`exe:slope:${exe.slope.cycles}`, `exe:shear:${exe.shear.cycles}`, `nd:${nd ? nd.status : 'absent'}`],
    interpretation: delta >= D.dominanceMargin
      ? `Momentum ${round(M)} exceeds turbulence ${round(H)} by ${round(delta)}, above the ${D.dominanceMargin} margin. Mode A: the standing plan still describes the next cycle.`
      : delta <= -D.dominanceMargin
        ? `Turbulence ${round(H)} exceeds momentum ${round(M)} by ${round(-delta)}, above the ${D.dominanceMargin} margin. Mode B: the plan is not specific enough, so shorten the commitments.`
        : `Momentum ${round(M)} and turbulence ${round(H)} differ by ${round(delta)}, inside the ${D.dominanceMargin} margin. The comparison does not decide, so the tie resolves to B — a standing plan that fails under turbulence fails silently, while tactical action under a trend merely costs optionality.`,
  };
}

const round = (x, d = 3) => (typeof x === 'number' && Number.isFinite(x) ? Number(x.toFixed(d)) : null);

/** Live authority findings that gate any mode's actions. */
function gateOf(dam) {
  if (!dam || !Array.isArray(dam.effective)) return [];
  return dam.effective.filter((r) => r.grade === GRADES.ESCALATE || r.grade === GRADES.HOLD);
}

/** The risk domains a mode puts the most weight on. */
function domainsFor(modeId) {
  const byMode = { A: ['instrumental'], B: ['process'], C: ['oversight'], '0': [] };
  return (byMode[modeId] || []);
}

/**
 * Fuse the mode with the qualitative risk.
 *
 * The mode says what the projection supports. The DAM says what the authority
 * permits — and the two can disagree, because a real trend under a live Tier-3
 * finding is a trend nobody may act on. The fusion takes the MEET: whichever is
 * more restrictive wins, and the result is stated as a `permitted` list rather
 * than left for the reader to infer.
 */
export function triangulate({ exe, nd = null, dam = null, facts = null } = {}, opts = {}) {
  const resolved = strategicMode({ exe, nd, dam }, opts);
  const gates = gateOf(dam);
  const r3 = dam && dam.vetoed ? dam.vetoed : [];
  const domains = RISK_DOMAINS.filter((d) => domainsFor(resolved.mode.id).includes(d.id));
  const isUnlicensed = resolved.mode.id === '0';
  const isHalt = resolved.mode.id === 'C';

  // `blocked` describes an action the mode would permit and the authority
  // withholds. Under a halt nothing is permitted in the first place, so calling
  // it "blocked" would imply an action that was available and taken away.
  const blocked = !isHalt && !isUnlicensed && (gates.length > 0 || r3.length > 0);
  const permitted = isUnlicensed
    ? ['observe', 'record the absence of a projection']
    : isHalt
      ? ['halt commitments', 'convene Tier-3 oversight', 'hold an unallocated reserve']
      : blocked
        ? ['observe', 'answer the live finding', 'prepare — do not commit']
        : resolved.mode.do.slice(0, 2);

  const fusion = blocked
    ? `Mode ${resolved.mode.id} is licensed by the projection and blocked by authority: ${gates.length} live finding(s). The projection is still true; acting on it is still not permitted.`
    : isUnlicensed
      ? 'Nothing is licensed: no envelope, no mode, no plan change. The pending findings are the work.'
      : `Mode ${resolved.mode.id} stands, and ${gates.length === 0 ? 'no live finding blocks it' : gates.length + ' live finding(s) gate it'}.`;

  return {
    schema: STL_SCHEMA_ID,
    mode: resolved.mode,
    resolution: resolved.resolution,
    momentum: resolved.momentum,
    turbulence: resolved.turbulence,
    delta: resolved.delta === undefined ? null : resolved.delta,
    margin: resolved.margin,
    domains: domains.map((d) => ({ id: d.id, name: d.name, userAction: d.userAction })),
    gates: gates.map((g) => ({ id: g.mandateId, grade: g.grade, authority: g.authority, deficit: g.deficitClass })),
    vetoes: r3.map((v) => ({ id: v.mandateId, by: v.vetoedBy })),
    permitted,
    blocked,
    interpretedBy: 'the mode and the authority meet, not average',
    fusion,
    /**
     * The bound. A strategy layer is the most quotable artefact in the product
     * and therefore the one most likely to be repeated without its conditions.
     */
    bound: 'This is a response shape, not a forecast and not an instruction. It says which kind of plan the evidence supports for one cycle; it says nothing about whether the trend is real, why the landscape moves, or what any action will cause. Mode A does not mean safe, Mode B does not mean dangerous, and Mode C does not mean broken.',
    because: resolved.because,
    interpretation: resolved.interpretation,
  };
}

/** Verify the strategic layer. */
export function verifySTL(stl) {
  const errors = [];
  if (!stl || typeof stl !== 'object') return ['stl: expected an object'];
  if (stl.schema !== STL_SCHEMA_ID) errors.push(`stl: schema is ${stl.schema}, expected ${STL_SCHEMA_ID}`);
  const ids = [...MODES.map((m) => m.id), UNLICENSED.id];
  const modeId = stl.mode && stl.mode.id;
  if (!ids.includes(modeId)) return [...errors, `stl: mode ${modeId} is not one of ${ids.join(', ')} — no mode, no strategy`];
  if (!stl.bound) errors.push('stl: a strategy with no bound is an instruction');
  if (!Array.isArray(stl.permitted) || !stl.permitted.length) errors.push('stl: no permitted action — a mode the user cannot act on is a wall');
  if (!stl.fusion) errors.push('stl: the quantitative and qualitative layers are not fused');
  // The name-collision this layer exists to prevent.
  if (stl.resolution === 'UNLICENSED' && modeId !== '0') errors.push('stl: an unlicensed envelope must not be reported as a mode');
  if (stl.resolution === 'NOVELTY' && modeId !== 'C') errors.push('stl: a fired detector must resolve to Mode C');
  if (stl.resolution !== 'NOVELTY' && modeId === 'C') errors.push('stl: Mode C requires a fired detector, not a vector comparison');
  // UNLICENSED is the only state that may report no momentum, and it must.
  if (stl.resolution === 'UNLICENSED' && modeId !== '0') errors.push('stl: unlicensed must resolve to mode 0');
  // Every mode must declare what it cannot do, or it reads as an endorsement.
  for (const m of [...MODES, UNLICENSED]) {
    if (!m.doNot) errors.push(`mode ${m.id}: no refusal — every mode is also a warning`);
    if (!m.failsWhen) errors.push(`mode ${m.id}: does not state how it fails`);
    if (!m.when) errors.push(`mode ${m.id}: does not state when it applies`);
    if (!Array.isArray(m.do) || !m.do.length) errors.push(`mode ${m.id}: permits nothing`);
  }
  return errors;
}

/* ────────────────────────────────────────────────────────────────────────
 * THE RESOURCE ALLOCATION MODEL
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The response capabilities.
 *
 * Derived from the risk domains rather than invented, so the resource model
 * cannot ask for a capability the governance model has no owner for. Each one
 * names the tier that owns it, because capacity nobody is accountable for is
 * capacity that does not exist when the cycle turns.
 */
export const CAPABILITIES = [
  { id: 'instrument-review', name: 'Instrument review', from: 'instrumental', tier: 'T1', does: 're-read the measurement and its bound; the only domain that cannot be improved in-session' },
  { id: 'judgment-review', name: 'Judgment review', from: 'process', tier: 'T2', does: 're-scope a specialist\'s inference; the only domain where an in-session action changes the output' },
  { id: 'governance-hold', name: 'Governance hold', from: 'oversight', tier: 'T3', does: 'convene the body that may rule; a specialist prepares the case and may not decide it' },
  { id: 'evidence-acquisition', name: 'Evidence acquisition', from: null, tier: 'T2', does: 'buy the next cycle better inputs, which is the one response to turbulence that compounds' },
  { id: 'novelty-disposition', name: 'Novelty disposition', from: null, tier: 'T2', does: 'rule on whether a state outside the envelope was new or the instrument was broken — the disposition a re-run cannot discharge' },
];

/** Which capabilities a mode requires staffed. */
export const CAPABILITY_REQUIREMENT = {
  A: ['instrument-review', 'judgment-review'],
  B: ['instrument-review', 'judgment-review', 'evidence-acquisition'],
  C: ['instrument-review', 'governance-hold', 'novelty-disposition'],
  '0': ['instrument-review'],
};

/**
 * Translate the pair into capacity.
 *
 * Two quantities, because "how much" and "how varied" are different questions
 * and a single number answers neither:
 *
 *   INTENSITY        review slots per cycle — scales with momentum and with
 *                    turbulence, and monotone in both
 *   DIVERSIFICATION  the share of the capability portfolio that must be staffed
 *                    — scales with turbulence and with novelty
 *
 * Plus the quantity most resource models omit and novelty most needs:
 *
 *   RESERVE          capacity held UNALLOCATED. Novelty does not demand more
 *                    capacity; it demands capacity that is not already spoken
 *                    for, and a model that only outputs intensity would answer
 *                    "halt" with "spend nothing".
 */
export function allocate(stl, options = {}) {
  const D = { ...RAM_DEFAULTS, ...options };
  const modeId = stl && stl.mode ? stl.mode.id : '0';
  const M = stl && typeof stl.momentum === 'number' ? stl.momentum : 0;
  const H = stl && typeof stl.turbulence === 'number' ? stl.turbulence : 0;

  // Unlicensed: there is no projection, so there is no pre-positioning to do.
  // The model returns the standing plan rather than inventing demand for a
  // forecast nobody made.
  const licensed = modeId !== '0';
  const novelty = modeId === 'C' ? 'novel' : 'inside';

  const required = CAPABILITY_REQUIREMENT[modeId] || CAPABILITY_REQUIREMENT['0'];
  const noveltyLoad = modeId === 'C' ? D.perNovelty : 0;
  const slots = licensed
    ? D.baseSlots + D.perMomentum * Math.max(0, M) + D.perTurbulence * Math.max(0, H) + noveltyLoad
    : D.baseSlots;
  const cents = Math.round(slots * 100) / 100;

  // The reserve comes out of the slots, not on top of them: a reserve that is
  // added is a reserve that only exists when someone is being generous.
  const reserveShare = Math.min(D.reserveCeiling, D.reserveShare[novelty] === undefined ? 0 : D.reserveShare[novelty]);
  const reserveSlots = Math.round(cents * reserveShare * 100) / 100;

  const portfolio = CAPABILITIES.length;
  const diversification = required.length / portfolio;

  return {
    schema: RAM_SCHEMA_ID,
    mode: modeId,
    licensed,
    unit: 'review slots per cycle, where 1.0 is the standing plan\'s load',
    intensity: {
      slotsPerCycle: cents,
      multiple: Math.round((cents / D.baseSlots) * 100) / 100,
      fromMomentum: licensed ? Math.round(D.perMomentum * Math.max(0, M) * 100) / 100 : 0,
      fromTurbulence: licensed ? Math.round(D.perTurbulence * Math.max(0, H) * 100) / 100 : 0,
      fromNovelty: noveltyLoad,
      monotoneIn: ['momentum', 'turbulence', 'novelty'],
    },
    diversification: {
      required: required.map((id) => CAPABILITIES.find((c) => c.id === id)).filter(Boolean),
      share: Math.round(diversification * 1000) / 1000,
      portfolio,
      other: CAPABILITIES.filter((c) => !required.includes(c.id)).map((c) => c.id),
    },
    reserve: {
      share: reserveShare,
      slots: reserveSlots,
      unallocated: reserveShare > 0,
      why: reserveShare > 0
        ? 'Capacity that is already committed cannot answer a state the envelope does not cover. The reserve is held back before the cycle, not found during it.'
        : 'No novelty signal, so no capacity is held back. The reserve is not a buffer against ordinary variance; turbulence is met with evidence, not slack.',
    },
    /**
     * What the number is not. Resource models are read as budgets, and a budget
     * is a claim about money.
     */
    notPricedIn: 'money',
    bound: 'These are capacity units normalised to the standing plan, not a budget, a headcount or a price. The model says how much of the existing response portfolio the next cycle demands; converting it to money requires a wage and a contract the system does not hold.',
    standing: !licensed
      ? 'Unlicensed: the standing plan\'s load is returned unchanged, because there is no projection to pre-position against.'
      : `Mode ${modeId}: ${cents} slots per cycle (${Math.round((cents / D.baseSlots) * 100) / 100}× the standing plan), ${required.length} of ${portfolio} capabilities staffed, ${Math.round(reserveShare * 100)}% held unallocated.`,
  };
}

/** Verify the resource model. */
export function verifyRAM(ram) {
  const errors = [];
  if (!ram || typeof ram !== 'object') return ['ram: expected an object'];
  if (ram.schema !== RAM_SCHEMA_ID) errors.push(`ram: schema is ${ram.schema}, expected ${RAM_SCHEMA_ID}`);
  if (!ram.intensity || typeof ram.intensity.slotsPerCycle !== 'number') errors.push('ram: no intensity');
  if (!ram.diversification || !Array.isArray(ram.diversification.required)) errors.push('ram: no diversification');
  if (!ram.reserve || typeof ram.reserve.share !== 'number') errors.push('ram: no reserve — novelty is met with slack or it is not met');
  // The one thing this model may never do.
  if (ram.notPricedIn !== 'money') errors.push('ram: the model must state that it does not price capacity in money');
  if (/[$£€]|\bprice\b|budget of|cost per head/i.test(JSON.stringify(ram.intensity) + JSON.stringify(ram.reserve))) {
    errors.push('ram: the model prices capacity in money — a schema cannot hold a wage');
  }
  if (!ram.bound) errors.push('ram: no bound');
  // Mode C without a reserve is a halt that frees capacity it then cannot use.
  if (ram.mode === 'C' && !(ram.reserve.share > 0)) errors.push('ram: a novelty halt with no unallocated reserve cannot answer the state it halted for');
  // Diversification must be a share of a declared portfolio.
  if (ram.diversification.share < 0 || ram.diversification.share > 1) errors.push('ram: diversification is not a share');
  if (!(ram.diversification.portfolio === CAPABILITIES.length)) errors.push('ram: the portfolio is not the declared capability set');
  return errors;
}

/* ────────────────────────────────────────────────────────────────────────
 * THE SYSTEMIC FEEDBACK HOOK
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * The two ledgers.
 *
 * The distinction is the whole mechanism. A projection is judged by whether the
 * observation landed in its band; an action is judged by whether the goal was
 * reached. Merging them is how a forecasting system starts grading itself on
 * outcomes it influenced — and, worse, how it starts preferring actions it can
 * predict over actions that matter.
 */
export const LEDGERS = {
  calibration: {
    question: 'did the observation land inside the band the projection quoted?',
    feeds: 'the envelope, and only the envelope',
    mayBeAutomatic: true,
    why: 'A landed observation is a fact about a reference class. Nothing chose it, so nothing has to ratify it.',
  },
  outcome: {
    question: 'did the action achieve the goal the decision-maker registered before acting?',
    feeds: 'the strategy layer and the record, never the envelope',
    mayBeAutomatic: false,
    why: 'An outcome is partly caused by the action that followed the advice. Feeding it to the envelope teaches the model to be good at the actions it recommended.',
  },
};

export const SFH_DEFAULTS = {
  /** A calibration record needs this many landed projections before it can speak. */
  minCalibrationRecords: 4,
  /** The coverage the band claims. */
  nominalCoverage: 0.95,
  /** Coverage below this, over enough records, forces a re-declaration. */
  coverageFloor: 0.8,
};

/**
 * Register an action BEFORE it is taken.
 *
 * Feedback without pre-registration is hindsight: whatever happened becomes the
 * thing that was predicted. Three fields are required and none of them can be
 * filled in afterwards, because the record is what the outcome will be judged
 * against.
 */
export function registerAction({ actId, mode, prediction, intendedGoal, deadlineCycles = 1, operator = null } = {}) {
  const errors = [];
  if (!actId) errors.push('sfh: an action record needs an id');
  if (!MODE_BY_ID[mode]) errors.push(`sfh: mode "${mode}" is not a declared mode`);
  if (mode === '0') errors.push('sfh: no action may be registered under an unlicensed mode — there is no projection to act on');
  if (!prediction || typeof prediction.lower !== 'number' || typeof prediction.upper !== 'number') {
    errors.push('sfh: the prediction (a band) must be recorded before the action, or the band will be reconstructed after it');
  }
  if (!intendedGoal) errors.push('sfh: an action with no stated goal cannot succeed or fail, only happen');
  if (!operator) errors.push('sfh: an action with no operator has nobody to learn from');
  if (errors.length) return { status: 'REJECTED', errors };

  return {
    schema: SFH_SCHEMA_ID,
    kind: 'action',
    status: 'REGISTERED',
    actId,
    mode,
    prediction: { lower: prediction.lower, upper: prediction.upper },
    intendedGoal,
    deadlineCycles,
    operator,
    registeredAt: 'before-acting',
    /** The field that makes the record a test rather than a note. */
    falsifier: `if the observation at cycle ${deadlineCycles} falls outside [${prediction.lower}, ${prediction.upper}], the projection that licensed this action was wrong as stated`,
  };
}

/**
 * Close the loop on one cycle.
 *
 * `intervened` is the load-bearing field: an observation taken while the system
 * was under an action is not a natural reading of the system, and putting it in
 * the fit makes the projection predict its own consequences. This is N2
 * (reflexivity) arriving in the code for the first time, and the guard is that
 * the intervened cycle is reported, never fitted.
 */
export function observeCycle({ action = null, observed, expected = null } = {}) {
  if (!observed || typeof observed.mu !== 'number') {
    return { schema: SFH_SCHEMA_ID, kind: 'observation', status: 'NO_OBSERVATION', why: 'the cycle carried no measured signal, so nothing can be compared' };
  }
  const mu = observed.mu;
  const intervened = !!(action && action.status === 'REGISTERED');
  const insideBand = action ? mu >= action.prediction.lower && mu <= action.prediction.upper : null;

  let outcome = null;
  if (action && expected && typeof expected.target === 'number') {
    const reachable = (expected.direction || 'up') === 'up' ? mu >= expected.target : mu <= expected.target;
    outcome = { target: expected.target, direction: expected.direction || 'up', reached: reachable };
  } else if (action) {
    // An action with no registered target still has a judgement: the band was
    // a claim about the next cycle, and the observation either supports it or
    // does not. Leaving the field null made every untargeted action read as
    // "outcome unknown" when what it actually lacked was a GOAL, not a result.
    outcome = {
      target: null,
      reached: insideBand,
      basis: 'the projection band, because the action registered no separate goal',
      note: 'a goal is the sharper test; the band is the one the action was licensed by, and it is used here so an untargeted action is not silently exempt from judgement',
    };
  }

  return {
    schema: SFH_SCHEMA_ID,
    kind: 'observation',
    status: 'OBSERVED',
    observed: mu,
    intervened,
    calibration: action ? { insideBand, band: action.prediction, residual: round(mu - (action.prediction.lower + action.prediction.upper) / 2) } : null,
    outcome,
    /** Which ledger this record may enter, and which it may not. */
    ledgers: action
      ? { calibration: true, outcome: outcome !== null }
      : { calibration: false, outcome: false },
    refitEligible: !intervened,
    why: intervened
      ? 'The cycle was observed while an action taken under a projection was in force, so it is a reading of the system under that action. It is reported and excluded from the fit: fitting it would make the next projection forecast its own consequences.'
      : 'The cycle was observed without an action in force, so it is a natural reading of the reference class and is eligible for the fit.',
  };
}

/**
 * The calibration ledger.
 *
 * What it may do: measure whether the band means what it says. What it may NOT
 * do: tune the band. Refitting is not a parameter — a wider band fitted to
 * observed misses would be a model learning to be vaguer, which is the failure
 * mode of every self-scoring forecaster. Coverage outside the floor therefore
 * raises a RE-DECLARATION for ratification, not an adjustment.
 */
export function calibrationLedger(records, { defaults = SFH_DEFAULTS } = {}) {
  const D = { ...SFH_DEFAULTS, ...defaults };
  const scored = records.filter((r) => r.kind === 'observation' && r.calibration && typeof r.calibration.insideBand === 'boolean');
  const landed = scored.filter((r) => r.calibration.insideBand).length;
  const n = scored.length;
  const coverage = n ? landed / n : null;
  const enough = n >= D.minCalibrationRecords;

  const verdict = !n ? 'NO_RECORDS'
    : !enough ? 'INSUFFICIENT'
      : coverage >= D.nominalCoverage ? 'CALIBRATED'
        : coverage >= D.coverageFloor ? 'DEGRADED'
          : 'BREACHED';

  return {
    schema: SFH_SCHEMA_ID,
    kind: 'calibration',
    records: n,
    landed,
    coverage: coverage === null ? null : Math.round(coverage * 1000) / 1000,
    nominal: D.nominalCoverage,
    floor: D.coverageFloor,
    sufficient: enough,
    verdict,
    /** The only channel by which calibration may change the envelope. */
    action: verdict === 'BREACHED' || verdict === 'DEGRADED'
      ? {
        kind: 'RE_DECLARATION',
        route: 'T3',
        who: 'oversight-body',
        what: 'the envelope must be re-declared — a wider band, a narrower scope, or an explicit statement that the one-cycle horizon is too long for this series',
        whyNotAnAdjustment: 'fitting the band to its own misses is a model learning to be vaguer; coverage is evidence that a declaration was wrong, not a parameter that may be tuned',
        requiresRatification: true,
      }
      : null,
    bound: 'Coverage is measured over projections that were CHECKED, not over all projections issued. A band that is never tested looks calibrated forever, and the honest denominator is the number of cycles that were observed and compared.',
  };
}

/**
 * The outcome ledger.
 *
 * Kept separate and structurally unable to reach the envelope. An action that
 * worked is evidence about the strategy; it is not evidence about the model,
 * because the model was not what acted.
 */
export function outcomeLedger(records) {
  const scored = records.filter((r) => r.outcome);
  const reached = scored.filter((r) => r.outcome.reached).length;
  const n = scored.length;
  return {
    schema: SFH_SCHEMA_ID,
    kind: 'outcome',
    records: n,
    reached,
    rate: n ? Math.round((reached / n) * 1000) / 1000 : null,
    /** Enforced by the verifier, not by convention. */
    feedsEnvelope: false,
    why: 'A successful action is partly caused by the action. Rewarding the forecast for it teaches the model to prefer the actions it can predict over the actions that matter, and that is the one bias a forecasting layer cannot detect from the inside.',
    /** What it MAY do. */
    feeds: ['which modes were followed', 'which capabilities were actually used', 'which goals were reachable'],
    bound: 'This is not a score of the decision-maker and not a measure of the system\'s accuracy. It is a record of whether registered goals were reached after actions the strategy licensed.',
  };
}

/** Verify the feedback hook. */
export function verifySFH(sfh) {
  const errors = [];
  if (!sfh || typeof sfh !== 'object') return ['sfh: expected an object'];
  if (![SFH_SCHEMA_ID].includes(sfh.schema) && sfh.schema !== STL_SCHEMA_ID) errors.push(`sfh: schema is ${sfh.schema}`);
  if (sfh.kind === 'calibration') {
    if (sfh.action && sfh.action.requiresRatification !== true) errors.push('sfh: a calibration failure acted on without ratification is an automatic widening');
    if (sfh.action && !sfh.action.whyNotAnAdjustment) errors.push('sfh: the calibration response does not say why it is a re-declaration rather than an adjustment');
    if (!sfh.bound) errors.push('sfh: calibration with no bound');
  }
  if (sfh.kind === 'outcome') {
    if (sfh.feedsEnvelope !== false) errors.push('sfh: the outcome ledger must not feed the envelope');
    if (!sfh.why) errors.push('sfh: the outcome ledger does not say why it is separated');
  }
  if (sfh.kind === 'observation') {
    if (sfh.intervened === true && sfh.refitEligible === true) errors.push('sfh: an intervened cycle declared eligible for the fit — the projection would learn to predict its own consequences');
    if (sfh.intervened === false && sfh.refitEligible !== true) errors.push('sfh: a natural cycle declared ineligible');
    if (!sfh.why) errors.push('sfh: an observation does not state which ledger it may enter');
  }
  if (sfh.kind === 'action') {
    if (!sfh.prediction) errors.push('sfh: an action registered without its prediction');
    if (!sfh.falsifier) errors.push('sfh: an action registered without a falsifier');
    if (sfh.mode === '0') errors.push('sfh: an action registered under an unlicensed mode');
  }
  return errors;
}

/**
 * The reference-class update.
 *
 * This is the answer to "how does the successful action refine the OLS fit".
 * The honest answer is that it does not, directly: the fit refines itself when a
 * natural cycle enters, and an intervened cycle is not natural. What the loop
 * actually does is (a) extend the class with natural cycles, (b) quarantine the
 * intervened ones with their reason, and (c) route calibration failures to a
 * re-declaration. Each of the three is a different mechanism because they are
 * different claims.
 */
export function referenceClassUpdate({ cycles = [], records = [], defaults = SFH_DEFAULTS } = {}) {
  const natural = cycles.filter((c) => c.refitEligible !== false);
  const quarantined = cycles.filter((c) => c.refitEligible === false);
  const ledger = calibrationLedger(records, { defaults });
  return {
    schema: SFH_SCHEMA_ID,
    kind: 'reference-class',
    fit: {
      cyclesUsed: natural.length,
      note: 'the fit is not tuned; it is recomputed over the natural cycles every time the class grows. A slope is not a parameter and has no range.',
    },
    quarantined: {
      count: quarantined.length,
      reason: 'observed under an action licensed by the projection, so excluded from the fit and retained in the record',
      cycles: quarantined.map((c) => c.cycle || c.observed || null),
    },
    calibration: ledger,
    incidence: {
      note: 'the FTX incidence vector needs no update mechanism: the next cycle\'s active-deficit set is observed, not chosen. The shear is recomputed from it, and a cycle under an action is quarantined from the fit for the same reason as the slope.',
      automatic: true,
    },
    /** The three routes, and the one thing that does not have one. */
    closes: [
      { id: 'F1', what: 'natural cycles extend the class', how: 'automatic, no ratification' },
      { id: 'F2', what: 'intervened cycles are quarantined', how: 'automatic, and the quarantine is visible' },
      { id: 'F3', what: 'a calibration failure re-declares the envelope', how: 'proposal → ratification; never an automatic widening' },
    ],
    doesNotClose: 'a successful action does not improve the forecast. That is not a missing mechanism; it is the mechanism.',
    bound: 'The loop closes on the FORECAST, not on the world. What improves is the accuracy of the statements the system makes about its own measurements — never its knowledge of what an action would cause.',
  };
}

/* ────────────────────────────────────────────────────────────────────────
 * ASSEMBLY
 * ──────────────────────────────────────────────────────────────────────── */

/** Everything, from an L5 layer and the assignment it came from. */
export function buildSTL({ exe, nd = null, dam = null, records = [] } = {}) {
  const stl = triangulate({ exe, nd, dam });
  const ram = allocate(stl);
  const sfh = referenceClassUpdate({ cycles: [], records });
  const problems = [...verifySTL(stl), ...verifyRAM(ram)];
  return {
    schema: STL_SCHEMA_ID,
    level: 'S',
    stl,
    ram,
    sfh,
    ledgers: LEDGERS,
    dimensionalNote: DIMENSIONAL_NOTE,
    modes: [...MODES, UNLICENSED],
    standing: stl.mode.id === '0'
      ? 'Unlicensed: no mode, no plan change, and the standing load returned unchanged.'
      : `Mode ${stl.mode.id} ${stl.mode.name} — ${ram.intensity.slotsPerCycle} slots per cycle across ${ram.diversification.required.length} capabilities.`,
    admissible: problems.length === 0,
  };
}

/** A text rendering. */
export function stlBrief(s) {
  const L = [];
  const { stl, ram } = s;
  L.push(`STL ${STL_SCHEMA_ID} — ${stl.mode.id} ${stl.mode.name}`);
  L.push(`  momentum ${stl.momentum === null ? '—' : stl.momentum}   turbulence ${stl.turbulence === null ? '—' : stl.turbulence}   Δ ${stl.delta === null ? '—' : stl.delta} (margin ${stl.margin})`);
  L.push(`  premise: ${stl.mode.premise}`);
  L.push('  permitted:');
  for (const p of stl.permitted) L.push(`     · ${p}`);
  L.push(`  do not: ${stl.mode.doNot}`);
  L.push(`  fusion: ${stl.fusion}`);
  if (stl.gates.length) for (const g of stl.gates) L.push(`     gate  ${g.id} ${g.grade} → ${g.authority}`);
  L.push(`  bound: ${stl.bound}`);
  L.push('');
  L.push(`RAM ${RAM_SCHEMA_ID} — ${ram.intensity.slotsPerCycle} slots/cycle (${ram.intensity.multiple}× standing)`);
  L.push(`  intensity        +${ram.intensity.fromMomentum} momentum, +${ram.intensity.fromTurbulence} turbulence`);
  L.push(`  diversification  ${ram.diversification.required.length}/${ram.diversification.portfolio} capabilities: ${ram.diversification.required.map((c) => c.id).join(', ')}`);
  L.push(`  reserve          ${Math.round(ram.reserve.share * 100)}% (${ram.reserve.slots} slots) unallocated`);
  L.push(`  not priced in    ${ram.notPricedIn}`);
  L.push('');
  L.push(`SFH ${SFH_SCHEMA_ID} — two ledgers, and the one thing that does not close`);
  L.push(`  calibration → ${s.sfh.calibration.verdict}${s.sfh.calibration.coverage === null ? '' : ' (' + s.sfh.calibration.coverage + ' coverage)'}`);
  L.push(`  ${s.sfh.doesNotClose}`);
  return L.join('\n');
}

/* ────────────────────────────────────────────────────────────────────────
 * THE LOOP CLOSES THROUGH GOVERNANCE, NOT AROUND IT
 * ──────────────────────────────────────────────────────────────────────── */

/**
 * Turn a calibration failure into a FLIP step.
 *
 * The feedback hook's third route (F3) is "a calibration failure re-declares the
 * envelope". That sentence has to resolve to a real mechanism or it is a promise
 * the architecture does not keep, so this function produces the exact arguments
 * `propose()` requires:
 *
 *   `exe.horizonCycles` — a bounded, ratifiable registry entry (range [0.5, 2]),
 *   proposed only in the direction the ledger supports, with the ledger's own
 *   counts as its evidence.
 *
 * Two refusals are built in. A calibration ledger that is not `sufficient` may
 * not propose anything, because four checks are the floor at which coverage is a
 * measurement rather than an anecdote. And there is no proposal that WIDENS the
 * band: the only responses are a shorter horizon, a narrower scope, or a
 * statement that one cycle is too long for this series — all of which are
 * re-declarations and none of which is an adjustment fitted to the misses.
 */
export function recalibrationProposal(ledger, { operator = null, role = 'oversight-body', currentHorizon = EXE_DEFAULTS.horizonCycles } = {}) {
  if (!ledger || ledger.kind !== 'calibration') return { ok: false, reason: 'sfh: a calibration ledger is required' };
  if (ledger.sufficient !== true) {
    return {
      ok: false,
      reason: `sfh: ${ledger.records} checked projection(s) is below the floor of ${SFH_DEFAULTS.minCalibrationRecords}; coverage over fewer is an anecdote, and an anecdote may not move a parameter`,
    };
  }
  if (ledger.verdict === 'CALIBRATED') {
    return { ok: false, reason: `sfh: coverage ${ledger.coverage} meets the nominal ${ledger.nominal}; there is nothing to re-declare, and proposing a change anyway would be a change looking for a reason` };
  }
  // The direction is the ledger's, not the proposer's: under-coverage shortens
  // the reach. A wider band is not on the menu at any coverage.
  const to = Math.max(0.5, Math.min(currentHorizon, currentHorizon / 2));
  return {
    ok: true,
    propose: {
      operator,
      role,
      deficit: 'D3',
      parameter: 'exe.horizonCycles',
      to,
      rationale: `calibration coverage ${ledger.coverage} against a nominal ${ledger.nominal} over ${ledger.records} checked projections; the one-cycle horizon claims more than the reference class delivers`,
      evidence: [`sfh:calibration:${ledger.records}:${ledger.landed}`],
    },
    direction: 'shorter',
    notAnAdjustment: 'the band is not widened to fit its own misses; the reach is shortened so the next band is quoted over evidence that exists',
    requiresRatification: true,
  };
}
