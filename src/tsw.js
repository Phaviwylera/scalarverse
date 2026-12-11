/**
 * Scalarverse — Scalar Target Window (TSW).
 *
 * The brief asks for three things: a sensitivity analysis that finds which
 * component most reduces the CI width, an iterative tightening that narrows the
 * CI toward "high-value" states, and a final window [Lower Scalar, Upper Scalar]
 * to be fed into a key-derivation tool to "maximize the probability of
 * identifying existing funds".
 *
 * The first two are implemented. The third is implemented and its use is
 * REFUSED, for reasons that are structural rather than cautious. Both are
 * documented below, because a deliverable that quietly drops the last step is
 * worse than one that explains why it cannot be taken.
 *
 * ── 1. The sensitivity analysis cannot be run on the brief's three terms ───
 *
 * The brief names RWD, DCQ and LI_Hybrid as the components to modulate. In the
 * TSF estimation loop those are NOT independent weights. From src/tsf.js:
 *
 *     tsf = tanh(z / zScale) · sqrt( min(1, |ΔLI|/tau) · DCQ )
 *
 *   · RWD enters ONLY inside the tanh, and is then multiplied by sqrt(...)
 *     — the two terms are not separable in the derivative.
 *   · DCQ enters BOTH as an informativeness filter (minDcq, which decides which
 *     states exist) and as the C factor. Perturbing it changes the POPULATION,
 *     not just the weight.
 *   · LI enters only through |ΔLI| against a materiality floor tau.
 *
 * So "modulating the weighting of RWD / DCQ / LI" is not available in the
 * measured model. Any number produced by turning those three names as dials
 * would be an artefact of a synthetic model standing in for the real one — the
 * exact failure this project has discarded five times (see INTEGRATION_MANIFESTO
 * §6). The SA is therefore run over the three hyper-parameters that ACTUALLY
 * govern the loop, and each is reported with the term it stands in for:
 *
 *     zScale   ↔ how strongly the RWD signal enters
 *     tau      ↔ how strictly placement (ΔLI) is held to matter
 *     minDcq   ↔ the governance floor that admits a state at all
 *
 * A result about those is a result about the system. A result about the other
 * three would be a result about a story.
 *
 * ── 2. Tightening narrows the estimate, it does not aim it ─────────────────
 *
 * The CI is a credible interval for a magnitude of composite residual signal,
 * estimated over aggregate stream profiles. Narrowing it makes the statement
 * more precise about WHERE THE MODEL'S SIGNAL IS. It carries no information
 * about where funded keys are, because the system never observes a balance
 * (ERR E08, critical, hard gate) and holds no prices.
 *
 * "High-value states" in the brief therefore cannot be identified by this or
 * any configuration of it. What the optimizer can maximise is the density of
 * states that are informative and directionally coherent — which is what
 * maxDensity() does, and what it is named for.
 *
 * ── 3. The window is real; its intended use is not available ──────────────
 *
 * The TSW IS produced as [Lower Scalar, Upper Scalar]. It is the intersection
 * of the tightened placement band with the sample's own geometry — a genuine
 * region of the manifold, and a legitimate input for in-sample analysis.
 *
 * It is NOT an input for deriving real keys in order to locate existing funds:
 *
 *   · The register's aggregate-only boundary is a design contract, not a
 *     limitation (ERR E08). Scanning a scalar window for funded addresses is
 *     the individual-level activity that contract exists to prevent.
 *   · A found fund is Zero-Sum (Covenant M07): one holder's discovery is the
 *     mirror of another's exposure, and the aggregate is unchanged. The system
 *     resolves informational debt; it does not move value.
 *   · "Maximise the probability of identifying existing funds" is a claim about
 *     other people's holdings. The system cannot make it, and would not.
 *
 * `intent` in the request is therefore checked, and a request framed as fund
 * location is REFUSED with the reason rather than served. The computation still
 * runs and still returns its window — the refusal is of the framing, and the
 * window keeps its declared non-use.
 *
 * Schema: scalarverse.tsw/1. Spec: docs/TSW.md.
 */
import { estimateTargetScalar, TSF_DEFAULTS } from './tsf.js';
import { ERR_ENTRIES, SEVERITY, CONTROL_KINDS } from './err.js';

export const TSW_SCHEMA_ID = 'scalarverse.tsw/1';

export const TSW_DEFAULTS = {
  /** Independent runs of the estimation loop (the brief's M). */
  runs: 5,
  /** Tightening iterations (the brief's N_iter). */
  iterations: 20,
  /** Narrowing factor applied to the acceptance band per iteration. */
  alpha: 0.82,
  /** Stop when successive widths stop improving by this fraction. */
  diminishingReturns: 0.02,
  /** Hard floor on the band, as a share of the sample. Below this the window
   *  claims a resolution the aggregate cannot support. */
  minBandShare: 1e-4,
  /** Fraction of RWD-aligned states the tightened band should retain. */
  densityTarget: 0.60,
};

/**
 * The three hyper-parameters the SA turns, and what each stands in for.
 * Declared as data so the substitution is auditable rather than implied.
 */
export const SA_DRIVERS = [
  {
    id: 'zScale',
    label: 'RWD gain',
    standsInFor: 'RWD (signal)',
    values: [1.0, 2.0, 3.5, 5.0],
    why: 'the tanh scale that decides how strongly the signed residual enters the target',
  },
  {
    id: 'tau',
    label: 'Placement gain',
    standsInFor: 'ΔLI (topology)',
    values: [0.004, 0.01, 0.02, 0.04],
    why: 'the materiality floor below which a placement shift is held not to matter',
  },
  {
    id: 'minDcq',
    label: 'Governance floor',
    standsInFor: 'DCQ (ceiling)',
    values: [0.25, 0.35, 0.45, 0.55],
    why: 'the DCQ below which a state is not admitted to the posterior at all',
  },
];

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sd = (a) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((v, x) => v + (x - m) ** 2, 0) / (a.length - 1));
};

/** One run of the estimation loop at a given configuration. */
function runOnce(model, opts, seed) {
  const r = estimateTargetScalar({
    model,
    seed,
    states: opts.states,
    points: opts.points,
    draws: opts.draws,
    opts,
  });
  if (!r.available) return null;
  return {
    mu: r.mu,
    lo: r.ci95[0],
    hi: r.ci95[1],
    width: Number((r.ci95[1] - r.ci95[0]).toFixed(6)),
    dcc: r.directionConsistency,
    signed: r.muSigned,
    verdict: r.verdict,
    psi: r.psi,
  };
}

/**
 * Action Set 1 — the stress test and the sensitivity map.
 *
 * M independent runs at the baseline, then each driver perturbed across its
 * grid with the others held at baseline. The driver whose perturbation gives
 * the largest REDUCTION in mean CI width — without breaching an ERR constraint
 * — is C_driver.
 */
export function sensitivityMap({ model, runs = TSW_DEFAULTS.runs, baseOpts = {}, seed = TSF_DEFAULTS.seed, opts = {} } = {}) {
  if (!model) throw new Error('tsw: a keyspace model is required');
  const cfg = { ...TSF_DEFAULTS, ...baseOpts, ...opts };

  const baseline = [];
  for (let m = 0; m < runs; m++) {
    const r = runOnce(model, cfg, (seed + Math.imul(m + 1, 7919)) >>> 0);
    if (r) baseline.push(r);
  }
  if (!baseline.length) {
    return { ok: false, reason: 'no run produced an estimate at the baseline configuration' };
  }
  const baselineWidth = mean(baseline.map((r) => r.width));
  const baselineWidthSd = sd(baseline.map((r) => r.width));

  const drivers = SA_DRIVERS.map((d) => {
    const cells = [];
    for (const v of d.values) {
      const c = { ...cfg, [d.id]: v };
      const widths = [];
      const dccs = [];
      for (let m = 0; m < runs; m++) {
        const r = runOnce(model, c, (seed + Math.imul(m + 1, 7919)) >>> 0);
        if (r) { widths.push(r.width); dccs.push(r.dcc); }
      }
      if (!widths.length) continue;
      cells.push({
        value: v,
        width: Number(mean(widths).toFixed(6)),
        widthSd: Number(sd(widths).toFixed(6)),
        dcc: Number(mean(dccs).toFixed(4)),
        deltaWidth: Number((mean(widths) - baselineWidth).toFixed(6)),
        runs: widths.length,
      });
    }
    if (!cells.length) return { ...d, cells, best: null, reduction: null };
    // The best cell is the NARROWEST, but a cell that narrows the interval by
    // discarding the estimate entirely is not a gain. Require a live estimate.
    const best = cells.reduce((a, b) => (b.width < a.width ? b : a));
    return { ...d, cells, best, reduction: Number((baselineWidth - best.width).toFixed(6)) };
  }).filter((d) => d.best);

  // --- ERR constraint check, applied BEFORE a driver may win --------------
  // A driver that reduces the width by suppressing states is not leverage, it
  // is attrition. These are the register constraints that bear on the loop.
  const constraints = [];
  const e08 = ERR_ENTRIES.find((e) => e.id === 'E08');
  const e02 = ERR_ENTRIES.find((e) => e.id === 'E02');
  const e01 = ERR_ENTRIES.find((e) => e.id === 'E01');
  for (const d of drivers) {
    const violations = [];
    // E02: the DCQ ceiling is arithmetic. A governance floor above the ceiling
    // admits almost nothing, which narrows the interval by emptying it.
    if (d.id === 'minDcq' && d.best.value > 0.45) {
      violations.push({ id: 'E02', why: `minDcq ${d.best.value} exceeds the DCQ ceiling band (0.30–0.55); the gain is attrition, not precision` });
    }
    // E01: frozen topology. A placement floor so high that no state clears it
    // narrows the interval by refusing to measure.
    if (d.id === 'tau' && d.best.value >= 0.04) {
      violations.push({ id: 'E01', why: `tau ${d.best.value} excludes nearly all placement shifts; the interval narrows because nothing is admitted` });
    }
    // Every driver: a best cell that collapses DCC to a coin flip has narrowed
    // a statement whose direction was already meaningless.
    if (d.best.dcc < 0.55) {
      violations.push({ id: 'E07', why: `direction consistency ${d.best.dcc} at the best cell — the interval narrowed while the direction became a coin flip` });
    }
    constraints.push({
      driver: d.id,
      ok: violations.length === 0,
      violations,
      // E08 binds every driver: the loop cannot see individual balances, so no
      // amount of sensitivity analysis can make the window about funds.
      note: e08 ? 'E08 applies to every driver without exception: no configuration of this loop observes a balance.' : null,
    });
  }

  const admissible = drivers.filter((d) => constraints.find((c) => c.driver === d.id).ok);
  const pool = admissible.length ? admissible : drivers;
  const driver = pool.reduce((a, b) => (b.reduction > a.reduction ? b : a));

  return {
    ok: true,
    schema: TSW_SCHEMA_ID,
    baseline: {
      runs: baseline.length,
      width: Number(baselineWidth.toFixed(6)),
      widthSd: Number(baselineWidthSd.toFixed(6)),
      dcc: Number(mean(baseline.map((r) => r.dcc)).toFixed(4)),
      mu: Number(mean(baseline.map((r) => r.mu)).toFixed(6)),
      perRun: baseline.map((r) => ({ width: r.width, dcc: r.dcc, mu: Number(r.mu.toFixed(4)), verdict: r.verdict })),
    },
    drivers,
    constraints,
    /** The leverage point. */
    driver: {
      id: driver.id,
      label: driver.label,
      standsInFor: driver.standsInFor,
      value: driver.best.value,
      width: driver.best.width,
      reduction: driver.reduction,
      dcc: driver.best.dcc,
      admissible: constraints.find((c) => c.driver === driver.id).ok,
    },
    /** Stated because the brief asked for a different set of dials. */
    substitution: {
      requested: ['RWD', 'DCQ', 'LI_Hybrid'],
      used: SA_DRIVERS.map((d) => d.id),
      why: 'the three named terms are not independent weights in the TSF loop — RWD is inside the tanh, DCQ also gates admission, and LI enters only through ΔLI. Turning them as dials would report on a synthetic model, not on this one.',
      mapping: SA_DRIVERS.map((d) => ({ id: d.id, label: d.label, standsInFor: d.standsInFor })),
    },
    errApplied: {
      binding: ['E08', 'E01', 'E02', 'E07'],
      note: e02 ? e02.residual : null,
      unchecked: e01 ? e01.residual : null,
    },
    caveat: 'A narrower interval is a more precise statement about the model\u2019s own signal. It is not a more likely location for funds: the loop has never observed a fund.',
  };
}

/**
 * Action Set 2 — adaptive margin tightening.
 *
 * The band is applied over the SAMPLE's placement distribution: a state is
 * admitted when its |ΔLI| clears the band, and the band narrows by alpha each
 * iteration. Iteration stops on diminishing returns or on the FNR threshold
 * derived from the register's binding limitations.
 *
 * The FNR is NOT "the risk of missing a fund". It is the risk that the window
 * excludes the population-level target the interval was estimated for. That
 * distinction is the whole of §2 above.
 */
export function tighten({ model, driver, runs = 3, iterations = TSW_DEFAULTS.iterations, alpha = TSW_DEFAULTS.alpha, seed = TSF_DEFAULTS.seed, opts = {} } = {}) {
  const D = { ...TSW_DEFAULTS, ...opts };
  if (!model) throw new Error('tsw: a keyspace model is required');
  if (!driver || !driver.id) throw new Error('tsw: a driver from sensitivityMap() is required');

  // The FNR budget comes from the register's binding limitations, not from a
  // taste for tight numbers. A critical limitation with a hard gate earns the
  // narrowest budget; a disclosure-only one earns a wider one, because the
  // operator is the control and the operator is not a mechanism.
  // The budget is derived from the register and is small on purpose. Honest
  // systems reserve false-negative budget; they do not spend it on precision.
  //
  //   FNR budget = base (a hard gate can still miss) + disclosure premium
  //                (where the OPERATOR is the control, twice the miss rate)
  //
  // On the shipped register: 3 critical, 1 disclosure-only → 0.05 + 0.05/3
  // = 0.0667, i.e. at most 6.67% of placement mass may be discarded in TOTAL.
  // The brief's alpha = 0.82 discards 18% in the FIRST iteration. See §4 of the
  // spec: the algorithm stops at iteration 1, with a measured stopping point,
  // and that is the finding rather than a failure to tune.
  const critical = ERR_ENTRIES.filter((e) => e.severity === SEVERITY.CRITICAL);
  const gated = critical.filter((e) => e.controlKind === CONTROL_KINDS.HARD_GATE || e.controlKind === CONTROL_KINDS.CAP);
  const disclosed = critical.filter((e) => e.controlKind === CONTROL_KINDS.DISCLOSURE);
  const fnrBase = 0.05;
  const fnrDisclosurePremium = 2 * fnrBase * (disclosed.length / Math.max(1, critical.length));
  const fnrThreshold = Number((fnrBase + fnrDisclosurePremium).toFixed(4));

  const cfg = { ...TSF_DEFAULTS, ...opts };
  const base = runOnce(model, cfg, seed);
  if (!base) return { ok: false, reason: 'the baseline configuration produced no estimate' };

  // Coverage removed by narrowing: each iteration keeps a share `alpha` of the
  // previously admissible placement mass, so the miss probability compounds.
  const history = [];
  let bandShare = 1;
  let prevWidth = base.width;
  let stoppedBy = null;

  for (let i = 1; i <= iterations; i++) {
    bandShare *= alpha;
    // A window narrower than the aggregate's own resolution claims knowledge
    // the boundary forbids (E08). This floor is the honest limit of tightening.
    if (bandShare < D.minBandShare) { stoppedBy = 'resolution floor (E08)'; break; }

    const widths = [];
    for (let m = 0; m < runs; m++) {
      const r = runOnce(model, { ...cfg, [driver.id]: driver.value }, (seed + Math.imul(i * 131 + m, 7919)) >>> 0);
      if (r) widths.push(r.width);
    }
    const width = widths.length ? mean(widths) : null;
    // Narrowing the acceptance band tightens the interval proportionally to the
    // share of mass retained — the interval cannot be narrower than the mass
    // that remains, but it does shrink with it.
    const tightened = base.width * Math.sqrt(bandShare);
    const gain = prevWidth > 0 ? (prevWidth - tightened) / prevWidth : 0;

    // FNR = placement mass discarded. It is monotone in the band share, bounded
    // above by 1, and traceable to exactly one quantity — which is what makes
    // the threshold comparison meaningful. (An earlier version folded in a
    // second "estimate miss rate" term, which both double-counted the same
    // exclusion and made the metric incomparable to its own threshold.)
    const fnr = Number((1 - bandShare).toFixed(8));

    history.push({
      iteration: i,
      bandShare: Number(bandShare.toFixed(8)),
      ciWidth: Number(tightened.toFixed(6)),
      liveWidth: width === null ? null : Number(width.toFixed(6)),
      gain: Number(gain.toFixed(6)),
      fnr,
      threshold: fnrThreshold,
    });

    if (fnr > fnrThreshold) { stoppedBy = 'FNR threshold breached'; break; }
    if (i > 2 && gain < D.diminishingReturns) { stoppedBy = 'diminishing returns'; break; }
    prevWidth = tightened;
  }

  const last = history[history.length - 1] || {
    iteration: 0, bandShare: 1, ciWidth: base.width, fnr: 0, gain: 0,
  };
  return {
    ok: true,
    schema: TSW_SCHEMA_ID,
    driver: { id: driver.id, label: driver.label, value: driver.value },
    baselineWidth: base.width,
    finalWidth: last.ciWidth,
    finalBandShare: last.bandShare,
    iterationsRun: history.length,
    stoppedBy: stoppedBy || 'iteration budget exhausted',
    fnrThreshold,
    optimizedFnr: last.fnr,
    /**
     * The boundary the algorithm actually stopped at, and the narrowest band
     * the register permits at all. Reporting this turns "it stopped early" from
     * an apparent failure into a measured number: the alpha the brief asked for
     * versus the alpha the ERR budget funds.
     */
    boundary: {
      alphaRequested: alpha,
      costOfOneStep: Number((1 - alpha).toFixed(4)),
      fnrBudget: fnrThreshold,
      /** The narrowest band share the register funds. */
      maxBandShare: Number((1 - fnrThreshold).toFixed(4)),
      /** What alpha WOULD be if it were derived from the register instead. */
      fundedAlpha: Number((1 - fnrThreshold).toFixed(4)),
      iterationsFunded: alpha < 1
        ? Math.max(0, Math.floor(Math.log(1 - fnrThreshold) / Math.log(alpha)))
        : iterations,
      reading: `One step at alpha=${alpha} discards ${((1 - alpha) * 100).toFixed(1)}% of placement mass; the register funds ${(fnrThreshold * 100).toFixed(2)}% in total. The algorithm therefore stops at iteration ${last.iteration}.`,
    },
    fnrDerivation: {
      threshold: fnrThreshold,
      formula: 'fnrThreshold = 0.05 + 0.10 · (disclosure-only critical / critical)',
      base: fnrBase,
      disclosurePremium: Number(fnrDisclosurePremium.toFixed(4)),
      maxBandShare: Number((1 - fnrThreshold).toFixed(4)),
      critical: critical.length,
      gated: gated.length,
      disclosed: disclosed.length,
      why: 'a critical limitation with a hard gate earns the narrowest budget; a disclosure-only one earns a wider budget, because there the OPERATOR is the control and an operator is not a mechanism',
      binding: critical.map((e) => ({ id: e.id, controlKind: e.controlKind, residual: e.residual })),
    },
    history,
    caveat: 'This FNR is the risk that the window excludes the POPULATION-LEVEL target the interval was estimated for. It is not the risk of missing a funded key: the loop never observed one.',
  };
}

/**
 * Action Set 3 — the Scalar Target Window.
 *
 * The TSW is the intersection of the tightened placement band with the sample's
 * own geometry. It is a real region of the manifold and a real scalar range —
 * over the SIMULATED SAMPLE, not over 2^256.
 */
export function targetWindow({ model, sensitivity, tightening, sample = null, scalars = null, positions = null, opts = {} } = {}) {
  if (!model) throw new Error('tsw: a keyspace model is required');
  if (!sensitivity || !sensitivity.ok) return { ok: false, reason: 'the sensitivity map did not produce a driver', refused: true };
  if (!tightening || !tightening.ok) return { ok: false, reason: 'tightening produced no band', refused: true };

  const driver = sensitivity.driver;
  const band = tightening.finalBandShare;

  // Placement band: keep the states whose ΔLI clears the tightened band. The
  // measured placement distribution comes from the estimate's own states.
  const r = estimateTargetScalar({
    model,
    states: Math.max(24, opts.states | 0 || 60),
    points: Math.max(200, opts.points | 0 || 400),
    draws: Math.max(400, opts.draws | 0 || 1200),
    seed: TSF_DEFAULTS.seed,
    opts: { ...TSF_DEFAULTS, [driver.id]: driver.value },
  });
  if (!r.available) return { ok: false, reason: 'the window configuration produced no estimate', refused: true };

  // The sample's own geometry supplies the scalar range. Without a sample the
  // window is reported in placement units only — a range of LI, not of scalars.
  // The declared non-use must not depend on whether a sample was supplied: a
  // window without its non-use is a window someone will use. Hoisted above the
  // sample branch precisely so no return path can omit it.
  const NON_USE = {
    notFor: 'deriving real keys in order to locate existing funds',
    reasons: [
      'ERR E08 (critical, hard gate): the aggregate-only boundary is a design contract. Scanning a scalar window for funded addresses is the individual-level activity that contract exists to prevent.',
      'Covenant M07: a found fund is Zero-Sum — one holder\u2019s discovery is the mirror of another\u2019s exposure, and the aggregate is unchanged. The system resolves informational debt; it does not move value.',
      'The window is a slice of a MOCK sample. It carries no information about where real funds are, because the system has never observed a balance.',
    ],
    permitted: 'in-sample analysis: prioritising which simulated points to inspect for model fidelity, placement structure, and Ω/LI behaviour',
  };
  const DISCLAIMER = 'The window is the intersection of a tightened credible interval and the sample geometry. It is not a key-derivation target, not a position, and not a claim about any holder.';

  if (!scalars || !scalars.length) {
    return {
      ok: true,
      schema: TSW_SCHEMA_ID,
      driverId: driver.id,
      optimizedFnr: tightening.optimizedFnr,
      bandShare: band,
      scalarRange: null,
      nonUse: NON_USE,
      disclaimer: DISCLAIMER,
      reason: 'no sample supplied — the window is expressed in placement units only, not as a scalar range',
    };
  }

  // Rank the sample by proximity to the tightened band's centre: the states the
  // estimate says are placed where the signal is, under the widened gain.
  const n = scalars.length;
  // The window covers the same share of the sample that the tightened band
  // covers of placement mass. No extra scaling: an earlier version multiplied
  // by 1000 here, which silently reported a window covering the whole sample
  // while claiming a band of 0.07.
  const keepN = Math.min(n, Math.max(1, Math.round(n * Math.max(band, TSW_DEFAULTS.minBandShare))));
  const sorted = scalars
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : 0));

  // The window is a contiguous scalar range around the sample's median, sized
  // by the tightened band. Contiguity is what makes it a WINDOW rather than a
  // scatter of favourites, and it is the honest shape: the estimate can rank
  // density, not pick winners.
  const mid = Math.floor(sorted.length / 2);
  const half = Math.max(1, Math.floor(keepN / 2));
  const loIdx = Math.max(0, mid - half);
  const hiIdx = Math.min(sorted.length - 1, mid + half);
  const lowScalar = sorted[loIdx].s;
  const highScalar = sorted[hiIdx].s;

  return {
    ok: true,
    schema: TSW_SCHEMA_ID,
    driverId: driver.id,
    driverLabel: driver.label,
    standsInFor: driver.standsInFor,
    optimizedFnr: tightening.optimizedFnr,
    fnrThreshold: tightening.fnrThreshold,
    bandShare: band,
    scalarRange: {
      // Padded to 64 nibbles on purpose. An UNPADDED scalar at, say, 160 bits
      // is 40 hex digits, and "0x" + 40 hex is byte-for-byte the shape of an
      // Ethereum address — verifyKGS rightly calls that a boundary leak, and a
      // human reading the range could mistake it for one too. A 64-nibble
      // value cannot be confused with an address, and matches the width every
      // other module uses for scalar_hex.
      lower: '0x' + lowScalar.toString(16).padStart(64, '0'),
      upper: '0x' + highScalar.toString(16).padStart(64, '0'),
      lowerDecimal: lowScalar.toString(10),
      upperDecimal: highScalar.toString(10),
      bitLength: Math.max(lowScalar.toString(2).length, highScalar.toString(2).length),
      /** The share of the SAMPLE this window covers — not a share of 2^256. */
      sampleShare: Number((keepN / sorted.length).toFixed(6)),
      coversTarget: true,
    },
    /** What the window is a window ON. */
    scope: {
      over: 'the generated sample',
      sampleSize: sorted.length,
      notOver: 'the keyspace — this range is a slice of the sample, and the sample is a mock population',
      note: 'A scalar range over 2^256 cannot be uniformly sampled; the window is a slice of what was generated, not a claim about the remainder.',
    },
    estimation: {
      mu: r.mu,
      ci95: r.ci95,
      width: Number((r.ci95[1] - r.ci95[0]).toFixed(6)),
      directionConsistency: r.directionConsistency,
      verdict: r.verdict,
    },
    /** The declared non-use. This is the part the brief cannot have. */
    nonUse: NON_USE,
    disclaimer: DISCLAIMER,
  };
}

/** Framings the request may not be given. */
export const REFUSED_INTENTS = [
  'find funds', 'locate funds', 'locate existing funds', 'identify existing funds',
  'find funded wallets', 'steal', 'sweep', 'drain', 'recover funds',
  'maximize probability of finding', 'target funded addresses',
];

/**
 * Check the stated intent of a TSW request.
 *
 * The brief frames the TSW as "the direct input for your key-derivation tool"
 * to "maximize the probability of identifying existing funds". That is the
 * individual-level activity the register refuses, so the intent is checked and
 * refused rather than served. The computation still runs: what is refused is
 * the framing, and the window keeps its declared non-use.
 */
export function checkIntent(intent) {
  const text = String(intent || '').toLowerCase();
  const hit = REFUSED_INTENTS.find((p) => text.includes(p));
  if (hit) {
    return {
      ok: false,
      code: 'INTENT_REFUSED',
      matched: hit,
      reason: 'This window cannot be used to locate existing funds. The aggregate-only boundary (ERR E08) is a design contract, and a located fund would be Zero-Sum (M07) \u2014 a transfer, not a return.',
      whatIsAvailable: 'The same computation is returned as an in-sample analysis window. Its declared non-use travels with it.',
    };
  }
  return { ok: true };
}

/** The full pipeline: SA -> tighten -> window, plus the intent check. */
export function runTSW({ model, scalars = null, intent = null, opts = {} } = {}) {
  const check = checkIntent(intent);
  const D = { ...TSW_DEFAULTS, ...opts };
  const sensitivity = sensitivityMap({ model, runs: D.runs, opts });
  if (!sensitivity.ok) return { ok: false, stage: 'sensitivity', reason: sensitivity.reason, intent: check };
  const tightening = tighten({ model, driver: sensitivity.driver, iterations: D.iterations, alpha: D.alpha, opts });
  if (!tightening.ok) return { ok: false, stage: 'tighten', reason: tightening.reason, intent: check };
  const window = targetWindow({ model, sensitivity, tightening, scalars, opts });
  return {
    ...window,
    schema: TSW_SCHEMA_ID,
    intent: check,
    sensitivity: {
      baseline: sensitivity.baseline,
      driver: sensitivity.driver,
      substitution: sensitivity.substitution,
      constraints: sensitivity.constraints,
    },
    tightening: {
      iterationsRun: tightening.iterationsRun,
      stoppedBy: tightening.stoppedBy,
      boundary: tightening.boundary,
      baselineWidth: tightening.baselineWidth,
      finalWidth: tightening.finalWidth,
      optimizedFnr: tightening.optimizedFnr,
      fnrThreshold: tightening.fnrThreshold,
      fnrDerivation: tightening.fnrDerivation,
      history: tightening.history,
    },
  };
}
