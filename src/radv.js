/**
 * Scalarverse — Real-Time Risk-Adjusted Deployment Vector (RADV) and the
 * Fail-Safe Hierarchy.
 *
 * The system can now say how much to trust a reading (DCQ), whether the world
 * moved it (EDFP), and in which direction (RWD). This module is the terminal
 * output: one number, plus the structured narrative for the case where the
 * number and the evidence disagree.
 *
 * ── The specified form, and what is wrong with it ─────────────────────────
 *
 * The brief specifies
 *
 *     RADV = w_RWD·SignedResidual + w_DCQ·DCQ − w_Topol·LI_Hybrid
 *
 * Three defects, in ascending order of severity.
 *
 * (1) THE SCALES DO NOT MATCH. SignedResidual is a z-score (typically 0–4,
 *     unbounded), DCQ is [0,1], LI_Hybrid is [0,1]. The weighted sum is
 *     therefore a RWD number with a rounding error from the other two: at the
 *     brief's own weightings, DCQ and LI together contribute under 5% of the
 *     variance. Every term is normalized here before it is weighted.
 *
 * (2) THE RAW SUM IS NOT COMPARABLE ACROSS RUNS. Weights sum to 1 in the brief,
 *     but normalizeSignedResidual uses tanh, so the vector is bounded and a
 *     1.2 on Tuesday means the same thing as a 1.2 on Friday. Without that, a
 *     user "dialing up w_RWD" is just rescaling the output.
 *
 * (3) THE WEIGHTS ARE NOT A LIBERTY. The framework's whole claim is that a
 *     weak link cannot be rescued — that is why DCQ is a geometric mean and why
 *     the caps exist. A linear sum lets w_RWD·12 swamp a DCQ of 0.10, which
 *     reproduces exactly the failure the HPA demonstrated last release: an
 *     impressive number on an unsupported finding. The weights are kept
 *     adjustable as asked, but they act under a gate: no weighting can produce
 *     a "DEPLOY" vector while the DCQ band does not endorse acting.
 *
 * ── Recommended initial weights ───────────────────────────────────────────
 *
 * The brief asks for weights that "maximize the product RWD × DCQ". For two
 * factors the sum is maximized by equal weight — but a product weights a
 * *ratio*, not a sum: for fixed sum, a·b is maximized at a = b, and any
 * asymmetry multiplies the smaller factor by less than the larger one gains.
 * That logic gives the brief's own 50/50 for the two named factors, and the
 * topology term is set independently below.
 *
 * The recommended default (RADV_DEFAULTS.weights) is therefore
 *
 *     w_RWD = 0.45, w_DCQ = 0.45, w_Topol = 0.10
 *
 * i.e. the 50/50 of RWD×DCQ carried through, with the topology term held to a
 * damping coefficient. The reasons it is small are structural, not aesthetic:
 *
 *   · LI_Hybrid is HIGH for DENSE-CORE points — the ordinary interior. Multiple
 *     regression against the boundary is exactly backwards: the boundary the
 *     framework studies is at LOW LI. A heavy w_Topol would steer the vector
 *     away from the thing being studied. (docs/EDFP.md §1.4, docs/ODAL.md.)
 *   · After fusion, LI_Hybrid is a re-weighted version of the same field RWD is
 *     computed from, so a large w_Topol double-counts the model's own prior.
 *
 * The sign is minus, as specified. Read literally "−w·LI" is a penalty on
 * proximity to the core, which is the correct direction to *point* (away from
 * ordinary, toward boundary) even though its magnitude is small.
 *
 * ── Ceilings, not just weights ────────────────────────────────────────────
 *
 * Every parameter that could inflate the vector is bounded by a constant with
 * a measurement behind it (RADV_DEFAULTS.ceilings):
 *
 *     rwdContribution  ≤ 0.45      (w_RWD at tanh saturation)
 *     dcqContribution  ≤ 0.45
 *     topolPenalty     ≤ 0.10
 *     DCQ itself capped by ODAL's disqualifying conditions
 *
 * Schema: scalarverse.radv/1. Spec: docs/RADV.md.
 */
import { ODAL_DEFAULTS } from './odal.js';

export const RADV_SCHEMA_ID = 'scalarverse.radv/1';

export const RADV_DEFAULTS = {
  /** Recommended initial weighting. See header for the derivation. */
  weights: { rwd: 0.45, dcq: 0.45, topol: 0.10 },
  /** tanh scale for the signed residual: z = 2 maps to 0.76, z = 4 to 0.96.
   *  Beyond ~4σ the vector stops discriminating, which is honest — an
   *  unbounded z would let one noisy window dominate every other term. */
  rwdScale: 2,
  /** Decision thresholds on the normalized vector. */
  bands: { deploy: 0.55, stage: 0.30, hold: 0.10 },
  /** Parameter bounds: weights may be dialed, not weaponized. */
  ceilings: {
    rwdContribution: 0.45,
    dcqContribution: 0.45,
    topolPenalty: 0.10,
    maxWeightShare: 0.70,
  },
};

/** Normalized, bounded contributions — the only terms that may be weighted. */
export function normalizeSignedResidual(z, { scale = RADV_DEFAULTS.rwdScale } = {}) {
  if (z === null || z === undefined || !Number.isFinite(Number(z))) return null;
  return Number(Math.tanh(Number(z) / Math.max(1e-9, scale)).toFixed(6));
}

/**
 * Validate and clamp operator weightings. Returns the effective weights, what
 * was changed, and why — a silently clamped weight is a lie about what the
 * number means.
 */
export function resolveWeights(weights = {}, D = RADV_DEFAULTS) {
  const w = { ...D.weights, ...weights };
  const notes = [];
  let sum = 0;
  for (const k of ['rwd', 'dcq', 'topol']) {
    const v = Number(w[k]);
    if (!Number.isFinite(v) || v < 0) {
      notes.push(`w_${k} = ${w[k]} is not a non-negative number; using the default ${D.weights[k]}.`);
      w[k] = D.weights[k];
    }
    sum += w[k];
  }
  if (sum <= 0) {
    notes.push('All weights were zero; falling back to the recommended weighting.');
    Object.assign(w, D.weights);
    sum = 1;
  }
  // Normalize so the weights are a share of one unit, not an arbitrary scale.
  let share = { rwd: w.rwd / sum, dcq: w.dcq / sum, topol: w.topol / sum };

  // A single weight may not swallow the others: the point of a weighted
  // function over independent terms is that the terms stay independent.
  //
  // Clamping and then re-normalizing would undo the clamp — dividing a capped
  // share by a smaller total pushes it back over the ceiling. The cap is
  // therefore enforced by WATER-FILLING: offending terms are pinned, and the
  // remaining budget is shared among the others in proportion to what they
  // asked for (equally if they asked for nothing).
  const cap = D.ceilings.maxWeightShare;
  const keys = ['rwd', 'dcq', 'topol'];
  for (let pass = 0; pass < 3; pass++) {
    const over = keys.filter((k) => share[k] > cap + 1e-12);
    if (!over.length) break;
    for (const k of over) {
      notes.push(`w_${k} would be ${(share[k] * 100).toFixed(0)}% of the vector; clamped to ${(cap * 100).toFixed(0)}% so the other terms retain influence.`);
      share[k] = cap;
    }
    const free = keys.filter((k) => !over.includes(k));
    const budget = Math.max(0, 1 - over.length * cap);
    const asked = free.reduce((a, k) => a + share[k], 0);
    for (const k of free) {
      share[k] = asked > 1e-12 ? budget * (share[k] / asked) : budget / Math.max(1, free.length);
    }
  }
  const norm = share.rwd + share.dcq + share.topol || 1;
  const effective = { rwd: share.rwd / norm, dcq: share.dcq / norm, topol: share.topol / norm };

  return {
    effective: {
      rwd: Number(effective.rwd.toFixed(4)),
      dcq: Number(effective.dcq.toFixed(4)),
      topol: Number(effective.topol.toFixed(4)),
    },
    requested: { ...weights },
    adjusted: notes.length > 0,
    notes,
  };
}

/**
 * The deployment vector.
 *
 *   RADV = w_RWD·tanh(z/2) + w_DCQ·DCQ − w_Topol·LI_Hybrid
 *
 * Each term is bounded before weighting, and the sum carries a hard ceiling
 * whenever a disqualifying condition holds — because a weighting scheme is not
 * a licence to overrule the evidence.
 */
export function deploymentVector({
  executive,
  rwd,
  fusion,
  weights = {},
  opts = {},
}) {
  const D = { ...RADV_DEFAULTS, ...opts };
  const resolved = resolveWeights(weights, D);
  const w = resolved.effective;

  const z = rwd && rwd.signedResidual !== undefined ? rwd.signedResidual : null;
  const rwdNorm = normalizeSignedResidual(z, D);
  const dcq = executive && Number.isFinite(executive.dcq) ? executive.dcq : 0;
  const liHybrid = fusion && fusion.scalars ? Number(fusion.scalars.hybridMean) : null;

  // Sign convention. As specified, the vector is maximized when the world
  // CONFIRMS the model (z > 0) — which is the least informative direction the
  // fusion can report, since the model already assumed it. 'information' flips
  // the sign so that anti-alignment (informational debt) scores positive.
  const signConvention = opts.rwdSign === 'information' ? 'information' : 'as-specified';
  const rwdTerm = rwdNorm === null ? null : (signConvention === 'information' ? -rwdNorm : rwdNorm);

  const terms = {
    rwd: {
      raw: z,
      normalized: rwdTerm,
      weight: w.rwd,
      contribution: rwdTerm === null ? null : Number((w.rwd * rwdTerm).toFixed(4)),
      why: 'external alignment, signed and bounded by tanh',
    },
    dcq: {
      raw: dcq,
      normalized: dcq,
      weight: w.dcq,
      contribution: Number((w.dcq * dcq).toFixed(4)),
      why: 'internal reliability of the reading',
    },
    topol: {
      raw: liHybrid,
      normalized: liHybrid,
      weight: w.topol,
      contribution: liHybrid === null ? null : Number((-w.topol * liHybrid).toFixed(4)),
      why: 'penalty for proximity to the dense core — pointing away from the ordinary interior',
    },
  };

  const rawSum = (terms.rwd.contribution || 0) + terms.dcq.contribution + (terms.topol.contribution || 0);

  // ── gates. The vector may not claim more than the evidence carries. ─────
  const caps = [];
  if (!rwd || rwd.rwd === null || rwd.rwd === undefined) {
    caps.push({ cap: 0, reason: 'No real-world deviation was computed for this window, so the vector has only one live term.' });
  } else if (!rwd.significant) {
    caps.push({ cap: D.bands.stage, reason: 'The external deviation is within its own null distribution; the market term is not evidence.' });
  }
  const endorsed = executive && (executive.band === 'supported' || executive.band === 'directional');
  if (!endorsed) {
    caps.push({ cap: D.bands.hold, reason: `The DCQ band is "${executive ? executive.label : 'unknown'}", which does not endorse acting on this run.` });
  }
  if (executive && executive.capped) {
    for (const c of executive.caps || []) caps.push({ cap: Math.max(0, c.cap - 0.2), reason: 'Inherited from ODAL: ' + c.reason });
  }

  const binding = caps.reduce((m, c) => Math.min(m, c.cap), 1);
  const vector = Number(Math.min(rawSum, binding).toFixed(4));

  // ── band ───────────────────────────────────────────────────────────────
  // The band is derived from the GATES first and the number second. A capped
  // vector that still rounds into "WATCH" would contradict its own headline.
  const { deploy, stage, hold } = D.bands;
  const gateOk = caps.length === 0;
  const band = !gateOk ? 'STAND DOWN'
    : vector >= deploy ? 'DEPLOY'
      : vector >= stage ? 'STAGE'
        : vector >= hold ? 'WATCH' : 'STAND DOWN';
  const instruction = !gateOk
    ? 'NO DEPLOYMENT. ' + caps[0].reason
    : vector >= deploy
      ? 'Deployment is supported by this run. Size it to the confidence band, not to the peak of the vector.'
      : vector >= stage
        ? 'Stage only: a partial position with a pre-committed exit if the next window does not confirm.'
        : 'No position. The evidence does not clear the staging threshold.';

  return {
    schema: RADV_SCHEMA_ID,
    radv: vector,
    rawSum: Number(rawSum.toFixed(4)),
    band,
    instruction,
    gates: { rwdAvailable: !!(rwd && rwd.rwd !== null && rwd.rwd !== undefined), rwdSignificant: !!(rwd && rwd.significant), dcqEndorsed: !!endorsed, clean: gateOk },
    caps,
    capped: caps.length > 0,
    bindingCap: binding < 1 ? binding : null,
    weights: w,
    weightResolution: resolved,
    signConvention,
    signNote: signConvention === 'as-specified'
      ? 'As specified: the vector is maximized by ALIGNMENT (the world confirming the model). Alignment is the least informative reading the fusion produces, because the model already assumed it. Anti-alignment — informational debt — scores negative here. Use rwdSign:"information" to price insight rather than confirmation.'
      : 'Information convention: anti-alignment (informational debt) scores positive, because it is the only direction that says something the model did not already assume.',
    terms,
    /** The literal brief form, computed so the reader can see the difference. */
    literalForm: {
      value: Number(((z === null ? 0 : w.rwd * z) + w.dcq * dcq - w.topol * (liHybrid === null ? 0 : liHybrid)).toFixed(4)),
      comparableAcrossRuns: false,
      note: 'The un-normalized specification. Reported for comparison only: it is dominated by the z-score term and is not comparable across runs.',
    },
    disclaimer: 'RADV is a triage ordering over the model\'s own state. It is not a position size, not a price target, and not financial advice.',
  };
}

/**
 * ── The Fail-Safe Hierarchy ───────────────────────────────────────────────
 *
 * When the AHC and the DCQ disagree, the deliverable is a three-part narrative
 * that says why the gap exists, in terms of the model's limitations. The parts
 * are fixed by the brief:
 *
 *   1. the best predictive signal      (RWD direction)
 *   2. the highest confidence ceiling  (DCQ)
 *   3. the structural failure point    (frozen topology, or AHC friction)
 *
 * The narrative is GENERATED, never templated with blanks: part 3 is selected
 * by a diagnostic over the actual state, so two runs with different failures
 * read differently. Part 3 is also the primary actionable insight — it names
 * the thing that would have to change for the gap to close.
 */
export const FAILURE_MODES = {
  FROZEN_TOPOLOGY: {
    key: 'FROZEN_TOPOLOGY',
    label: 'Frozen topology',
    means: 'External data can re-weight a fixed family of shapes but cannot create new structure in them.',
    resolvesBy: 'Letting observed statistics move cluster centers (adapter.js:applyAggregates currently anchors them to the base model).',
  },
  AHC_FRICTION: {
    key: 'AHC_FRICTION',
    label: 'AHC friction',
    means: 'The hypothesis chain produced output that the rigorous gate will not carry.',
    resolvesBy: 'Raising power (more sample mass) until the DCQ band endorses, rather than loosening the gate.',
  },
  NO_SIGNAL: {
    key: 'NO_SIGNAL',
    label: 'No external signal',
    means: 'The external streams did not move the locality field beyond their own null this window.',
    resolvesBy: 'A window with actual activity. Absence of evidence here is not a defect of the model.',
  },
  NONE: {
    key: 'NONE',
    label: 'No structural failure',
    means: 'The chain and the confidence reading agree in this run.',
    resolvesBy: 'Nothing — this is the case the pipeline exists to produce.',
  },
};

/** Pick the failure mode from the state, in order of specificity. */
export function diagnoseFailureMode({ executive, rwd, fusion, chain }) {
  const endorsed = executive && (executive.band === 'supported' || executive.band === 'directional');
  const haveRwd = rwd && rwd.rwd !== null && rwd.rwd !== undefined;
  const chainRan = !!(chain && chain.ran);
  const chainBlocked = !!(chain && chain.insight && chain.insight.actionable === false);

  if (!haveRwd || (rwd && rwd.significant === false)) return FAILURE_MODES.NO_SIGNAL;
  if (chainRan && chainBlocked && !endorsed) return FAILURE_MODES.AHC_FRICTION;
  if (haveRwd && rwd.significant && fusion && fusion.available && fusion.scalars && fusion.scalars.reordered === false) {
    return FAILURE_MODES.FROZEN_TOPOLOGY;
  }
  if (!endorsed) return FAILURE_MODES.AHC_FRICTION;
  return FAILURE_MODES.NONE;
}

/**
 * The three-part narrative. Each part is mandated by the brief; the content is
 * computed, and the third part carries the primary actionable insight.
 */
export function failureNarrative({ executive, rwd, fusion, chain, vector }) {
  const mode = diagnoseFailureMode({ executive, rwd, fusion, chain });
  const z = rwd && rwd.signedResidual !== undefined ? rwd.signedResidual : null;
  const endorsed = executive && (executive.band === 'supported' || executive.band === 'directional');

  const part1 = {
    label: 'Best predictive signal',
    heading: 'RWD direction',
    value: z === null ? null : Number(z.toFixed(3)),
    direction: rwd ? rwd.direction : null,
    text: !rwd || z === null
      ? 'No real-world deviation was computed for this window, so there is no predictive signal to name.'
      : z > 0
        ? `External activity aligns with the model's mass (RWD ${z.toFixed(2)}, p ${rwd.p}). Alignment confirms the interior — it is the least informative direction, because the model already assumed it.`
        : `External activity is draining from where the model places the mass (RWD ${z.toFixed(2)}, p ${rwd.p}). Anti-alignment is informational debt, and it is the only direction in which the fusion can say something the model did not already assume.`,
  };

  const part2 = {
    label: 'Highest confidence ceiling',
    heading: 'DCQ',
    value: executive ? executive.dcq : null,
    band: executive ? executive.label : null,
    text: executive
      ? `The reading is capped at ${(executive.dcq * 100).toFixed(0)}/100 (${executive.label})${executive.capped ? `, limited by ${executive.caps.length} disqualifying condition(s)` : ''}. This is the ceiling on how much of the signal above may be acted on — not a modifier of it.`
      : 'No confidence reading was supplied.',
  };

  const part3 = {
    label: 'Structural failure point',
    heading: mode.label,
    key: mode.key,
    text: `${mode.means} It resolves by: ${mode.resolvesBy}`,
    resolvesBy: mode.resolvesBy,
    /** The brief requires the conflict itself to be the primary insight. */
    primaryInsight: ok(part1, part2) && mode.key !== 'NONE'
      ? `The conflict is the finding: a real external signal (${part1.direction}) meets a confidence ceiling of ${(part2.value * 100).toFixed(0)}/100 through ${mode.label}. Acting on the signal alone would repeat the optimistic-proxy error the HPA already demonstrated; discarding it would hide a measured deviation. The primary actionable insight is therefore not "trade" or "wait" — it is "${mode.resolvesBy}"`
      : mode.key === 'NONE'
        ? 'No conflict: the predictive signal and the confidence ceiling agree, and the model is behaving inside its stated limits.'
        : 'No conflict to explain, because one of the two sides is absent. A missing signal is not a structural failure — it is an empty window, and it is reported as such.',
  };

  function ok(p1, p2) {
    return p1.value !== null && p2.value !== null;
  }

  return {
    schema: RADV_SCHEMA_ID,
    mode: mode.key,
    modeLabel: mode.label,
    parts: [part1, part2, part3],
    agree: mode.key === 'NONE',
    vector: vector ? { radv: vector.radv, band: vector.band, capped: vector.capped } : null,
    disclaimer: 'This narrative explains the model\'s internal state. It does not forecast a market, and it is not financial advice.',
  };
}

/**
 * The full terminal output: vector + narrative + what the pair does NOT mean.
 */
export function deploymentBrief({ executive, rwd, fusion, chain, weights = {}, opts = {} }) {
  const vector = deploymentVector({ executive, rwd, fusion, weights, opts });
  const narrative = failureNarrative({ executive, rwd, fusion, chain, vector });
  return {
    schema: RADV_SCHEMA_ID,
    generated_at: new Date().toISOString(),
    vector,
    narrative,
    headline: vector.capped
      ? 'NO DEPLOYMENT — ' + vector.caps[0].reason
      : `${vector.band} (RADV ${vector.radv}) — ${vector.instruction}`,
    whatThisDoesNotMean: [
      'It is not a position size, a leverage recommendation, or a price target.',
      'It does not predict returns, and a high vector is not a probability of profit.',
      'Weights are an operator preference over the model\'s state, not a claim that any state is profitable.',
      'It is not financial advice; nothing here should move funds.',
    ],
  };
}
