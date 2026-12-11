/**
 * Scalarverse — Possession Confidence Index (PCI).
 *
 *   β = sign ρ(SNR_Max, modelled wealth)      (measured, not assumed)
 *
 *   β > 0 :  PCI_i = min( ceil(PUL) , max( floor , ( S_α · G_α(r_i) · A_i )^{1/3} ) )
 *   β ≤ 0 :  PCI_i = min( ceil(PUL) , max( floor , ( S_α · A_i )^{1/2} ) )
 *
 *           — the rank is reported but INERT under a non-positive bridge, because
 *             a ranking that orders stars AGAINST wealth cannot supply evidence
 *             FOR accumulation (docs/PCI.md §3.2; measured β ≈ −0.26, §2).
 *
 * ═══ What this module is, stated so it cannot be misread ═════════════════
 *
 * The brief's premise is that SNR_Max is a proxy for Balance, and asks for a
 * scalar PCI_i = f(SNR_Max_i, wealthAlpha, ClusterShare_i, PUL) that behaves
 * like a possession measure. This repository holds no Balance column, by
 * construction (docs/LIVE_SYNC.md §7: aggregate-only; every scalar ranked
 * here is a draw of the session's own generator). So the function below is
 * NOT a possession measure, and the name is the brief's, not a claim:
 *
 *   PCI_i = the system's CONFIDENCE, on [PCI_FLOOR, PCI_CEILING], that star i
 *           is a net accumulator of value *inside the model*, i.e. how far the
 *           system's own evidence supports the accumulation hypothesis at i.
 *
 * PCI is a confidence, not a probability: PCI = 0.9 means "the model's
 * evidence for accumulation is strong at this star", never "90% chance this
 * address is funded". docs/PCI.md §1 is the refused-inference memo.
 *
 * ═══ THE MEASURED PROBLEM THIS INDEX EXISTS TO NOT HIDE ══════════════════
 *
 * The brief's bridge is SNR ∝ Balance. Measured on this model, the bridge
 * does not merely fail to hold — it holds with the WRONG SIGN. Across the
 * full sampled population (not the survivorship-selected top-100):
 *
 *   ρ(SNR_Max, modelled wealth)   ≈ −0.25   (seeds 20261211 / 5150 / 7:
 *                                            −0.254 / −0.267 / −0.270)
 *   ρ(SNR_Max, modelled density ℳ) ≈ −0.26  (SNR's denominator N is Var ℳ;
 *                                            a star in a QUIET cell ranks up)
 *   ρ(modelled wealth, ℳ)          ≈ +0.26  (the sampler's wealth law rewards
 *                                            cluster proximity: hub cores
 *                                            mean 0.44 vs foam 0.26)
 *
 * The mechanism is structural, not sampling noise. SNR_Max is monotone
 * increasing in S and ℳ is monotone increasing in modelled wealth, so a
 * metric that divides by Var ℳ systematically ranks HIGH-DENSITY (wealthy,
 * hub) stars DOWN. The top-100 is in fact 100% retail foam — the density
 * null. (docs/PCI.md §2 has the full derivation and the seed table.)
 *
 * So PCI cannot honestly be "a monotone function of SNR_Max → more
 * possession". It is computed INSTEAD as an explicit, auditable bridge:
 *
 *   PCI_i = the model's CONFIDENCE that star i is a net accumulator, given
 *           (a) the population's declared wealth shape,
 *           (b) the star's own position in that shape,
 *           (c) its spatial mode,
 *           (d) the measured sign of the SNR↔wealth bridge, as a GATE.
 *
 * (d) is the point. The bridge's own measured correlation is an INPUT, not a
 * hidden assumption: when the sign is inverted (as it is in the shipped
 * model), the SNR term cannot lift the reading — it caps it, and the
 * inversion is named on every output. The covenant calls this reading the
 * sign before the magnitude (M07); this module implements it arithmetically.
 *
 * ═══ The four inputs, and the exact role each one plays ══════════════════
 *
 *   SNR_Max_i        The brief's signal-intensity input. It enters through
 *                    its RANK, never its magnitude (the raw values span ~12
 *                    orders of magnitude that are pure noise-floor thickness,
 *                    docs/SNR.md §2). AND it enters through the MEASURED SIGN
 *                    of its correlation with modelled wealth:
 *                      sign > 0  (SNR ranks up with wealth)  → the rank may
 *                                   lift the composite, as the brief intends;
 *                      sign ≤ 0  (as shipped, ρ ≈ −0.25)     → the rank is a
 *                                   CEILING on the composite, never a lift,
 *                                   and the inversion is named on the result.
 *                    The magnitude is echoed for audit only.
 *
 *   wealthAlpha α    The network-wide distribution shape, α ∈ (0, 3] —
 *                    model.wealthAlpha, the live adapter's Zipf exponent
 *                    (src/adapter.js; default 1.2). Used twice:
 *                      S_α  — the Zipf top-mass share: how much of the whole
 *                             population the top 0.1% is expected to hold;
 *                      G_α  — the exponent that turns an SNR rank into an
 *                             expected WITHIN-COHORT wealth position.
 *                    Together these are the entire approximation of
 *                    "SNR ∝ Balance"; docs/PCI.md §4 isolates the single
 *                    assumption it rests on.
 *
 *   ClusterShare_i   The star's spatial mode — the sampler's model family
 *                    (retail foam / cluster member / hub core) crossed with
 *                    the mode's population share. This is the one factor
 *                    that touches accumulation irreducibly: α is a shared
 *                    shape and cannot move mass between modes; only share
 *                    can (adapter: Σshare ≤ 1, foam = 1 − Σshare).
 *
 *   PUL status       System health, from src/predict.js, applied as a
 *                    CEILING (a gate, not a multiplier — Covenant M03):
 *                      THRESHOLD_UNAVAILABLE | INSUFFICIENT_HISTORY |
 *                      NO_BOUNDARY_MARGIN   → ceiling = PCI_FLOOR
 *                      OK | RELIABLE | NO_FAILURE_PROJECTED
 *                                           → ceiling = PCI_CEILING
 *                      null/unknown         → REFUSED (M09), never guessed.
 *                    docs/PCI.md §5 carries the full status table and why
 *                    NO_FAILURE_PROJECTED is NOT a health failure.
 *
 * ═══ Covenant obligations enforced here ══════════════════════════════════
 *
 *   M02 no factor rescues another → the three evidence terms combine by
 *       GEOMETRIC mean. The arithmetic that forces this (docs/PCI.md §6):
 *       with S=0.10, G=0.95, A=0.90 an arithmetic mean reads 0.65 — a
 *       healthy-looking number carried by two factors while the distribution
 *       says almost nothing; the geometric mean reads 0.44.
 *   M03 disqualification outranks arithmetic → the PUL gate is a Math.min
 *       ceiling. A multiplier would let strong evidence argue its way past a
 *       closed gate (0.1 × evidence is still a penalty the evidence can
 *       negotiate); a ceiling is a sentence, and it names the condition.
 *   M05 absence is not calm → a missing PUL status closes the gate with
 *       `missing_pul_status`. The system never reads "unknown" as "fine", and
 *       PCI_FLOOR is the single value that means "no claim" (not 0, which
 *       would read as a measured emptiness).
 *   M08 every output carries its residual → `limitations[]` and
 *       `notAMeasureOf[]` travel on the result object.
 *   M10 nothing unreproducible → pure function of its arguments: no clock,
 *       no RNG, no I/O. Seeded inputs reproduce the value exactly.
 *
 * ═══ The two-sided contract the brief asks for ═══════════════════════════
 *
 *   PCI → 1     happens only through the CONJUNCTION — top SNR rank, densest
 *               mode, steep α, healthy PUL — and even then stops at
 *               PCI_CEILING = 0.95, because a model with no Balance column
 *               may not claim certainty about possession. The ceiling is not
 *               modesty; it is the arithmetic of what is known (docs/PCI.md §6).
 *
 *   PCI → 0.1   whenever system health is unknown or failing, and as the
 *               no-claim floor of every healthy reading whose evidence does
 *               not clear it.
 *
 * Schema: scalarverse.pci/1. Spec: docs/PCI.md.
 */

export const PCI_SCHEMA_ID = 'scalarverse.pci/1';

/** The brief's conservative floor, and the system's no-claim value. */
export const PCI_FLOOR = 0.1;

/**
 * The composite's ceiling. PCI is confidence in a MODEL claim, and the model
 * has no Balance column (docs/PCI.md §1): 0.95 is the most this evidence may
 * ever support. No configuration reaches 1.0.
 */
export const PCI_CEILING = 0.95;

/** The declared domain of the aggregate Zipf exponent (adapter contract). */
export const ALPHA_RANGE = Object.freeze({ min: 0.05, max: 3, reference: 1.2 });

/**
 * The rank term is the Zipf mass ratio itself:  G_α(r) = r^(−α).
 *
 * Under the population law the adapter publishes (model.wealthAlpha), the
 * expected mass of the r-th ranked member is ∝ r^(−α); normalizing by the
 * leading member (r = 1, mass share 1 by construction) makes G a pure ratio
 * in (0, 1]. Nothing is fitted here — α is the model's own exponent, and G
 * is a consequence of the law the population was built from. What IS assumed
 * is the correspondence between the SNR rank and the wealth rank; that
 * assumption is named, measured against, and bounded in docs/PCI.md §4.
 */

/** Equal weights, for the M02 reason: an adjustable weight is a licence. */
export const PCI_WEIGHTS = Object.freeze({ distribution: 1, rank: 1, accumulation: 1 });

/**
 * PUL statuses that close the gate (the brief's two, plus one for the same
 * structural reason). NO_BOUNDARY_MARGIN joins them because it means the
 * manifest itself has no positive exit margin — ranks 5/6 are not separated,
 * so the ordering PCI consumes is unstable and no per-star claim is supported.
 */
export const PCI_GATE_CLOSED = Object.freeze([
  'THRESHOLD_UNAVAILABLE',
  'INSUFFICIENT_HISTORY',
  'NO_BOUNDARY_MARGIN',
]);

/**
 * PUL statuses that pass. NO_FAILURE_PROJECTED is NOT a failure: the
 * projection ran and found no crossing — the instrument works. The brief's
 * OK and RELIABLE are included verbatim.
 */
export const PCI_GATE_OPEN = Object.freeze([
  'OK',
  'RELIABLE',
  'NO_FAILURE_PROJECTED',
]);

// ---------------------------------------------------------------- helpers

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function assertIn(v, name, min, max) {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new TypeError(name + ' must be a finite number');
  }
  if (v < min || v > max) {
    throw new RangeError(name + ' must lie in [' + min + ', ' + max + '], got ' + v);
  }
  return v;
}

const H_ZETA_CAP = 1e6;

/**
 * Generalized harmonic partial sum H(α, N): summed exactly to H_ZETA_CAP,
 * then Euler–McLaurin for the tail. N is the session sample (≤ 2e5), never
 * 2^256 — a finite Zipf law over a finite population, the only version of the
 * model that exists.
 */
export function harmonic(alpha, N) {
  assertIn(alpha, 'alpha', ALPHA_RANGE.min, ALPHA_RANGE.max);
  assertIn(N, 'N', 1, Number.MAX_SAFE_INTEGER);
  const M = Math.min(Math.floor(N), H_ZETA_CAP);
  let s = 0;
  for (let k = 1; k <= M; k++) s += Math.pow(k, -alpha);
  if (N > M) {
    const tail = Math.abs(alpha - 1) < 1e-9
      ? Math.log(N / M)
      : (Math.pow(N, 1 - alpha) - Math.pow(M, 1 - alpha)) / (1 - alpha);
    s += tail + 0.5 * (Math.pow(N, -alpha) - Math.pow(M, -alpha));
  }
  return s;
}

/**
 * The top-mass share of a Zipf law: the fraction of its total held by its
 * `fraction` richest members.   S = H(α, m) / H(α, N), m = round(fraction·N).
 *
 * MODEL-derived: the model declares its shape and this reads a property of
 * that shape. It is not an observation of any chain.
 */
export function topShare(alpha, N, fraction) {
  assertIn(fraction, 'fraction', 0, 1);
  const m = Math.max(1, Math.round(fraction * N));
  return harmonic(alpha, m) / harmonic(alpha, N);
}

/**
 * S_α ∈ (0, 1] — the distributional scale, normalized to the declared
 * maximum α = 3, where the top 0.1% holds essentially everything:
 *
 *   S_α = topShare(α, N, 0.001) / topShare(3, N, 0.001)
 *
 * Canonical values at N = 200,000 (the artifact population):
 *   α = 0.25 → 0.0056 · α = 1.2 → 0.749 · α = 1.9 → 0.995 · α = 3 → 1
 *
 * α = 1.2 — the adapter default and the model's own prior — is the scale of
 * "ordinary"; a steeper tail reads as more concentrated, a flatter one less.
 */
export function distributionScale(alpha, N, { fraction = 0.001 } = {}) {
  const ref = topShare(ALPHA_RANGE.max, N, fraction);
  return clamp01(topShare(alpha, N, fraction) / ref);
}

/**
 * Model families, from keyspace.js:pointFromScalar. The values are MODEL
 * DECLARATIONS, not measurements: a hub core is the sampler's tight branch
 * (Gaussian σ × 0.32, membership probability = the cluster's hub parameter),
 * a cluster member is σ × 1, and retail foam is the uniform background — the
 * null of spatial structure, and therefore the lowest accumulation authority.
 * 1.0 is the family ceiling; nothing exceeds a cluster member's structure.
 */
export const FAMILY_AUTHORITY = Object.freeze({
  'hub core': 1.0,
  'cluster member': 0.72,
  'retail foam': 0.5,
});

/**
 * A_i ∈ (0, 1] — accumulation authority.
 *
 *   g_i = w_c / w̄               w̄ = 1/modes (the uniform share); w_c is the
 *                                cluster's weight, or 1 − Σweights for foam
 *   A_i = FAMILY_AUTHORITY(family) · ( g_i / (1 + g_i) )^{1/4}
 *
 * Monotone in share and saturating: a mode holding all the mass carries the
 * full family authority, a vanishing mode carries none. The exponent 1/4 plus
 * the saturating factor is deliberately weak — a mode's weight is a POPULATION
 * statistic and says little about one star. Across the canonical model's whole
 * share span (0.04 → 0.35) the share term moves A by only 1.30×, against a 2×
 * swing from family alone: family dominates, share nudges.
 */
export function accumulationAuthority({ family, clusterWeight, modeCount }) {
  const base = FAMILY_AUTHORITY[family];
  if (base === undefined) {
    throw new RangeError('family must be one of ' + Object.keys(FAMILY_AUTHORITY).join(' | ') + ', got ' + family);
  }
  assertIn(clusterWeight, 'clusterWeight', 0, 1);
  if (!Number.isInteger(modeCount) || modeCount < 1) {
    throw new RangeError('modeCount must be an integer ≥ 1');
  }
  const g = clusterWeight * modeCount;
  return clamp01(base * Math.pow(g / (1 + g), 0.25));
}

/**
 * ── The measured SNR↔wealth bridge ────────────────────────────────────
 *
 * The brief asks PCI to approximate SNR ∝ Balance. The only wealth column
 * this system owns is the model's own `wealth` attribute (keyspace.js), so
 * the bridge is measurable — and it must be MEASURED, not assumed:
 *
 *   bridgeSign = sign( Spearman( SNR_Max , modelled wealth ) )
 *
 * A positive sign means the ranking orders stars the way the brief's bridge
 * assumes, and the SNR rank is allowed to lift the composite. A non-positive
 * sign means the ranking orders them the OTHER way, and the SNR rank becomes
 * a CEILING instead of a lift. Either way the measured value is reported.
 *
 * Measured on the shipped model, full population, three seeds:
 *   ρ = −0.2544 (20261211) · −0.2666 (5150) · −0.2701 (7)  → sign NEGATIVE
 * so in the shipped configuration PCI is capped by the SNR rank, never
 * lifted by it. docs/PCI.md §2 derives why this is structural: N = Var ℳ and
 * ℳ is monotone in modelled wealth, so SNR *rewards density quietness*.
 */

/** Spearman rank correlation over paired arrays; ties broken by index. */
export function spearmanRank(a, b) {
  if (!Array.isArray(a) && !ArrayBuffer.isView(a)) throw new TypeError('spearmanRank: a must be an array');
  if (!Array.isArray(b) && !ArrayBuffer.isView(b)) throw new TypeError('spearmanRank: b must be an array');
  const n = a.length;
  if (n !== b.length || n === 0) throw new RangeError('spearmanRank: equal, non-empty arrays required');
  const rank = (v) => {
    const idx = Array.from({ length: n }, (_, i) => i);
    idx.sort((x, y) => (v[x] - v[y]) || (x - y));
    const r = new Float64Array(n);
    for (let p = 0; p < n; p++) r[idx[p]] = p + 1;
    return r;
  };
  const ra = rank(a), rb = rank(b);
  let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (ra[i] - rb[i]) * (ra[i] - rb[i]);
  return 1 - (6 * d2) / (n * (n * n - 1));
}

/**
 * Measure the bridge between a stored SNR ranking and the model's own wealth
 * attribute. `snrOf(i)` and `wealthOf(i)` must cover the same indices.
 *
 * Returns { rho, sign, n } where sign is +1, 0 or −1.
 */
export function measureBridge({ indices, snrOf, wealthOf }) {
  if (!Array.isArray(indices) || indices.length < 3) {
    throw new TypeError('measureBridge: at least 3 indices are required');
  }
  if (typeof snrOf !== 'function' || typeof wealthOf !== 'function') {
    throw new TypeError('measureBridge: snrOf(i) and wealthOf(i) are required');
  }
  const snr = new Float64Array(indices.length);
  const wealth = new Float64Array(indices.length);
  for (let k = 0; k < indices.length; k++) {
    snr[k] = snrOf(indices[k]);
    wealth[k] = wealthOf(indices[k]);
    if (!Number.isFinite(snr[k]) || !Number.isFinite(wealth[k])) {
      throw new RangeError('measureBridge: non-finite value at ' + indices[k]);
    }
  }
  const rho = spearmanRank(snr, wealth);
  return { rho, sign: rho > 0 ? 1 : rho < 0 ? -1 : 0, n: indices.length };
}

/**
 * The SNR term G_α(r) as the brief intends it — a Zipf mass ratio, r^(−α).
 * Whether it may LIFT the composite depends on the measured bridge sign.
 */
export function snrTerm(rank, alpha) {
  assertIn(alpha, 'alpha', ALPHA_RANGE.min, ALPHA_RANGE.max);
  if (!Number.isInteger(rank) || rank < 1) throw new RangeError('rank must be an integer ≥ 1');
  return clamp01(Math.pow(rank, -alpha));
}

/**
 * Health gate — a CEILING, not a multiplier (M03).
 *
 *   closed status     → ceiling PCI_FLOOR, reason named
 *   open status       → ceiling PCI_CEILING, no reason
 *   null / undefined  → closed with `missing_pul_status` (M05)
 *   anything else     → REFUSED (M09): fail closed, never guess
 */
export function healthGate(status) {
  if (status == null) {
    return { open: false, ceiling: PCI_FLOOR, reason: 'missing_pul_status', accepted: false };
  }
  if (PCI_GATE_CLOSED.includes(status)) {
    return { open: false, ceiling: PCI_FLOOR, reason: status, accepted: true };
  }
  if (PCI_GATE_OPEN.includes(status)) {
    return { open: true, ceiling: PCI_CEILING, reason: null, accepted: true };
  }
  return { open: false, ceiling: PCI_FLOOR, reason: 'unrecognized_pul_status', accepted: false };
}

/**
 * Bands, restating ODAL's executive bands (docs/ODAL.md §1.3) at PCI scale —
 * the reader who misreads this number will read it as a probability of
 * holdings, and "Fragile" / "Not supported" already say what PCI needs.
 * docs/PCI.md §6 records the band range the canonical model actually reaches.
 */
export const PCI_BANDS = Object.freeze({
  supported: 0.8,
  directional: 0.5,
  fragile: 0.25,
});

export function pciBand(pci) {
  if (pci >= PCI_BANDS.supported) return 'supported';
  if (pci >= PCI_BANDS.directional) return 'directional';
  if (pci >= PCI_BANDS.fragile) return 'fragile';
  return 'unsupported';
}

/** M08: the residual that travels with every emitted value. */
export const PCI_LIMITATIONS = Object.freeze([
  'PCI is a confidence in a MODEL claim, not a probability that any address holds funds.',
  'The model has no Balance column (docs/LIVE_SYNC.md §7): SNR ∝ Balance is approximated only through the declared star-dominance ⇔ address-rank assumption (docs/PCI.md §4).',
  'ClusterShare is the star’s spatial mode in the projection, not an observed holding cluster; the family authorities are model declarations, not measurements.',
  'The geometric mean is bounded by its weakest input: a tail rank cannot be lifted by a hub membership, and no star in retail foam can exceed the foam’s family share of the authority — which is why the canonical top-100 (all foam) reads near the floor (docs/PCI.md §6).',
  'Seeded inputs reproduce the value exactly; the ranking it consumes is replaced on every generate/reproject.',
]);

export const PCI_NOT_A_MEASURE_OF = Object.freeze([
  'a wallet balance, a holding, or a UTXO set',
  'the likelihood that any real address is funded',
  'a value, a price, or an expected return',
  'permission to move funds — staging stays behind the gated signTransfer path',
]);

/**
 * The composite. Pure, deterministic, no I/O.
 *
 *   S = S_α ∈ (0, 1]     population concentration under the declared α
 *   G = r^(−α) ∈ (0, 1]  the SNR rank read as a Zipf wealth rank
 *   A = A_i ∈ (0, 1]     spatial-mode accumulation authority
 *
 *   bridgeSign = +1  →  PCI = gated( (S · G · A)^{1/3} )     rank is a factor
 *   bridgeSign ≤ 0   →  PCI = gated( (S · A)^{1/2} )         rank is INERT
 *
 * Why the sign changes the FORMULA and not just a caption. The brief asks PCI
 * to rise with SNR_Max. That is only admissible if the ranking orders stars
 * by the accumulation quantity it is being used as a proxy for — i.e. if the
 * measured bridge is positive. When it is negative (as measured, §2), a high
 * rank is evidence about the INSTRUMENT ("quiet cell, loud hash structure"),
 * not about accumulation, and multiplying it into a possession claim would be
 * exactly the failure Covenant M07 exists to stop: a large number whose sign
 * nobody read.
 *
 * So under a non-positive bridge the rank is removed from the product
 * entirely — not inverted, not down-weighted, which would be a rescue (M02) —
 * and the index becomes rank-independent: PCI varies only with the population
 * shape and the star's own mode. Two consequences worth stating plainly:
 *
 *   · the shipped top-100 is 100% retail foam, so under the measured negative
 *     bridge every one of those stars receives the SAME PCI. That is the
 *     result, not a bug: the ranking does not discriminate accumulation among
 *     them, and the number refuses to pretend otherwise.
 *   · a positive bridge, measured on a future model or metric revision,
 *     restores the brief's full form with no code change — the decision is
 *     driven by the measurement, not by a constant.
 *
 * `snrMax` is ACCEPTED and ECHOED but never enters the arithmetic: the
 * brief's intensity input enters as `snrRank` (see the module header).
 *
 * `bridgeSign` defaults to 0 = unknown, which is treated as NOT positive, so
 * the default is the conservative one: the rank is inert until someone
 * measures the bridge. `bridgeRho` is carried through for audit.
 */
export function possessionConfidence({
  snrMax,
  snrRank,
  cohortK,
  wealthAlpha,
  populationN,
  family,
  clusterWeight,
  modeCount,
  pulStatus,
  pul = null,
  bridgeSign = 0,
  bridgeRho = null,
} = {}) {
  assertIn(snrMax, 'snrMax', 0, Number.MAX_VALUE);
  if (!Number.isInteger(snrRank) || snrRank < 1) throw new RangeError('snrRank must be an integer ≥ 1');
  if (!Number.isInteger(cohortK) || cohortK < snrRank) {
    throw new RangeError('cohortK must be an integer ≥ snrRank — the ranking determines its own cohort size');
  }
  assertIn(wealthAlpha, 'wealthAlpha', ALPHA_RANGE.min, ALPHA_RANGE.max);
  assertIn(populationN, 'populationN', 1, Number.MAX_SAFE_INTEGER);
  if (![-1, 0, 1].includes(bridgeSign)) throw new RangeError('bridgeSign must be −1, 0 or +1');
  if (bridgeRho !== null) assertIn(bridgeRho, 'bridgeRho', -1, 1);
  accumulationAuthority({ family, clusterWeight, modeCount }); // shape errors throw first

  const gate = healthGate(pulStatus);
  const inputs = {
    snrMax, snrRank, cohortK, wealthAlpha, populationN, family, clusterWeight, modeCount,
    bridgeSign, bridgeRho,
  };

  const S = distributionScale(wealthAlpha, populationN);
  const G = snrTerm(snrRank, wealthAlpha);
  const A = accumulationAuthority({ family, clusterWeight, modeCount });
  const w = PCI_WEIGHTS;

  const rankAdmitted = bridgeSign > 0;
  const evidence = rankAdmitted
    ? Math.cbrt(Math.max(S, 1e-12) * Math.max(G, 1e-12) * Math.max(A, 1e-12))
    : Math.sqrt(Math.max(S, 1e-12) * Math.max(A, 1e-12));

  const refused = !gate.accepted;
  const floorBound = evidence < PCI_FLOOR;
  const pci = refused || !gate.open
    ? PCI_FLOOR
    : clamp01(Math.min(PCI_CEILING, Math.max(PCI_FLOOR, evidence)));

  const bridge = bridgeSign > 0
    ? {
      sign: bridgeSign, rho: bridgeRho, admitted: true,
      note: 'measured SNR↔wealth bridge is POSITIVE: the rank is admitted as a factor, as the brief intends',
    }
    : bridgeSign < 0
      ? {
        sign: bridgeSign, rho: bridgeRho, admitted: false,
        note: 'measured SNR↔wealth bridge is NEGATIVE (M07: read the sign before the magnitude). The ranking orders stars AGAINST modelled wealth, so the rank is INERT here — excluded from the product rather than inverted or weighted down. This is a property of the shipped metric (SNR divides by Var ℳ, and ℳ is monotone in modelled wealth; docs/PCI.md §2), not of this index.',
      }
      : {
        sign: 0, rho: bridgeRho, admitted: false,
        note: 'bridge sign NOT measured — the conservative default keeps the rank INERT. Call measureBridge() over the population and pass bridgeSign for an audited reading.',
      };

  return {
    schema: PCI_SCHEMA_ID,
    ok: !refused,
    refused,
    reason: gate.reason,
    pci: Number(pci.toFixed(6)),
    evidence: Number(evidence.toFixed(6)),
    floorBound,
    band: pciBand(pci),
    rankAdmitted,
    bridge,
    gate: {
      ...gate,
      note: refused
        ? 'status not in the published PUL contract — the composite refuses to guess (M09)'
        : gate.open
          ? 'PUL health accepted — the composite proceeds under PCI_CEILING'
          : 'PUL health unavailable — the composite is CEILED at PCI_FLOOR; the evidence above it is retained for diagnosis and is not a reading',
    },
    factors: {
      distribution: {
        value: Number(S.toFixed(6)),
        weight: w.distribution,
        input: { wealthAlpha, populationN },
        why: 'top-0.1% Zipf mass share at α, normalized to α = 3 — how concentrated the whole population is expected to be',
      },
      rank: {
        value: Number(G.toFixed(6)),
        weight: rankAdmitted ? w.rank : 0,
        role: rankAdmitted ? 'factor' : 'inert',
        input: { snrRank, cohortK, exponent: wealthAlpha },
        why: rankAdmitted
          ? 'r^(−α): the SNR rank read as a Zipf wealth rank under the population’s own exponent; the measured bridge sign admits it'
          : 'r^(−α) is reported for diagnosis only — with a non-positive bridge sign the rank carries no accumulation evidence and is excluded from the product',
      },
      accumulation: {
        value: Number(A.toFixed(6)),
        weight: w.accumulation,
        input: { family, clusterWeight, modeCount },
        why: 'family authority × a weakly-weighted, saturating mode-share term — a mode’s weight is a population statistic, not a reading of one star',
      },
    },
    weights: rankAdmitted
      ? { ...w }
      : { distribution: w.distribution, rank: 0, accumulation: w.accumulation, normalizer: w.distribution + w.accumulation },
    floor: PCI_FLOOR,
    ceiling: refused || !gate.open ? PCI_FLOOR : PCI_CEILING,
    cappedBy: refused || !gate.open ? gate.reason
      : floorBound ? 'PCI_FLOOR'
        : pci >= PCI_CEILING ? 'PCI_CEILING' : null,
    inputs,
    pul,
    limitations: PCI_LIMITATIONS,
    notAMeasureOf: PCI_NOT_A_MEASURE_OF,
  };
}

/**
 * Measure the SNR↔wealth bridge over a whole sampled population.
 *
 * The bridge is a property of the METRIC and the MODEL together, so it must be
 * measured over the population, not over the ranked top-K — the top-K is
 * survivorship-selected and would report the bridge of the survivors.
 *
 *   snr       Float64Array|number[]   per-index SNR_Max over the sample
 *   wealth    Float64Array|number[]   per-index modelled wealth (keyspace.js)
 *
 * Returns { rho, sign, n, verdict } where verdict names what the sign means
 * for PCI and never claims more than the measurement supports.
 */
export function measurePopulationBridge(snr, wealth) {
  if (!snr || !wealth) throw new TypeError('measurePopulationBridge: snr and wealth are required');
  const n = Math.min(snr.length, wealth.length);
  if (n < 3) throw new RangeError('measurePopulationBridge: at least 3 paired points are required');
  const a = new Float64Array(n), b = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    a[i] = snr[i];
    b[i] = wealth[i];
    if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) {
      throw new RangeError('measurePopulationBridge: non-finite value at index ' + i);
    }
  }
  const rho = spearmanRank(a, b);
  const sign = rho > 0 ? 1 : rho < 0 ? -1 : 0;
  return {
    rho,
    sign,
    n,
    verdict: sign > 0
      ? 'SNR ranks UP with modelled wealth: the brief’s bridge direction holds in this configuration, and PCI admits the rank as a factor.'
      : sign < 0
        ? 'SNR ranks AGAINST modelled wealth: the ranking rewards density quietness (N = Var ℳ) while the wealth law rewards density proximity. The brief’s bridge direction is INVERTED, so PCI keeps the rank inert (docs/PCI.md §2).'
        : 'SNR is uncorrelated with modelled wealth: no bridge direction is supported, so PCI keeps the rank inert.',
  };
}

/**
 * Map a stored snrMax result (src/snr.js computeSnrMax, or the worker's
 * `snrMax` reply) onto per-row PCI readings.
 *
 *   ranking  { top: [{ rank, snr_max, index }], n }
 *   context  {
 *     model,                       population model (wealthAlpha + clusters)
 *     familyOf(index) → { family, cluster },
 *     pulStatus, pul,
 *     bridgeSign, bridgeRho,       measured SNR↔wealth bridge (optional; the
 *                                  conservative default keeps the rank inert)
 *   }
 *
 * Every row is an independent call to possessionConfidence(), same inputs,
 * same output; this function only assembles the per-row context. The summary
 * reports how many DISTINCT PCI values the cohort produced — under a negative
 * bridge it collapses to the number of spatial modes present in the cohort,
 * which is the visible signature of "the ranking does not discriminate
 * accumulation here".
 */
export function pciForRanking(ranking, {
  model,
  familyOf,
  pulStatus,
  pul = null,
  bridgeSign = 0,
  bridgeRho = null,
} = {}) {
  if (!ranking || !Array.isArray(ranking.top) || ranking.top.length === 0) {
    throw new TypeError('pciForRanking: a non-empty snrMax ranking is required');
  }
  if (!model || !Array.isArray(model.clusters)) throw new TypeError('pciForRanking: model with clusters is required');
  if (typeof familyOf !== 'function') throw new TypeError('pciForRanking: familyOf(index) is required');

  const clusters = model.clusters;
  const totalWeight = clusters.reduce((a, c) => a + (c.weight || 0), 0);
  const foamWeight = Math.max(0, 1 - totalWeight);
  const modeCount = clusters.length + (foamWeight > 0 ? 1 : 0);
  const wealthAlpha = Number(model.wealthAlpha ?? ALPHA_RANGE.reference);
  const K = ranking.top.length;
  const N = Math.max(1, Number(ranking.n ?? 0));

  const rows = [];
  for (const t of ranking.top) {
    const origin = familyOf(t.index) || {};
    const clusterIdx = Number.isInteger(origin.cluster) ? origin.cluster : -1;
    const clusterWeight = clusterIdx >= 0 ? Number(clusters[clusterIdx]?.weight ?? 0) : foamWeight;
    const rec = possessionConfidence({
      snrMax: t.snr_max,
      snrRank: t.rank,
      cohortK: K,
      wealthAlpha,
      populationN: N,
      family: origin.family || (clusterIdx >= 0 ? 'cluster member' : 'retail foam'),
      clusterWeight,
      modeCount,
      pulStatus,
      pul,
      bridgeSign,
      bridgeRho,
    });
    rows.push({
      rank: t.rank,
      index: t.index,
      snr_max: t.snr_max,
      family: rec.factors ? (origin.family || null) : null,
      cluster: clusterIdx,
      pci: rec.pci,
      band: rec.band,
      rankAdmitted: rec.rankAdmitted,
      cappedBy: rec.cappedBy,
      factors: rec.factors
        ? {
          distribution: rec.factors.distribution.value,
          rank: rec.factors.rank.value,
          accumulation: rec.factors.accumulation.value,
        }
        : null,
    });
  }

  const distinctPci = new Set(rows.map((r) => r.pci));
  const open = rows.filter((r) => r.cappedBy === null);
  const top = rows[0] || null;
  return {
    schema: PCI_SCHEMA_ID,
    generated_at: new Date().toISOString(),
    metric: 'PCI',
    ordering: 'SNR_Max rank ascending (PCI is reported, it does not re-rank)',
    rankAdmitted: rows.length > 0 && rows[0].rankAdmitted,
    rows,
    summary: {
      count: rows.length,
      cohortK: K,
      populationN: N,
      wealthAlpha,
      modeCount,
      pulStatus: pulStatus ?? null,
      bridgeSign,
      bridgeRho,
      gateOpen: open.length > 0,
      capped: rows.length - open.length,
      pciMin: rows.reduce((m, r) => Math.min(m, r.pci), Infinity),
      pciMax: rows.reduce((m, r) => Math.max(m, r.pci), -Infinity),
      distinctPciValues: distinctPci.size,
      discrimination: distinctPci.size === 1
        ? 'the cohort produces a SINGLE PCI value — under this bridge sign the ranking carries no accumulation evidence, so PCI varies only with spatial mode (docs/PCI.md §6)'
        : 'PCI varies within the cohort',
      top: top ? { rank: top.rank, index: top.index, pci: top.pci, band: top.band } : null,
    },
    limitations: PCI_LIMITATIONS,
    notAMeasureOf: PCI_NOT_A_MEASURE_OF,
  };
}
