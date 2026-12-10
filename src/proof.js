/**
 * Scalarverse — Theoretical Proof Structure export (MSE deliverable).
 *
 * The final deliverable is NOT a list of addresses. It is a falsifiable
 * statement of the system's epistemic position: the Ontological State
 * Vector summary, the informational entropy density gradient, the SIH
 * stress-test verdict with its power and noise floor, and an explicit
 * confidence statement (CI) on the system's ability to predict
 * concentration given the known constraints.
 *
 * Schema: scalarverse.proof-structure/1
 */
export const PROOF_SCHEMA_ID = 'scalarverse.proof-structure/1';

export function buildProofStructure({
  omega,
  sih,
  params = {},
  generatedAt = new Date().toISOString(),
} = {}) {
  if (!omega || !omega.scalar) throw new Error('proof: no Ω field — enumerate the manifold first');
  const s = omega.scalar;
  const ci = s.confidenceInterval || null;

  const statement = ci
    ? `Given a ${params.samplePoints ?? s.n}-point sample of the projected manifold (grid B=${s.gridBins}, k=${omega.params?.k ?? '—'}), the system estimates the divergence between its deterministic mapping and the observed parameter variance at Ω̄ = ${s.Omega.toFixed(5)} with a 95% bootstrap interval of [${ci.lo95.toFixed(5)}, ${ci.hi95.toFixed(5)}] (CI = ${(100 * ci.confidence).toFixed(1)}%).`
    : `Ω̄ = ${s.Omega.toFixed(5)} (no confidence interval computed).`;

  const sihStatement = sih
    ? `SIH verdict: ${sih.verdict}. Boundary injection moved Ω̄ by ${sih.gapfill.delta.toExponential(3)}; the equal-mass interior null moved it by ${sih.nullControl.delta.toExponential(3)}; effect = ${sih.effect.toExponential(3)} at ${sih.resolution.toFixed(2)}× the 2σ sampling noise, with injection power φ = ${(100 * sih.power).toFixed(2)}%. ${sih.verdict === 'supported' ? 'The hypothesis is consistent with the data at this power.' : sih.verdict === 'null' ? 'The hypothesis is not supported at this power: boundary mass does not separate from interior mass.' : sih.verdict === 'underpowered' ? 'The test lacks the power to decide; increase injected mass (S, not D).' : 'The effect exists but is not resolved above noise; the hypothesis remains undecided.'}` : 'SIH not yet stress-tested.';

  return {
    schema: PROOF_SCHEMA_ID,
    generated_at: generatedAt,
    framing: 'Metaphysical State Enumeration — resolving the ontological gap between the discrete construct (simulation space) and continuous probabilistic reality (external market).',
    scope_notice: 'Statistics of a modeled projection only. No balances, no per-wallet data, no key material beyond the session-generated sample.',
    definitions: {
      OntologicalStateVector: 'Ω_i = (H_i^wH · V_i^wV · LI_i^wL)^(1/Σw)',
      entropy_of_D: 'H_i = −Σ_j p̂_j log p̂_j / log 27 (local Shannon entropy of the mapping over the 27-cell neighbourhood)',
      variance_of_V: 'V_i = ρ/(1+ρ), ρ = Var_local(L)/σ²',
      locality_index: 'LI_i = exp(−r_k(i)/r_med)',
      divergence: 'Divergence := Ω̄ = n⁻¹ Σ_i Ω_i',
      gradient: '∇Ω(c) = central finite difference of the cell-mean Ω field; gradientDensity = mean |∇Ω|',
      confidence: 'CI = 1 − (u95 − l95)/(2Ω̄), bootstrap over the sample',
      sih: 'effect = ΔΩ_gap − ΔΩ_null; supported iff |effect|/floor ≥ 1, |effect| ≥ 2σ, and |effect| ≥ 0.5|ΔΩ_null|',
    },
    weights: omega.params?.weights || null,
    ontological_state: {
      Omega: s.Omega,
      divergence: s.divergence,
      entropy_global: s.entropyGlobal,
      variance_global: s.varianceGlobal,
      locality_mean: s.localityMean,
      gradient_density: s.gradientDensity,
      gradient_max: s.gradientMax,
      occupied_cells: s.cellCount,
      grid_bins: s.gridBins,
      thresholds: omega.thresholds,
      sample_points: s.n,
    },
    confidence: ci
      ? {
        method: 'nonparametric bootstrap of Ω̄ (deterministic seed)',
        replicates: ci.replicates,
        mean: ci.mean,
        sd: ci.sd,
        lo95: ci.lo95,
        hi95: ci.hi95,
        confidence: ci.confidence,
        prior_width: ci.priorWidth,
        induction_note: 'Prior → posterior shrinkage of the interval is the Bayesian induction step under extreme parameter-space scarcity.',
      }
      : null,
    sih: sih
      ? {
        verdict: sih.verdict,
        effect: sih.effect,
        delta_gap: sih.gapfill.delta,
        delta_null: sih.nullControl.delta,
        effect_floor: sih.effectFloor,
        ratio: sih.ratio,
        noise_floor_2sigma: sih.noiseFloor,
        resolution: sih.resolution,
        power: sih.power,
        boundary_share_not_reproduced: sih.nullFraction,
        injected: sih.gapfill.injected,
        candidates: sih.gapfill.attempted,
        seed: sih.seed,
      }
      : null,
    statements: { confidence_statement: statement, sih_statement: sihStatement },
    constraints: {
      sample_points: s.n,
      grid_bins: s.gridBins,
      k: omega.params?.k ?? null,
      note: 'Extreme parameter-space scarcity: the space is 2^bits and only a sample is enumerable. All statements are conditional on this sample.',
    },
  };
}
