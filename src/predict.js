/**
 * Scalarverse — PredictiveUtilityLayer (PUL): model-health early warning.
 *
 * Projects the observed Model-Error (MES) trajectory forward to estimate
 * when the SNR ranking's statistical reliability is predicted to fail,
 * and evaluates an injected perturbation scale against the manifest's
 * real ranking margins. Pure computation: no I/O, no key material, no
 * chain access — every input is caller-supplied (component boundary).
 *
 * Two independent axes, deliberately unlinked (the MES -> perturbation
 * calibration `mesToPerturbation` does not exist and is NOT simulated):
 *   timeline  — needs Threshold_Failure with V1@95% provenance + history
 *   magnitude — needs the manifest + optional perturbationScale
 *
 * Guards fail closed. Top-level statuses:
 *   OK | THRESHOLD_UNAVAILABLE | INSUFFICIENT_HISTORY | NO_FAILURE_PROJECTED
 * plus NO_BOUNDARY_MARGIN on the magnitude axis.
 */

/** Published status contract — consumers switch on these strings. */
export const PUL_STATUS = Object.freeze({
  OK: 'OK',
  THRESHOLD_UNAVAILABLE: 'THRESHOLD_UNAVAILABLE',
  INSUFFICIENT_HISTORY: 'INSUFFICIENT_HISTORY',
  NO_FAILURE_PROJECTED: 'NO_FAILURE_PROJECTED',
  NO_BOUNDARY_MARGIN: 'NO_BOUNDARY_MARGIN',
});

/** The only accepted threshold provenance (V1 failure-regime quantile). */
export const THRESHOLD_SOURCE_V1 = 'V1@95%';

export const PUL_DEFAULTS = Object.freeze({ horizonMax: 48, lowConfidenceN: 24 });

export const MAGNITUDE_VERDICT = Object.freeze({
  RELIABLE: 'RELIABLE',
  UNRELIABLE: 'UNRELIABLE',
  PENDING_V1: 'MAGNITUDE_PENDING_V1',
});

// ---------------------------------------------------------------- validation

function assertMES(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(name + ' must be a finite MES in [0, 1]');
  }
}

function assertSeries(series, name) {
  if (!Array.isArray(series)) throw new TypeError(name + ' must be an array of MES values');
  series.forEach((m, i) => assertMES(m, name + '[' + i + ']'));
}

function assertScale(scale) {
  if (typeof scale !== 'number' || !Number.isFinite(scale) || scale < 0) {
    throw new RangeError('options.perturbationScale must be a finite number >= 0');
  }
}

// ------------------------------------------------------- magnitude axis

/**
 * Real ranking margins from a descending SNR manifest (ranks 1..K, K >= 6).
 * Ordering is NOT enforced here: a non-positive gap is reported through
 * the NO_BOUNDARY_MARGIN status rather than an exception.
 */
export function computeMargins(manifest) {
  if (!Array.isArray(manifest)) {
    throw new TypeError('options.manifest must be an array of SNR values (ranks 1..K)');
  }
  if (manifest.length < 6) {
    throw new RangeError('options.manifest must contain at least ranks 1..6');
  }
  manifest.forEach((v, i) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      throw new RangeError('options.manifest[' + i + '] must be a finite SNR >= 0');
    }
  });
  const exit = manifest[4] - manifest[5];
  let minGap = Infinity;
  for (let k = 0; k < 4; k++) minGap = Math.min(minGap, manifest[k] - manifest[k + 1]);
  return { ΔSNR_exit: exit, ΔSNR_min: minGap, ε_cohort: exit, ε_pairwise: minGap };
}

function buildMagnitude(manifest, perturbationScale) {
  const m = computeMargins(manifest);
  const base = {
    ΔSNR_exit: m.ΔSNR_exit,
    ΔSNR_min: m.ΔSNR_min,
    ε_cohort: m.ε_cohort,
    ε_pairwise: m.ε_pairwise,
    perturbationScale: perturbationScale,
  };
  if (!(m.ΔSNR_exit > 0)) {
    return { ...base, status: PUL_STATUS.NO_BOUNDARY_MARGIN, verdict: null,
      reason: 'exit_gap_not_positive' };
  }
  if (perturbationScale == null) {
    return { ...base, status: 'OK', verdict: MAGNITUDE_VERDICT.PENDING_V1, reason: null };
  }
  const verdict = perturbationScale < m.ε_cohort
    ? MAGNITUDE_VERDICT.RELIABLE
    : MAGNITUDE_VERDICT.UNRELIABLE;
  return { ...base, status: 'OK', verdict, reason: null };
}

// ------------------------------------------------------------ trajectory fit

function sseOf(history, predict) {
  let sse = 0;
  for (let t = 0; t < history.length; t++) {
    const e = history[t] - predict(t);
    sse += e * e;
  }
  return sse;
}

function fitLinear(history) {
  const n = history.length;
  const tBar = (n - 1) / 2;
  const mBar = history.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0;
  for (let t = 0; t < n; t++) {
    sxx += (t - tBar) * (t - tBar);
    sxy += (t - tBar) * (history[t] - mBar);
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  const a = mBar - b * tBar;
  const sse = sseOf(history, (t) => a + b * t);
  return { model: 'linear', a, b, sse, n };
}

/** Saturating (exponential-approach) fit: M(t) = inf - (inf - M0) * rho^t. */
function fitSaturating(history) {
  const n = history.length;
  if (n < 3) return null;
  const M0 = history[0];
  const hi = Math.max(...history);
  const infGrid = [];
  for (let i = 0; i <= 24; i++) infGrid.push(hi + (1 - hi) * (i / 24));
  const rhoGrid = [];
  for (let i = 0; i < 60; i++) rhoGrid.push(0.05 + (0.999 - 0.05) * (i / 59));
  let best = null;
  for (const asymptote of infGrid) {
    for (const rho of rhoGrid) {
      const sse = sseOf(history, (t) => asymptote - (asymptote - M0) * Math.pow(rho, t));
      if (!best || sse < best.sse) best = { model: 'exponential', M0, asymptote, rho, sse, n };
    }
  }
  return best;
}

/** Select by SSE; ties resolve to the simpler (linear) model. */
function selectFit(history) {
  const lin = fitLinear(history);
  const exp = fitSaturating(history);
  const win = exp && exp.sse < lin.sse ? exp : lin;
  const mBar = history.reduce((a, b) => a + b, 0) / history.length;
  let sst = 0;
  for (const m of history) sst += (m - mBar) * (m - mBar);
  win.r2 = sst > 0 ? 1 - win.sse / sst : null;
  return win;
}

// --------------------------------------------------------------- projection

function projectCrossing(fit, current, tCurrent, threshold, horizonMax) {
  if (current >= threshold) {
    return { status: PUL_STATUS.OK, N_windows: 0, reason: 'already_at_or_past_threshold' };
  }
  let N = null;
  let reason = null;
  if (fit.model === 'linear') {
    if (fit.b <= 0) {
      reason = 'non_increasing_trajectory';
    } else {
      const tStar = (threshold - fit.a) / fit.b;
      N = Math.max(0, Math.ceil(tStar) - tCurrent);
    }
  } else {
    if (fit.asymptote <= threshold) {
      reason = 'asymptote_at_or_below_threshold';
    } else {
      const denom = fit.asymptote - fit.M0;
      if (denom <= 0) {
        N = 0; // flat fit already at/above the threshold level
      } else {
        const ratio = (fit.asymptote - threshold) / denom;
        const tStar = Math.log(ratio) / Math.log(fit.rho);
        N = Math.max(0, Math.ceil(tStar) - tCurrent);
      }
    }
  }
  if (reason) return { status: PUL_STATUS.NO_FAILURE_PROJECTED, N_windows: null, reason };
  if (N > horizonMax) {
    return { status: PUL_STATUS.NO_FAILURE_PROJECTED, N_windows: null, reason: 'beyond_horizon' };
  }
  return { status: PUL_STATUS.OK, N_windows: N, reason: null };
}

// ------------------------------------------------------------ main entry

/**
 * PredictiveUtilityLayer(currentMES, previousMES_Series, Threshold_Failure, options)
 *
 * options: {
 *   manifest          (required) descending SNR values, ranks 1..K, K >= 6
 *   thresholdSource   must be THRESHOLD_SOURCE_V1 or the threshold guard fires
 *   perturbationScale optional finite >= 0 (lambda * E[L] from V1)
 *   horizonMax        optional positive integer (default 48)
 * }
 *
 * Structural caller errors (wrong types, MES out of [0, 1], bad options)
 * throw synchronously; data-dependent gaps return typed statuses.
 */
export function PredictiveUtilityLayer(currentMES, previousMES_Series, Threshold_Failure, options = {}) {
  // --- structural validation (throws) ---
  assertMES(currentMES, 'currentMES');
  assertSeries(previousMES_Series, 'previousMES_Series');
  const manifest = options.manifest;
  if (!Array.isArray(manifest)) {
    throw new TypeError('options.manifest is required (descending SNR values, ranks 1..K)');
  }
  if (options.perturbationScale != null) assertScale(options.perturbationScale);
  const horizonMax = options.horizonMax == null ? PUL_DEFAULTS.horizonMax : options.horizonMax;
  if (!Number.isInteger(horizonMax) || horizonMax < 1) {
    throw new RangeError('options.horizonMax must be a positive integer');
  }
  const source = options.thresholdSource == null ? null : options.thresholdSource;
  const scale = options.perturbationScale == null ? null : options.perturbationScale;

  // --- Step 0a: threshold provenance guard (fail closed) ---
  const thresholdInfo = { value: Threshold_Failure == null ? null : Threshold_Failure, source };
  if (Threshold_Failure == null || source !== THRESHOLD_SOURCE_V1) {
    const reason = Threshold_Failure == null ? 'missing_threshold' : 'source_mismatch';
    return {
      status: PUL_STATUS.THRESHOLD_UNAVAILABLE, reason,
      N_windows: null, model: null, fit: null, history: null,
      threshold: thresholdInfo, magnitude: null, caveats: [],
    };
  }
  if (typeof Threshold_Failure !== 'number' || !Number.isFinite(Threshold_Failure)
      || Threshold_Failure <= 0 || Threshold_Failure > 1) {
    return {
      status: PUL_STATUS.THRESHOLD_UNAVAILABLE, reason: 'threshold_not_mes_units',
      N_windows: null, model: null, fit: null, history: null,
      threshold: thresholdInfo, magnitude: null, caveats: [],
    };
  }

  // --- Step 0b: history guard ---
  const history = [...previousMES_Series, currentMES];
  const historyInfo = { n: history.length, current: currentMES };
  if (history.length < 2) {
    return {
      status: PUL_STATUS.INSUFFICIENT_HISTORY, reason: 'history_below_minimum',
      N_windows: null, model: null, fit: null, history: historyInfo,
      threshold: thresholdInfo,
      magnitude: buildMagnitude(manifest, scale),
      caveats: ['LOW_CONFIDENCE: history n=' + history.length + ' < 2; trajectory fit requires >= 2 points'],
    };
  }

  // --- Steps 1-2: fit + project ---
  const fit = selectFit(history);
  const projection = projectCrossing(fit, currentMES, history.length - 1, Threshold_Failure, horizonMax);

  // --- Step 3: magnitude axis (independent of the timeline) ---
  const magnitude = buildMagnitude(manifest, scale);

  // --- Step 4: caveats + report ---
  const caveats = [];
  if (fit.n < PUL_DEFAULTS.lowConfidenceN) {
    caveats.push('LOW_CONFIDENCE: history n=' + fit.n + ' < ' + PUL_DEFAULTS.lowConfidenceN
      + '; N_windows is a point estimate with no confidence band');
  }
  if (magnitude.verdict === MAGNITUDE_VERDICT.RELIABLE
      || magnitude.verdict === MAGNITUDE_VERDICT.UNRELIABLE) {
    caveats.push('mesToPerturbation calibration does not exist; timeline and magnitude axes are independent');
  }

  return {
    status: projection.status, reason: projection.reason,
    N_windows: projection.N_windows, model: fit.model, fit, history: historyInfo,
    threshold: thresholdInfo, magnitude, caveats,
  };
}
