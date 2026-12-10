/**
 * Scalarverse — Dynamic Scaling Module (DSM).
 *
 * TSF is dimensionless. Turning it into a currency figure requires a scale
 * factor S — units of value per unit of index — and S comes from outside this
 * system. The DSM's entire job is to accept S, refuse the ones that cannot be
 * justified, rate how strongly the rest are supported, and hand back a scale
 * that carries its own provenance.
 *
 * ── Why this module is strict ─────────────────────────────────────────────
 *
 * A scale factor is the single point where a measurement becomes a claim about
 * money. It is also the easiest thing in the entire pipeline to fabricate: a
 * bare number with a currency label looks exactly like a researched one. Every
 * check here exists because of that asymmetry.
 *
 *   · No provenance  → refused. A number with no stated method is not a scale,
 *                      it is an assertion.
 *   · Stale          → refused. A historical average from an unstated epoch is
 *                      a number about a market that may no longer exist.
 *   · Negative       → refused. The index is signed; S is a magnitude.
 *   · No currency    → refused. "1000" is not a value.
 *   · n < 2 samples  → S_conf cannot be estimated, only asserted; refused.
 *
 * ── S_conf ────────────────────────────────────────────────────────────────
 *
 * The confidence that a given S is supported by external data, in [0,1]:
 *
 *   S_conf = ( p_prov · p_fresh · p_disp · p_agree )^(1/4)
 *
 *   p_prov   provenance: documented method + resolvable source + archive
 *   p_fresh  freshness:  exp(−age / halfLife), per-source half-life
 *   p_disp  stability:   1 / (1 + CV) over the source's own raw samples
 *   p_agree  agreement:  1 − spread/mean across independently supplied sources
 *
 * Geometric, for the same reason DCQ is: a well-aged, well-documented source
 * whose samples disagree with itself is not a good scale, and no amount of
 * provenance should rescue it. p_agree is 1.0 when only one source is supplied
 * and is reported as *unverified agreement* rather than passed silently — a
 * single source cannot agree with itself.
 *
 * ── What S_conf is NOT ────────────────────────────────────────────────────
 *
 * It rates the SUPPORT for a scale factor. It says nothing about whether the
 * resulting currency figure is achievable, tradeable, or comparable to a
 * price. A high S_conf means "this conversion factor is well documented",
 * which is a statement about bookkeeping, not about markets.
 *
 * Schema: scalarverse.dsm/1. Spec: docs/DSM.md.
 */

export const DSM_SCHEMA_ID = 'scalarverse.dsm/1';

export const DSM_DEFAULTS = {
  /** Minimum S_conf for a scale to be usable at all. */
  minConfidence: 0.45,
  /** Age beyond this many half-lives is stale regardless of provenance. */
  maxHalfLives: 4,
  /** Sources must agree within this relative spread to score full agreement. */
  agreementTolerance: 0.35,
  /** Total weight ceiling for any single source, mirroring RADV's water-filling. */
  maxSourceShare: 0.70,
};

/**
 * Known scale definitions. Each is a METHOD, not a number: the operator
 * supplies the inputs the method needs, and the method says what it would mean.
 */
export const SCALE_METHODS = {
  historicalAverage: {
    id: 'historicalAverage',
    label: 'Historical average value per index unit',
    halfLifeDays: 180,
    requires: ['value', 'samples', 'windowStart', 'windowEnd'],
    meaning: 'The mean currency value historically associated with one unit of the composite index, over a stated window.',
    weakest: 'Backward-looking. It assumes the relationship that held in the window still holds, which no part of this system tests.',
  },
  volatilityForecast: {
    id: 'volatilityForecast',
    label: 'Volatility-scaled forecast',
    halfLifeDays: 30,
    requires: ['value', 'samples', 'windowStart', 'windowEnd'],
    meaning: 'A forward scale derived from a volatility model applied to the same index.',
    weakest: 'A forecast, not an observation. Its own error is not visible in the samples it reports.',
  },
  adversaryProxy: {
    id: 'adversaryProxy',
    label: 'Adversary proxy (observed extraction rate)',
    halfLifeDays: 14,
    requires: ['value', 'samples', 'windowStart', 'windowEnd'],
    meaning: 'Value per index unit inferred from observed adversarial behaviour — what extraction actually realised, not what was modelled.',
    weakest: 'Observes the adversary, so it is always at least one step behind, and it measures realised extraction only.',
  },
};

export const SCALE_METHOD_IDS = Object.keys(SCALE_METHODS);

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Relative dispersion of a sample set: sd / |mean|. */
function coefficientOfVariation(samples) {
  const arr = samples.filter((x) => Number.isFinite(x));
  if (arr.length < 2) return null;
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  if (Math.abs(mean) < 1e-12) return null;
  const varr = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(varr) / Math.abs(mean);
}

/**
 * Validate one proposed scale. Returns { ok, errors, factors } — never throws on
 * bad input, because a rejected scale must be reportable, not fatal.
 */
export function validateScale(input, { now = Date.now(), D = DSM_DEFAULTS } = {}) {
  const errors = [];
  const warnings = [];
  if (!input || typeof input !== 'object') return { ok: false, errors: ['scale: expected an object'], warnings: [] };

  const method = SCALE_METHODS[input.method];
  if (!method) {
    errors.push(`method: "${input.method}" is not a known scale definition (${SCALE_METHOD_IDS.join(', ')})`);
  }
  const value = Number(input.value);
  if (!Number.isFinite(value)) errors.push('value: must be a finite number');
  else if (value <= 0) errors.push('value: must be positive — the index is signed, the scale is a magnitude');
  if (!input.currency || typeof input.currency !== 'string' || input.currency.length < 2) {
    errors.push('currency: a value without a currency is not a value');
  }
  if (!Array.isArray(input.samples) || input.samples.length < 2) {
    errors.push('samples: at least two raw observations are needed to estimate stability');
  }
  for (const field of ['source', 'method_doc']) {
    if (!input[field] || String(input[field]).trim().length < 3) {
      errors.push(`${field}: required — an undocumented scale is an assertion`);
    }
  }
  if (!input.windowStart || !input.windowEnd) errors.push('window: windowStart and windowEnd are required');
  else {
    const a = Date.parse(input.windowStart);
    const b = Date.parse(input.windowEnd);
    if (Number.isNaN(a) || Number.isNaN(b)) errors.push('window: dates must parse');
    else if (b < a) errors.push('window: windowEnd precedes windowStart');
    else if (b > now + 86400000) warnings.push('window: ends in the future; freshness computed from windowEnd');
  }

  if (errors.length) return { ok: false, errors, warnings, method };

  const ref = Date.parse(input.windowEnd);
  const ageDays = Math.max(0, (now - ref) / 86400000);
  const halfLives = ageDays / method.halfLifeDays;
  if (halfLives > D.maxHalfLives) {
    errors.push(`freshness: ${ageDays.toFixed(0)} days is ${halfLives.toFixed(1)} half-lives old (max ${D.maxHalfLives}) — the relationship it encodes may no longer exist`);
    return { ok: false, errors, warnings, method };
  }

  const cv = coefficientOfVariation(input.samples);
  const pProv = clamp(
    0.4 * (input.method_doc ? 1 : 0) + 0.3 * (input.source ? 1 : 0) + 0.3 * (input.archive ? 1 : 0),
    0, 1,
  );
  if (!input.archive) warnings.push('archive: no archived copy of the source; the scale cannot be re-verified later');
  const pFresh = Math.exp(-halfLives);
  const pDisp = cv === null ? 0.5 : 1 / (1 + cv);
  if (cv !== null && cv > 1) warnings.push(`samples: dispersion ${cv.toFixed(2)} — the source disagrees with itself`);

  return {
    ok: true,
    method,
    errors, warnings,
    factors: {
      provenance: Number(pProv.toFixed(4)),
      freshness: Number(pFresh.toFixed(4)),
      stability: Number(pDisp.toFixed(4)),
      dispersion: cv === null ? null : Number(cv.toFixed(4)),
    },
    ageDays: Number(ageDays.toFixed(1)),
    halfLives: Number(halfLives.toFixed(3)),
    /** Agreement is filled in across sources by combineScales(). */
  };
}

/**
 * Combine independently supplied scales into one effective S.
 *
 * A single source is allowed but never scores full confidence: it cannot agree
 * with anything, so `p_agree` is 0.6 (an explicitly unverified middle value)
 * rather than 1.0, and the result is labelled `agreement: 'unverified'`.
 *
 * Across sources, S_eff is a WEIGHTED GEOMETRIC mean — the same anti-rescue
 * logic used for DCQ. A source that is clear about its own unreliability
 * (poor stability) drags the combination down rather than being outvoted.
 */
export function combineScales(scales, { now = Date.now(), D = DSM_DEFAULTS } = {}) {
  const validations = scales.map((s) => ({ input: s, ...validateScale(s, { now, D }) }));
  const good = validations.filter((v) => v.ok);

  const rejected = validations
    .filter((v) => !v.ok)
    .map((v) => ({ method: v.input && v.input.method, value: v.input && v.input.value, errors: v.errors }));

  if (!good.length) {
    return {
      schema: DSM_SCHEMA_ID,
      ok: false,
      usable: false,
      confidence: 0,
      rejected,
      reason: rejected.length
        ? `All ${rejected.length} proposed scale(s) were rejected: ${rejected[0].errors[0]}`
        : 'No scale factors were supplied. The index cannot become a currency figure without one.',
      warnings: [],
    };
  }

  // Agreement across accepted sources, measured on the VALUES.
  const values = good.map((g) => Number(g.input.value));
  const meanValue = values.reduce((a, b) => a + b, 0) / values.length;
  const spread = values.length > 1
    ? (Math.max(...values) - Math.min(...values)) / meanValue
    : null;
  const pAgree = spread === null
    ? 0.6
    : clamp(1 - spread / D.agreementTolerance, 0.05, 1);

  // Weights: provenance × freshness × stability, then water-filled to the cap.
  const raw = good.map((g) => g.factors.provenance * g.factors.freshness * g.factors.stability);
  const totalRaw = raw.reduce((a, b) => a + b, 0) || 1;
  let weights = raw.map((w) => w / totalRaw);
  if (weights.length > 1) {
    for (let pass = 0; pass < 3; pass++) {
      const over = weights.map((w, i) => (w > D.maxSourceShare ? i : -1)).filter((i) => i >= 0);
      if (!over.length) break;
      for (const i of over) weights[i] = D.maxSourceShare;
      const free = weights.map((_, i) => i).filter((i) => !over.includes(i));
      const budget = 1 - over.length * D.maxSourceShare;
      const asked = free.reduce((a, i) => a + weights[i], 0);
      for (const i of free) weights[i] = asked > 1e-12 ? budget * (weights[i] / asked) : budget / free.length;
    }
  }

  // Weighted geometric mean — never a weighted sum. log-space, sign-safe.
  let logSum = 0;
  for (let i = 0; i < good.length; i++) logSum += weights[i] * Math.log(Math.max(1e-9, values[i]));
  const effective = Math.exp(logSum);

  const pProv = good.reduce((a, g, i) => a + weights[i] * g.factors.provenance, 0);
  const pFresh = good.reduce((a, g, i) => a + weights[i] * g.factors.freshness, 0);
  const pDisp = good.reduce((a, g, i) => a + weights[i] * g.factors.stability, 0);

  const confidence = Math.pow(
    Math.max(1e-9, pProv) * Math.max(1e-9, pFresh) * Math.max(1e-9, pDisp) * Math.max(1e-9, pAgree),
    0.25,
  );

  const warnings = good.flatMap((g) => g.warnings);
  if (spread === null) warnings.push('agreement: only one source supplied — cross-source agreement is unverified and scored at 0.6, not 1.0');
  if (spread !== null && spread > D.agreementTolerance) {
    warnings.push(`agreement: sources disagree by ${(spread * 100).toFixed(0)}% relative, beyond the ${(D.agreementTolerance * 100).toFixed(0)}% tolerance`);
  }

  const usable = confidence >= D.minConfidence;

  return {
    schema: DSM_SCHEMA_ID,
    ok: true,
    usable,
    currency: good[0].input.currency,
    effectiveScale: Number(effective.toFixed(6)),
    confidence: Number(confidence.toFixed(4)),
    minConfidence: D.minConfidence,
    factors: {
      provenance: Number(pProv.toFixed(4)),
      freshness: Number(pFresh.toFixed(4)),
      stability: Number(pDisp.toFixed(4)),
      agreement: Number(pAgree.toFixed(4)),
      agreementBasis: spread === null ? 'unverified (single source)' : `relative spread ${(spread * 100).toFixed(1)}%`,
    },
    weights: good.map((g, i) => ({
      method: g.method.id,
      value: Number(values[i].toFixed(6)),
      weight: Number(weights[i].toFixed(4)),
      halfLives: g.halfLives,
      weakest: g.method.weakest,
    })),
    rejected,
    warnings,
    reason: usable
      ? null
      : `S_conf ${confidence.toFixed(3)} is below the ${D.minConfidence} floor: the scale is not supported well enough to carry a currency figure.`,
    interpretation: usable
      ? `Effective scale ${effective.toFixed(2)} ${good[0].input.currency}/index-unit at S_conf ${confidence.toFixed(2)}. This rates the SUPPORT for the conversion factor — not whether the resulting figure is achievable or tradeable.`
      : `Refused: ${confidence.toFixed(2)} < ${D.minConfidence}.`,
  };
}
