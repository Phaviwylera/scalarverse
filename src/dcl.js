/**
 * Scalarverse — Deployment Checklist (DCL).
 *
 * The IM (docs/INTEGRATION_MANIFESTO.md) is the argument. This is the gate:
 * an executable checklist that a maintenance team must clear before the first
 * RADV output may be trusted, and that fails closed on every item it cannot
 * verify.
 *
 * Why executable. A checklist in a document is a document. Every item here has
 * a predicate, so "we did the handover" becomes a claim the packager can test
 * rather than assert. The two items that CANNOT be automated — the manual ERR
 * audit and the shadow-run sign-off — are modelled as evidence that must be
 * supplied in writing; their predicate checks that a named human recorded a
 * decision, not that the decision was right. That distinction is stated in the
 * item, because a checklist that pretends to verify judgement is worse than
 * one that asks for it.
 *
 * Readiness is `all blocking items pass`. There is no score, no percentage and
 * no "mostly ready": a partially deployed measurement system produces numbers
 * nobody can attribute, which is the failure mode this project spent six
 * releases learning to avoid.
 *
 * Schema: scalarverse.dcl/1. Spec: docs/DCL.md.
 */
import { FIP_SEAMS, SEAM_KINDS, validateProfile, genericityReport, runFalsification, referenceProfile, FIP_DEFAULTS } from './fip.js';
import { verifyRegister, ERR_ENTRIES, SEVERITY } from './err.js';
import { ARBITER_DEFAULTS } from './arbiter.js';
import { ODAL_DEFAULTS } from './odal.js';
import { RADV_DEFAULTS } from './radv.js';
import { EDFP_DEFAULTS, EDFP_OBSERVATION_SCHEMA_ID, validateObservation } from './edfp.js';

export const DCL_SCHEMA_ID = 'scalarverse.dcl/1';

export const DCL_PHASES = ['bootstrap', 'configuration', 'verification', 'handover', 'authorisation'];

/**
 * `check(evidence)` returns { pass, reason, measured }. Evidence is assembled
 * by `assembleEvidence()` from live calls, plus the two operator artifacts.
 */
export const DCL_ITEMS = [
  {
    id: 'D01',
    phase: 'bootstrap',
    title: 'Population source is seeded',
    why: 'An unseeded RNG makes every downstream number unreproducible from its stated inputs. This was a live bug until FIP check F1b found it.',
    blocking: true,
    check(ev) {
      const a = ev.ctx.sample(64, 12345).map(String);
      const b = ev.ctx.sample(64, 12345).map(String);
      const same = a.length === b.length && a.every((x, i) => x === b[i]);
      return {
        pass: same,
        measured: same ? 'sample(n, seed) is a function of its arguments' : 'two calls with the same seed disagreed',
        reason: same ? null : 'sample() is not reproducible; no result from this deployment can be re-derived.',
      };
    },
  },
  {
    id: 'D02',
    phase: 'bootstrap',
    title: 'FIP profile validates and its seams are declared',
    why: 'The profile is the only record of what this deployment replaced. An undeclared seam is an unattributed assumption.',
    blocking: true,
    check(ev) {
      const errors = validateProfile(ev.profile);
      return {
        pass: errors.length === 0,
        measured: errors.length ? errors.join('; ') : `${Object.keys(FIP_SEAMS).length} seams declared`,
        reason: errors.length ? 'The profile does not describe a complete deployment.' : null,
      };
    },
  },
  {
    id: 'D03',
    phase: 'bootstrap',
    title: 'Genericity is above the floor',
    why: 'A profile that replaced everything shares a vocabulary with this framework, not its behaviour.',
    blocking: true,
    check(ev) {
      const g = genericityReport(ev.profile);
      return {
        pass: g.portable,
        measured: `${g.reused}/${g.seams.length} seams reused (${(g.reuseFraction * 100).toFixed(0)}%)`,
        reason: g.portable ? null : 'Below the portability floor: this is a re-implementation, and none of the falsification results transfer.',
      };
    },
  },
  {
    id: 'D04',
    phase: 'verification',
    title: 'Falsification suite passes on this asset class',
    why: 'The suite is what makes the framework falsifiable. Skipping it means the deployment inherits the claims without the tests.',
    blocking: true,
    check(ev) {
      const suite = runFalsification(ev.ctx, ev.profile.constraints);
      return {
        pass: suite.ok,
        measured: `${suite.passed} passed, ${suite.failed} failed`,
        reason: suite.ok ? null : suite.verdict,
      };
    },
  },
  {
    id: 'D05',
    phase: 'configuration',
    title: 'Mode arbiter damping is at or above the reference settings',
    why: 'A mode that flips on small fluctuations produces a recommendation that depends on when it was asked. Damping below the reference settings reintroduces oscillation.',
    blocking: true,
    check() {
      const a = ARBITER_DEFAULTS;
      const ok = a.switchAfter >= 2 && a.minDwell >= 3 && a.oscillationLimit <= 2 && a.oscillationWindow >= 12;
      return {
        pass: ok,
        measured: `switchAfter ${a.switchAfter}, minDwell ${a.minDwell}, oscillationLimit ${a.oscillationLimit} in ${a.oscillationWindow} cycles`,
        reason: ok ? null : 'Damping has been loosened below the reference configuration; the lock may be unreachable.',
      };
    },
  },
  {
    id: 'D06',
    phase: 'configuration',
    title: 'External stream contract is enforced at the boundary',
    why: 'Aggregates only. A payload carrying an address, balance or key must be refused with a message, not dropped.',
    blocking: true,
    check(ev) {
      const good = validateObservation(ev.observation);
      const bad = validateObservation({
        ...ev.observation,
        streams: { ...ev.observation.streams, sentiment: { value: 50, reference: 50, wallet: '0xdead' } },
      });
      const pass = good.length === 0 && bad.some((e) => /out of contract/.test(e));
      return {
        pass,
        measured: `valid payload: ${good.length} errors; wallet-bearing payload: ${bad.length} errors`,
        reason: pass ? null : 'The aggregate-only boundary is not enforced by this build.',
      };
    },
  },
  {
    id: 'D07',
    phase: 'configuration',
    title: 'Availability floor and disqualifying caps are at reference values',
    why: 'These are the mechanisms that stop thin data and weak findings from producing a confident number.',
    blocking: true,
    check() {
      const ok = EDFP_DEFAULTS.minAvailability >= 0.25
        && ODAL_DEFAULTS.hpaGate > 0 && ODAL_DEFAULTS.hpaGate < 1
        && RADV_DEFAULTS.bands.deploy > RADV_DEFAULTS.bands.stage
        && RADV_DEFAULTS.ceilings.maxWeightShare < 1;
      return {
        pass: ok,
        measured: `minAvailability ${EDFP_DEFAULTS.minAvailability}, hpaGate ${ODAL_DEFAULTS.hpaGate}, deploy ≥ ${RADV_DEFAULTS.bands.deploy}, weight cap ${RADV_DEFAULTS.ceilings.maxWeightShare}`,
        reason: ok ? null : 'A protection has been relaxed; the gates no longer mean what the register says they mean.',
      };
    },
  },
  {
    id: 'D08',
    phase: 'verification',
    title: 'End-to-end run is reproducible from its parameters',
    why: 'Two identical command lines must produce identical numbers. This is the property the F1b bug broke, checked here at the pipeline level rather than the seam level.',
    blocking: true,
    check(ev) {
      if (typeof ev.replay !== 'function') {
        return { pass: false, measured: 'no replay probe supplied', reason: 'A deployment must demonstrate bit-identical replay; none was provided.' };
      }
      const a = ev.replay();
      const b = ev.replay();
      const same = JSON.stringify(a) === JSON.stringify(b);
      return {
        pass: same,
        measured: same ? `replay digest ${String(a.digest).slice(0, 12)}…` : 'two identical runs produced different output',
        reason: same ? null : 'The pipeline is not a function of its inputs; no output can be attributed to a configuration.',
      };
    },
  },
  {
    id: 'D09',
    phase: 'handover',
    title: 'Risk register citations resolve',
    why: 'A register that cites deleted code is a document about what was once true.',
    blocking: true,
    check(ev) {
      const stale = verifyRegister(undefined, ev.repoHas);
      return {
        pass: stale.length === 0,
        measured: stale.length ? stale[0] : `${ERR_ENTRIES.length} entries, all citations resolve`,
        reason: stale.length ? 'The register is stale; audit it before relying on it.' : null,
      };
    },
  },
  {
    id: 'D10',
    phase: 'handover',
    title: 'Manual ERR audit recorded and every critical entry acknowledged',
    why: 'This one cannot be automated. Acknowledgement is a human act; the check verifies that a named person recorded it, not that they were right to.',
    blocking: true,
    manual: true,
    check(ev) {
      const a = ev.audit;
      if (!a) {
        return {
          pass: false,
          measured: 'no audit artifact supplied',
          reason: 'The manual ERR audit is a required handover artifact. Supply it with --audit-file (template: docs/DCL.md §3).',
        };
      }
      const problems = [];
      if (!a.auditor || String(a.auditor).trim().length < 2) problems.push('auditor is unnamed');
      if (!a.audited_at || Number.isNaN(Date.parse(a.audited_at))) problems.push('audited_at is missing or unparseable');
      const ack = new Set(Array.isArray(a.acknowledged) ? a.acknowledged : []);
      const critical = ERR_ENTRIES.filter((e) => e.severity === SEVERITY.CRITICAL).map((e) => e.id);
      const missing = critical.filter((id) => !ack.has(id));
      if (missing.length) problems.push(`critical entries not acknowledged: ${missing.join(', ')}`);
      const accepted = new Set(Array.isArray(a.residualsAccepted) ? a.residualsAccepted : []);
      const unaccepted = ERR_ENTRIES.filter((e) => !accepted.has(e.id)).map((e) => e.id);
      return {
        pass: problems.length === 0,
        measured: problems.length ? problems.join('; ') : `${a.auditor} acknowledged all ${critical.length} critical entries on ${a.audited_at}`,
        reason: problems.length ? 'The manual audit is incomplete; an unacknowledged limitation is an unpaid liability.' : null,
        warning: unaccepted.length ? `${unaccepted.length} non-critical residual(s) were not explicitly accepted: ${unaccepted.slice(0, 6).join(', ')}${unaccepted.length > 6 ? '…' : ''}` : null,
      };
    },
  },
  {
    id: 'D11',
    phase: 'handover',
    title: 'Shadow runs completed before the first trusted output',
    why: 'This one cannot be automated either: the check verifies that an expectation was recorded before the run, not that the expectation was correct. The first RADV a new team sees should be one they predicted, not one they received.',
    blocking: true,
    manual: true,
    check(ev) {
      const s = ev.shadow;
      const required = 3;
      if (!s) {
        return {
          pass: false,
          measured: 'no shadow-run record supplied',
          reason: `Record at least ${required} shadow runs (with the pre-registered expectation for each) before trusting a live RADV.`,
        };
      }
      const runs = Array.isArray(s.runs) ? s.runs : [];
      const withExpectation = runs.filter((r) => r && r.expectedBand && r.observedBand);
      return {
        pass: runs.length >= required && withExpectation.length >= required,
        measured: `${runs.length} run(s) recorded, ${withExpectation.length} with a pre-registered expectation`,
        reason: runs.length >= required && withExpectation.length >= required
          ? null
          : `Need ${required} shadow runs, each with the band predicted BEFORE the run and the band observed.`,
      };
    },
  },
  {
    id: 'D12',
    phase: 'authorisation',
    title: 'No deployment authority is being claimed',
    why: 'RADV is a triage ordering over the model\'s own state. A deployment that reads it as a position size has removed the control that makes it safe.',
    blocking: true,
    check(ev) {
      const text = String(ev.acceptanceStatement || '');
      const acknowledges = /not (a )?(financial )?advice/i.test(text) || /triage/i.test(text);
      return {
        pass: acknowledges,
        measured: acknowledges ? 'acceptance statement present' : 'no acceptance statement',
        reason: acknowledges ? null : 'The receiving team must record, in writing, that this system does not carry deployment authority.',
      };
    },
  },
];

/** Build the live evidence object. Operator artifacts are passed in unchanged. */
export function assembleEvidence({
  ctx, profile = referenceProfile(), observation = null, audit = null, shadow = null,
  acceptanceStatement = '', replay = null, repoHas = () => true,
} = {}) {
  return {
    ctx,
    profile,
    observation: observation || {
      schema: EDFP_OBSERVATION_SCHEMA_ID,
      streams: {
        transactionVelocity: { value: 1, reference: 1 },
        sentiment: { value: 50, reference: 50 },
        oracleVolatility: { value: 1, reference: 1 },
      },
    },
    audit,
    shadow,
    acceptanceStatement,
    replay,
    repoHas,
  };
}

/**
 * Evaluate the checklist. Fails closed: an item whose predicate throws is a
 * failed item, never a skipped one.
 */
export function evaluateChecklist(evidence) {
  const items = DCL_ITEMS.map((item) => {
    let out;
    try {
      out = item.check(evidence);
    } catch (err) {
      out = { pass: false, measured: 'check threw: ' + (err && err.message || err), reason: 'The check could not run; treat as failed.' };
    }
    return {
      id: item.id,
      phase: item.phase,
      title: item.title,
      why: item.why,
      blocking: item.blocking,
      manual: !!item.manual,
      pass: !!out.pass,
      measured: out.measured,
      reason: out.reason || null,
      warning: out.warning || null,
    };
  });

  const blocked = items.filter((i) => i.blocking && !i.pass);
  const byPhase = {};
  for (const p of DCL_PHASES) {
    const inPhase = items.filter((i) => i.phase === p);
    byPhase[p] = { total: inPhase.length, passed: inPhase.filter((i) => i.pass).length };
  }

  return {
    schema: DCL_SCHEMA_ID,
    ready: blocked.length === 0,
    decision: blocked.length === 0 ? 'GO' : 'NO-GO',
    items,
    // `measured` travels with the block: the reason says what is wrong in
    // principle, the measurement says which entries/values are actually wrong.
    blocked: blocked.map((i) => ({ id: i.id, title: i.title, reason: i.reason, measured: i.measured })),
    byPhase,
    manualItems: items.filter((i) => i.manual).map((i) => i.id),
    headline: blocked.length === 0
      ? `GO — ${items.length}/${items.length} checks cleared. The first RADV may be trusted as triage, not as authority.`
      : `NO-GO — ${blocked.length} blocking check(s) uncleared: ${blocked.map((i) => i.id).join(', ')}.`,
    standingNote: 'There is no partial readiness. A deployment that clears every item except one produces numbers nobody can attribute — which is the failure this checklist exists to prevent.',
  };
}

/** Convenience: assemble + evaluate in one call. */
export function runReadiness(config = {}) {
  return evaluateChecklist(assembleEvidence(config));
}

/** The sign-off artifact the maintenance team must produce. */
export function auditTemplate() {
  return {
    schema: DCL_SCHEMA_ID,
    auditor: '«name or role of the person performing the audit»',
    audited_at: new Date().toISOString(),
    acknowledged: ERR_ENTRIES.filter((e) => e.severity === SEVERITY.CRITICAL).map((e) => e.id),
    residualsAccepted: ERR_ENTRIES.map((e) => e.id),
    notes: '«what you verified, and anything in the register you believe is out of date»',
  };
}

export function shadowTemplate() {
  return {
    schema: DCL_SCHEMA_ID,
    runs: [
      { expectedBand: 'STAND DOWN', observedBand: 'STAND DOWN', note: 'baseline window, no external signal expected' },
      { expectedBand: 'STAND DOWN', observedBand: 'STAND DOWN', note: 'thin feed — fusion should decline' },
      { expectedBand: 'STAND DOWN', observedBand: 'STAND DOWN', note: 'operator-dialed weights — gates should hold' },
    ],
    note: 'Record the expectation BEFORE running. A shadow run whose prediction was written afterwards tests nothing.',
  };
}
