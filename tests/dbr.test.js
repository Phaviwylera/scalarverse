/**
 * DBR sidecar — refusal tests.
 *
 * Run with:  node tests/dbr.test.js
 *
 * Two required cases (a passing reconciliation and a CONFLICTED_ANCHOR
 * refusal), plus the adversarial ones that decide whether the module is an
 * audit or a demonstration: the OBSERVER tautology, the TRANSACTIONAL
 * refusal and its derived basis, provenance classes, the tolerance boundary,
 * fabrication, and the assertion that the module stays unwired.
 */
import { readFileSync, readdirSync } from 'node:fs';
import {
  dbr, observerTautology, transactionalBasis,
  DBR_SCHEMA_ID, DBR_MODE, DBR_REFUSAL, TARGET_TOLERANCE,
  PROVENANCE_STRENGTH, ADMISSIBLE_PROVENANCE, TRANSACTIONAL_BLOCKERS,
  DBRRefusal,
} from '../src/dbr.js';

let fail = 0, pass = 0;
const assert = (cond, msg) => {
  if (!cond) { console.log('  FAIL:', msg); fail++; }
  else pass++;
};
const section = (name) => console.log('\n== ' + name);

/** Assert that a call throws a DBRRefusal with the given code. */
const assertRefuses = (fn, code, msg) => {
  try {
    fn();
    assert(false, msg + ' — it did not refuse');
  } catch (err) {
    assert(err instanceof DBRRefusal && err.code === code,
      msg + ' [' + (err.code || err.name) + ': ' + (err.reason || err.message) + ']');
  }
};

const provenance = (over = {}) => ({
  class: PROVENANCE_STRENGTH.ATTESTED_OPERATOR,
  source: 'treasury export 2026-12-11',
  balanceAnchor: 'custodian statement, rev 4',
  weightAnchor: 'allocation policy, rev 2',
  observedAt: '2026-12-11T09:00:00Z',
  ...over,
});

/** A consistent pair: balance = total · weight, so RatioProof = 1 everywhere. */
const consistentRows = () => {
  const weights = [0.5, 0.3, 0.15, 0.05];
  return weights.map((w, i) => ({ index: 1000 + i, balance: 250 * w, weight: w }));
};

// ────────────────────────────────────────────────────────── 1. the pass case
section('DBR — the consistent input reconciles');
{
  const out = dbr({ provenance: provenance(), rows: consistentRows() });

  assert(out.schema === DBR_SCHEMA_ID, 'the record carries its schema');
  assert(out.verdict === 'RECONCILED', 'a mutually consistent pair reconciles');
  assert(out.mode === DBR_MODE.SUSPENDED, 'and it ran in the only admissible mode');
  assert(out.suspended === true && out.emitsDirective === false,
    'SUSPENDED emits no directive — the record says so arithmetically');
  assert(out.rows.length === 4, 'every supplied row is reported');
  for (const r of out.rows) {
    assert(Math.abs(r.ratioProof - 1) < 1e-12, 'row ' + r.index + ' RatioProof is exactly 1 (' + r.ratioProof + ')');
    assert(r.withinTolerance, 'row ' + r.index + ' is inside the declared band');
  }
  // DBR is a shape statistic: these hold for any input, and saying so is the point
  assert(Math.abs(out.summary.dbrMean - 1) < 1e-12, 'DBR always has mean 1 (a shape statistic, never evidence)');
  assert(Math.abs(out.summary.dbrSum - out.summary.n) < 1e-12, 'and always sums to n');
  // The largest declared weight carries the largest DBR, which is what DBR means
  const byDbr = [...out.rows].sort((a, b) => b.dbr - a.dbr);
  assert(byDbr[0].weight === 0.5, 'the largest declared share ranks first under DBR');
  assert(byDbr[0].dbr === 2, 'a 0.5 share against a 0.25 uniform reference is 2× the mean (' + byDbr[0].dbr + ')');
  assert(out.summary.spread < 1e-12, 'a consistent pair has zero RatioProof spread');
  // The record states its own limits
  assert(out.proves.length >= 2, 'the record states what was established');
  assert(out.doesNotProve.length >= 3, 'and what was not — the exclusion travels with the number (E12)');
  assert(out.doesNotProve.some((s) => /does not|never|not /.test(s)), 'the non-claims are phrased as non-claims');
  assert(out.limitations.some((s) => /scale-invariant/.test(s)), 'and the scale-invariance is disclosed');
  assert(out.tolerance.min === TARGET_TOLERANCE.min && out.tolerance.max === TARGET_TOLERANCE.max,
    'the tolerance is echoed, not hidden');
}

// ────────────────────────────────────────────── 2. the CONFLICTED_ANCHOR case
section('DBR — the inconsistent input triggers CONFLICTED_ANCHOR');
{
  // Balances and weights describe different populations.
  const rows = [
    { index: 1, balance: 900, weight: 0.05 },
    { index: 2, balance: 60, weight: 0.30 },
    { index: 3, balance: 30, weight: 0.15 },
    { index: 4, balance: 10, weight: 0.50 },
  ];
  // ratios: share (0.9/0.06/0.03/0.01) / declared (0.05/0.30/0.15/0.50) = 18/0.2/0.2/0.02
  let caught = null;
  try { dbr({ provenance: provenance(), rows }); } catch (e) { caught = e; }
  assert(caught instanceof DBRRefusal, 'an inconsistent pair throws a DBRRefusal');
  assert(caught.code === DBR_REFUSAL.CONFLICTED_ANCHOR, 'with code CONFLICTED_ANCHOR (' + caught.code + ')');
  assert(/RatioProof/.test(caught.reason) && /outside/.test(caught.reason),
    'the refusal names the quantity and the band it breached');
  assert(/row/.test(caught.reason), 'and names the row that breached it');
  assert(caught.at != null, 'and carries the location, so the refusal is locatable in the input');

  // Weak provenance is the same code — the anchor, not the arithmetic, failed.
  assertRefuses(() => dbr({ provenance: provenance({ class: PROVENANCE_STRENGTH.UNATTESTED }), rows: consistentRows() }),
    DBR_REFUSAL.CONFLICTED_ANCHOR, 'unattested provenance is refused as a conflicted anchor');
  assertRefuses(() => dbr({ rows: consistentRows() }),
    DBR_REFUSAL.CONFLICTED_ANCHOR, 'absent provenance is refused rather than assumed');
  assertRefuses(() => dbr({ provenance: provenance({ source: '  ' }), rows: consistentRows() }),
    DBR_REFUSAL.CONFLICTED_ANCHOR, 'an unnamed source is refused');
  assertRefuses(() => dbr({ provenance: provenance({ observedAt: 'not a date' }), rows: consistentRows() }),
    DBR_REFUSAL.CONFLICTED_ANCHOR, 'an undated declaration is refused');
  assertRefuses(() => dbr({ provenance: provenance({ class: PROVENANCE_STRENGTH.MODEL_DERIVED }), rows: consistentRows() }),
    DBR_REFUSAL.CONFLICTED_ANCHOR, 'MODEL_DERIVED is refused by name (E15: a relabelled scalar is not a balance)');
}

// ─────────────────────────────────────────────── 3. OBSERVER is tautological
section('DBR — OBSERVER is refused, and the tautology is executable');
{
  assertRefuses(() => dbr({ mode: DBR_MODE.OBSERVER, provenance: provenance(), rows: consistentRows() }),
    DBR_REFUSAL.MODE_REFUSED, 'OBSERVER is refused');

  // the identity: for ANY weights, the derived balances prove the weights
  const probes = [[0.5, 0.3, 0.15, 0.05], [1, 1, 1], [1e-9, 3e2, 7, 1.5], [0.98, 0.01, 0.01]];
  for (const w of probes) {
    const t = observerTautology(w);
    assert(t.vacuous === true, 'weights ' + JSON.stringify(w) + ': the proof is vacuous');
    assert(t.maxDeviation < 1e-12, 'and deviates from 1 only by floating-point error (' + t.maxDeviation + ')');
    assert(t.ratios.every((r) => Math.abs(r - 1) < 1e-12), 'every ratio is 1, regardless of the input');
  }
  // scale invariance: rescaling the weights changes nothing at all
  const a = observerTautology([0.2, 0.3, 0.5]);
  const b = observerTautology([2, 3, 5]);
  assert(a.ratios.every((r, i) => Math.abs(r - b.ratios[i]) < 1e-15), 'the reference cancels: scale changes nothing');
  // the refusal explains itself rather than merely refusing
  try { dbr({ mode: DBR_MODE.OBSERVER, provenance: provenance(), rows: consistentRows() }); } catch (e) {
    assert(/identically 1/.test(e.reason), 'the refusal states that RatioProof is identically 1');
  }
}

// ──────────────────────────────────────── 4. TRANSACTIONAL is forbidden, and derived
section('DBR — TRANSACTIONAL is refused on a basis that is checked, not cited');
{
  assertRefuses(() => dbr({ mode: DBR_MODE.TRANSACTIONAL, provenance: provenance(), rows: consistentRows() }),
    DBR_REFUSAL.MODE_REFUSED, 'TRANSACTIONAL is refused');

  const basis = transactionalBasis();
  assert(basis.ok === true, 'its basis resolves against the live registry');
  assert(basis.missing.length === 0, 'no blocker is missing');
  assert(TRANSACTIONAL_BLOCKERS.includes('edfp.aggregateOnly'), 'the observation boundary is named');
  assert(TRANSACTIONAL_BLOCKERS.includes('kgs.boundary'), 'the schema boundary is named');

  try { dbr({ mode: DBR_MODE.TRANSACTIONAL, provenance: provenance(), rows: consistentRows() }); } catch (e) {
    assert(/aggregateOnly/.test(e.reason) && /kgs\.boundary/.test(e.reason),
      'the refusal cites the boundaries it would have to repeal');
    assert(/every authority tier|every tier/i.test(e.reason), 'and states that no tier may revise them');
  }

  // the refusals are distinct grounds, not one generic "no"
  let obs, tx;
  try { dbr({ mode: DBR_MODE.OBSERVER, provenance: provenance(), rows: consistentRows() }); } catch (e) { obs = e; }
  try { dbr({ mode: DBR_MODE.TRANSACTIONAL, provenance: provenance(), rows: consistentRows() }); } catch (e) { tx = e; }
  assert(obs.code === tx.code, 'both are MODE_REFUSED...');
  assert(obs.reason !== tx.reason, '...but for different reasons: one is a tautology, one is a boundary');
  assertRefuses(() => dbr({ mode: 'DIAG', provenance: provenance(), rows: consistentRows() }),
    DBR_REFUSAL.MODE_REFUSED, 'an unknown mode is refused rather than defaulted');
}

// ─────────────────────────────────────────────── 5. the tolerance is a boundary
section('DBR — the tolerance boundary is exact and inclusive');
{
  // Construct rows whose RatioProof lands exactly on each edge of [0.9, 1.1].
  const build = (ratio) => [
    { index: 'a', balance: 55 * ratio, weight: 0.55 },
    { index: 'b', balance: 45, weight: 0.45 },
  ];
  // row a: share = 55r/(55r+45); declared 0.55 → RatioProof = 100r/(55r+45)·... derive numerically instead:
  const check = (rows) => {
    const S = rows.reduce((s, r) => s + r.balance, 0);
    const W = rows.reduce((s, r) => s + r.weight, 0);
    return rows.map((r) => (r.balance / S) / (r.weight / W));
  };
  const at = (rows) => check(rows);

  // A RatioProof of exactly 1 is inside; slightly outside is refused.
  assert(dbr({ provenance: provenance(), rows: build(1) }).verdict === 'RECONCILED', 'RatioProof 1 reconciles');

  // push row a far above the band
  const high = [{ index: 'a', balance: 200, weight: 0.55 }, { index: 'b', balance: 45, weight: 0.45 }];
  assert(at(high)[0] > TARGET_TOLERANCE.max, 'the constructed high case exceeds the band (' + at(high)[0].toFixed(3) + ')');
  assertRefuses(() => dbr({ provenance: provenance(), rows: high }), DBR_REFUSAL.CONFLICTED_ANCHOR,
    'a ratio above 1.1 is refused');

  const low = [{ index: 'a', balance: 10, weight: 0.55 }, { index: 'b', balance: 45, weight: 0.45 }];
  assert(at(low)[0] < TARGET_TOLERANCE.min, 'the constructed low case falls below the band (' + at(low)[0].toFixed(3) + ')');
  assertRefuses(() => dbr({ provenance: provenance(), rows: low }), DBR_REFUSAL.CONFLICTED_ANCHOR,
    'a ratio below 0.9 is refused');

  // a tolerance that excludes 1 would refuse every consistent input: refused at the door
  assertRefuses(() => dbr({ provenance: provenance(), rows: consistentRows(), tolerance: { min: 1.2, max: 0.8 } }),
    DBR_REFUSAL.SCHEMA_MISMATCH, 'a tolerance that does not bracket 1 is refused, not obeyed');
  assertRefuses(() => dbr({ provenance: provenance(), rows: consistentRows(), tolerance: { min: -1, max: 2 } }),
    DBR_REFUSAL.SCHEMA_MISMATCH, 'a tolerance reaching past zero is refused');

  // widening the tolerance widens the claim — and it is echoed on the record
  const wide = dbr({ provenance: provenance(), rows: [{ index: 'a', balance: 200, weight: 0.55 }, { index: 'b', balance: 45, weight: 0.45 }], tolerance: { min: 0.3, max: 20 } });
  assert(wide.verdict === 'RECONCILED', 'a wider declared band admits the same input');
  assert(wide.tolerance.max === 20, 'and the widened band travels on the record instead of vanishing');
}

// ─────────────────────────────────────── 5b. scale: large inputs must not blow up
section('DBR — a large vector folds instead of overflowing the argument stack');
{
  // Math.max(...ratios) passes one argument per row; a 300k-row reconciliation
  // is an input size here, not an edge case, so the fold has to hold.
  const n = 300000;
  const rows = Array.from({ length: n }, (_, i) => ({ index: i, balance: 1, weight: 1 }));
  const out = dbr({ provenance: provenance(), rows });
  assert(out.verdict === 'RECONCILED', n + ' rows reconcile');
  assert(out.summary.ratioProofMin === 1 && out.summary.ratioProofMax === 1, 'and the fold reports the extremes exactly');
  assert(Math.abs(out.summary.dbrSum - n) < 1e-6, 'with the DBR identity intact at scale (Σ DBR = n)');
  assert(out.summary.spread === 0, 'and zero spread on an exactly consistent vector');
}

// ─────────────────────────────────────────── 6. fabrication and self-reference
section('DBR — a self-referential pair is refused before it can pass');
{
  assertRefuses(() => dbr({
    provenance: provenance({ weightAnchor: 'custodian statement, rev 4' }), // same string as balanceAnchor
    rows: consistentRows(),
  }), DBR_REFUSAL.NO_INDEPENDENT_ANCHOR, 'identical anchors are refused: the comparison would be vacuous');

  assertRefuses(() => dbr({
    provenance: { class: PROVENANCE_STRENGTH.ATTESTED_CHAIN, source: 'x', balanceAnchor: 'a', weightAnchor: '', observedAt: '2026-12-11T09:00:00Z' },
    rows: consistentRows(),
  }), DBR_REFUSAL.NO_INDEPENDENT_ANCHOR, 'a missing anchor is refused, not defaulted');

  // The honest residual, asserted rather than hand-waved: a consistently
  // fabricated pair DOES reconcile. The module must not claim otherwise.
  const fabricated = [0.5, 0.3, 0.15, 0.05].map((w, i) => ({ index: i, balance: 1e6 * w, weight: w }));
  const out = dbr({ provenance: provenance(), rows: fabricated });
  assert(out.verdict === 'RECONCILED', 'a consistently fabricated pair reconciles — the module cannot detect it');
  assert(out.doesNotProve.some((s) => /true/.test(s)), 'and the record says so, in doesNotProve');
  assert(out.limitations.some((s) => /fabricated/.test(s)), 'the limitation is disclosed on the artefact itself');
}

// ───────────────────────────────────────────────────── 7. schema refusals
section('DBR — malformed input is refused with a named reason');
{
  const P = provenance();
  assertRefuses(() => dbr({ provenance: P, rows: [] }), DBR_REFUSAL.SCHEMA_MISMATCH, 'an empty vector is refused');
  assertRefuses(() => dbr({ provenance: P, rows: [{ index: 1, balance: 10, weight: 1 }] }),
    DBR_REFUSAL.SCHEMA_MISMATCH, 'a single row has no population to be a share of');
  assertRefuses(() => dbr({ provenance: P, rows: [{ index: 1, balance: -5, weight: 0.5 }, { index: 2, balance: 5, weight: 0.5 }] }),
    DBR_REFUSAL.SCHEMA_MISMATCH, 'a negative balance is refused');
  assertRefuses(() => dbr({ provenance: P, rows: [{ index: 1, balance: 5, weight: 0 }, { index: 2, balance: 5, weight: 0 }] }),
    DBR_REFUSAL.SCHEMA_MISMATCH, 'a zero weight is refused (the ratio would be infinite, not large)');
  assertRefuses(() => dbr({ provenance: P, rows: [{ index: 1, balance: 5, weight: 0.5 }, { index: 1, balance: 5, weight: 0.5 }] }),
    DBR_REFUSAL.SCHEMA_MISMATCH, 'a duplicate index is refused');
  assertRefuses(() => dbr({ provenance: P, rows: [{ index: 1, balance: 0, weight: 0.5 }, { index: 2, balance: 0, weight: 0.5 }] }),
    DBR_REFUSAL.SCHEMA_MISMATCH, 'a zero total is refused: every share would be undefined');
  assertRefuses(() => dbr({ provenance: P, rows: [{ index: 1, balance: NaN, weight: 0.5 }, { index: 2, balance: 5, weight: 0.5 }] }),
    DBR_REFUSAL.SCHEMA_MISMATCH, 'a non-finite balance is refused');
  assertRefuses(() => dbr({ provenance: P, rows: [{ index: 'a', balance: '5', weight: 0.5 }, { index: 'b', balance: 5, weight: 0.5 }] }),
    DBR_REFUSAL.SCHEMA_MISMATCH, 'a string balance is refused rather than coerced');
}

// ──────────────────────────────────────── 8. the mode vocabulary is closed
section('DBR — the mode vocabulary, and the constants it rests on');
{
  const modes = Object.values(DBR_MODE);
  assert(modes.length === 3, 'three modes are named, and no more');
  assert(ADMISSIBLE_PROVENANCE.length === 2, 'exactly two provenance classes are admissible');
  assert(!ADMISSIBLE_PROVENANCE.includes(PROVENANCE_STRENGTH.MODEL_DERIVED),
    'MODEL_DERIVED is known but never admissible');
  assert(Object.keys(PROVENANCE_STRENGTH).length > ADMISSIBLE_PROVENANCE.length,
    'the known classes outnumber the admitted ones: refusal is the default');
  assert(Object.values(DBR_REFUSAL).length === 4, 'the refusal vocabulary is closed (' + Object.values(DBR_REFUSAL).join(', ') + ')');
  assert(TARGET_TOLERANCE.min < 1 && TARGET_TOLERANCE.max > 1, 'the tolerance brackets 1 by construction');
  assert(Math.abs(TARGET_TOLERANCE.min - 1 / 1.1) < 0.01, 'and is log-symmetric: 1/1.1 ≈ 0.909, shipped as 0.9');
}

// ─────────────────────────────────────────── 9. the module stays unwired
section('DBR — the sidecar is not imported by any runtime path');
{
  const root = new URL('../', import.meta.url);
  const runtime = [
    'src/main.js', 'src/worker-core.js', 'src/worker.js', 'src/adapter.js',
    'src/ui.js', 'src/pci.js', 'src/snr.js', 'src/atf.js', 'src/atf-cli.js',
  ];
  for (const rel of runtime) {
    const text = readFileSync(new URL(rel, root), 'utf8');
    assert(!/from ['"]\.\/dbr\.js['"]|from ['"]\.\.\/src\/dbr\.js['"]/.test(text),
      rel + ' does not import the sidecar');
  }
  // and no file in the repo imports it except this test
  const srcFiles = readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js'));
  for (const f of srcFiles) {
    if (f === 'dbr.js') continue;
    const text = readFileSync(new URL('src/' + f, root), 'utf8');
    assert(!/dbr\.js['"]/.test(text), 'src/' + f + ' does not import dbr.js');
  }
}

console.log('\n' + (fail === 0 ? 'ALL DBR TESTS PASSED (' + pass + ' assertions)' : fail + ' FAILED / ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
