/**
 * Scalarverse — Epistemic Risk Register (ERR).
 *
 * Every limitation this project found, in one table, with the control that
 * exists and the trade-off the control costs. The register is the operator's
 * playbook and the honest answer to "what does this thing not do".
 *
 * Design rules for an entry:
 *
 *   1. A limitation without a CONTROL is not an entry, it is a complaint.
 *      Every risk here names code, a threshold, or an explicit refusal.
 *   2. A control without a RESIDUAL is a sales pitch. Every control here
 *      states what it does not fix.
 *   3. A residual without an OPERATIONAL IMPACT cannot be ranked. The impact
 *      is the business trade-off, in plain words.
 *
 * The register is derived from the code, not composed for it: each entry cites
 * the file and the mechanism, and `verifyRegister()` checks that the citations
 * still resolve so a stale playbook fails the test suite.
 *
 * Schema: scalarverse.err/1. Spec: docs/ERR.md.
 */

export const ERR_SCHEMA_ID = 'scalarverse.err/1';

export const SEVERITY = { CRITICAL: 'critical', HIGH: 'high', MEDIUM: 'medium', LOW: 'low' };

/** How a control behaves when it is reached: does it stop, cap, or disclose? */
export const CONTROL_KINDS = {
  HARD_GATE: 'hard-gate',   // refuses to produce output
  CAP: 'cap',               // bounds a number
  DISCLOSURE: 'disclosure', // labels output but does not stop it
  STRUCTURAL: 'structural', // the design removes the failure
};

export const ERR_ENTRIES = [
  {
    id: 'E01',
    limitation: 'Frozen topology (LI constraint)',
    manifestation: 'External data can re-weight a fixed family of cluster shapes but cannot create new structure in it. RWD is therefore always a re-weighting: it can say "the world weights the interior differently", never "there is a new boundary here".',
    control: 'T_Eco re-exponentiation: signals enter as LI^(1+γ(J−½)) rather than as a multiplier, so they can reorder points instead of only rescaling them. Reordering is measured and reported per run (1–7% of sampled pairs).',
    controlKind: CONTROL_KINDS.DISCLOSURE,
    residual: 'Reordering the interior is not discovering structure. Cluster centers stay anchored in adapter.js:applyAggregates, so no amount of external signal can move where the mass is.',
    operationalImpact: 'Triage speed vs. authority: the system can rank the interior quickly, but cannot be trusted to have found anything new outside it. Every "discovery" claim must be read as a re-weighting.',
    severity: SEVERITY.CRITICAL,
    evidence: 'docs/EDFP.md §1.4; src/adapter.js:applyAggregates',
    detectedBy: 'fusion.scalars.reordered; failure mode FROZEN_TOPOLOGY',
  },
  {
    id: 'E02',
    limitation: 'DCQ arithmetic ceiling',
    manifestation: 'The faithful DCQ is structurally low: on a real run its four terms are typically 0.50 (IROI mode), 0.03–0.07 (power), 0.99 (precision), 0.70 (integrity), geometric mean 0.30–0.55. It can never reach the top band on a genuine sample.',
    control: 'Geometric mean instead of a raw product (which evaluates to 0.024 and is a brick), plus explicit disqualifying caps so a real condition is not diluted below the noise floor.',
    controlKind: CONTROL_KINDS.CAP,
    residual: 'The score is still dominated by the power term, which is small by construction on uniform draws. A "Well supported" band is reachable only with a genuine boundary effect.',
    operationalImpact: 'The dashboard is honest at the cost of almost never reading "go". An operator who needs a green light will not get one, which is the point and also the friction.',
    severity: SEVERITY.CRITICAL,
    evidence: 'docs/ODAL.md §1; src/odal.js:decisionConfidenceQuotient',
    detectedBy: 'bands; caps array; divergence.flagged',
  },
  {
    id: 'E03',
    limitation: 'HPA optimism (the CI is not the finding)',
    manifestation: 'The optimistic proxy score sits at 0.98–0.995 on every run because it reads the confidence interval, which is high at any workable sample size. Taken literally it would override on every run, including null results.',
    control: 'The optimistic score is computed and shown but may not set the headline; the override is declined when the rigorous band disagrees, and the GAP between the two is promoted to the executive signal.',
    controlKind: CONTROL_KINDS.HARD_GATE,
    residual: 'The gap itself becomes a number an operator can chase. It measures the distance between "measured precisely" and "found something", not the size of an opportunity.',
    operationalImpact: 'Removes a whole class of false confidence at the cost of explaining, every time, why the impressive number is not the important one.',
    severity: SEVERITY.HIGH,
    evidence: 'docs/ODAL.md §2; src/odal.js:runHPA',
    detectedBy: 'hpa.fired && !hpa.override; divergence.gap',
  },
  {
    id: 'E04',
    limitation: 'Residual statistic degeneracy',
    manifestation: 'The mean per-point residual of the fused field is ~1e-4 by construction (the exposure field is zero-mean), while its naive standard error reports p < 1e-6. The obvious RWD would be spectacular and meaningless.',
    control: 'RWD is a permutation-anchored z-score: the null re-anchors the same kernel at random points, preserving kernel shape, signal magnitude and n while destroying only location.',
    controlKind: CONTROL_KINDS.STRUCTURAL,
    residual: 'The null tests location, not mechanism. A signal that happens to correlate with geometry for a reason other than the one assumed will read as significant.',
    operationalImpact: 'Requires 200 null draws per run (cheap) and makes the statistic comparable across runs — at the cost of a statistic that is harder to explain than a p-value from a formula.',
    severity: SEVERITY.HIGH,
    evidence: 'docs/EDFP.md §2.2; src/edfp.js:realWorldDeviation',
    detectedBy: 'rwd.permutations; nullSd; significant',
  },
  {
    id: 'E05',
    limitation: 'Direction sign inversion',
    manifestation: 'As the brief specifies it, RADV is maximized by ALIGNMENT — the world confirming the model — which is the least informative direction the fusion can report, because the model already assumed it. Informational debt (anti-alignment) scores negative.',
    control: 'The sign convention is declared on every vector (signNote), and rwdSign:"information" flips it so that insight rather than confirmation scores up.',
    controlKind: CONTROL_KINDS.DISCLOSURE,
    residual: 'The default still points at confirmation. An operator who does not read signNote gets the wrong sign for the framework\'s own thesis.',
    operationalImpact: 'Preserves fidelity to the specification at the cost of a default that contradicts the project\'s stated purpose.',
    severity: SEVERITY.HIGH,
    evidence: 'docs/RADV.md §1.5; src/radv.js:deploymentVector',
    detectedBy: 'vector.signConvention',
  },
  {
    id: 'E06',
    limitation: 'Weight dialing as a licence',
    manifestation: 'Adjustable weights on a linear sum let one term swallow the others: w_RWD·12 outvotes a DCQ of 0.10, reproducing the HPA failure with a slider.',
    control: 'Weights are shares of one unit, capped at 70% by water-filling, normalized degrees only, and act under gates — no weighting yields a DEPLOY band while the DCQ band does not endorse the run.',
    controlKind: CONTROL_KINDS.HARD_GATE,
    residual: 'Weights still change the ordering within the allowed range. Two operators with different weights will rank the same run differently, legitimately.',
    operationalImpact: 'Prevents the operator from overriding the evidence, at the cost of the operator not fully controlling the headline.',
    severity: SEVERITY.HIGH,
    evidence: 'docs/RADV.md §1.4; src/radv.js:resolveWeights',
    detectedBy: 'weightResolution.adjusted / notes',
  },
  {
    id: 'E07',
    limitation: 'Unobserved is not calm',
    manifestation: 'A missing stream, if treated as zero, reads as a quiet market. Absence of data would become a confident finding of stillness.',
    control: 'Below 25% stream-weight availability the fusion is declined outright with a reason; absent streams are reported as "absent, not zero"; j = 0 (zero observation) is warned as "no activity observed", never "suppressed".',
    controlKind: CONTROL_KINDS.HARD_GATE,
    residual: 'A partial fusion at exactly 25% availability proceeds with a third of the evidence and only a warning.',
    operationalImpact: 'Prevents the most common silent failure in data pipelines at the cost of refusing to run on thin feeds.',
    severity: SEVERITY.MEDIUM,
    evidence: 'docs/EDFP.md §4; src/edfp.js:EDFP_DEFAULTS.minAvailability',
    detectedBy: 'fusion.available === false; warnings[]',
  },
  {
    id: 'E08',
    limitation: 'Aggregate-only boundary',
    manifestation: 'The system cannot see individual wallets, balances, or holders. The boundary is not a limitation of the measurement — it is a design contract (docs/LIVE_SYNC.md §7).',
    control: 'Payload fields named address/wallet/balance/privateKey are refused at the boundary with a message rather than dropped; RWD and every narrative state that no address is identified.',
    controlKind: CONTROL_KINDS.HARD_GATE,
    residual: 'Some real structure lives below the aggregate scale and is invisible here. The framework cannot claim to have seen it.',
    operationalImpact: 'Legally and ethically defensible, and blind by construction to any phenomenon that only appears at the individual level.',
    severity: SEVERITY.CRITICAL,
    evidence: 'docs/EDFP.md §4; src/edfp.js:validateObservation',
    detectedBy: 'observation validation errors',
  },
  {
    id: 'E09',
    limitation: 'Confidence is not actionability',
    manifestation: 'A deviation can be statistically real and still too small to act on, or real and uniform, in which case nothing positional was learned.',
    control: 'Actionability is three gates — significant (p<0.05 and |z|≥2), material (mean|ΔLI| ≥ 0.01), reordered (>1% of pairs) — and the chain requires their conjunction with the DCQ band.',
    controlKind: CONTROL_KINDS.HARD_GATE,
    residual: 'The materiality threshold (0.01 LI units) is a judgement, calibrated on this manifold, not a law.',
    operationalImpact: 'The measured run is 3σ, material, and still refused. Correct, and it means most runs end in "no".',
    severity: SEVERITY.MEDIUM,
    evidence: 'docs/EDFP.md §2.3; src/edfp.js:realWorldDeviation',
    detectedBy: 'rwd.significant / material / reordered',
  },
  {
    id: 'E10',
    limitation: 'Mode oscillation',
    manifestation: 'A system that switches between POWER-LAW and IROI on small fluctuations produces a recommendation that depends on when it was asked.',
    control: 'Damped switching: two consecutive agreeing cycles, minimum dwell, and an oscillation detector (2 switches in 12 cycles) that locks the mode and demands calibration instead of flipping again.',
    controlKind: CONTROL_KINDS.CAP,
    residual: 'Locking is a refusal to decide, not a decision. A locked system returns a capped DCQ (0.45) and no preference.',
    operationalImpact: 'Stability at the cost of responsiveness on genuine regime changes.',
    severity: SEVERITY.MEDIUM,
    evidence: 'docs/ARBITER.md; src/arbiter.js:ARBITER_DEFAULTS',
    detectedBy: 'decision.oscillating; DCQ LOCKED cap',
  },
  {
    id: 'E11',
    limitation: 'Power-law fit unsoundness',
    manifestation: 'Fitting a power law to resolution-vs-mass is unstable on small or saturated sweeps; β can be estimated with the wrong sign, making the IROI cost model prescribe the wrong next test.',
    control: 'The law gate: the fit must beat a threshold R² and pass a monotonicity check before the POWER-LAW mode may be adopted; otherwise the arbiter falls back to IROI.',
    controlKind: CONTROL_KINDS.HARD_GATE,
    residual: 'The gate can reject a real law on a noisy sample, biasing toward IROI — a conservative failure, but a failure.',
    operationalImpact: 'Fewer wrong prescriptions, at the cost of occasionally ignoring a true scaling.',
    severity: SEVERITY.MEDIUM,
    evidence: 'docs/IROI.md; src/iroi.js:fitPowerLaw, src/arbiter.js:lawGate',
    detectedBy: 'lawGate result; mode proposals',
  },
  {
    id: 'E12',
    limitation: 'Executive-layer over-simplification',
    manifestation: 'One number for a non-specialist necessarily discards the four factors behind it. A reader who never opens the breakdown is trusting an abstraction they cannot audit.',
    control: 'Every summary carries its terms, its caps, its band and four scope exclusions (no wallet is valuable, no price prediction, not financial advice, high score ≠ world truth) that travel with the object across the worker boundary and into the UI.',
    controlKind: CONTROL_KINDS.DISCLOSURE,
    residual: 'Disclosure is not comprehension. The exclusions can be scrolled past.',
    operationalImpact: 'Usable by a decision-maker who will not read Ω; misleading to one who reads only the first line.',
    severity: SEVERITY.HIGH,
    evidence: 'docs/ODAL.md; src/odal.js:whatThisDoesNotMean',
    detectedBy: 'summary.whatThisDoesNotMean present',
  },
  {
    id: 'E13',
    limitation: 'Portability is not automatic',
    manifestation: 'A new asset class cannot be reached by re-tuning constants: the projection, the population source and the external transform all encode assumptions about keys.',
    control: 'FIP: eight declared seams, a validation gate that refuses a profile which marks a domain-specific seam as reusable, a genericity report, and the falsification suite re-run against the new asset\'s own constraints.',
    controlKind: CONTROL_KINDS.STRUCTURAL,
    residual: 'Five of eight seams must be re-implemented; only the measurement, decision and aggregation layers port unchanged.',
    operationalImpact: 'A port is a real project, not a config change — and the register says so before it starts.',
    severity: SEVERITY.MEDIUM,
    evidence: 'docs/FIP.md; src/fip.js:genericityReport',
    detectedBy: 'instantiate().genericity.reuseFraction',
  },
  {
    id: 'E14',
    limitation: 'Register staleness',
    manifestation: 'A risk register that drifts from the code becomes a document of what was once true, and an operator trusts it.',
    control: 'Every entry cites the file and mechanism it describes; verifyRegister() checks that the citation resolves in the repository, and the suite fails if one does not.',
    controlKind: CONTROL_KINDS.STRUCTURAL,
    residual: 'A citation check proves the code still exists, not that the prose still describes it.',
    operationalImpact: 'The playbook cannot silently rot at the file level; semantics still need a human.',
    severity: SEVERITY.LOW,
    evidence: 'src/err.js:verifyRegister',
    detectedBy: 'verifyRegister() errors',
  },
  {
    id: 'E15',
    limitation: 'Proxy inversion (SNR ranks against modelled wealth)',
    manifestation: 'The brief behind the Possession Confidence Index assumes SNR_Max rises with wealth. Measured on the shipped model it falls: rho(SNR_Max, modelled wealth) = -0.26 over the full sample (three seeds), because SNR divides by Var of the density field and the wealth law rewards cluster proximity, so the metric selects the quietest cells and the top-100 is 100% retail foam. The inversion is carried entirely by N (rho(N, wealth) = +0.26) while the hash-structure signal is orthogonal to wealth (rho(S, wealth) = -0.01); and because every top-100 row sits on the noise floor (a single N value), the ranking there is a monotone transform of S. A monotone increasing function of SNR_Max would be a decreasing function of the only wealth axis the model owns.',
    control: 'PCI measures the bridge rather than assuming it and lets the measured sign change the formula: a positive sign admits the rank as a factor, a non-positive sign holds it INERT so PCI varies only with the population shape and the spatial mode. The inversion is named on every result.',
    controlKind: CONTROL_KINDS.DISCLOSURE,
    residual: 'Making a metric honest about an inverted proxy does not repair the proxy. SNR_Max remains an instrument that ranks density quietness, not accumulation; any revision of its noise term is a separate, measured, ratified change.',
    operationalImpact: 'The index reports one PCI value for a cohort the ranking cannot discriminate (the canonical top-100 collapses to a single value) instead of manufacturing a spurious spread. Reads as a weak result and is a true one.',
    severity: SEVERITY.HIGH,
    evidence: 'docs/PCI.md §2; src/pci.js:measurePopulationBridge; scripts/export-pci-snr-top100.mjs',
    detectedBy: 'bridge.sign; bridge.rho; summary.distinctPciValues; noise.atFloor',
  },
];

/** Ordered by severity, then by id — the operator reads top-down. */
const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

export function rankedRegister(entries = ERR_ENTRIES) {
  return entries.slice().sort((a, b) => (SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]) || a.id.localeCompare(b.id));
}

/** Shape check. An entry missing a control or a residual is rejected. */
export function validateEntry(e) {
  const errors = [];
  if (!e || typeof e !== 'object') return ['entry: expected an object'];
  for (const k of ['id', 'limitation', 'manifestation', 'control', 'controlKind', 'residual', 'operationalImpact', 'severity', 'evidence', 'detectedBy']) {
    if (!e[k]) errors.push(`${e.id || '?'}: missing ${k}`);
  }
  if (e.controlKind && !Object.values(CONTROL_KINDS).includes(e.controlKind)) {
    errors.push(`${e.id}: controlKind "${e.controlKind}" is not one of ${Object.values(CONTROL_KINDS).join(', ')}`);
  }
  if (e.severity && !Object.values(SEVERITY).includes(e.severity)) errors.push(`${e.id}: unknown severity "${e.severity}"`);
  return errors;
}

/**
 * Citation check. `exists(path)` returns true when a repository file resolves;
 * invoked by the tests so the register cannot cite a file that no longer exists.
 */
export function verifyRegister(entries = ERR_ENTRIES, exists = () => true) {
  const errors = [];
  for (const e of entries) {
    errors.push(...validateEntry(e));
    for (const path of String(e.evidence || '').match(/[a-z0-9_\-/.]+\.(js|md)/gi) || []) {
      if (!exists(path)) errors.push(`${e.id}: cites ${path}, which does not exist — the register is stale`);
    }
  }
  const ids = new Set();
  for (const e of entries) {
    if (ids.has(e.id)) errors.push(`${e.id}: duplicate id`);
    ids.add(e.id);
  }
  return errors;
}

/** The register as the operator consumes it: grouped, counted, and with a summary. */
export function summarizeRegister(entries = ERR_ENTRIES) {
  const ranked = rankedRegister(entries);
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 };
  const byControl = {};
  for (const e of entries) {
    bySeverity[e.severity] = (bySeverity[e.severity] || 0) + 1;
    byControl[e.controlKind] = (byControl[e.controlKind] || 0) + 1;
  }
  return {
    schema: ERR_SCHEMA_ID,
    count: entries.length,
    bySeverity,
    byControl,
    ranked,
    headline: `${entries.length} known limitations: ${bySeverity.critical} critical, ${bySeverity.high} high, ${bySeverity.medium} medium, ${bySeverity.low} low. ${byControl[CONTROL_KINDS.HARD_GATE] || 0} are hard gates that refuse to produce output; ${byControl[CONTROL_KINDS.DISCLOSURE] || 0} are disclosures that label it without stopping it.`,
    standingNote: 'Every entry carries a residual. Where a residual is disclosure-only, the limitation is still live and the operator is the control.',
  };
}
