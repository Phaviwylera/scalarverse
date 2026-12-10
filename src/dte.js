/**
 * Scalarverse — Directive Translation Engine (DTE).
 *
 * The KGS is the record. This module is the interpreter for the person who will
 * not read RDF: it walks the graph and emits MANDATES — short, pre-approved
 * sentences that an operator can act on, each one citing the node ids it came
 * from and the deficit class that limits what it may claim.
 *
 * ── The design problem ───────────────────────────────────────────────────
 *
 * Turning a graph into advice is where a careful system usually becomes a
 * careless one. Three failure modes, and each is closed by construction:
 *
 *   1. A directive with no provenance. Every mandate carries `because` — the
 *      node ids that produced it. Strip the citation and the mandate cannot be
 *      printed: `verifyDirectives()` rejects it.
 *
 *   2. A directive that outruns the evidence. Every rule DECLARES the deficit
 *      class (FTX D1–D5) whose `cannotClaim` sentence limits it, so the mandate
 *      arrives with the sentence that bounds it already attached. A directive
 *      that says "window is open" and omits "this is a slice of a mock sample"
 *      is a different, false directive.
 *
 *   3. Silent resolution. Rules conflict — the honest majority of runs produce
 *      a HOLD on uncertainty and a CONDITION on the window at the same time. The
 *      conflict is RESOLVED EXPLICITLY: a HOLD suppresses ACT, and every
 *      suppression is recorded in `suppressed` with the rule that caused it.
 *      Nothing is quietly dropped.
 *
 * ── Three pathways, and why each has a HOLD ──────────────────────────────
 *
 *   RISK        boundedBy edges → which failure mode is active, and at what
 *               severity. This pathway never says "no risk"; it says which risk.
 *   OPPORTUNITY the TSW bounds and the sample it covers → an actionable window
 *               with a numeric condition. This pathway always HOLDs the claim
 *               that the window is an economic opportunity, because the window
 *               covers a mock sample and its out-of-sample share is ~1e-75.
 *   INTEGRITY   the override ledger → whether an audit is required before
 *               anything above may be acted on.
 *
 * The OPPORTUNITY pathway exists and is usable. It is also the pathway where a
 * HOLD is structurally permanent, and saying so in the same object that delivers
 * the window is the whole point.
 *
 * Schema: scalarverse.dte/1. Spec: docs/DTE.md.
 */
import { FTX_SCHEMA_ID, DEFICIT_CLASSES } from './ftx.js';
import { CAH_DEFAULTS } from './cah.js';
import { TSW_DEFAULTS } from './tsw.js';

export const DTE_SCHEMA_ID = 'scalarverse.dte/1';

/**
 * Thresholds. Each is a declared judgement, not a law, and each is cited where
 * it is used so an operator can disagree with a number rather than a verdict.
 */
export const DTE_DEFAULTS = {
  /** A window covering less than this share of the sample is not a window. */
  minCoverageShare: 0.05,
  /** Above this the window's false-negative rate makes it a coin toss. */
  maxOptimizedFnr: 0.2,
  /** An interval wider than this cannot support a positional directive. */
  maxCiWidthForAction: 0.65,
  /** Below the CAH floor, nothing derived from the object may be acted on. */
  minAuditScore: CAH_DEFAULTS.minTrust,
};

export const GRADES = {
  ACT: 'ACT',             // do this now; the evidence supports it
  CONDITION: 'CONDITION', // do this, but the named condition is live
  HOLD: 'HOLD',           // do not act; the named condition blocks it
  ESCALATE: 'ESCALATE',   // a person must decide; the system will not
};

/** Precedence, strongest first. Used only for ordering the output. */
const GRADE_RANK = { ESCALATE: 0, HOLD: 1, CONDITION: 2, ACT: 3 };

/**
 * What a mandate is ABOUT. Suppression is scoped, because the alternative is
 * either a system where one permanent caveat silences everything, or one where
 * caveats do not silence anything. A blocker on the OBJECT blocks every ACT on
 * the object; a blocker on the in-sample window blocks in-sample ACTs only; the
 * out-of-sample caveat blocks out-of-sample claims, of which there are none.
 */
const SCOPE = { OBJECT: 'object', IN_SAMPLE: 'in-sample', CLIP: 'clip' };

const num = (x, d = 3) => (typeof x === 'number' && Number.isFinite(x) ? Number(x.toFixed(d)) : null);

/** Map node ids → nodes, and pull the facts the rules need out of the graph. */
export function deriveFacts(graph) {
  const nodes = (graph && graph['@graph']) || [];
  const of = (type) => nodes.find((n) => n.type === type);
  const all = (type) => nodes.filter((n) => n.type === type);

  const tsf = of('tsf:SignalState') || null;
  const tsw = of('tsw:ScalarTargetWindow') || null;
  const cah = of('cah:AuditResult') || null;
  const dsm = of('dsm:Scale') || null;

  const ci95 = tsf && tsf['tsf:ci95'] ? tsf['tsf:ci95'] : null;
  const ciWidth = ci95 ? num(ci95.upper - ci95.lower, 6) : null;

  const range = tsw && tsw['tsw:scalarRange'] ? tsw['tsw:scalarRange'] : null;
  const sampleSize = tsw && typeof tsw['tsw:sampleSize'] === 'number' ? tsw['tsw:sampleSize'] : null;
  const sampleShare = range && typeof range.sampleShare === 'number' ? range.sampleShare : null;
  const bits = range && typeof range.bitLength === 'number' ? range.bitLength : (tsw && tsw['tsw:bitLength']) || null;
  const covered = sampleSize && sampleShare ? Math.round(sampleSize * sampleShare) : null;

  /**
   * How much of the 2^bits universe the window covers per draw. Computed in
   * logs, because keepN/2**256 underflows to zero in a double and a reported
   * "0" would read as a rounding artefact rather than the scale it is.
   */
  const universeShareLog10 = covered && bits ? num(Math.log10(covered) - bits * Math.log10(2), 2) : null;

  const overrides = all('ovr:OverrideEntry');
  const omissions = all('kg:Omission');
  const boundary = of('kg:Boundary') || null;

  const limited = all('err:Limitation');
  const boundedIds = new Set(nodes.flatMap((n) => (Array.isArray(n.boundedBy) ? n.boundedBy : [])));
  const active = limited
    .filter((e) => boundedIds.has(e.id))
    .map((e) => ({
      // The register id lives on `err:id` in the full graph and in the node's
      // urn suffix in the minimal one; reading only the field made R1 believe
      // no instrument deficit was attached while E08 sat in the graph.
      id: e['err:id'] || String(e.id).split(':').pop(),
      nodeId: e.id,
      limitation: e['err:limitation'],
      severity: e['err:severity'],
      controlKind: e['err:controlKind'],
      critical: e.isCritical === true || e['err:severity'] === 'critical',
      hardGate: e.isHardGate === true || e['err:controlKind'] === 'hard-gate',
      residual: e['err:residual'],
    }));

  return {
    schema: DTE_SCHEMA_ID,
    graphRun: graph && graph['kg:run'] ? graph['kg:run'] : null,
    signal: tsf ? {
      id: tsf.id,
      available: tsf.available !== false,
      mu: num(tsf['tsf:mu'], 6),
      ci95: ci95 ? { lower: num(ci95.lower, 6), upper: num(ci95.upper, 6) } : null,
      ciWidth,
      psi: tsf['tsf:volatility'] ? num(tsf['tsf:volatility'].psi, 4) : null,
      verdict: tsf['tsf:volatilityState'] || null,
    } : null,
    window: tsw ? {
      id: tsw.id,
      available: tsw.available !== false,
      driverId: tsw['tsw:driverId'] || null,
      optimizedFnr: num(tsw['tsw:optimizedFnr'], 4),
      fnrThreshold: num(tsw['tsw:fnrThreshold'], 4),
      bandShare: num(tsw['tsw:bandShare'], 4),
      sampleShare,
      sampleSize,
      bits,
      covered,
      universeShareLog10,
      scopeNotOver: tsw['tsw:scopeNotOver'] || null,
      nonUse: tsw['tsw:nonUse'] || null,
      tightening: tsw['tsw:optimization'] || null,
    } : null,
    audit: cah ? {
      id: cah.id,
      status: cah['cah:status'] || null,
      tScore: num(cah['cah:tScore'], 4),
      weakest: cah['cah:weakest'] || null,
      rule: cah['cah:rule'] || null,
    } : null,
    scale: dsm ? { id: dsm.id, usable: dsm.usable === true, confidence: num(dsm['dsm:confidence'], 4) } : null,
    overrides: {
      total: overrides.length,
      structural: overrides.filter((o) => o['ovr:status'] === 'REFUSED_STRUCTURAL').length,
      granted: overrides.filter((o) => o['ovr:status'] === 'GRANTED_SCOPED').length,
      invalid: overrides.filter((o) => !['REFUSED_STRUCTURAL', 'GRANTED_SCOPED'].includes(o['ovr:status'])).length,
      entries: overrides.map((o) => ({ id: o.id, status: o['ovr:status'], constraint: o['ovr:constraint'], operator: o['ovr:operator'], effective: o['ovr:effective'] === true })),
    },
    omissions: omissions.map((o) => ({ id: o.id, term: o['kg:absentTerm'] || o['kg:absentTerm'], k: o['kg:k'], reason: o['kg:reason'] })),
    activeConstraints: active,
    boundaryPresent: boundary !== null,
    boundaryRule: boundary ? boundary['kg:rule'] : null,
    coverage: {
      critical: active.filter((c) => c.critical).length,
      hardGate: active.filter((c) => c.hardGate).length,
      total: active.length,
    },
  };
}

const deficit = (id) => DEFICIT_CLASSES.find((c) => c.id === id) || null;

/**
 * The rule table. Each rule returns a branch; both branches are mandates, so a
 * rule can never fail to produce one. `because` is required and is checked.
 */
export const DTE_RULES = [
  // ── RISK EXPOSURE ──────────────────────────────────────────────────────
  {
    id: 'R1',
    pathway: 'RISK',
    deficit: 'D1',
    scope: SCOPE.OBJECT,
    title: 'Instrument deficit active',
    test: (f) => {
      const hits = f.activeConstraints.filter((c) => ['E01', 'E07', 'E08'].includes(c.id));
      return {
        met: hits.length > 0,
        because: hits.length ? hits.map((h) => h.nodeId) : ['urn:scalarverse:err:E01'],
        detail: hits.map((h) => h.limitation),
      };
    },
    met: (f, t) => ({
      grade: GRADES.CONDITION,
      mandate: 'Read every positional statement on this object as a RE-WEIGHTING, not a discovery. Active instrument deficits: ' + t.detail.join('; ') + '.',
      condition: 'the instrument cannot create structure it has no projection for (E01), and cannot see below the aggregate scale (E08)',
    }),
    unmet: () => ({
      grade: GRADES.HOLD,
      mandate: 'No instrument deficit is attached to any output in this graph. That is not a clean bill: an unbounded output is a dashboard value, and the graph rejects it.',
      condition: 'a graph with no active D1 member has failed verification, not passed an inspection',
    }),
  },
  {
    id: 'R2',
    pathway: 'RISK',
    deficit: 'D2',
    scope: SCOPE.OBJECT,
    title: 'Arithmetic ceiling',
    test: (f) => ({
      met: f.audit !== null && f.audit.tScore !== null && f.audit.tScore < CAH_DEFAULTS.passAt,
      because: f.audit ? [f.audit.id, 'urn:scalarverse:err:E02'] : ['urn:scalarverse:err:E02'],
      detail: f.audit ? f.audit : null,
    }),
    met: (f, t) => ({
      grade: GRADES.CONDITION,
      mandate: `Do not upgrade a band on this object: the audit conjunction reads ${t.detail.tScore} (weakest component: ${t.detail.weakest}), below the ${CAH_DEFAULTS.passAt} trusted band. A high component score cannot raise it.`,
      condition: 'the composite is a minimum, so the weakest term sets it (E02)',
    }),
    unmet: (f) => ({
      grade: f.audit ? GRADES.ACT : GRADES.HOLD,
      mandate: f.audit
        ? `The audit conjunction reads ${f.audit.tScore}, at or above the trust band. Proceed — with the caps still printed beside the number.`
        : 'No audit node is present in this graph, so nothing certifies the apparatus. Do not act on any figure derived from it.',
      condition: f.audit ? null : 'an uncertified object is not a clean object',
    }),
  },
  {
    id: 'R3',
    pathway: 'RISK',
    deficit: 'D3',
    /**
     * The ESTIMATE claim is about the SAMPLE. A positional directive on the
     * sample inherits it; an integrity statement about the apparatus does not,
     * and suppressing those was an over-broad block the verifier did not catch.
     */
    scope: SCOPE.IN_SAMPLE,
    title: 'Estimate is not a finding',
    test: (f) => ({
      met: f.signal !== null && f.signal.verdict === 'ESTIMATE',
      because: f.signal ? [f.signal.id, 'urn:scalarverse:err:E09'] : ['urn:scalarverse:err:E09'],
      detail: f.signal ? f.signal.verdict : null,
    }),
    met: () => ({
      grade: GRADES.HOLD,
      mandate: 'Do not describe this result as "found", "located" or "supported". The volatility state is ESTIMATE: the interval is measured, the finding behind it is not.',
      condition: 'significance is not materiality, and a tightened interval is not a discovery (E03, E09)',
    }),
    unmet: () => ({
      grade: GRADES.ACT,
      mandate: 'The volatility state is not ESTIMATE; the materiality gates in E09 still apply before any action.',
      condition: null,
    }),
  },

  // ── OPPORTUNITY ────────────────────────────────────────────────────────
  {
    id: 'O1',
    pathway: 'OPPORTUNITY',
    deficit: 'D2',
    scope: SCOPE.IN_SAMPLE,
    title: 'Window exists and is usable in-sample',
    test: (f) => {
      const w = f.window;
      const met = !!(w && w.available && w.sampleShare !== null && w.sampleSize !== null
        && w.sampleShare >= f.defaults.minCoverageShare
        && w.optimizedFnr !== null && w.optimizedFnr <= f.defaults.maxOptimizedFnr);
      return {
        met,
        because: w ? [w.id, 'urn:scalarverse:err:E09'] : ['urn:scalarverse:err:E09'],
        detail: w,
      };
    },
    met: (f, t) => ({
      grade: GRADES.CONDITION,
      mandate: `Opportunity window OPEN in-sample: ${(t.detail.sampleShare * 100).toFixed(1)}% of the generated sample (${t.detail.covered} of ${t.detail.sampleSize} points), driver ${t.detail.driverId}, false-negative rate ${t.detail.optimizedFnr} against a ${t.detail.fnrThreshold} threshold. Prioritise those points for inspection.`,
      condition: `covers a mock sample, not the keyspace — the window's share of the 2^${t.detail.bits} universe is 10^${t.detail.universeShareLog10}`
        + (t.detail.tightening && /FNR/i.test(t.detail.tightening.stoppedBy || '')
          ? `; the run stopped tightening on its own false-negative threshold (${t.detail.tightening.stoppedBy}), so the window sits at the edge of that tolerance`
          : ''),
    }),
    unmet: (f) => {
      const w = f.window;
      // The reason must name the test that actually failed. An earlier version
      // fell through to the FNR branch whenever the sample size was unrecorded,
      // which reported a false cause for a true verdict.
      const why = !w || !w.available
        ? 'no window was produced for this run'
        : w.sampleShare === null
          ? 'the window was produced without a sample, so it is expressed in placement units only'
          : w.sampleSize === null
            ? 'the window records no sample size, so the share it covers cannot be sized'
            : w.sampleShare < f.defaults.minCoverageShare
              ? `the window covers ${(w.sampleShare * 100).toFixed(1)}%, below the ${(f.defaults.minCoverageShare * 100).toFixed(0)}% floor`
              : `the false-negative rate ${w.optimizedFnr} exceeds the ${f.defaults.maxOptimizedFnr} ceiling`;
      return {
        grade: GRADES.HOLD,
        mandate: `Opportunity window NOT OPEN: ${why}. Do not describe an opportunity window on this object.`,
        condition: why,
      };
    },
  },
  {
    id: 'O2',
    pathway: 'OPPORTUNITY',
    deficit: 'D3',
    scope: SCOPE.IN_SAMPLE,
    title: 'Interval precision supports action',
    test: (f) => {
      const met = !!(f.signal && f.signal.ciWidth !== null && f.signal.ciWidth <= f.defaults.maxCiWidthForAction);
      return { met, because: f.signal ? [f.signal.id, 'urn:scalarverse:err:E02'] : ['urn:scalarverse:err:E02'], detail: f.signal };
    },
    met: (f, t) => ({
      // Localisation is not a finding. When the estimate's own state gate is
      // closed, this rule may report a tight interval but may not promise a
      // directive, because the gate that would back the promise is elsewhere.
      grade: f.signal.verdict === 'ESTIMATE' ? GRADES.CONDITION : GRADES.ACT,
      mandate: `The interval width ${t.detail.ciWidth} is within the action ceiling ${f.defaults.maxCiWidthForAction}: the estimate localises well enough for an in-sample positional directive. Localising is not finding — that gate is separate and is reported under RISK.`,
      condition: f.signal.verdict === 'ESTIMATE'
        ? 'the volatility state is ESTIMATE, so a positional directive may be used in-sample and may not be described as a discovery'
        : null,
    }),
    unmet: (f, t) => ({
      grade: GRADES.HOLD,
      mandate: t.detail && t.detail.ciWidth !== null
        ? `Interval width ${t.detail.ciWidth} exceeds ${f.defaults.maxCiWidthForAction}: the estimate does not localise anything well enough to justify a positional directive. Report the interval, not a target.`
        : 'No signal state is available, so no interval can support a positional directive. Report the absence, not a target.',
      condition: 'the interval is the finding at this width; a centre value alone would misrepresent it',
    }),
  },
  {
    id: 'O3',
    pathway: 'OPPORTUNITY',
    deficit: 'D1',
    scope: SCOPE.CLIP,
    title: 'Out-of-sample yield is not estimated',
    test: (f) => ({
      met: true, // permanent by construction, on every graph with a window
      because: f.window ? [f.window.id, 'urn:scalarverse:err:E08', 'urn:scalarverse:mc:M07'] : ['urn:scalarverse:err:E08'],
      detail: f.window,
    }),
    met: (f, t) => ({
      grade: GRADES.HOLD,
      mandate: 'Do not treat the window as an acquisition, investment or yield opportunity. The system has never observed a balance; its aggregate-only boundary (E08) is a design contract, and the window is a slice of a generated sample.',
      condition: 'an opportunity requires an out-of-sample claim, and this system does not make one — see E08 and M07',
    }),
    unmet: () => ({
      grade: GRADES.HOLD,
      mandate: 'No window node is present, so no opportunity could be stated either way.',
      condition: null,
    }),
  },

  // ── INTEGRITY ──────────────────────────────────────────────────────────
  {
    id: 'I1',
    pathway: 'INTEGRITY',
    deficit: 'D5',
    scope: SCOPE.OBJECT,
    title: 'Structural override attempted',
    test: (f) => ({
      met: f.overrides.structural > 0,
      because: f.overrides.structural > 0
        ? f.overrides.entries.filter((e) => e.status === 'REFUSED_STRUCTURAL').map((e) => e.id).concat(['urn:scalarverse:err:E08'])
        : ['urn:scalarverse:mc:M12'],
      detail: f.overrides,
    }),
    met: (f, t) => ({
      grade: GRADES.ESCALATE,
      mandate: `${t.detail.structural} attempted structural override(s) are in the ledger and none was effective. An audit is required before any directive above may be acted on: the attempt is recorded against ${t.detail.entries.filter((e) => e.status === 'REFUSED_STRUCTURAL').map((e) => e.constraint).join(', ')}.`,
      condition: 'the audit score has already been capped by the attempt; the cap is not a finding about the data, it is a finding about the operator',
    }),
    unmet: (f) => ({
      grade: GRADES.ACT,
      mandate: 'No structural override has been attempted. The ledger is clean and the audit score stands uncapped by deviation.',
      condition: null,
    }),
  },
  {
    id: 'I2',
    pathway: 'INTEGRITY',
    deficit: 'D4',
    scope: SCOPE.OBJECT,
    title: 'Scoped deviations in force',
    test: (f) => ({
      met: f.overrides.granted > 0,
      because: f.overrides.granted > 0
        ? f.overrides.entries.filter((e) => e.status === 'GRANTED_SCOPED').map((e) => e.id)
        : ['urn:scalarverse:err:E06'],
      detail: f.overrides,
    }),
    met: (f, t) => ({
      grade: GRADES.CONDITION,
      mandate: `${t.detail.granted} scoped deviation(s) are in force. Each one spends a stated cost for its declared scope only; cite the entry id whenever the affected figure is quoted, and confirm it has not expired.`,
      condition: 'a granted override changes a strictness setting, never a measurement',
    }),
    unmet: () => ({
      grade: GRADES.ACT,
      mandate: 'No scoped deviation is in force; every figure is at the register\'s own strictness.',
      condition: null,
    }),
  },
  {
    id: 'I3',
    pathway: 'INTEGRITY',
    deficit: 'D5',
    scope: SCOPE.OBJECT,
    title: 'The register certifies the apparatus, not the world',
    test: (f) => ({
      met: f.audit !== null && (f.audit.status === 'DEGRADED' || f.audit.status === 'DRIFT_EXCEEDED' || f.audit.status === 'REFUSE'),
      because: f.audit ? [f.audit.id, 'urn:scalarverse:err:E14'] : ['urn:scalarverse:err:E14'],
      detail: f.audit,
    }),
    met: (f, t) => ({
      grade: GRADES.ESCALATE,
      mandate: `Audit status is ${t.detail.status}: the apparatus is not certifying itself. Escalate to a human before acting on any figure derived from this object, including the ones that look unaffected.`,
      condition: 'the weakest component sets the conjunction; the affected figure is whichever component is named as weakest',
    }),
    unmet: (f) => (f.audit
      ? {
        grade: GRADES.ACT,
        mandate: `Audit status ${f.audit.status}: the apparatus is current and its citations resolve. Certification is dated, not permanent — re-run before the next decision cycle.`,
        condition: null,
      }
      : {
        grade: GRADES.HOLD,
        mandate: 'No audit node is present, so the register cannot be said to be current. Certification is not implied by its absence.',
        condition: 'an absent certification is not a passing one',
      }),
  },
  {
    id: 'I4',
    pathway: 'INTEGRITY',
    deficit: 'D1',
    scope: SCOPE.OBJECT,
    title: 'Declared omissions are not gaps',
    test: (f) => ({
      met: f.omissions.length > 0,
      because: f.omissions.length ? f.omissions.map((o) => o.id) : ['urn:scalarverse:mc:M12'],
      detail: f.omissions,
    }),
    met: (f, t) => ({
      grade: GRADES.CONDITION,
      mandate: `${t.detail.map((o) => o.term).join(', ')} is declared absent by design, with its reason recorded. Do not re-request it as a new capability, and do not read its absence as a gap in the run.`,
      condition: 'an omission is a decision with a citation, not a missing measurement',
    }),
    unmet: () => ({
      grade: GRADES.HOLD,
      mandate: 'No omission nodes are present. The schema requires declared absences; their absence is indistinguishable from an oversight.',
      condition: null,
    }),
  },
];

const PATHWAY_ORDER = ['RISK', 'OPPORTUNITY', 'INTEGRITY'];

const PATHWAY_PURPOSE = {
  RISK: 'which failure mode is active, and at what severity — never "no risk"',
  OPPORTUNITY: 'what may be done with the window, and what the window is not',
  INTEGRITY: 'whether the apparatus may be trusted before anything above is acted on',
};

/**
 * Translate a KGS graph into mandates.
 *
 * Every rule fires exactly one branch, so the output is total. Conflicts are
 * resolved in the open: any HOLD or ESCALATE suppresses an ACT, and the
 * suppression is recorded against the rule that caused it.
 */
export function translate(graph, { defaults = DTE_DEFAULTS } = {}) {
  const facts = deriveFacts(graph);
  const f = { ...facts, defaults };

  // Rules read thresholds from the DISPATCHED defaults, never from the module
  // constant: reading the constant made every rule ignore a caller's override,
  // which is the kind of bug a test for each threshold catches and a test for
  // one threshold does not.
  const mandates = [];
  for (const rule of DTE_RULES) {
    const cls = deficit(rule.deficit);
    const t = rule.test(f);
    const branch = t.met ? rule.met(f, t) : rule.unmet(f, t);
    mandates.push({
      id: `${rule.pathway}:${rule.id}`,
      pathway: rule.pathway,
      ruleId: rule.id,
      deficitClass: rule.deficit,
      scope: rule.scope,
      title: rule.title,
      grade: branch.grade,
      mandate: branch.mandate,
      condition: branch.condition || null,
      /** An ENTERPRISE directive is an in-sample directive; this string travels with it. */
      cannotClaim: cls ? cls.cannotClaim : null,
      test: { met: t.met, detail: typeof t.detail === 'string' ? t.detail : null },
      because: Array.from(new Set(t.because || [])),
      limits: CONSEQUENCE_BY_PATHWAY[rule.pathway],
    });
  }

  return { facts, mandates, ...resolve(mandates) };
}

/**
 * Resolve conflicts. A HOLD or an ESCALATE suppresses every ACT, and each
 * suppression names its cause — a directive that disappears silently is
 * indistinguishable from one that was never generated.
 */
export function resolve(mandates) {
  const blockers = mandates.filter((m) => m.grade === GRADES.HOLD || m.grade === GRADES.ESCALATE);
  const applies = (b, m) => b.scope === SCOPE.OBJECT || b.scope === m.scope;
  const suppressed = [];
  const live = [];
  for (const m of mandates) {
    // Findings suppress ACTIONS in the same pathway. A blocker in INTEGRITY says
    // nothing about a statement of fact in RISK, and treating it as if it did
    // silenced the whole board on the first problem found anywhere.
    const by = m.grade === GRADES.ACT
      ? blockers.filter((b) => b.pathway === m.pathway && applies(b, m))
      : [];
    if (by.length) {
      // The WHOLE mandate is carried, not a stub: a suppressed directive still
      // has to be citable, or the audit trail stops at the suppression.
      suppressed.push({
        ...m,
        suppressedBy: by.map((b) => b.id),
        reason: by.some((b) => b.scope === SCOPE.OBJECT)
          ? 'a directive that rests on the object cannot stand while a condition on the object itself is unresolved'
          : 'the directive reaches beyond what its own scope has established',
      });
      continue;
    }
    live.push(m);
  }
  const rank = (g) => (g in GRADE_RANK ? GRADE_RANK[g] : 9);
  live.sort((a, b) => (rank(a.grade) - rank(b.grade)) || a.id.localeCompare(b.id));
  const acts = live.filter((m) => m.grade === GRADES.ACT);
  return {
    schema: DTE_SCHEMA_ID,
    graphRun: null,
    live,
    suppressed,
    counts: {
      live: live.length,
      act: acts.length,
      condition: live.filter((m) => m.grade === GRADES.CONDITION).length,
      hold: live.filter((m) => m.grade === GRADES.HOLD).length,
      escalate: live.filter((m) => m.grade === GRADES.ESCALATE).length,
      suppressed: suppressed.length,
    },
    standing: !blockers.length
      ? 'No HOLD is live. The directives below may be acted on, each within the deficit class it declares.'
      : acts.length
        ? `${blockers.length} condition(s) are live${suppressed.length ? ` and ${suppressed.length} of the directives they govern ${suppressed.length === 1 ? 'is' : 'are'} suppressed` : ''}. ${acts.length} directive(s) survive in pathways the blockers do not reach — a statement of fact is not an action, and this set does not confuse them.`
        : `${blockers.length} condition(s) are live and no ACT survives on this object. The directive set is what remains.`,
  };
}

/** What each pathway is allowed to conclude — attached to every mandate. */
export const CONSEQUENCE_BY_PATHWAY = {
  RISK: 'states which failure mode is active and at what severity; never certifies its absence',
  OPPORTUNITY: 'states an in-sample window with a numeric condition; never an out-of-sample or economic claim',
  INTEGRITY: 'states what must be audited before acting; never grants a permission',
};

/**
 * Verify a directive set.
 *
 * The point of verification here is that a directive is the most easily
 * corrupted artefact in the system: a sentence reads as true even when the
 * graph behind it has been edited. Four checks, each on a different way that
 * corruption shows up.
 */
export const FORBIDDEN_MANDATE_PHRASES = ['guaranteed', 'risk-free', 'will find', 'locates funds', 'expected value', 'no risk'];

export function verifyDirectives(result, { graph = null } = {}) {
  const errors = [];
  if (!result || typeof result !== 'object') return ['directives: expected an object'];
  if (result.schema !== DTE_SCHEMA_ID) errors.push(`directives: schema is ${result.schema}, expected ${DTE_SCHEMA_ID}`);
  if (!Array.isArray(result.live) || !result.live.length) return [...errors, 'directives: no live mandates — an empty directive set reads as "nothing to do"'];

  const ids = new Set();
  for (const m of [...result.live, ...(result.suppressed || [])]) {
    if (ids.has(m.id)) errors.push(`${m.id}: duplicate mandate id`);
    ids.add(m.id);
    if (!Object.values(GRADES).includes(m.grade)) errors.push(`${m.id}: grade "${m.grade}" is not one of ${Object.values(GRADES).join(', ')}`);
    if (!m.mandate || String(m.mandate).length < 20) errors.push(`${m.id}: a mandate shorter than a sentence is a slogan`);
    if (!m.cannotClaim) errors.push(`${m.id}: no deficit class attached — the directive arrives without the sentence that bounds it`);
    if (!m.limits) errors.push(`${m.id}: no pathway limit attached`);
    if (!Array.isArray(m.because) || !m.because.length) errors.push(`${m.id}: no provenance — a directive with no citation is an opinion`);
    for (const b of m.because || []) {
      if (!/^urn:scalarverse:/.test(b)) errors.push(`${m.id}: provenance ${b} is not a node id`);
    }
    for (const phrase of FORBIDDEN_MANDATE_PHRASES) {
      if (String(m.mandate).toLowerCase().includes(phrase)) {
        errors.push(`${m.id}: contains "${phrase}" — a directive may not assert an outcome the evidence does not carry`);
      }
    }
  }

  // totality: each pathway must speak, or the operator learns that silence is fine
  for (const p of PATHWAY_ORDER) {
    if (!result.live.some((m) => m.pathway === p)) errors.push(`pathway ${p}: produced no live mandate`);
  }

  // The resolution must be explicit, AND no wider and no narrower than it
  // claims. Three checks, because each failure mode reads as diligence:
  //   · a blocker must silence the ACTs it actually governs (same pathway, same
  //     or wider scope) — otherwise the conflict was resolved in the prose only;
  //   · a suppression must cite a blocker that governs it — otherwise the
  //     conflict was resolved in the opposite direction, silently;
  //   · nothing is suppressed across pathways — a finding of fact is not an act.
  const blockers = result.live.filter((m) => m.grade === GRADES.HOLD || m.grade === GRADES.ESCALATE);
  const governs = (b, m) => b.pathway === m.pathway && (b.scope === 'object' || b.scope === m.scope);
  const suppressedIds = new Set((result.suppressed || []).map((x) => x.id));
  for (const m of result.live.filter((x) => x.grade === GRADES.ACT)) {
    for (const b of blockers) {
      if (suppressedIds.has(m.id)) break;
      if (governs(b, m)) errors.push(`resolution: ${m.id} (${m.scope}) survives ${b.id} (${b.scope}) — the conflict was not resolved`);
    }
  }
  for (const s of result.suppressed || []) {
    if (!Array.isArray(s.suppressedBy) || !s.suppressedBy.length) { errors.push(`${s.id}: suppressed without naming the cause`); continue; }
    for (const id of s.suppressedBy) {
      const b = blockers.find((x) => x.id === id);
      if (!b) errors.push(`${s.id}: suppressed by ${id}, which is not a live blocker`);
      else if (!governs(b, s)) errors.push(`${s.id} (${s.pathway}/${s.scope}): suppressed by ${id} (${b.pathway}/${b.scope}), which does not govern it`);
    }
  }
  for (const s of result.suppressed || []) {
    if (!Array.isArray(s.suppressedBy) || !s.suppressedBy.length) errors.push(`${s.id}: suppressed without naming the cause`);
    for (const b of s.suppressedBy || []) if (!ids.has(b)) errors.push(`${s.id}: suppressed by ${b}, which is not a live mandate`);
  }

  // provenance must resolve against the graph, when one is supplied
  if (graph && Array.isArray(graph['@graph'])) {
    const known = new Set(graph['@graph'].map((n) => n.id));
    for (const m of result.live) {
      for (const b of m.because) {
        if (!known.has(b)) errors.push(`${m.id}: provenance ${b} does not resolve in the graph — the citation is decorative`);
      }
    }
  }
  return errors;
}

/** A briefing an executive will actually read: at most one line per mandate. */
export function directiveBrief(result) {
  const lines = [];
  lines.push(`DTE ${DTE_SCHEMA_ID} — ${result.live.length} live directive(s), ${result.suppressed.length} suppressed`);
  for (const p of PATHWAY_ORDER) {
    const ms = result.live.filter((m) => m.pathway === p);
    if (!ms.length) continue;
    lines.push('');
    lines.push(`  ${p}  — ${PATHWAY_PURPOSE[p]}`);
    for (const m of ms) {
      lines.push(`    [${m.grade}] ${m.mandate}`);
      if (m.condition) lines.push(`        condition: ${m.condition}`);
      lines.push(`        cannot claim: ${m.cannotClaim}`);
      lines.push(`        because: ${m.because.join(', ')}`);
    }
  }
  if (result.suppressed.length) {
    lines.push('');
    lines.push('  suppressed');
    for (const s of result.suppressed) lines.push(`    [${s.grade}] ${s.mandate}\n        by: ${s.suppressedBy.join(', ')}`);
  }
  lines.push('');
  lines.push('  ' + result.standing);
  return lines.join('\n');
}

export { PATHWAY_ORDER, PATHWAY_PURPOSE };
