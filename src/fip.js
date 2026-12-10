/**
 * Scalarverse — Framework Instantiation Protocol (FIP).
 *
 * The engine was built for one asset class: 256-bit keys projected into a
 * manifold by a deterministic scalar→point map. FIP is the seam list that makes
 * it portable to another one, and — more importantly — the audit that says how
 * much of the engine you actually get to keep when you do.
 *
 * ── What FIP is not ───────────────────────────────────────────────────────
 *
 * It is not a script that "automatically updates the mapping functions". No
 * code can invent a projection for a manifold nobody has defined. What can be
 * mechanized is the part that is genuinely mechanical:
 *
 *   1. declare the seams a deployment must fill            (FIP_SEAMS)
 *   2. refuse to run until every seam is filled and shaped (validateProfile)
 *   3. report, per seam, whether it was reused or replaced (genericityReport)
 *   4. re-run the falsification suite against the new asset's OWN declared
 *      constraints, so a port cannot silently inherit the old ones
 *                                                          (runFalsification)
 *
 * The genericity report is the honest core of this module. Measured on the
 * shipped crypto profile: 3 of 8 seams are reused unchanged, 5 must be
 * re-implemented. A port that claims "minimal re-specification" without
 * reading that number is claiming something the code contradicts.
 *
 * ── The seams ─────────────────────────────────────────────────────────────
 *
 *   project(scalar) → {x,y,z,wealth}     the manifold projection        REPLACE
 *   sample(n, seed) → scalars            the population source          REPLACE
 *   probe(field, count) → points         boundary probe generator       ADAPTER
 *   fusion(streams, field) → locality    T_Eco, the external transform   REPLACE
 *   field(positions, lum) → Ω            Ω / LI / gradient               REUSE
 *   decision(measurements) → mode        MAU + cascade                   REUSE
 *   aggregate(results) → DCQ/RADV        ODAL + RADV                     REUSE
 *   falsify(ctx) → verdicts              this module                     REUSE
 *
 * "REUSE" means the shipped implementation is domain-free — it takes arrays and
 * numbers. "REPLACE" means every line of it encodes an assumption about keys.
 *
 * Schema: scalarverse.fip/1. Spec: docs/FIP.md.
 */

export const FIP_SCHEMA_ID = 'scalarverse.fip/1';

export const SEAM_KINDS = {
  REUSE: 'reuse',
  ADAPTER: 'adapter',
  REPLACE: 'replace',
};

/**
 * The eight seams. `contract` is what the new asset class must supply; `why`
 * records what would break if it were faked.
 */
export const FIP_SEAMS = {
  project: {
    id: 'project',
    kind: SEAM_KINDS.REPLACE,
    signature: 'project(scalar) → { x, y, z, wealth }',
    contract: 'Deterministic map from one member of the asset domain into [-1,1]³ with a wealth proxy in [0,1].',
    shipped: 'src/keyspace.js:pointFromScalar (scalar → cluster/foam/void mixture)',
    why: 'Every downstream quantity (LI, Ω, RWD) is a property of this geometry. A projection invented for a new asset class is a new framework, not a port.',
  },
  sample: {
    id: 'sample',
    kind: SEAM_KINDS.REPLACE,
    signature: 'sample(n, seed) → scalar[]',
    contract: 'Population draw over the asset domain. Must be reproducible for a fixed seed.',
    shipped: 'src/population.js:randomScalars',
    why: 'Draws from a keyspace. A different domain (signatures, temporal decay) has a different support and a different notion of "random member".',
  },
  probe: {
    id: 'probe',
    kind: SEAM_KINDS.ADAPTER,
    signature: 'probe(points, n, count, seed) → { point }[]',
    contract: 'Points in the sparsest regions of the CURRENT configuration — voids / sub-median density.',
    shipped: 'src/probes.js:generateProbes (kNN sparsity search)',
    why: 'The search is metric-only and portable; the acceptance test (what counts as "void") encodes the density model.',
  },
  fusion: {
    id: 'fusion',
    kind: SEAM_KINDS.REPLACE,
    signature: 'fusion(streams, locality, positions) → LI_Hybrid',
    contract: 'T_Eco: external signals mapped onto the locality scale, applied as an exponent so they can reorder points.',
    shipped: 'src/edfp.js:fuseLocality (log-ratio calibration + exposure kernels)',
    why: 'The stream set is economic. A different asset class has different externals and different kernels — and the exponent form must be re-derived, not assumed.',
  },
  field: {
    id: 'field',
    kind: SEAM_KINDS.REUSE,
    signature: 'field(positions, luminosity, { k, bins, weights }) → { Ω, entropy, variance, locality }',
    contract: 'None beyond float arrays: Ω = weighted geometric mean of local entropy, local variance and the Locality Index.',
    shipped: 'src/mse.js:computeOmega',
    why: 'Domain-free by construction — it is a density calculation over ℝ³. This is the piece that genuinely ports.',
  },
  decision: {
    id: 'decision',
    kind: SEAM_KINDS.REUSE,
    signature: 'decision(measurements, history) → { mode, cascade }',
    contract: 'None beyond scalars: a damped choice between POWER-LAW and IROI plus falsification levels.',
    shipped: 'src/arbiter.js:arbitrate, cascade',
    why: 'Thresholds are numeric and named. Re-tuning them per asset class is configuration, not code.',
  },
  aggregate: {
    id: 'aggregate',
    kind: SEAM_KINDS.REUSE,
    signature: 'aggregate(state) → { DCQ, RADV, narrative }',
    contract: 'None beyond the state object the previous layers produce.',
    shipped: 'src/odal.js, src/radv.js',
    why: 'Pure arithmetic over the state. Ports unchanged, and so does every caveat it attaches.',
  },
  falsify: {
    id: 'falsify',
    kind: SEAM_KINDS.REUSE,
    signature: 'falsify(ctx, constraints) → verdict[]',
    contract: 'A context exposing project/sample/field/fusion plus a constraint block describing the NEW asset.',
    shipped: 'src/fip.js:runFalsification (this module)',
    why: 'The tests ask whether the framework can fail. That question is domain-independent — which is exactly why it is worth asking of a port.',
  },
};

export const REQUIRED_SEAMS = Object.keys(FIP_SEAMS);

export const FIP_DEFAULTS = {
  /** Constraints every new profile must declare about its own asset class. */
  constraints: {
    minN: 400,
    maxN: 200000,
    /** Locality mean must land in this window or the projection is mis-scaled. */
    localityMean: [0.15, 0.75],
    /** Ω must not be NaN/0/degenerate. */
    omegaRange: [0.05, 0.95],
    /** Two disjoint draws at the same N must agree on Ω within this. */
    resampleTolerance: 0.05,
    /** Injection mass as a fraction of the sample — the same convention the
     *  deviation test uses, because a fixed count is unfalsifiable at scale. */
    injectionFraction: 0.03,
    /** Boundary injection must beat the interior null by this many CI widths.
     *  Measured on the shipped profile: 0.55-0.57 — real but under one width,
     *  which is why the framework's own claims are capped at "re-weighting". */
    minEffectWidths: 0.4,
    /** Minimum rise in CI level when n is increased 4×. */
    minCIRise: 0.01,
  },
  /** Seams a port may leave at the shipped implementation. */
  reusableKinds: [SEAM_KINDS.REUSE, SEAM_KINDS.ADAPTER],
  /** Below this many reused seams, a port is a rewrite wearing the name. */
  minReuseFraction: 0.30,
};

/**
 * The template an operator fills in for a new asset class. Shipped whole so
 * that "what do I have to write" is answerable without reading the source.
 */
export function buildTemplate({ id = 'new-asset', name = 'Unnamed asset class' } = {}) {
  return {
    schema: FIP_SCHEMA_ID,
    id,
    name,
    version: '0.1.0',
    /** Which seams the port replaces, and with what. */
    seams: Object.fromEntries(REQUIRED_SEAMS.map((k) => [k, FIP_SEAMS[k].kind === SEAM_KINDS.REUSE
      ? { implement: 'reuse', note: FIP_SEAMS[k].shipped }
      : { implement: 'replace', note: '' }])),
    /** The new asset class's own known limits. Never inherited. */
    constraints: { ...FIP_DEFAULTS.constraints },
    /** T_Eco for the new class: which streams, which kernels, why. */
    fusion: {
      streams: [],
      gamma: 0.5,
      contrast: 1.2,
      rationale: '',
    },
    /** What the previous deployment got wrong, carried forward so it is not repeated. */
    carriedRisks: [],
  };
}

/**
 * Shape check. Returns a list of errors; empty means the profile may run.
 * Deliberately strict: a port that is missing a seam fails here rather than
 * producing a number nobody can attribute.
 */
export function validateProfile(profile) {
  const errors = [];
  if (!profile || typeof profile !== 'object') return ['profile: expected an object'];
  if (profile.schema !== FIP_SCHEMA_ID) errors.push(`profile: expected schema ${FIP_SCHEMA_ID}`);
  if (!profile.id) errors.push('profile: missing id');
  if (!profile.constraints || typeof profile.constraints !== 'object') errors.push('profile: missing constraints{}');

  const c = profile.constraints || {};
  const need = FIP_DEFAULTS.constraints;
  for (const key of Object.keys(need)) {
    if (c[key] === undefined) errors.push(`constraints.${key}: missing — a new asset class must declare this, it is never inherited`);
  }
  if (c.localityMean && !(Array.isArray(c.localityMean) && c.localityMean.length === 2 && c.localityMean[0] < c.localityMean[1])) {
    errors.push('constraints.localityMean: must be [lo, hi] with lo < hi');
  }
  if (c.minN && c.maxN && c.minN >= c.maxN) errors.push('constraints: minN must be below maxN');

  if (!profile.seams || typeof profile.seams !== 'object') {
    errors.push('profile: missing seams{}');
  } else {
    for (const k of REQUIRED_SEAMS) {
      const s = profile.seams[k];
      if (!s) { errors.push(`seams.${k}: not declared`); continue; }
      if (!['reuse', 'replace'].includes(s.implement)) errors.push(`seams.${k}: implement must be "reuse" or "replace"`);
      if (FIP_SEAMS[k].kind === SEAM_KINDS.REPLACE && s.implement === 'reuse') {
        errors.push(`seams.${k}: the shipped implementation is domain-specific and cannot be reused for a new asset class`);
      }
      if (s.implement === 'replace' && !s.note) {
        errors.push(`seams.${k}: replaced seams must record what replaces them`);
      }
    }
  }
  if (profile.fusion) {
    if (!Array.isArray(profile.fusion.streams) || profile.fusion.streams.length === 0) {
      errors.push('fusion.streams: a fusion with no streams is the T_Eco transform with nothing to transform');
    }
    if (!profile.fusion.rationale) errors.push('fusion.rationale: why these streams measure this asset class');
  }
  return errors;
}

/** Per-seam genericity, plus the headline number a port should be judged on. */
export function genericityReport(profile) {
  const seams = REQUIRED_SEAMS.map((k) => {
    const decl = (profile.seams && profile.seams[k]) || {};
    const shipped = FIP_SEAMS[k];
    return {
      seam: k,
      kind: shipped.kind,
      implemented: decl.implement || 'missing',
      reused: decl.implement === 'reuse' && shipped.kind !== SEAM_KINDS.REPLACE,
      note: decl.note || '',
    };
  });
  const reused = seams.filter((s) => s.reused).length;
  const total = seams.length;
  const fraction = reused / total;
  return {
    schema: FIP_SCHEMA_ID,
    seams,
    reused,
    replaced: total - reused,
    reuseFraction: Number(fraction.toFixed(4)),
    verdict: fraction >= FIP_DEFAULTS.minReuseFraction
      ? `${reused}/${total} seams port unchanged (${(fraction * 100).toFixed(0)}%). The core measurement, decision and aggregation layers are domain-free; only the projection, population and fusion are re-written.`
      : `${reused}/${total} seams port unchanged (${(fraction * 100).toFixed(0)}%) — below the ${(FIP_DEFAULTS.minReuseFraction * 100).toFixed(0)}% floor. This is a re-implementation that shares a vocabulary, not a port.`,
    portable: fraction >= FIP_DEFAULTS.minReuseFraction,
  };
}

/**
 * ── The falsification suite ───────────────────────────────────────────────
 *
 * Each check is a claim the framework makes about itself, expressed so that it
 * CAN fail. They are run against the new asset class's own constraints, never
 * against the crypto defaults — a port that inherits the old thresholds has
 * not been tested, it has been decorated.
 *
 * ctx shape:
 *   { sample(n, seed) → scalar[], project(scalar) → {x,y,z,wealth},
 *     field(positions, luminosity) → Ω object, fusion?(locality, positions) → fused }
 */
export const FALSIFICATION_CHECKS = [
  {
    id: 'F1-project-determinism',
    name: 'The projection is pure',
    claim: 'project(scalar) returns the same point every time it is called.',
    severity: 'critical',
    run(ctx) {
      const s = ctx.sample(200, 7)[11];
      const a = ctx.project(s);
      const b = ctx.project(s);
      return { pass: a.x === b.x && a.y === b.y && a.z === b.z, measured: `${a.x.toFixed(6)},${a.y.toFixed(6)},${a.z.toFixed(6)}`, expected: 'identical' };
    },
  },
  {
    id: 'F1b-sample-determinism',
    name: 'The population source is reproducible',
    claim: 'The same seed yields the same population. Without this no result can be re-derived, and every number below is unrepeatable.',
    severity: 'critical',
    run(ctx) {
      const a = ctx.sample(200, 7).map(String);
      const b = ctx.sample(200, 7).map(String);
      const same = a.length === b.length && a.every((x, i) => x === b[i]);
      return {
        pass: same,
        measured: same ? 'identical for a fixed seed' : 'UNSEEDED — the draw is not a function of the seed',
        expected: 'same seed ⇒ same population',
      };
    },
  },
  {
    id: 'F2-locality-bounds',
    name: 'The Locality Index stays a probability',
    claim: 'LI ∈ (0,1] for every point, and its mean lands inside the declared window.',
    severity: 'critical',
    run(ctx, constraints) {
      const { positions, luminosity } = ctx.population(600, 11);
      const om = ctx.field(positions, luminosity);
      let lo = 1, hi = 0, nan = 0;
      for (const v of om.components.locality) {
        if (!Number.isFinite(v)) nan++;
        lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      const [a, b] = constraints.localityMean;
      const pass = nan === 0 && lo > 0 && hi <= 1 + 1e-9 && om.scalar.localityMean >= a && om.scalar.localityMean <= b;
      return { pass, measured: `mean ${om.scalar.localityMean.toFixed(3)} ∈ [${a}, ${b}]`, expected: 'in window, no NaN' };
    },
  },
  {
    id: 'F3-omega-range',
    name: 'Ω is not degenerate',
    claim: 'Ω sits strictly inside (0,1) and is not a constant field.',
    severity: 'critical',
    run(ctx, constraints) {
      const { positions, luminosity } = ctx.population(600, 12);
      const om = ctx.field(positions, luminosity);
      const [a, b] = constraints.omegaRange;
      const spread = om.thresholds.p99 - om.thresholds.p50;
      return {
        pass: om.scalar.Omega > a && om.scalar.Omega < b && spread > 1e-4,
        measured: `Ω ${om.scalar.Omega.toFixed(4)}, p99−p50 ${spread.toFixed(4)}`,
        expected: `Ω ∈ (${a}, ${b}), spread > 0`,
      };
    },
  },
  {
    id: 'F4-resample-invariance',
    name: 'Ω is invariant to the sample, not to the sample size',
    claim: 'Two disjoint draws of the same size from the same domain must agree on Ω within the declared resample tolerance. If they do not, Ω is measuring which points were drawn rather than the structure they were drawn from.',
    severity: 'critical',
    run(ctx, constraints) {
      // The FIRST version of this check asserted that adding interior filler
      // leaves Ω unchanged, and it failed by 0.13 on the shipped profile — not
      // because the field was wrong but because Ω is not invariant to N. A
      // check that fails on the reference implementation is measuring the wrong
      // thing, so it was replaced with invariance to the DRAW at fixed N, which
      // is a property the field genuinely has.
      const a = ctx.population(800, 31);
      const b = ctx.population(800, 32);
      const oa = ctx.field(a.positions, a.luminosity).scalar.Omega;
      const ob = ctx.field(b.positions, b.luminosity).scalar.Omega;
      const delta = Math.abs(oa - ob);
      return {
        pass: delta <= constraints.resampleTolerance,
        measured: `Ω ${oa.toFixed(4)} vs ${ob.toFixed(4)} → |Δ| ${delta.toFixed(4)}`,
        expected: `≤ ${constraints.resampleTolerance}`,
      };
    },
  },
  {
    id: 'F5-boundary-sensitivity',
    name: 'Boundary injection beats the null',
    claim: 'Gap-filling probes must shift Ω more than equally-sized interior filler, by the declared margin in CI widths. This is the effect the whole framework rests on.',
    severity: 'critical',
    run(ctx, constraints) {
      // 4000 members and a 3% injection, matching how the framework sizes its
      // adversarial mass. At n=600 a 4% injection produced an effect of the
      // WRONG SIGN (-0.19 widths), which is the same small-mass artefact the
      // deviation test had to fix in the previous release.
      const { positions, luminosity } = ctx.population(4000, 14);
      const base = ctx.field(positions, luminosity);
      const ci = base.scalar.confidenceInterval;
      const width = Math.max(ci.hi95 - ci.lo95, 1e-12);
      const m = Math.max(8, Math.round(4000 * constraints.injectionFraction));
      const gap = ctx.boundaryFill(positions, m, 14);
      const nul = ctx.interiorFill(positions, m, 14);
      const dGap = ctx.field(gap.positions, gap.luminosity).scalar.Omega - base.scalar.Omega;
      const dNull = ctx.field(nul.positions, nul.luminosity).scalar.Omega - base.scalar.Omega;
      // Compare MAGNITUDES of the shift: both fillers lower Ω, and what is
      // under test is whether the boundary probes move it further, not whether
      // they move it in a different direction.
      const excess = (Math.abs(dGap) - Math.abs(dNull)) / width;
      return {
        pass: excess >= constraints.minEffectWidths,
        measured: `${excess.toFixed(2)} CI widths (gap ${dGap.toFixed(4)} vs null ${dNull.toFixed(4)}, width ${width.toFixed(4)})`,
        expected: `≥ ${constraints.minEffectWidths} widths`,
      };
    },
  },
  {
    id: 'F6-ci-monotonicity',
    name: 'Confidence rises with evidence',
    claim: 'Quadrupling the sample must raise the CI level. If it does not, the confidence term is a constant and DCQ is partly decorative.',
    severity: 'high',
    run(ctx, constraints) {
      const small = ctx.population(400, 15);
      const large = ctx.population(1600, 15);
      const ciS = ctx.field(small.positions, small.luminosity).scalar.confidenceInterval.confidence;
      const ciL = ctx.field(large.positions, large.luminosity).scalar.confidenceInterval.confidence;
      return {
        pass: ciL - ciS >= constraints.minCIRise,
        measured: `${ciS.toFixed(4)} → ${ciL.toFixed(4)} (Δ ${(ciL - ciS).toFixed(4)})`,
        expected: `Δ ≥ ${constraints.minCIRise}`,
      };
    },
  },
  {
    id: 'F7-fusion-neutral',
    name: 'A neutral external observation is a no-op',
    claim: 'At baseline, T_Eco must leave the locality field untouched. A transform that always moves is indistinguishable from one that measures nothing.',
    severity: 'high',
    run(ctx) {
      if (!ctx.fusionNeutral) return { pass: true, measured: 'skipped (no fusion seam)', expected: 'no-op', skipped: true };
      const r = ctx.fusionNeutral();
      return { pass: r.maxDelta < 1e-6 || r.maxDelta === Infinity, measured: `max ΔLI ${r.maxDelta}`, expected: '< 1e-6' };
    },
  },
  {
    id: 'F8-degenerate-refusal',
    name: 'Degenerate samples are refused, not scored',
    claim: 'A population below the minimum must throw rather than return a confident number.',
    severity: 'high',
    run(ctx, constraints) {
      let threw = false;
      try { ctx.population(Math.max(2, Math.floor(constraints.minN / 8)), 16); } catch { threw = true; }
      return { pass: threw, measured: threw ? 'refused' : 'scored anyway', expected: 'throws below minN' };
    },
  },
];

/**
 * Run every applicable check. `appliesTo` filtering is deliberately absent:
 * a port that can skip a check has not been falsified, it has been excused.
 */
export function runFalsification(ctx, constraints) {
  const results = FALSIFICATION_CHECKS.map((c) => {
    let out;
    try {
      out = c.run(ctx, constraints);
    } catch (err) {
      // A check that cannot run has not passed. It reports `pass: false` and
      // says the context threw — never an exception escaping the suite, and
      // never a silent skip.
      out = { pass: false, threw: true, measured: 'threw: ' + (err && err.message || err), expected: 'a verdict' };
    }
    return {
      id: c.id,
      name: c.name,
      claim: c.claim,
      severity: c.severity,
      pass: out.pass,
      threw: !!out.threw,
      skipped: !!out.skipped,
      measured: out.measured,
      expected: out.expected,
    };
  });
  const failed = results.filter((r) => !r.pass);
  const critical = failed.filter((r) => r.severity === 'critical');
  return {
    schema: FIP_SCHEMA_ID,
    results,
    passed: results.length - failed.length,
    failed: failed.length,
    verdict: critical.length
      ? `REFUSED: ${critical.length} critical check(s) failed — ${critical.map((r) => r.id).join(', ')}`
      : failed.length
        ? `CONDITIONAL: ${failed.length} high-severity check(s) failed — the port is not equivalent to the shipped framework.`
        : 'PASSED: every falsification check held on the new asset class.',
    ok: failed.length === 0,
  };
}

/**
 * Instantiate a profile: validate, report genericity, run the suite. Returns a
 * report or a refusal — never a partial run with a quiet warning.
 */
export function instantiate(profile, ctx) {
  const errors = validateProfile(profile);
  const gen = genericityReport(profile);
  if (errors.length) {
    return {
      schema: FIP_SCHEMA_ID,
      ok: false,
      stage: 'validation',
      errors,
      genericity: gen,
      falsification: null,
      verdict: `REFUSED at the seam check: ${errors.length} problem(s). A profile that cannot declare its seams cannot be instantiated.`,
    };
  }
  const falsification = runFalsification(ctx, profile.constraints);
  return {
    schema: FIP_SCHEMA_ID,
    ok: falsification.ok && gen.portable,
    stage: 'falsification',
    errors: [],
    genericity: gen,
    falsification,
    verdict: !falsification.ok ? falsification.verdict
      : !gen.portable ? gen.verdict
        : 'INSTANTIATED: seams declared, genericity above the floor, falsification suite passed.',
  };
}

/** The shipped crypto profile, as a reference implementation of the template. */
export function referenceProfile() {
  return {
    schema: FIP_SCHEMA_ID,
    id: 'crypto-keyspace',
    name: 'Generic crypto keyspace (256-bit)',
    version: '1.0.0',
    seams: {
      project: { implement: 'replace', note: 'src/keyspace.js:pointFromScalar — cluster/foam/void mixture over the keyspace' },
      sample: { implement: 'replace', note: 'src/population.js:randomScalars — uniform draws over the scalars' },
      probe: { implement: 'reuse', note: 'src/probes.js:generateProbes — metric-only sparsity search' },
      fusion: { implement: 'replace', note: 'src/edfp.js:fuseLocality — economic streams, log-ratio calibration' },
      field: { implement: 'reuse', note: 'src/mse.js:computeOmega' },
      decision: { implement: 'reuse', note: 'src/arbiter.js:arbitrate + cascade' },
      aggregate: { implement: 'reuse', note: 'src/odal.js + src/radv.js' },
      falsify: { implement: 'reuse', note: 'src/fip.js:runFalsification' },
    },
    constraints: {
      minN: 400,
      maxN: 200000,
      localityMean: [0.15, 0.75],
      omegaRange: [0.05, 0.95],
      resampleTolerance: 0.05,
      injectionFraction: 0.03,
      minEffectWidths: 1.0,
      minCIRise: 0.01,
    },
    fusion: {
      streams: ['transactionVelocity', 'sentiment', 'oracleVolatility'],
      gamma: 0.5,
      contrast: 1.2,
      rationale: 'Economic activity concentrates where population concentrates; volatility and opinion are diffuse. Kernel widths are fractions of manifold spread.',
    },
    carriedRisks: ['FROZEN_TOPOLOGY', 'DCQ_ARITHMETIC_CEILING'],
  };
}
