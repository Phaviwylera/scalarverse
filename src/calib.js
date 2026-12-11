/**
 * Scalarverse — CalibModel: per-asset uncertainty under the linear
 * substitution mandate ("velocity over purity").
 *
 * Implements the substitution spec exactly as issued: the normative
 * double re-score (S/N re-evaluation under a perturbed model) is NOT
 * executed. Instead:
 *
 *   scale   = MES / MES_ref
 *   S_i^1   = snrMax_i * (1 + scale)                    (as specified;
 *            this multiplies the S/N ratio, not S alone)
 *   E_i     = |S_i^1 - snrMax_i| * scale/(1+scale)
 *           = snrMax_i * scale^2 / (1+scale)
 *   ScaleFactor_i = E_i / TargetPerturbationThreshold
 *
 * Consequences carried in every result (see structuralNotes):
 *   - at MES = MES_ref, scale = 1 exactly and E_i = snrMax_i / 2: a fixed
 *     monotone 0.5x transform — rank order preserved, no independent
 *     per-asset information;
 *   - the allocation stage of the CalibModel derivation (a_i =
 *     cluster-posterior membership x per-cluster share error) is absent
 *     by mandate: assets differ only through snrMax;
 *   - the noise path N_i^1 is not computable from a snrMax-only
 *     manifest and is unused by the E_i formula.
 *
 * Every output is MODEL_DERIVED — a deterministic transform of snrMax,
 * not a measurement of per-address uncertainty. Pure computation: no
 * I/O, no key material, no chain access.
 */

/** Reference error level at which the V3 displacement was measured. */
export const CALIB_DEFAULTS = Object.freeze({ MES_REF: 0.287513 });

export const CALIB_PROVENANCE = 'MODEL_DERIVED';
export const CALIB_APPROXIMATION = 'linear-substitution (double re-score not executed)';

function assertFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(name + ' must be a finite number');
  }
}

function assertPositive(value, name) {
  assertFinite(value, name);
  if (value <= 0) throw new RangeError(name + ' must be > 0');
}

function assertMES(value, name) {
  assertFinite(value, name);
  if (value < 0 || value > 1) throw new RangeError(name + ' must be in [0, 1]');
}

/** Manifest entries: plain snrMax numbers, or { snrMax, address } records. */
function normalizeEntries(manifest) {
  if (!Array.isArray(manifest)) {
    throw new TypeError('manifest must be an array of snrMax values or { snrMax, address } records');
  }
  if (manifest.length < 6) {
    throw new RangeError('manifest must contain at least ranks 1..6');
  }
  return manifest.map((entry, i) => {
    const snrMax = typeof entry === 'number' ? entry : entry && entry.snrMax;
    assertPositive(snrMax, 'manifest[' + i + '].snrMax');
    return { rank: i + 1, address: typeof entry === 'object' && entry ? entry.address : undefined, snrMax };
  });
}

/**
 * Default tau_p: the real cohort-exit margin gap(5 -> 6) of a descending
 * manifest. Throws when the boundary is not strictly ordered.
 */
export function computeTauP(manifest) {
  const entries = normalizeEntries(manifest);
  const gap = entries[4].snrMax - entries[5].snrMax;
  if (!(gap > 0)) throw new RangeError('manifest exit gap must be positive (ranks 5/6 not strictly ordered)');
  return gap;
}

function structuralNotes(scale) {
  const head = scale === 1
    ? 'scale = 1 exactly (MES equals MES_ref) => E_i = snrMax_i / 2 for every asset: fixed monotone 0.5x transform of snrMax; rank order preserved; no independent per-asset information at this MES level'
    : 'scale = ' + scale + ' != 1: E_i = snrMax_i * scale^2/(1+scale), quadratic in scale; rank order still preserved (monotone in snrMax)';
  return [
    head,
    'allocation stage (a_i = cluster-posterior membership x per-cluster share error) absent by substitution mandate: assets differ in E_i only through snrMax',
    'noise path N_i^1 not computable from a snrMax-only manifest and unused by the E_i formula',
    'MODEL_DERIVED: deterministic transform under the linear substitution, not a measurement of per-address uncertainty',
  ];
}

/**
 * CalibModel(MES, AddressFingerprint, TargetPerturbationThreshold, options)
 *
 * AddressFingerprint: { snrMax, address?, features?, position? } — under
 * the substitution only snrMax is read; the remaining fields are
 * reserved for the (unimplemented) normative re-score path.
 * options.MES_ref: reference error level (default CALIB_DEFAULTS.MES_REF).
 *
 * Structural caller errors throw synchronously; the result carries the
 * MODEL_DERIVED provenance and the approximation tag on every call.
 */
export function CalibModel(MES, AddressFingerprint, TargetPerturbationThreshold, options = {}) {
  assertMES(MES, 'MES');
  if (!AddressFingerprint || typeof AddressFingerprint !== 'object') {
    throw new TypeError('AddressFingerprint must be an object with a snrMax field');
  }
  assertPositive(AddressFingerprint.snrMax, 'AddressFingerprint.snrMax');
  assertPositive(TargetPerturbationThreshold, 'TargetPerturbationThreshold');
  const MES_ref = options.MES_ref == null ? CALIB_DEFAULTS.MES_REF : options.MES_ref;
  assertPositive(MES_ref, 'MES_ref');

  const scale = MES / MES_ref;
  const snrMax = AddressFingerprint.snrMax;
  const E_i = snrMax * (scale * scale) / (1 + scale);
  return {
    scaleFactor_i: E_i / TargetPerturbationThreshold,
    E_i,
    scale,
    snrMax,
    tau_p: TargetPerturbationThreshold,
    provenance: CALIB_PROVENANCE,
    approximation: CALIB_APPROXIMATION,
  };
}

/**
 * buildDiagnosticManifestView(manifest, { MES, MES_ref, tauP })
 *
 * Manifest-level view (ranks 1..K, K >= 6): per-asset E_i and
 * scaleFactor_i with tau_p defaulting to the real gap(5 -> 6). Policy
 * flags (key material, execution scope, gate statuses) are caller-side
 * and deliberately not emitted here.
 */
export function buildDiagnosticManifestView(manifest, { MES, MES_ref = CALIB_DEFAULTS.MES_REF, tauP } = {}) {
  const entries = normalizeEntries(manifest);
  assertMES(MES, 'MES');
  assertPositive(MES_ref, 'MES_ref');
  const tau_p = tauP == null ? computeTauP(manifest) : (assertPositive(tauP, 'tauP'), tauP);

  const scale = MES / MES_ref;
  const assets = entries.map((e) => {
    const E_i = e.snrMax * (scale * scale) / (1 + scale);
    const out = { rank: e.rank, snrMax: e.snrMax, E_i, scaleFactor_i: E_i / tau_p };
    if (e.address !== undefined) out.address = e.address;
    return out;
  });

  let rankOrderPreserved = true;
  for (let i = 0; i + 1 < assets.length; i++) {
    const snrOrder = entries[i].snrMax > entries[i + 1].snrMax;
    const sfOrder = assets[i].scaleFactor_i > assets[i + 1].scaleFactor_i;
    if (snrOrder !== sfOrder) rankOrderPreserved = false;
  }

  return {
    payloadClass: 'DIAGNOSTIC_MANIFEST_VIEW_v2',
    calibration: {
      MES, MES_ref, scale, tau_p,
      formulas: {
        scale: 'MES / MES_ref',
        E_i: 'snrMax_i * scale^2 / (1 + scale)   [from |S_i^1 - snrMax_i| * scale/(1+scale), S_i^1 = snrMax_i*(1+scale)]',
        scaleFactor_i: 'E_i / tau_p',
      },
      provenance: CALIB_PROVENANCE,
      approximation: CALIB_APPROXIMATION,
    },
    structuralNotes: structuralNotes(scale),
    assets,
    summary: {
      assets: assets.length,
      computedValues: assets.length * 2,
      fabricatedValues: 0,
      rank_order_preserved: rankOrderPreserved,
    },
  };
}
