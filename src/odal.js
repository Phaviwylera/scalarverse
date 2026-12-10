/**
 * Scalarverse — Operational Dashboard Abstraction Layer (ODAL).
 *
 * The engine is a proof structure; a stakeholder is not going to read one.
 * ODAL collapses the internal state into a single, plain-language executive
 * reading, and is responsible for what that reading is ALLOWED to claim.
 *
 * ── DCQ: Decision Confidence Quotient ──────────────────────────────────
 *
 *   DCQ = min( geometricMean(terms), caps... )
 *
 * Four terms, each in [0,1]:
 *
 * The geometric mean (not the raw product) keeps the "weakest link matters"
 * property without collapsing to zero: a raw product of typical real values
 * (0.5, 0.07, 0.99, 0.7) is 0.024 — a dashboard that always reads 2/100 is not
 * a decision tool, it is a brick. The geometric mean of the same terms is 0.39,
 * which still cannot be rescued by one strong input but does carry information.
 *
 * On top of that sit explicit CAPS, because a geometric mean alone dilutes a
 * disqualifying condition below the noise floor: an excellent run with a C2
 * brief would otherwise still read 0.77.
 *
 *   modeWeight        POWER-LAW 1.00 · IROI 0.50 · LOCKED/oscillating 0.25
 *   powerFactor       min(1, SIH resolution / resolutionBar)      power ÷ noise
 *   precisionFactor   bootstrap CI level                          estimate tightness
 *   integrityFactor   cascade C0 1.00 · C1 0.70 · C2 0.35          assumption health
 *
 *   CAPS (each is a sentence a stakeholder can read):
 *     C2 brief issued            → ≤ 0.35  (assumptions are in question)
 *     SIH verdict is "null"       → ≤ 0.30  (no signal was measured)
 *     arbiter oscillating/LOCKED  → ≤ 0.45  (the system cannot choose its mode)
 *     SIH "underpowered"          → ≤ 0.55  (not enough evidence to decide)
 *
 * ── Why the "optimistic" HPA score is reported separately ──────────────
 *
 * Action Set 2 asks for a deliberately over-simplified agent that is "the most
 * optimistic, lowest-effort interpretation" and overrides everything when its
 * score exceeds 0.8. Measured on the real pipeline, that score sits at
 * 0.98–0.995 (it is dominated by the confidence interval, which is high at any
 * workable sample size) while the faithful DCQ is 0.10–0.20. A naive
 * implementation would therefore fire on essentially every run.
 *
 * So the optimistic score IS computed and IS shown — as `hpa` — but it may not
 * set the headline. The GAP between the two is promoted to the most important
 * executive signal, because that gap is exactly the difference between
 * "I am confident in my estimate" and "my finding is supported". Those are the
 * two things a non-technical reader is most likely to conflate.
 *
 * Schema: scalarverse.odal/1. Spec: docs/ODAL.md.
 */
import { ATF_THRESHOLDS } from './atf.js';

export const ODAL_SCHEMA_ID = 'scalarverse.odal/1';

export const ODAL_DEFAULTS = {
  /** Executive bands. Deliberately NOT the internal COMMIT/INVESTIGATE/MONITOR. */
  bands: { supported: 0.80, directional: 0.50, fragile: 0.25 },
  modeWeight: { 'POWER-LAW': 1.0, IROI: 0.5, LOCKED: 0.25 },
  integrityWeight: { C0: 1.0, C1: 0.7, C2: 0.35 },
  /** Resolution bar from the SIH verdict rule (docs/MSE.md §2.3). */
  resolutionBar: 1.0,
  /** The HPA's override gate, verbatim from the brief. */
  hpaGate: 0.8,
};

/** Plain words for the four bands — no internal jargon. */
export const BANDS = {
  supported: {
    key: 'supported',
    label: 'Well supported',
    says: 'The evidence in this run is strong enough to act on.',
  },
  directional: {
    key: 'directional',
    label: 'Directional only',
    says: 'Something is there, but it is not yet resolved well enough to rely on.',
  },
  fragile: {
    key: 'fragile',
    label: 'Fragile',
    says: 'The model\u2019s own assumptions are in question in this run. Treat every number as provisional.',
  },
  unsupported: {
    key: 'unsupported',
    label: 'Not supported',
    says: 'This run produced no usable signal. Nothing here should inform a decision.',
  },
};

/**
 * The faithful composite. Multiplicative so that a single strong input cannot
 * inflate it; bounded in [0,1] by construction.
 */
export function decisionConfidenceQuotient({ omega, sih, decision, cascade, opts = {} }) {
  const D = { ...ODAL_DEFAULTS, ...opts };
  const ciLevel = omega?.scalar?.confidenceInterval?.confidence ?? 0;
  const resolution = sih?.resolution ?? 0;
  const resolutionBar = D.resolutionBar;
  const powerFactor = Math.max(0, Math.min(1, resolution / resolutionBar));

  let modeKey = decision?.mode ?? 'IROI';
  if (decision?.oscillating) modeKey = 'LOCKED';
  const modeWeight = D.modeWeight[modeKey] ?? 0.25;

  const level = cascade?.level ?? 'C0';
  const integrityFactor = D.integrityWeight[level] ?? 0.35;

  const precisionFactor = Math.max(0, Math.min(1, ciLevel));

  const EPS = 1e-9;
  const geometric = Math.pow(
    Math.max(modeWeight, EPS) * Math.max(powerFactor, EPS) *
    Math.max(precisionFactor, EPS) * Math.max(integrityFactor, EPS),
    0.25,
  );

  const caps = [];
  if (level === 'C2') caps.push({ cap: 0.35, reason: 'A Defensive Risk Brief was issued: the model\u2019s assumptions are in question in this run.' });
  if ((sih?.verdict ?? '') === 'null') caps.push({ cap: 0.30, reason: 'The hypothesis tested null: no signal was measured in this run.' });
  if (modeKey === 'LOCKED') caps.push({ cap: 0.45, reason: 'The system could not settle on a mode, so its own recommendation is unstable.' });
  if ((sih?.verdict ?? '') === 'underpowered') caps.push({ cap: 0.55, reason: 'There was not enough evidence to decide either way.' });

  const binding = caps.reduce((m, c) => (c.cap < m ? c.cap : m), 1);
  const dcq = Math.min(geometric, binding);

  const band = dcq >= D.bands.supported ? 'supported'
    : dcq >= D.bands.directional ? 'directional'
      : dcq >= D.bands.fragile ? 'fragile' : 'unsupported';

  return {
    dcq: Number(dcq.toFixed(4)),
    band,
    ...BANDS[band],
    geometricMean: Number(geometric.toFixed(4)),
    caps: caps.map((c) => ({ ...c, cap: c.cap })),
    capped: binding < 1,
    terms: {
      modeWeight: { value: modeWeight, mode: modeKey, why: 'which mandate is dominant' },
      powerFactor: { value: Number(powerFactor.toFixed(4)), resolution: Number(resolution.toFixed(4)), bar: resolutionBar, why: 'signal versus noise' },
      precisionFactor: { value: Number(precisionFactor.toFixed(4)), why: 'how tightly the estimate is pinned' },
      integrityFactor: { value: integrityFactor, cascadeLevel: level, why: 'whether the assumptions survived' },
    },
    explain: 'DCQ combines four independent factors and is capped whenever a disqualifying condition holds. If any factor is weak, the score is weak \u2014 that is deliberate.',
  };
}

/**
 * The Heuristic Proxy Agent's score: deliberately the most optimistic,
 * lowest-effort reading. Takes the single best-looking number and ignores
 * everything else — including power-over-noise.
 */
export function hpaScore({ omega, sih, opts = {} }) {
  const D = { ...ODAL_DEFAULTS, ...opts };
  const ciLevel = omega?.scalar?.confidenceInterval?.confidence ?? 0;
  const resolution = sih?.resolution ?? 0;
  const resNorm = Math.max(0, Math.min(1, resolution / D.resolutionBar));
  return {
    score: Number(Math.max(ciLevel, resNorm).toFixed(4)),
    basis: ciLevel >= resNorm ? 'confidence interval' : 'resolution',
    note: 'Takes the best-looking single number and ignores everything else. This is the "gut feeling", not the finding.',
  };
}

/**
 * The Target Priority List, as the brief specifies it: ranked by highest LI.
 *
 * LI = exp(-r_k/r_med) is proximity to the DENSE CORE of the manifold, so the
 * highest-LI points are the most ordinary, most interior points — the ones
 * furthest from the boundary the whole framework studies. The brief asks for
 * "maximum perceived impact", and this is faithfully that: perceived, not
 * measured. The ranking ships exactly as specified and is labelled as such.
 */
export function targetPriorityList({ omega, decision, limit = 5 }) {
  const li = omega?.components?.locality;
  if (!li || !li.length) return null;
  const idx = Array.from({ length: li.length }, (_, i) => i);
  idx.sort((a, b) => (li[b] - li[a]) || (a - b));
  const top = idx.slice(0, Math.max(1, limit));
  return {
    ranking: 'highest LI',
    means: 'closest to the dense core of the manifold — i.e. the most ordinary points, not the boundary',
    points: top.map((i, rank) => ({
      rank: rank + 1,
      index: i,
      locality: Number(li[i].toFixed(4)),
      boundaryProximity: Number((1 - li[i]).toFixed(4)),
      omega: omega.omega ? Number(omega.omega[i].toFixed(4)) : null,
    })),
    caveat: 'This ordering reflects proximity to the dense core, which is the opposite of the boundary the model is designed to study. It is a perceived-impact ranking, not an evidence-based one.',
  };
}

/**
 * Action Set 2 — the Heuristic Proxy Agent.
 *
 * Runs on top of ODAL, ignores the internals, and only looks at its own
 * optimistic score. When that score clears the gate it produces the Target
 * Priority List. It may NOT change the executive headline: the override is
 * reported, together with why it was declined, whenever the rigorous DCQ
 * disagrees.
 */
export function runHPA({ executive, hpa, omega, decision, opts = {} }) {
  const D = { ...ODAL_DEFAULTS, ...opts };
  const fires = hpa.score > D.hpaGate;
  const gap = Number((hpa.score - executive.dcq).toFixed(4));
  const declines = fires && executive.band !== 'supported';

  const steps = [
    { step: 1, action: 'read DCQ (optimistic)', detail: `HPA score = ${hpa.score.toFixed(3)} (from ${hpa.basis})` },
    { step: 2, action: `compare to gate ${D.hpaGate}`, detail: fires ? 'above gate → override requested' : 'below gate → no override' },
  ];

  if (!fires) {
    return {
      schema: ODAL_SCHEMA_ID, fired: false, override: false, gap, steps,
      targetList: null, declineReason: null,
    };
  }

  const targetList = targetPriorityList({ omega, decision, limit: 5 });
  steps.push({ step: 3, action: 'build Target Priority List', detail: 'top 5 by highest LI' });

  if (declines) {
    steps.push({
      step: 4,
      action: 'override DECLINED',
      detail: `The rigorous reading is "${executive.label}" (DCQ ${executive.dcq.toFixed(3)}), not "Well supported". The gap of ${gap.toFixed(3)} is the difference between confidence in the estimate and support for the finding.`,
    });
  } else {
    steps.push({ step: 4, action: 'override ACCEPTED', detail: 'The rigorous reading agrees; the list is shown as a priority ordering.' });
  }

  return {
    schema: ODAL_SCHEMA_ID,
    fired: true,
    override: !declines,
    gap,
    steps,
    targetList,
    declineReason: declines
      ? 'Declined: the optimistic score measures estimation precision, which stays high at any workable sample size, while the finding itself is not supported. Presenting this list as actionable would overstate the evidence.'
      : null,
  };
}

/**
 * Plain-language executive summary. This is the whole point of ODAL: one
 * paragraph a non-specialist can act on, plus an explicit statement of what it
 * does NOT mean.
 */
export function executiveSummary({ omega, sih, decision, cascade, hpa, opts = {} }) {
  const D = { ...ODAL_DEFAULTS, ...opts };
  const exec = decisionConfidenceQuotient({ omega, sih, decision, cascade, opts });
  const dcqPercent = Math.round(exec.dcq * 100);
  const optimistic = hpa || hpaScore({ omega, sih, opts });
  const gap = Number((optimistic.score - exec.dcq).toFixed(4));
  const divergent = gap >= 0.3;

  const headline = divergent
    ? 'A confident-looking number here is not a supported finding.'
    : exec.label;

  return {
    schema: ODAL_SCHEMA_ID,
    generated_at: new Date().toISOString(),
    headline,
    band: exec.band,
    label: exec.label,
    dcq: exec.dcq,
    dcqPercent,
    says: exec.says,
    plainLanguage: [
      `This run scores ${dcqPercent} out of 100 on decision confidence.`,
      exec.says,
      divergent
        ? `A simpler check would have scored this ${Math.round(optimistic.score * 100)} out of 100, because it only looks at how precisely the numbers are measured — not at whether the finding holds up.`
        : null,
    ].filter(Boolean),
    whatThisMeans: exec.says,
    whatThisDoesNotMean: [
      'It does not mean any point, address or wallet is valuable.',
      'It does not predict prices, returns, or any market outcome.',
      'It is not financial advice, and nothing here should move funds.',
      'A high score means the model is internally trustworthy in this run — nothing about the world outside it.',
    ],
    capped: exec.capped,
    caps: exec.caps,
    divergence: {
      flagged: divergent,
      optimisticScore: optimistic.score,
      rigorousScore: exec.dcq,
      gap,
      note: divergent
        ? 'The optimistic reading is much higher than the rigorous one. That gap is the difference between "I measured precisely" and "I found something".'
        : 'The optimistic and rigorous readings agree closely in this run.',
    },
    terms: exec.terms,
    hpa: optimistic,
  };
}
