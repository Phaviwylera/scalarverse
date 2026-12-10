/**
 * Scalarverse — Value Proposition Converter (VPC).
 *
 * Converts a TSF credible interval into a currency range using a validated
 * scale factor, and — this is the part that matters — refuses to convert the
 * interval into anything that reads like a promise.
 *
 * ── What the interval bounds ──────────────────────────────────────────────
 *
 * The TSF interval is a credible interval for a **magnitude of composite
 * residual signal**, estimated across simulated configurations. It is NOT a
 * probability distribution over outcomes, and its endpoints are NOT scenarios.
 *
 * Concretely, and this is the crux:
 *
 *   · The LOWER bound is not "the minimum guaranteed value". It is the 2.5th
 *     percentile of an estimate. A percentile cannot guarantee anything.
 *   · The MEAN is not "the predicted average gain". It is the centre of an
 *     estimate about the model's own signal. It contains no information about
 *     whether anyone can capture anything.
 *   · The UPPER bound is not "the best-case scenario". It is the 97.5th
 *     percentile of the same estimate.
 *
 * So the three figures ship as a RANGE with their percentile labels intact —
 * conservative / central / upper bound of an estimate — and the words
 * "guaranteed", "predicted" and "best case" are not used in the output. If a
 * downstream consumer relabels them, that happens outside this module and
 * outside the warranty of the numbers.
 *
 * ── What the ERR ledger does here ─────────────────────────────────────────
 *
 * The brief asks the VPC to "dynamically update its own risk exposure based on
 * the ERR ledger entries". That is implemented as a **disclosure and discount
 * budget**, not as a size recommendation:
 *
 *   coverage      = share of the register's residual mass whose control is a
 *                   hard gate (the ones that can actually stop an output)
 *   exposureFactor = coverage × (1 − criticalShare) — how much of the claimed
 *                   interval survives the known limitations
 *
 * The result narrows the reported range toward zero and names which entries
 * did the narrowing. It never produces a position size: the system has no
 * holdings, no prices and no fills. An exposure factor is an accounting
 * discount on a claim, not an instruction to buy or sell.
 *
 * Schema: scalarverse.vpc/1. Spec: docs/DSM.md §4.
 */
import { ERR_ENTRIES, SEVERITY, CONTROL_KINDS } from './err.js';

export const VPC_SCHEMA_ID = 'scalarverse.vpc/1';

export const VPC_DEFAULTS = {
  /** Refuse to convert when S_conf falls below this. */
  minScaleConfidence: 0.45,
  /** Refuse to convert when the TSF estimate itself is volatile. */
  requireVolatilityPass: true,
  /** Hard cap on the exposure factor, so a clean register cannot imply 100%. */
  maxExposureFactor: 0.85,
  /** Labels are fixed by the contract; consumers may not rename the endpoints. */
  labels: ['conservative', 'central', 'upper'],
};

/**
 * How much of a claim survives the register.
 *
 * `criticalShare` is the share of entries at critical severity; `gateCoverage`
 * is the share of entries whose control can actually refuse an output. Both are
 * needed: a register full of critical limitations is discounted even if every
 * one of them has a gate, because a gate bounds the damage, it does not remove
 * the limitation.
 */
export function exposureFromRegister(entries = ERR_ENTRIES, D = VPC_DEFAULTS) {
  const n = entries.length || 1;
  const critical = entries.filter((e) => e.severity === SEVERITY.CRITICAL).length;
  const gated = entries.filter((e) => e.controlKind === CONTROL_KINDS.HARD_GATE).length;
  const disclosed = entries.filter((e) => e.controlKind === CONTROL_KINDS.DISCLOSURE).length;

  const criticalShare = critical / n;
  const gateCoverage = gated / n;

  // A disclosure-only limitation is LIVE: nobody stops it, the operator is the
  // control. Those are weighted as half-gated, because reading the label is the
  // only mechanism and reading is not guaranteed.
  const effectiveCoverage = (gated + 0.5 * disclosed) / n;

  const factor = Math.min(D.maxExposureFactor, effectiveCoverage * (1 - criticalShare));
  return {
    entries: n,
    critical,
    gated,
    disclosed,
    criticalShare: Number(criticalShare.toFixed(4)),
    gateCoverage: Number(gateCoverage.toFixed(4)),
    effectiveCoverage: Number(effectiveCoverage.toFixed(4)),
    exposureFactor: Number(Math.max(0, factor).toFixed(4)),
    /** Which entries did the discounting — the reader's "why". */
    binding: entries
      .filter((e) => e.severity === SEVERITY.CRITICAL)
      .map((e) => ({ id: e.id, limitation: e.limitation, controlKind: e.controlKind })),
    note: 'A gate bounds the damage; it does not remove the limitation. The factor discounts a CLAIM, and is not a position size.',
  };
}

/**
 * Convert a TSF estimate into a currency range.
 *
 * `tsf`   — the object returned by estimateTargetScalar()
 * `scale` — the object returned by combineScales()
 */
export function convertToRange({ tsf, scale, register = ERR_ENTRIES, opts = {} }) {
  const D = { ...VPC_DEFAULTS, ...opts };
  const refusals = [];

  if (!tsf || tsf.available === false) {
    refusals.push({ code: 'NO_ESTIMATE', reason: 'No usable TSF estimate was produced, so there is nothing to convert.' });
  }
  if (!scale || scale.ok === false || !scale.usable) {
    refusals.push({
      code: 'NO_USABLE_SCALE',
      reason: (scale && scale.reason) || 'No validated scale factor was supplied; the index cannot become a currency figure.',
    });
  } else if (scale.confidence < D.minScaleConfidence) {
    refusals.push({ code: 'SCALE_BELOW_FLOOR', reason: scale.reason || 'S_conf is below the conversion floor.' });
  }
  if (D.requireVolatilityPass && tsf && tsf.verdict === 'UNCERTAINTY_DOMINATES') {
    refusals.push({ code: 'UNCERTAINTY_DOMINATES', reason: tsf.interpretation || 'The interval is wider than the estimate.' });
  }

  const exposure = exposureFromRegister(register, D);

  if (refusals.length) {
    return {
      schema: VPC_SCHEMA_ID,
      converted: false,
      refusals,
      exposure,
      advice: registerAdvice(register),
      note: 'No currency range is reported. The refusal reasons above are the finding.',
    };
  }

  const [lo, hi] = tsf.ci95;
  const mu = tsf.mu;
  const S = scale.effectiveScale;
  const cur = scale.currency;

  // Raw conversion, before the register discount. Kept so the reader can see
  // what the discount cost them.
  const raw = {
    conservative: Number((lo * S).toFixed(2)),
    central: Number((mu * S).toFixed(2)),
    upper: Number((hi * S).toFixed(2)),
  };
  // Discounted toward zero by the exposure factor: a claim about value is
  // worth what survives the known limitations, not what the arithmetic says.
  const f = exposure.exposureFactor;
  const discounted = {
    conservative: Number((lo * S * f).toFixed(2)),
    central: Number((mu * S * f).toFixed(2)),
    upper: Number((hi * S * f).toFixed(2)),
  };

  return {
    schema: VPC_SCHEMA_ID,
    converted: true,
    currency: cur,
    scaleConfidence: scale.confidence,
    exposureFactor: f,
    /** Three percentile-bounded figures, in the brief's three slots. */
    range: [
      {
        slot: 'conservative',
        label: 'Low bound of the estimate (2.5th percentile)',
        raw: raw.conservative,
        discounted: discounted.conservative,
        means: 'The lowest value consistent with this estimate. It is a percentile, not a floor.',
        doesNotMean: 'It is NOT a minimum guaranteed value. Nothing here guarantees anything.',
      },
      {
        slot: 'central',
        label: 'Central estimate (mean)',
        raw: raw.central,
        discounted: discounted.central,
        means: 'The centre of the estimate, scaled into currency.',
        doesNotMean: 'It is NOT a predicted average gain. The estimate describes the model\'s signal, not an outcome anyone can capture.',
      },
      {
        slot: 'upper',
        label: 'High bound of the estimate (97.5th percentile)',
        raw: raw.upper,
        discounted: discounted.upper,
        means: 'The highest value consistent with this estimate.',
        doesNotMean: 'It is NOT a best-case scenario, and it is not reachable by doing anything in particular.',
      },
    ],
    arithmetic: {
      formula: 'value = TSF_percentile × S × exposureFactor',
      scale: S,
      tsfInterval: [lo, hi],
      tsfMean: mu,
      exposureFactor: f,
      note: 'The exposure factor is a discount on the claim, derived from the risk register. It is applied toward zero, so it always narrows the range.',
    },
    exposure,
    derivations: {
      conservative: `2.5th percentile ${lo} × ${S} × ${f}`,
      central: `mean ${mu} × ${S} × ${f}`,
      upper: `97.5th percentile ${hi} × ${S} × ${f}`,
    },
    relabelling: 'These are three bounds of one estimate. Calling the lower bound "guaranteed" or the upper bound "best case" changes their meaning, and this system cannot make good on either.',
    advice: registerAdvice(register),
    disclaimer: 'Not a position size, not a price target, not a probability of profit, and not financial advice. The system holds no prices, balances or holdings.',
  };
}

/** The register, filtered to what a reader of a currency figure must know. */
export function registerAdvice(entries = ERR_ENTRIES) {
  const ranked = entries
    .filter((e) => e.severity === SEVERITY.CRITICAL || e.controlKind === CONTROL_KINDS.DISCLOSURE)
    .sort((a, b) => (a.severity === b.severity ? a.id.localeCompare(b.id) : (a.severity === SEVERITY.CRITICAL ? -1 : 1)));
  return ranked.map((e) => ({
    id: e.id,
    limitation: e.limitation,
    impact: e.operationalImpact,
    controlKind: e.controlKind,
    residual: e.residual,
  }));
}
