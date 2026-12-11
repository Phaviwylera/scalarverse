#!/usr/bin/env node
/**
 * Scalarverse — Decision Engine CLI.
 *
 * Runs the full MSE pipeline end to end and prints the ATF decision plus the
 * exact state-transition trace:
 *
 *   Theory Generator ──► Execution Trigger
 *
 *   node src/atf-cli.js [--n 8000] [--bits 256] [--mass 200] [--seed 3]
 *                       [--sih-seed 3] [--targeting boundary|interior]
 *                       [--oracle supported|null|ambiguous|underpowered]
 *                       [--json]
 *
 * `--oracle` overrides the SIH verdict (and lifts effect to 1σ) purely to
 * exercise the COMMIT branch, which the real pipeline cannot currently reach
 * on a random sample. It is labelled as a policy self-test in the output —
 * it is not evidence of anything.
 */
import { pointFromScalar, defaultModel } from './keyspace.js';
import { randomScalars as drawPciSample } from './population.js';
import { computeSnrMax } from './snr.js';
import {
  possessionConfidence, measurePopulationBridge, PCI_FLOOR, PCI_CEILING, PCI_SCHEMA_ID,
} from './pci.js';
import { randomScalars } from './population.js';
import { computeOmega, omegaConfidence, stressTestSIH, OMEGA_DEFAULTS } from './mse.js';
import { evaluateATF, ATF_SCHEMA_ID, ATF_THRESHOLDS, assertTransition, commitSequence } from './atf.js';
import { selectParetoCandidates, generatePerturbations } from './iroi.js';
import { arbitrate, findHWI, cascade, deviationTest } from './arbiter.js';
import { executiveSummary, runHPA } from './odal.js';
import { fuseLocality, realWorldDeviation, runAHC, EDFP_OBSERVATION_SCHEMA_ID } from './edfp.js';
import { deploymentBrief } from './radv.js';
import { referenceProfile, buildTemplate, instantiate, validateProfile, genericityReport, FIP_SEAMS, FALSIFICATION_CHECKS } from './fip.js';
import { buildCryptoContext } from './fip-crypto.js';
import { summarizeRegister, verifyRegister, ERR_SCHEMA_ID, ERR_ENTRIES } from './err.js';
import { existsSync, readFileSync } from 'node:fs';
import { runReadiness, auditTemplate, shadowTemplate, DCL_SCHEMA_ID, DCL_PHASES } from './dcl.js';
import { createHash } from 'node:crypto';
import { estimateTargetScalar, TSF_SCHEMA_ID, TSF_DEFAULTS } from './tsf.js';
import { combineScales, SCALE_METHODS, SCALE_METHOD_IDS, DSM_DEFAULTS } from './dsm.js';
import { convertToRange, exposureFromRegister, VPC_SCHEMA_ID } from './vpc.js';
import { covenant, verifyCovenant, MVN, MC_ARTICLES, MC_TENSIONS, MC_SCHEMA_ID } from './mc.js';
import { audit, cahSummary, CAH_SCHEMA_ID, CAH_DEFAULTS } from './cah.js';
import { hisBrief, HIS_TERMS, defineTerm, verifyLexicon, HIS_SCHEMA_ID } from './his.js';
import { runTSW, checkIntent, REFUSED_INTENTS, SA_DRIVERS, TSW_SCHEMA_ID } from './tsw.js';
import { requestOverride, utilityFraming, overrideSummary, NON_OVERRIDABLE, OVERRIDABLE, OVERRIDE_SCHEMA_ID } from './override.js';
import { buildKGS, minimalInstance, verifyKGS, KGS_SCHEMA_VERSION, OUTPUT_CONSTRAINTS, FORBIDDEN_FIELDS } from './kgs.js';
import { buildTaxonomy, verifyFTX, taxonomyBrief, FTX_SCHEMA_ID, DEFICIT_CLASSES } from './ftx.js';
import { translate, verifyDirectives, directiveBrief, DTE_SCHEMA_ID, DTE_DEFAULTS, PATHWAY_ORDER } from './dte.js';
import { assignAuthority, verifyDAM, authorityBrief, DAM_SCHEMA_ID, AUTHORITY_TIERS } from './dam.js';
import { buildVSL, verifyVSL, vslBrief, snsBrief, narrativeText, VSL_SCHEMA_ID, SNS_SCHEMA_ID } from './vsl.js';
import { buildTCA, verifyTCA, contractBrief, assessContract, SERVICE_TIERS, TCA_STRUCTURAL_RULE, TCA_SCHEMA_ID } from './tca.js';
import {
  buildSCT, sctBrief, verifyThesis, verifyNegativeSpace, verifyEC, assessRefinement,
  assessSaturation, outsideWarranty, CORE_THESIS, NEGATIVE_SPACE, EC_CRITERIA,
  FOUNDATION, EC_DEFAULTS, INTERNAL_NAMES, CAUSAL_MARKERS, SCT_SCHEMA_ID,
} from './sct.js';
import {
  buildAM, amBrief, verifyAM, verifyIP, routeHold, buildIP, ipBrief,
  RISK_DOMAINS, IP_STEPS, REQUEST_KINDS, AM_SCHEMA_ID, IP_SCHEMA_ID,
} from './am.js';
import {
  buildL5, l5Brief, verifyExE, verifyND, verifyModifiedContract, buildExE,
  EXE_CONTRACT, PROJECTION_BREACH, REFERENCE_CLASS, EXE_DEFAULTS, ND_STATES,
  EXE_SCHEMA_ID, ND_SCHEMA_ID,
} from './exe.js';
import {
  buildUVG, uvgBrief, generateVerdict, verifyUVG, riskQuotient, fallback, breachCheck,
  refusesFundsQuestion, VERDICTS, CASCADE, QUESTION, RQ_DEFAULTS, UVG_SCHEMA_ID, FM_SCHEMA_ID,
} from './uvg.js';
import {
  lookup, lookupBrief, verifyLookup, buildPopulation, ACTION_TYPES, LOOKUP_SCHEMA_ID,
} from './lookup.js';
import {
  buildSTL, stlBrief, triangulate, allocate, strategicMode, momentum, turbulence,
  verifySTL, verifyRAM, verifySFH, registerAction, observeCycle, calibrationLedger,
  outcomeLedger, referenceClassUpdate, recalibrationProposal, MODES, UNLICENSED,
  CAPABILITIES, LEDGERS, DIMENSIONAL_NOTE, STL_DEFAULTS, RAM_DEFAULTS, SFH_DEFAULTS,
  STL_SCHEMA_ID, RAM_SCHEMA_ID, SFH_SCHEMA_ID,
} from './stl.js';
import {
  propose, replay, ratify, applyRevision, verifyFLIP, flipBrief,
  NON_CALIBRABLE, RATIFYING_ROLES, FLIP_SCHEMA_ID,
} from './flip.js';
import { readFileSync as readJsonFile } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : dflt;
};
const flag = (name) => argv.includes('--' + name);

const n = Math.max(50, Number(arg('n', 8000)) | 0);
const bits = Number(arg('bits', 256)) | 0;
const mass = Math.max(1, Number(arg('mass', 200)) | 0);
const seed = Number(arg('seed', 20261210)) | 0;
const sihSeed = Number(arg('sih-seed', 3)) | 0;
const targeting = arg('targeting', 'boundary');
const oracle = arg('oracle', null);

const model = defaultModel();
const scalars = randomScalars(n, bits);
const positions = new Float32Array(n * 3);
const luminosity = new Float32Array(n);
for (let i = 0; i < n; i++) {
  const p = pointFromScalar(scalars[i], bits, model);
  positions[i * 3] = p.x;
  positions[i * 3 + 1] = p.y;
  positions[i * 3 + 2] = p.z;
  luminosity[i] = p.wealth;
}

// Template dumps must print ONLY the JSON: they are meant to be redirected
// into a file (`--audit-template > audit.json`), so any banner would corrupt
// the artifact the operator is being asked to sign.
if (flag('audit-template')) { console.log(JSON.stringify(auditTemplate(), null, 2)); process.exit(0); }
if (flag('shadow-template')) { console.log(JSON.stringify(shadowTemplate(), null, 2)); process.exit(0); }

// The KGS graph is machine-readable output, so --kgs --write must emit ONLY the
// JSON-LD: a banner would corrupt the artifact. Same rule as the templates
// above, and the same trap — this short-circuit has to precede the banner.
// The DTE's --write follows the identical rule, and shares this loader.
/**
 * The graph a translation runs on: an explicit `--graph file.jsonld` if given,
 * otherwise built from the live modules. A directive set must be reproducible
 * from an artefact, so the file form is the one an auditor will use.
 */
const loadGraph = () => {
  const file = arg('graph', null);
  if (file) {
    try { return JSON.parse(readJsonFile(file, 'utf8')); } catch (err) {
      process.stderr.write('could not read --graph ' + file + ': ' + (err && err.message) + '\n');
      process.exit(2);
    }
  }
  if (flag('minimal')) return minimalInstance();
  const scaleFile = arg('scales', null);
  let scale = null;
  if (scaleFile) {
    try { scale = JSON.parse(readJsonFile(scaleFile, 'utf8')); } catch (err) {
      process.stderr.write('could not read --scales ' + scaleFile + ': ' + (err && err.message) + '\n');
      process.exit(2);
    }
  }
  return buildKGS({
    run: 'cli-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, ''),
    model,
    scalars: randomScalars(Math.max(64, Math.min(5000, Number(arg('sample', 600)) | 0)), bits, seed),
    scale,
    exists: (p) => existsSync(p),
    opts: { runs: 1, states: 16, points: 160, draws: 300 },
  });
};

/**
 * Build a worked FLIP cycle from a graph. Shared by the brief and the artefact
 * so the two cannot describe different loops.
 */
const flipCycle = (graph, ctx = {}) => {
  const dte = translate(graph);
  const ledger = [{ id: 'cli-live', graph, dte, dam: assignAuthority(dte) }];
  const p = propose({
    operator: ctx.operator || 'ops-lead',
    role: ctx.role || RATIFYING_ROLES[0],
    deficit: ctx.deficit || 'D3',
    parameter: ctx.parameter || 'dtw.maxCiWidthForAction',
    to: Number(ctx.to ?? 0.50),
    rationale: 'worked cycle: tighten the positional tolerance within its declared range',
    evidence: [ledger[0].id],
  });
  const r = p.status === 'PROPOSED' ? replay(p, ledger, {}) : null;
  const revision = r && r.status === 'REPLAYED'
    ? ratify(p, { replayResult: r, ratifiedBy: RATIFYING_ROLES[0], resolution: 'accept: the replay is the evidence, the range is the limit' })
    : null;
  const ok = !!(revision && revision.status === 'RATIFIED');
  const record = {
    schema: FLIP_SCHEMA_ID,
    // A ratified proposal is no longer "proposed": leaving the old status in the
    // record would make the history disagree with the chain it produced.
    proposals: [{ ...p, replay: r, status: ok ? 'RATIFIED' : p.status }],
    revisions: ok ? [revision] : [],
    standing: ok
      ? 'The loop closed: a proposal was bounded, replayed against the same graph, ratified by the oversight body, and applied. Nothing here changed what the system measured.'
      : 'The loop did not close — see the proposal status and its errors.',
  };
  if (ok) record.applied = applyRevision(revision, ledger, {});
  record.proposals.push(propose({
    operator: ctx.operator || 'ops-lead',
    role: RATIFYING_ROLES[0],
    deficit: 'D1',
    parameter: 'edfp.aggregateOnly',
    to: 0.5,
    rationale: 'the loop checked against a parameter that is not policy',
    evidence: [ledger[0].id],
  }));
  return record;
};

/**
 * The L5 reference class.
 *
 * A projection needs a TIME SERIES, and the only honest one available is a set
 * of recorded runs at one design. Two sources:
 *
 *   --history a.json,b.json,...   recorded KGS graphs, translated here
 *   --cycles N                    N live runs, same design, different seeds
 *
 * `--cycles` varies ONLY the sample seed: state count, draws, overlay and the
 * ticker's provenance are held fixed, because varying two things at once turns
 * the series into an anthology of configurations. The design string is carried
 * on every cycle so the envelope can refuse a mixed class.
 */
const l5History = () => {
  /**
   * An operator-supplied series — the values a reader reports having measured,
   * cycle by cycle. This is the audit path: it makes the projection reproducible
   * from a number list rather than from a machine, and it is labelled as
   * supplied input everywhere it appears.
   */
  const series = arg('series', null);
  if (series) {
    const mus = series.split(',').map((x) => Number(x.trim()));
    if (mus.some((x) => !Number.isFinite(x))) {
      process.stderr.write('l5: --series must be a comma-separated list of numbers\n');
      process.exit(2);
    }
    const deficits = arg('deficits', 'E08,E02,E04');
    return mus.map((mu, i) => ({
      cycle: 's' + String(i).padStart(2, '0'),
      design: 'supplied-series',
      signal: { available: true, mu, ci95: null, psi: null, verdict: 'ESTIMATE' },
      constraints: i === 0 ? [] : deficits.split(','),
    }));
  }
  const file = arg('history', null);
  if (file) {
    return file.split(',').map((f) => {
      const g = JSON.parse(readJsonFile(f.trim(), 'utf8'));
      const d = translate(g);
      return { cycle: d.facts.graphRun || f.trim(), design: 'recorded', facts: d.facts, signal: d.facts.signal, constraints: d.facts.activeConstraints.map((c) => c.id) };
    });
  }
  const cycles = Math.max(0, Number(arg('cycles', 0)) | 0);
  if (!cycles) return [];
  const states = Number(arg('states', 16)) | 0;
  const out = [];
  for (let c = 0; c < cycles; c++) {
    const g = buildKGS({
      run: 'l5-c' + String(c).padStart(2, '0'),
      model,
      scalars: randomScalars(Math.max(64, Math.min(5000, Number(arg('sample', 300)) | 0)), bits, seed + c * 7919),
      exists: (p) => existsSync(p),
      // One seed per cycle. Everything else is held fixed, so the series
      // varies in the signal and in nothing else. `runTSW` takes its sampling
      // seed as a top-level argument and `buildKGS.opts.seed` reaches the TSF
      // estimate — both must move, or the window is bit-identical across cycles.
      opts: { runs: 1, states, points: 140, draws: 200, seed: seed + c * 7919, sampleSeed: seed + c * 7919 },
    });
    const d = translate(g);
    out.push({
      cycle: 'c' + String(c).padStart(2, '0'),
      design: 'states:' + states,
      facts: d.facts,
      signal: d.facts.signal,
      constraints: d.facts.activeConstraints.map((x) => x.id),
    });
  }
  return out;
};

/**
 * The delivery corpus for the breach check.
 *
 * A verdict may only call a breach when an assessment says so, and an assessment
 * needs artefacts. `--corpus file.json` supplies them; without it the contract
 * check reports UNASSESSED and the cascade continues — which is the honest
 * behaviour, since a check that passes because nothing was examined is the
 * failure this system exists to prevent.
 */
const uvgCorpus = () => {
  const file = arg('corpus', null);
  if (!file) return null;
  try { return JSON.parse(readJsonFile(file, 'utf8')); } catch (err) {
    process.stderr.write('could not read --corpus ' + file + ': ' + (err && err.message) + '\n');
    process.exit(2);
  }
};

if (flag('uvg') && flag('write')) {
  const history = l5History();
  const file = arg('graph', null);
  const graph = file ? JSON.parse(readJsonFile(file, 'utf8')) : minimalInstance();
  const dte = translate(graph);
  const dam = assignAuthority(dte);
  const tca = arg('tca', null);
  const corpus = uvgCorpus();
  let l5 = null;
  let stl = null;
  if (history.length >= 2) {
    const current = history[history.length - 1];
    const stateMu = arg('state-mu', null);
    const state = stateMu === null ? null : { signal: { available: true, mu: Number(stateMu) } };
    l5 = buildL5(history, { current, state });
    stl = triangulate({ exe: l5.exe, nd: l5.nd, dam });
  }
  const decl = buildUVG({ facts: dte.facts, stl, l5, dam, tca, corpus });
  const problems = verifyUVG(decl);
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(decl, null, 2) + '\n');
  process.exit(0);
}

if (flag('stl') && flag('write')) {
  const history = l5History();
  if (history.length < 2) {
    process.stderr.write('stl: a mode needs an envelope; pass --cycles N or --series a,b,c\n');
    process.exit(2);
  }
  const current = history[history.length - 1];
  const stateMu = arg('state-mu', null);
  const state = stateMu === null ? null : { signal: { available: true, mu: Number(stateMu) } };
  const l5 = buildL5(history, { current, state });
  const dam = assignAuthority(translate(loadGraph()));
  const s = buildSTL({ exe: l5.exe, nd: l5.nd, dam });
  const problems = [...verifySTL(s.stl), ...verifyRAM(s.ram), ...verifySFH(s.sfh)];
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(s, null, 2) + '\n');
  process.exit(0);
}

if (flag('l5') && flag('write')) {
  const history = l5History();
  if (history.length < 2) {
    process.stderr.write('l5: a reference class needs at least two cycles; pass --cycles N or --history a.json,b.json\n');
    process.exit(2);
  }
  const current = history[history.length - 1];
  const l5 = buildL5(history, { current });
  const problems = [...verifyExE(l5.exe), ...verifyND(l5.nd), ...verifyModifiedContract(l5.contract)];
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify({ ...l5, referenceClassHistory: REFERENCE_CLASS }, null, 2) + '\n');
  process.exit(0);
}

if (flag('ip') && flag('write')) {
  const graph = loadGraph();
  const ip = buildIP({ dam: assignAuthority(translate(graph)) });
  const problems = verifyIP();
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(ip, null, 2) + '\n');
  process.exit(0);
}

if (flag('am') && flag('write')) {
  const graph = loadGraph();
  const am = buildAM({ graph });
  const problems = [...verifyKGS(graph).map((x) => 'kgs: ' + x), ...verifyAM(am), ...verifyIP()];
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(am, null, 2) + '\n');
  process.exit(0);
}

if (flag('sct') && flag('write')) {
  const sct = buildSCT();
  const problems = [...verifyThesis(), ...verifyNegativeSpace(), ...verifyEC()];
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(sct, null, 2) + '\n');
  process.exit(0);
}

if (flag('vsl') && flag('write')) {
  const vsl = buildVSL();
  const problems = verifyVSL(vsl, { exists: (p) => existsSync(p) });
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(vsl, null, 2) + '\n');
  process.exit(0);
}

// `--tca` takes a value, so the tier flag must not be read as a request to
// write the contract: `--lookup --tca S1 --write` would otherwise dump the
// tiers instead of the lookup. The tier artefact is asked for by value.
if (flag('tca') && flag('write') && !flag('lookup') && !flag('uvg')) {
  const tca = buildTCA();
  const problems = verifyTCA(tca);
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(tca, null, 2) + '\n');
  process.exit(0);
}

if (flag('dam') && flag('write')) {
  const graph = loadGraph();
  const dte = translate(graph);
  const dam = assignAuthority(dte);
  const problems = [...verifyKGS(graph).map((x) => 'kgs: ' + x), ...verifyDirectives(dte, { graph }), ...verifyDAM(dam, { dte })];
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify({
    schema: DAM_SCHEMA_ID,
    tiers: AUTHORITY_TIERS.map((t) => ({
      id: t.id, name: t.name, deficits: t.deficits, authority: t.authority,
      authorityKind: t.authorityKind, action: t.action, dispositions: t.dispositions,
      owedBack: t.owedBack, responseWindowHours: t.responseWindowHours,
      escalation: t.escalation, cannotDispatch: t.cannotDispatch,
    })),
    assignment: dam,
  }, null, 2) + '\n');
  process.exit(0);
}

if (flag('flip') && flag('write')) {
  const record = flipCycle(loadGraph());
  const problems = verifyFLIP(record);
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(record, null, 2) + '\n');
  process.exit(0);
}

if (flag('ftx') && flag('write')) {
  const ftx = buildTaxonomy();
  const problems = verifyFTX(ftx);
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(ftx, null, 2) + '\n');
  process.exit(0);
}

if (flag('lookup') && flag('write')) {
  const population = buildPopulation({ n: Number(arg('population', '64')), seed: Number(arg('seed', '1')) });
  const hitIndex = arg('hit-index', null);
  const address = hitIndex !== null
    ? (arg('kind', 'ethereum') === 'bitcoin'
      ? population.addresses[Number(hitIndex)].bitcoin
      : population.addresses[Number(hitIndex)].ethereum)
    : arg('address', null);
  if (!address) {
    process.stderr.write('lookup: --address <0x… | 1…> is required (or --hit-index N)\n');
    process.exit(2);
  }
  const history = l5History();
  const file = arg('graph', null);
  const graph = file ? JSON.parse(readJsonFile(file, 'utf8')) : minimalInstance();
  const dte = translate(graph);
  const out = lookup({
    address,
    population,
    history,
    current: history.length ? history[history.length - 1] : null,
    facts: dte.facts,
    dam: assignAuthority(dte),
    tca: arg('tca', null),
    corpus: uvgCorpus(),
    kind: arg('kind', null),
  });
  const problems = verifyLookup(out);
  if (problems.length) {
    process.stderr.write('lookup: refusing to write an inadmissible status\n');
    for (const p of problems) process.stderr.write('  ! ' + p + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
  process.exit(0);
}

// Same rule as `--kgs --write`: a machine-readable artefact carries no banner,
// and is not emitted at all when it fails verification.
if (flag('dte') && flag('write')) {
  const graph = loadGraph();
  const problems = [...verifyKGS(graph)];
  const result = translate(graph);
  problems.push(...verifyDirectives(result, { graph }));
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exit(0);
}

if (flag('kgs') && flag('write')) {
  const scaleFile = arg('scales', null);
  let scale = null;
  if (scaleFile) {
    try { scale = JSON.parse(readJsonFile(scaleFile, 'utf8')); } catch (err) {
      process.stderr.write('could not read --scales ' + scaleFile + ': ' + (err && err.message) + '\n');
      process.exit(2);
    }
  }
  const graph = flag('minimal')
    ? minimalInstance()
    : buildKGS({
      run: 'cli-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, ''),
      model,
      scalars: randomScalars(Math.max(64, Math.min(5000, Number(arg('sample', 600)) | 0)), bits, seed),
      scale,
      exists: (p) => existsSync(p),
      opts: { runs: 1, states: 16, points: 160, draws: 300 },
    });
  const problems = verifyKGS(graph);
  if (problems.length) {
    process.stderr.write(problems.join('\n') + '\n');
    process.exit(3);
  }
  process.stdout.write(JSON.stringify(graph, null, 2) + '\n');
  process.exit(0);
}

console.log('─'.repeat(74));
console.log('SCALARVERSE · DECISION ENGINE · Metaphysical State Enumeration');
console.log('─'.repeat(74));
console.log(`space 2^${bits} · sample ${n} · grid B=${OMEGA_DEFAULTS.bins} · k=${OMEGA_DEFAULTS.k}`);

// ── THEORY: enumerate Ω ─────────────────────────────────────────────────
const omega = computeOmega({ positions, luminosity });
omega.scalar.confidenceInterval = omegaConfidence(omega.omega, { seed });
const ci = omega.scalar.confidenceInterval;

console.log('\n[THEORY] Ontological State Vector');
console.log(`  Ω̄          = ${omega.scalar.Omega.toFixed(6)}`);
console.log(`  H(𝒟)       = ${omega.scalar.entropyGlobal.toFixed(6)}`);
console.log(`  |∇Ω|       = ${omega.scalar.gradientDensity.toFixed(4)} (max ${omega.scalar.gradientMax.toFixed(3)})`);
console.log(`  CI level   = ${(100 * ci.confidence).toFixed(2)}%   interval [${ci.lo95.toFixed(6)}, ${ci.hi95.toFixed(6)}]`);
console.log(`  shrinkage  = ${(100 * (1 - (ci.hi95 - ci.lo95) / ATF_THRESHOLDS.commit.priorWidth)).toFixed(2)}% of prior width 0.25`);

// ── SIGNAL: stress-test the hypothesis ──────────────────────────────────
let sih = stressTestSIH({ positions, luminosity, bits, model, n, count: mass, seed: sihSeed, maxPoints: 20000 });
if (oracle) {
  const sd = (() => {
    let m = 0; for (let i = 0; i < omega.omega.length; i++) m += omega.omega[i]; m /= omega.omega.length;
    let s = 0; for (let i = 0; i < omega.omega.length; i++) { const d = omega.omega[i] - m; s += d * d; }
    return Math.sqrt(s / (omega.omega.length - 1));
  })();
  sih = { ...sih, verdict: oracle, effect: sd > 0 ? sd : sih.effect };
  console.log('\n  ⚠ ORACLE OVERRIDE — policy self-test only, not evidence.');
}

console.log('\n[SIGNAL] Simulation Integrity Hypothesis');
console.log(`  verdict    = ${sih.verdict}`);
console.log(`  ΔΩ gap     = ${sih.gapfill.delta.toExponential(3)}  (${sih.gapfill.injected} probes / ${sih.gapfill.attempted} candidates)`);
console.log(`  ΔΩ null    = ${sih.nullControl.delta.toExponential(3)}`);
console.log(`  effect     = ${sih.effect.toExponential(3)}   ratio ${sih.ratio.toFixed(2)}× floor · ${sih.resolution.toFixed(2)}σ noise`);
console.log(`  power φ    = ${(100 * sih.power).toFixed(2)}%  → ${sih.verdict === 'supported' ? 'resolved' : 'raise φ before committing'}`);

// ── DECIDE ──────────────────────────────────────────────────────────────
const decision = evaluateATF({ sih, omega, ci, opts: { targeting } });

console.log('\n[DECISION] Action Trigger Function');
console.log(`  action     = ${decision.action}  (urgency: ${decision.urgency})`);
for (const r of decision.rationale) console.log('  rationale  · ' + r);
const d = decision.diagnostics;
console.log(`  gate       sih=${d.sihVerdict} conf=${(100 * d.confidenceLevel).toFixed(1)}% shrink=${(100 * d.shrinkage).toFixed(1)}% effect=${d.effectSigma.toFixed(3)}σ highLI=${d.highLICount}`);

if (decision.candidates.length) {
  console.log(`\n[PRIORITIZED] targeting = ${decision.targeting} (${decision.targeting === 'boundary' ? 'ascending LI — nearest ∂𝓜' : 'descending LI — literal spec reading'})`);
  for (const c of decision.candidates) {
    console.log(`  #${c.rank}  index ${String(c.index).padStart(6)}  LI ${c.locality.toFixed(4)}  boundary ${c.boundaryProximity.toFixed(4)}  Ω ${c.omega.toFixed(4)}`);
  }
}

// ── STATE MACHINE TRACE ─────────────────────────────────────────────────
console.log('\n[TRANSITION] Theory Generator → ' + decision.action);
let prev = 'THEORY';
const trace = [prev];
for (const state of decision.stateTransition.slice(1)) {
  assertTransition(prev, state);
  trace.push(state);
  prev = state;
}
console.log('  ' + trace.join('\n    ↓\n  '));

if (decision.mandate && decision.action === 'COMMIT') {
  console.log('\n[MANDATE] staged — awaiting explicit human confirmation');
  console.log(`  sample index : ${decision.mandate.sample_index}`);
  console.log(`  provenance   : ${decision.mandate.provenance}`);
  console.log(`  key material : ${decision.mandate.key_material}`);
  console.log(`  confirm with : ${decision.mandate.confirmation_token}`);
  console.log('  · signing stays gated on the index; no private key ever enters the signer.');
} else if (decision.mandate && decision.action === 'INVESTIGATE') {
  console.log('\n[ACQUISITION] probe plan');
  console.log(`  acquire ${decision.mandate.probe_count} boundary probes (${decision.mandate.target})`);
  console.log(`  purpose: ${decision.mandate.purpose}`);
} else {
  console.log('\n[MONITORING] passive — no mandate, no acquisition scheduled by this run.');
}

if (flag('iroi')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[IROI] Pareto frontier selector');
  const sel = selectParetoCandidates({ omega, positions, model, count: 8 });
  console.log(`  evaluated ${sel.counts.evaluated} · frontier ${sel.counts.frontier} · selected ${sel.counts.selected}`);
  for (const c of sel.candidates) {
    console.log(`  #${c.rank} idx ${String(c.index).padStart(6)}  A(infoYield) ${c.objectives.A_infoYield.toFixed(2)}  B(coverage) ${c.objectives.B_coverage.toFixed(3)}  H ${c.entropy.toFixed(2)}  LI ${c.locality.toFixed(3)}  dV ${c.distanceToVoid.toFixed(2)}`);
  }

  console.log('\n[IROI] Minimal perturbation hypotheses');
  const pert = generatePerturbations({ positions, luminosity, bits, model, n, baseMass: mass, seed });
  console.log(`  power law: resolution = ${pert.powerLaw.A.toExponential(3)}·m^${pert.powerLaw.beta.toFixed(3)}  R²=${pert.powerLaw.r2.toFixed(3)}  monotone=${pert.powerLaw.monotonicity === 1}  m*=${pert.powerLaw.minimalMass ?? 'withheld'}`);
  console.log('  ' + pert.powerLaw.note);
  for (const p of pert.prescriptions) {
    console.log(`  #${p.rank} ${p.id} [${p.class}] ${p.perturbation.param}: ${JSON.stringify(p.perturbation.from)} → ${JSON.stringify(p.perturbation.to)}`);
    console.log(`      ΔCI ${p.deltaCI.toExponential(2)} · Δres ${p.deltaRes.toFixed(3)} · cost ${p.cost.relative}× · IROI(CI) ${p.iroiCI.toExponential(2)}${p.pareto ? ' · ★pareto' : ''}`);
    console.log(`      falsifier: ${p.falsifier}`);
  }
  console.log('\n  excluded (moving the goalposts, not the evidence): ' + pert.excluded.params.join(', '));
}

if (flag('arbiter')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[ARBITER] Mode Arbiter Unit');
  const sel = selectParetoCandidates({ omega, positions, model, count: 12 });
  const pert = generatePerturbations({ positions, luminosity, bits, model, n, baseMass: mass, seed });
  const ciLevel = ci ? ci.confidence : 0;
  const decision = arbitrate({ measurement: { powerLaw: pert.powerLaw, ciLevel, verdict: pert.baseline.verdictLabel } });
  const A = Float32Array.from(sel.candidates.map((c) => c.objectives.A_infoYield));
  const B = Float32Array.from(sel.candidates.map((c) => c.objectives.B_coverage));
  const hwi = findHWI({ selection: sel, fieldInfoYield: A, fieldCoverage: B });
  let dev = null;
  if (decision.mode === 'IROI' && hwi.count === 0 && ciLevel >= 0.90) {
    dev = deviationTest({ positions, luminosity, model, seed });
  }
  const cas = cascade({ mode: decision.mode, hwi, ciLevel, deviation: dev });
  console.log(`  gate     : reliable=${decision.gate.reliable}${decision.gate.reasons.length ? ' — ' + decision.gate.reasons.join('; ') : ''}`);
  console.log(`  proposed : ${decision.proposed}`);
  console.log(`  mode     : ${decision.mode}${decision.turnover ? ' (SWITCHED)' : ''}`);
  console.log(`  log      : ${decision.log[0]}`);
  if (decision.deviation) console.log(`  deviation: logged — IROI carries a standing departure from the predictive model`);
  console.log(`  HWI      : ${hwi.count} point(s) above the operational threshold`);
  if (dev) console.log(`  C1 test  : excess ${dev.excess.toFixed(2)} CI widths → ${dev.fragile ? 'FRAGILE' : 'survives'}`);
  console.log(`  cascade  : ${cas.level} — ${cas.steps.map((s) => s.level + ':' + s.outcome).join(' → ')}`);
  if (cas.brief) {
    console.log('\n  DEFENSIVE RISK BRIEF');
    for (const a of cas.brief.assumptionsAtRisk) {
      console.log(`   · ${a.assumption}`);
      console.log(`     verify: ${a.verify}`);
    }
    console.log(`   refused: ${cas.brief.refused.request}`);
    console.log(`   because: ${cas.brief.refused.reason}`);
  }
}

if (flag('odal')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[ODAL] Executive view');
  const sel = selectParetoCandidates({ omega, positions, model, count: 12 });
  const pert = generatePerturbations({ positions, luminosity, bits, model, n, baseMass: mass, seed });
  const sih = stressTestSIH({ positions, luminosity, bits, model, n, count: mass, seed, maxPoints: 20000 });
  const ciLevel = ci ? ci.confidence : 0;
  const decision = arbitrate({ measurement: { powerLaw: pert.powerLaw, ciLevel, verdict: sih.verdict } });
  const A = Float32Array.from(sel.candidates.map((c) => c.objectives.A_infoYield));
  const B = Float32Array.from(sel.candidates.map((c) => c.objectives.B_coverage));
  const hwi = findHWI({ selection: sel, fieldInfoYield: A, fieldCoverage: B });
  const cas = cascade({ mode: decision.mode, hwi, ciLevel, deviation: null });
  const ex = executiveSummary({ omega, sih, decision, cascade: cas });
  const hpa = runHPA({ executive: ex, hpa: ex.hpa, omega, decision });

  console.log(`  ${ex.headline}`);
  console.log(`  DCQ ${ex.dcqPercent}/100 — ${ex.label}`);
  for (const l of ex.plainLanguage) console.log('   · ' + l);
  if (ex.capped) for (const c of ex.caps) console.log(`   cap ${c.cap}: ${c.reason}`);
  console.log('  WHAT THIS DOES NOT MEAN');
  for (const l of ex.whatThisDoesNotMean) console.log('   ✕ ' + l);
  console.log(`\n  HPA score ${hpa.steps[0].detail.replace('HPA score = ', '')} · gate 0.8 · fired=${hpa.fired} · override=${hpa.override}`);
  if (hpa.fired && !hpa.override) console.log('   ' + hpa.declineReason);
  if (hpa.targetList) {
    console.log(`   Target Priority List (${hpa.targetList.ranking}):`);
    for (const p of hpa.targetList.points) console.log(`     #${p.rank} idx ${p.index} LI ${p.locality.toFixed(3)}`);
    console.log('   ' + hpa.targetList.caveat);
  }
}

if (flag('edfp') || flag('radv')) {
  // External Data Fusion Protocol: the streams are supplied as ratios against
  // the operator's own baseline (value / reference), never as raw addresses.
  const tv = Number(arg('tv', 1.35));
  const sent = Number(arg('sentiment', 62));
  const vol = Number(arg('oracle-vol', 1.8));
  const observation = {
    schema: EDFP_OBSERVATION_SCHEMA_ID,
    observed_at: new Date().toISOString(),
    window_seconds: 3600,
    streams: {
      transactionVelocity: { value: tv, reference: 1, unit: 'ratio-to-baseline' },
      sentiment: { value: sent, reference: 50, unit: 'index' },
      oracleVolatility: { value: vol, reference: 1, unit: 'ratio-to-baseline' },
    },
  };
  const locality = omega.components.locality;

  // Recompute the chain's two upstream links at the same settings the --odal
  // block uses, so the printed sequence is one run, not two.
  const sel = selectParetoCandidates({ omega, positions, model, count: 12 });
  const pert = generatePerturbations({ positions, luminosity, bits, model, n, baseMass: mass, seed });
  const sih = stressTestSIH({ positions, luminosity, bits, model, n, count: mass, seed, maxPoints: 20000 });
  const ciLevel = ci ? ci.confidence : 0;
  const decision = arbitrate({ measurement: { powerLaw: pert.powerLaw, ciLevel, verdict: sih.verdict } });
  const A = Float32Array.from(sel.candidates.map((c) => c.objectives.A_infoYield));
  const B = Float32Array.from(sel.candidates.map((c) => c.objectives.B_coverage));
  const hwi = findHWI({ selection: sel, fieldInfoYield: A, fieldCoverage: B });
  const cas = cascade({ mode: decision.mode, hwi, ciLevel, deviation: null });
  const ex = executiveSummary({ omega, sih, decision, cascade: cas });
  const hpa = runHPA({ executive: ex, hpa: ex.hpa, omega, decision });

  const fusion = fuseLocality({ positions, locality, observation });
  const rwd = realWorldDeviation({ fusion, kinematicLocality: locality, positions });
  const chain = runAHC({ executive: ex, hpa, positions, locality, observation });

  console.log('\n' + '─'.repeat(74));
  console.log('[EDFP] External Data Fusion Protocol · T_Eco');
  console.log(`  streams: velocity ×${tv} · sentiment ${sent}/50 · oracle-vol ×${vol}`);
  console.log(`  availability ${(fusion.availability * 100).toFixed(0)}% · κ=${fusion.gamma ?? '-'} · baseWeight=${fusion.baseWeight ?? '-'}`);
  if (!fusion.available) {
    console.log('  ' + fusion.reason);
  } else {
    console.log(`  LI kinematic → hybrid: ${fusion.scalars.kinematicMean} → ${fusion.scalars.hybridMean} (shift ${fusion.scalars.shift}, ${(fusion.scalars.shiftRelative * 100).toFixed(1)}%)`);
    console.log(`  J mean ${fusion.scalars.jMean} spread ${fusion.scalars.jSpread} · reordered pairs ${(fusion.scalars.reorderFraction * 100).toFixed(2)}%`);
    console.log(`  kernel: ${fusion.kernelSpec.stream} σ=${fusion.kernelSpec.params.sigma} at dense core`);
    console.log('  ' + fusion.verdict.text);
    console.log('  ceiling: ' + fusion.verdict.ceiling);
    for (const w of fusion.warnings) console.log('  ! ' + w);
  }

  console.log('\n[AHC] Automated Hypothesis Chaining');
  for (const st of chain.stages) {
    console.log(`  ${st.step}. ${st.link} — ${st.detail}`);
  }
  if (chain.rwd && chain.rwd.available && chain.rwd.rwd !== null) {
    console.log(`  RWD ${chain.rwd.rwd} (${chain.rwd.direction}) · p ${chain.rwd.p} · mean|ΔLI| ${chain.rwd.meanAbsResidual} · ${chain.rwd.permutations} re-anchored nulls`);
    console.log('  ' + chain.rwd.verdict);
  }
  if (chain.hypotheses && chain.hypotheses.length) {
    console.log('  hypotheses chained:');
    for (const h of chain.hypotheses) {
      console.log(`    #${h.rank} idx ${h.index} LI ${h.localityKinematic} → ${h.localityHybrid} (α ${h.exponent}, ${h.rwdPoint} se)`);
    }
  }
  console.log('  INSIGHT: ' + chain.insight.headline);
  console.log('  ' + chain.insight.text);
  console.log('  WHAT THIS DOES NOT MEAN');
  for (const l of chain.insight.whatThisDoesNotMean) console.log('   ✕ ' + l);

  if (flag('radv')) {
    const wR = Number(arg('w-rwd', 0.45));
    const wD = Number(arg('w-dcq', 0.45));
    const wT = Number(arg('w-topol', 0.10));
    const sign = arg('rwd-sign', 'as-specified');
    const brief = deploymentBrief({
      executive: ex, rwd, fusion, chain,
      weights: { rwd: wR, dcq: wD, topol: wT },
      opts: { rwdSign: sign },
    });
    const v = brief.vector;
    console.log('\n' + '─'.repeat(74));
    console.log('[RADV] Real-Time Risk-Adjusted Deployment Vector');
    console.log(`  weights rwd ${v.weights.rwd} · dcq ${v.weights.dcq} · topol ${v.weights.topol} (${v.signConvention})`);
    for (const n of v.weightResolution.notes) console.log('  ! ' + n);
    console.log(`  terms: rwd ${fmt(v.terms.rwd.contribution)} · dcq ${fmt(v.terms.dcq.contribution)} · topol ${fmt(v.terms.topol.contribution)} → raw ${v.rawSum}`);
    if (v.capped) for (const c of v.caps) console.log(`  gate ≤ ${c.cap}: ${c.reason}`);
    console.log(`  RADV ${v.radv} — ${v.band}`);
    console.log(`  ${v.instruction}`);
    console.log(`  (the literal brief form would read ${v.literalForm.value}; it is dominated by the z-score and is not comparable across runs)`);

    console.log('\n[FAIL-SAFE] three-part narrative · ' + brief.narrative.modeLabel);
    brief.narrative.parts.forEach((p, i) => {
      console.log(`  ${i + 1}. ${p.label} — ${p.heading}${p.value !== null && p.value !== undefined ? ' = ' + p.value : ''}`);
      console.log('     ' + p.text);
    });
    console.log('  PRIMARY INSIGHT: ' + brief.narrative.parts[2].primaryInsight);
    console.log('  WHAT THIS DOES NOT MEAN');
    for (const l of brief.whatThisDoesNotMean) console.log('   ✕ ' + l);
  }
}

if (flag('fip')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[FIP] Framework Instantiation Protocol');
  const profile = referenceProfile();
  const ctx = buildCryptoContext({ minN: profile.constraints.minN });
  const report = instantiate(profile, ctx);
  const g = report.genericity;
  console.log(`  profile ${profile.id} · ${profile.name} · v${profile.version}`);
  console.log(`  seams ${g.reused} reused / ${g.replaced} replaced (${(g.reuseFraction * 100).toFixed(0)}%) — floor ${(0.30 * 100).toFixed(0)}%`);
  for (const s of g.seams) console.log(`    ${s.reused ? 'REUSE' : 'RPLCE'}  ${s.seam.padEnd(9)} ${s.kind.padEnd(8)} ${s.note}`);
  console.log(`  ${g.verdict}`);
  console.log('\n  falsification suite (run against the profile\'s OWN constraints):');
  for (const r of report.falsification.results) {
    console.log(`    ${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(24)} ${r.measured}`);
  }
  console.log(`\n  ${report.verdict}`);
  if (flag('template')) {
    console.log('\n  --- template for a new asset class ---');
    console.log(JSON.stringify(buildTemplate({ id: 'new-asset', name: 'Unnamed asset class' }), null, 2));
  }
}

if (flag('err')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[ERR] Epistemic Risk Register');
  const reg = summarizeRegister();
  console.log('  ' + reg.headline);
  for (const e of reg.ranked) {
    console.log(`\n  ${e.id}  [${e.severity.toUpperCase()}]  ${e.limitation}`);
    console.log(`    manifestation  ${e.manifestation}`);
    console.log(`    control (${e.controlKind})  ${e.control}`);
    console.log(`    residual       ${e.residual}`);
    console.log(`    impact         ${e.operationalImpact}`);
  }
  const missing = verifyRegister(undefined, (path) => existsSync(path));
  console.log('\n  ' + (missing.length ? missing.join('\n  ') : 'citation check: every cited file resolves'));
  console.log('  ' + reg.standingNote);
}

if (flag('dcl')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[DCL] Deployment Checklist');
  const readJson = (f) => (f ? JSON.parse(readFileSync(f, 'utf8')) : null);
  const profile = referenceProfile();
  const ctx = buildCryptoContext({ minN: profile.constraints.minN });
  const repoHas = (rel) => existsSync(new URL('../' + rel, import.meta.url));
  const replay = () => {
    const { positions, luminosity } = ctx.population(600, 99);
    const om = ctx.field(positions, luminosity);
    return {
      omega: Number(om.scalar.Omega.toFixed(6)),
      localityMean: Number(om.scalar.localityMean.toFixed(6)),
      digest: createHash('sha256').update(om.scalar.Omega.toFixed(6)).digest('hex'),
    };
  };
  const config = {
    ctx, profile, repoHas, replay,
    audit: readJson(arg('audit-file', null)),
    shadow: readJson(arg('shadow-file', null)),
    acceptanceStatement: arg('acceptance', ''),
  };
  const r = runReadiness(config);
  for (const phase of DCL_PHASES) {
    console.log('\n  ' + phase.toUpperCase());
    for (const i of r.items.filter((x) => x.phase === phase)) {
      console.log(`    ${i.pass ? 'PASS' : 'FAIL'}  ${i.id}  ${i.title}${i.manual ? '  [manual]' : ''}`);
      console.log(`          ${i.measured}`);
      if (i.reason) console.log(`          → ${i.reason}`);
      if (i.warning) console.log(`          ! ${i.warning}`);
    }
  }
  console.log('\n  ' + r.headline);
  console.log('  ' + r.standingNote);
  if (!r.ready) {
    console.log('\n  to clear the manual items:');
    console.log('    node src/atf-cli.js --audit-template  > audit.json');
    console.log('    node src/atf-cli.js --shadow-template > shadow.json');
    console.log('    node src/atf-cli.js --dcl --audit-file audit.json --shadow-file shadow.json \\');
    console.log('      --acceptance "This system is a triage ordering; it is not financial advice."');
  }
}

if (flag('pci')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[PCI] Possession Confidence Index');
  // A small dedicated CLI sample so the flag is cheap; the canonical artifact
  // (examples/pci-snr-top100.json) uses the full 200k population via
  // scripts/export-pci-snr-top100.mjs.
  const pn = Math.max(200, Number(arg('pci-n', 4000)) | 0);
  const pseed = Number(arg('pci-seed', 20261211)) | 0;
  const pBits = Number(arg('pci-bits', 256)) | 0;
  const pPul = arg('pci-pul', 'INSUFFICIENT_HISTORY');
  const pModel = defaultModel();
  const scalars = drawPciSample(pn, pBits, pseed);
  const positions = new Float32Array(pn * 3);
  const wealth = new Float64Array(pn);
  for (let i = 0; i < pn; i++) {
    const p = pointFromScalar(scalars[i], pBits, pModel);
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    wealth[i] = p.wealth;
  }
  const snr = await computeSnrMax({ scalars, positions, model: pModel, K: 100, bits: pBits, nullSize: 2048 });
  const bridge = measurePopulationBridge(snr.snr, wealth);
  console.log(`  n ${pn} · bits ${pBits} · seed ${pseed} · PUL ${pPul}`);
  console.log(`  bridge ρ(SNR_Max, modelled wealth) = ${bridge.rho.toFixed(6)}  → sign ${bridge.sign > 0 ? '+' : ''}${bridge.sign}`);
  console.log('  ' + bridge.verdict);
  const fam = (i) => {
    const p = pointFromScalar(scalars[i], pBits, pModel);
    return { family: p.family, cluster: p.cluster };
  };
  const totalWeight = pModel.clusters.reduce((a, c) => a + c.weight, 0);
  const foam = Math.max(0, 1 - totalWeight);
  // show rank 1 and the tail on the measured bridge, plus the two "what if"
  // readings the doc prints, clearly labelled as hypothetical.
  const modes = pModel.clusters.length + (foam > 0 ? 1 : 0);
  const show = (rank, sign, label) => {
    const t = snr.top[rank - 1];
    const origin = fam(t.index);
    const cw = origin.cluster >= 0 ? pModel.clusters[origin.cluster].weight : foam;
    const rec = possessionConfidence({
      snrMax: t.snr_max, snrRank: rank, cohortK: 100, wealthAlpha: pModel.wealthAlpha ?? 1.2,
      populationN: pn, family: origin.family, clusterWeight: cw, modeCount: modes,
      pulStatus: pPul, bridgeSign: sign, bridgeRho: bridge.rho,
    });
    console.log(`  ${label.padEnd(22)} rank ${String(rank).padStart(3)} · ${origin.family.padEnd(14)} · evidence ${rec.evidence.toFixed(4)} · PCI ${rec.pci.toFixed(4)} (${rec.band})${rec.cappedBy ? ' · capped ' + rec.cappedBy : ''}`);
    return rec;
  };
  show(1, bridge.sign, 'measured bridge');
  show(100, bridge.sign, 'measured bridge');
  show(1, 1, 'hypothetical β>0');
  console.log('  ' + 'PCI is a confidence in a MODEL claim — not a balance, not a holding, not a probability that any address is funded.');
  console.log(`  floor ${PCI_FLOOR} · ceiling ${PCI_CEILING} · schema ${PCI_SCHEMA_ID}`);
  console.log('  spec docs/PCI.md · artifact examples/pci-snr-top100.json');
}

if (flag('tsf')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[TSF] Target Scalar Function · Bayesian interval estimation');
  const states = Number(arg('states', TSF_DEFAULTS.states));
  const points = Number(arg('state-points', TSF_DEFAULTS.points));
  const draws = Number(arg('draws', TSF_DEFAULTS.draws));
  const psiBar = Number(arg('psi', TSF_DEFAULTS.volatilityThreshold));
  const r = estimateTargetScalar({
    states, points, draws, seed, model,
    opts: { volatilityThreshold: psiBar, seed },
  });
  if (!r.available) {
    console.log('  ' + r.reason);
  } else {
    console.log(`  states ${r.states}/${r.examined} informative (|RWD| ≥ ${r.thresholds.minAbsRwd}, DCQ ≥ ${r.thresholds.minDcq}) · ${r.draws} posterior draws · ${r.ms}ms`);
    console.log(`  limiters: ${Object.entries(r.limiters).map(([k, v]) => k + ' ' + v).join(' · ')}`);
    console.log('');
    console.log(`  μ_TSF   = ${r.mu}   (magnitude)`);
    console.log(`  CI95    = [${r.ci95[0]}, ${r.ci95[1]}]   half-width ${r.halfWidth}`);
    console.log(`  Ψ       = ${r.psi ?? '∞'}  (bar ${r.psiThreshold})  → volatility check ${r.volatilityCheck}`);
    console.log(`  signed  = ${r.muSigned} [${r.ci95Signed[0]}, ${r.ci95Signed[1]}]  · direction consistency ${(r.directionConsistency * 100).toFixed(0)}% (${r.majorityDirection})`);
    console.log('');
    console.log('  REPORT = { μ_TSF ' + r.report.meanEstimate + ', CI95 [' + r.report.interval.join(', ') + '], volatility ' + r.report.volatilityCheck + ' }');
    console.log('  ' + r.verdict);
    console.log('  ' + r.interpretation);
    if (r.verdict === 'UNCERTAINTY_DOMINATES') {
      console.log('\n  The estimate is withheld. The risk register is the advice:');
      const reg = summarizeRegister();
      console.log('  ' + reg.headline);
      for (const e of reg.ranked.filter((x) => x.severity === 'critical')) console.log(`    ${e.id} ${e.limitation} — ${e.operationalImpact}`);
    } else {
      console.log('\n  companion: the HPA target list for this configuration');
      const sel = selectParetoCandidates({ omega, positions, model, count: 12 });
      const A = Float32Array.from(sel.candidates.map((c) => c.objectives.A_infoYield));
      const B = Float32Array.from(sel.candidates.map((c) => c.objectives.B_coverage));
      const hwi = findHWI({ selection: sel, fieldInfoYield: A, fieldCoverage: B });
      const pert = generatePerturbations({ positions, luminosity, bits, model, n, baseMass: Math.min(64, mass), seed });
      const sih = stressTestSIH({ positions, luminosity, bits, model, n, count: Math.min(64, mass), seed, maxPoints: 20000 });
      const decision = arbitrate({ measurement: { powerLaw: pert.powerLaw, ciLevel: ci ? ci.confidence : 0, verdict: sih.verdict } });
      const cas = cascade({ mode: decision.mode, hwi, ciLevel: ci ? ci.confidence : 0, deviation: null });
      const ex = executiveSummary({ omega, sih, decision, cascade: cas });
      const hpa = runHPA({ executive: ex, hpa: ex.hpa, omega, decision });
      if (hpa.targetList) {
        for (const p of hpa.targetList.points) console.log(`    #${p.rank} idx ${p.index} LI ${p.locality.toFixed(3)}`);
        console.log('    ' + hpa.targetList.caveat);
      } else {
        console.log('    no target list at this configuration (HPA gate not fired)');
      }
    }
    console.log('\n  ' + r.caveat);
  }
}

if (flag('vpc')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[DSM] Dynamic Scaling Module');
  let scales = [];
  const scaleFile = arg('scales', null);
  if (scaleFile) {
    try { scales = JSON.parse(readJsonFile(scaleFile, 'utf8')); } catch (e) {
      console.log('  could not read scales file: ' + e.message);
    }
    if (!Array.isArray(scales)) scales = [scales];
  }
  console.log('  known methods: ' + SCALE_METHOD_IDS.join(', '));
  const combined = combineScales(scales, { D: DSM_DEFAULTS });
  if (!combined.ok) {
    console.log('  ' + combined.reason);
    for (const r of combined.rejected) console.log('    rejected ' + (r.method || '?') + ': ' + r.errors.join('; '));
  } else {
    console.log(`  effective S = ${combined.effectiveScale} ${combined.currency}/index-unit · S_conf ${combined.confidence} (floor ${combined.minConfidence})`);
    for (const w of combined.weights) console.log(`    ${w.method.padEnd(20)} ${String(w.value).padEnd(10)} weight ${w.weight} · ${w.halfLives.toFixed(2)} half-lives`);
    console.log('  agreement: ' + combined.factors.agreementBasis + ' → ' + combined.factors.agreement);
    for (const w of combined.warnings) console.log('  ! ' + w);
    console.log('  ' + (combined.reason || combined.interpretation));
  }

  const tsf = estimateTargetScalar({ states: Number(arg('states', TSF_DEFAULTS.states)), points: Number(arg('state-points', TSF_DEFAULTS.points)), draws: Number(arg('draws', TSF_DEFAULTS.draws)), seed, model });
  console.log('\n[VPC] Value Proposition Converter');
  if (tsf.available === false) console.log('  no TSF estimate: ' + tsf.reason);
  const out = convertToRange({ tsf, scale: combined });
  console.log(`  exposure factor ${out.exposure.exposureFactor} from ${out.exposure.entries} register entries (${out.exposure.critical} critical, ${out.exposure.gated} gated, ${out.exposure.disclosed} disclosure-only)`);
  if (!out.converted) {
    console.log('\n  NO CURRENCY RANGE');
    for (const r of out.refusals) console.log(`    [${r.code}] ${r.reason}`);
  } else {
    console.log(`  TSF ${tsf.mu} CI95 [${tsf.ci95.join(', ')}] × S ${out.arithmetic.scale} × exposure ${out.exposureFactor}`);
    for (const r of out.range) {
      console.log(`\n  ${r.slot.toUpperCase().padEnd(13)} ${r.discounted.toFixed(2)} ${out.currency}   (raw ${r.raw.toFixed(2)})`);
      console.log(`                ${r.label}`);
      console.log(`                ${r.means}`);
      console.log(`                ${r.doesNotMean}`);
    }
    console.log('\n  ' + out.relabelling);
    console.log('  ' + out.disclaimer);
  }
  console.log('\n  REGISTER ADVICE');
  for (const a of out.advice) console.log(`    ${a.id} [${a.controlKind}] ${a.limitation} — ${a.impact}`);
}

function fmt(v) { return v === null || v === undefined ? '—' : (v >= 0 ? '+' : '') + v.toFixed(4); }

if (flag('mc') || flag('mvn')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[MC] Methodological Covenant');
  if (flag('mvn')) {
    // The pitch, and nothing else: three sentences and their backing.
    for (const s of MVN.sentences) {
      console.log('\n  ' + s.slot + '. ' + s.text);
      console.log('     backs: ' + s.claims.join(', ') + ' · ' + s.words + ' words');
    }
    console.log('\n  ' + MVN.meta);
    const errs = verifyCovenant({ exists: (f) => existsSync(f) });
    console.log('\n  covenant check: ' + (errs.length ? errs.join('; ') : 'every sentence is backed, every citation resolves'));
  } else {
    const c = covenant();
    console.log('  ' + c.headline);
    for (const t of MC_TENSIONS) {
      console.log(`\n  ${t.id}  ${t.between.join(' vs ')}  →  ${t.resolution}`);
      console.log(`     ${t.rule}`);
    }
    for (const a of MC_ARTICLES) {
      console.log(`\n  ${a.id}  ${a.title}`);
      console.log(`     ${a.creed}`);
      console.log(`     answers  ${a.answers}`);
      console.log(`     enforced by  ${a.enforcedBy}`);
      if (a.pitchSurplus) console.log(`     pitch surplus  ${a.surplusReason}`);
    }
    console.log('\n  ' + c.standing);
    const errs = verifyCovenant({ exists: (f) => existsSync(f) });
    console.log('  ' + (errs.length ? errs.join('\n  ') : 'covenant check: every article is enforced and every citation resolves'));
  }
}

if (flag('cah')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[CAH] Compliance and Auditing Hook');
  const v = (k) => arg(k, undefined);
  const res = audit({
    querySet: { scope: v('scope') || 'all' },
    driftTolerance: v('drift-tolerance') ? Number(v('drift-tolerance')) : undefined,
    baseline: v('baseline') ? { tScore: Number(v('baseline')) } : null,
    exists: (p) => existsSync(p),
  });
  console.log('  ' + cahSummary(res));
  if (res.tScore === null) {
    for (const e of res.errors) console.log('  ! ' + e);
  } else {
    for (const key of ['audit', 'consistency', 'process']) {
      const c = res.components[key];
      console.log(`\n  ${c.component.padEnd(22)} ${c.score.toFixed(4)}`);
      console.log('    ' + c.detail);
    }
    console.log('\n  rule      ' + res.verify.rule);
    console.log('  recompute ' + res.verify.recompute);
    if (res.drift) console.log('  drift     ' + res.drift.reading);
    console.log('\n  What this is not:');
    for (const d of res.doesNotMean) console.log('    · ' + d);
  }
}

if (flag('his')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[HIS] Human Interface Specification — the mandatory lexicon');
  const want = arg('term', undefined);
  if (want) {
    const d = defineTerm(want);
    if (!d.ok) {
      console.log('  ' + d.error);
    } else {
      const t = d.term;
      console.log(`\n  ${t.id}  ${t.term}`);
      console.log('  ' + t.oneLine);
      console.log(`\n  definition  ${t.definition}`);
      console.log(`  why         ${t.whyItMatters}`);
      console.log(`  misread     ${t.naiveReading}`);
      console.log(`  read it as  ${t.correctReading}`);
      console.log(`  bounds      ${t.bounds}`);
      console.log(`  use         ${t.use}`);
      console.log(`  mechanism   ${t.mechanism}`);
    }
  } else {
    const b = hisBrief();
    for (const t of b.terms) {
      console.log(`\n  ${t.id}  ${t.term}`);
      console.log('        ' + t.oneLine);
    }
    console.log('\n  Do not substitute:');
    for (const s of b.substitutes) console.log(`    "${s.avoid}" → ${s.useInstead}`);
    console.log('\n  ' + b.standing);
    const errs = verifyLexicon({ entries: ERR_ENTRIES });
    console.log('  lexicon check: ' + (errs.length ? errs.join('; ') : 'every term is bound to a mechanism and a covenant article'));
  }
}

if (flag('tsw')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[TSW] Scalar Target Window');
  const intent = arg('intent', undefined);
  const sampleN = Math.max(64, Math.min(20000, Number(arg('sample', 2000)) | 0));
  const res = runTSW({
    model,
    scalars: randomScalars(sampleN, bits, seed),
    intent,
    opts: {
      runs: Math.max(1, Number(arg('runs', 2)) | 0),
      iterations: Math.max(1, Number(arg('iterations', 20)) | 0),
      alpha: Number(arg('alpha', 0.82)),
      states: 24, points: 200, draws: 600,
    },
  });
  if (!res.ok) {
    console.log('  REFUSED at ' + res.stage + ': ' + res.reason);
  } else {
    if (res.intent && res.intent.ok === false) {
      console.log('  INTENT REFUSED (' + res.intent.code + ')');
      console.log('    ' + res.intent.reason);
      console.log('    available: ' + res.intent.whatIsAvailable);
    }
    console.log('\n  DRIVER       ' + res.driverId + '  (' + (res.standsInFor || '') + ')');
    console.log('  OptimizedFNR ' + res.optimizedFnr + '   budget ' + res.fnrThreshold + ' (' + (res.tightening.fnrDerivation.maxBandShare * 100).toFixed(1) + '% band max)');
    console.log('  tightening   ' + res.tightening.iterationsRun + ' iteration(s), stopped by ' + res.tightening.stoppedBy);
    console.log('  CI width     ' + res.tightening.baselineWidth + ' → ' + res.tightening.finalWidth);
    console.log('  ' + res.tightening.boundary.reading);
    if (res.scalarRange) {
      console.log('\n  TSW  [ Lower Scalar, Upper Scalar ]');
      console.log('    lower  ' + res.scalarRange.lower);
      console.log('    upper  ' + res.scalarRange.upper);
      console.log('    covers ' + (res.scalarRange.sampleShare * 100).toFixed(1) + '% of the generated sample (' + res.scope.sampleSize + ' points)');
    } else {
      console.log('\n  no scalar range — ' + res.reason);
    }
    console.log('\n  NOT FOR: ' + res.nonUse.notFor);
    for (const why of res.nonUse.reasons) console.log('    · ' + why);
    console.log('  PERMITTED: ' + res.nonUse.permitted);
    console.log('\n  ' + res.disclaimer);
  }
}

if (flag('override')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[OVERRIDE] Operational deviation');
  const constraint = arg('constraint', undefined);
  if (!constraint) {
    console.log('  A structural constraint cannot be suspended. A strictness setting can, if it is costed.');
    console.log('\n  NOT overridable (statements about the instrument):');
    for (const c of NON_OVERRIDABLE) console.log('    ' + c.id.padEnd(14) + c.limitation);
    console.log('\n  Overridable (choices about strictness), each with its cost:');
    for (const c of OVERRIDABLE) console.log('    ' + c.id.padEnd(28) + c.cost);
    console.log('\n  ' + overrideSummary([]).headline);
  } else {
    const r = requestOverride({
      operator: arg('operator', 'unnamed-operator'),
      constraint,
      justification: arg('justification', 'unspecified'),
      acknowledgedCost: arg('cost', undefined),
    });
    console.log('  ' + r.status);
    if (r.resolution) {
      console.log('    ' + r.resolution.what);
      console.log('    ' + r.resolution.why);
      if (r.resolution.doesNotEstablish) console.log('    ' + r.resolution.doesNotEstablish);
    }
    for (const e of r.errors || []) console.log('    ! ' + e);
    if (r.theCost) console.log('    cost: ' + r.theCost);
    console.log('    ' + r.note);
  }
}

if (flag('utility')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[UTILITY] the framing that can be given honestly');
  const uf = utilityFraming();
  console.log('  ProxySignal implemented: ' + (uf.proxySignal.implemented ? 'yes' : 'NO'));
  for (const line of uf.proxySignal.derivation) console.log('    · ' + line);
  console.log('\n  What the record says has NOT been established:');
  for (const n of uf.notEstablished) console.log('    ✗ ' + n);
  console.log('\n  ' + uf.standing);
}

if (flag('kgs')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[KGS] Knowledge Graph Schema');
  let graph;
  if (flag('minimal')) {
    graph = minimalInstance();
  } else {
    const scaleFile = arg('scales', null);
    let scale = null;
    if (scaleFile) {
      try {
        const raw = readJsonFile(scaleFile, 'utf8');
        scale = JSON.parse(raw);
      } catch (err) {
        console.log('  ! could not read --scales ' + scaleFile + ': ' + (err && err.message));
      }
    }
    graph = buildKGS({
      run: 'cli-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, ''),
      model,
      scalars: randomScalars(Math.max(64, Math.min(5000, Number(arg('sample', 600)) | 0)), bits, seed),
      scale,
      exists: (p) => existsSync(p),
      opts: { runs: 1, states: 16, points: 160, draws: 300 },
    });
  }
  if (flag('write')) {
    // Machine-readable: the graph only, so it can be piped into a store.
    process.stdout.write(JSON.stringify(graph, null, 2) + '\n');
  } else {
    const problems = verifyKGS(graph);
    console.log('  schema    ' + KGS_SCHEMA_VERSION);
    console.log('  nodes     ' + graph['kg:counts'].nodes);
    for (const [t, c] of Object.entries(graph['kg:counts'].byType)) console.log('    ' + String(c).padStart(3) + '  ' + t);
    console.log('\n  levels');
    for (const [lv, desc] of Object.entries(graph['kg:levels'])) console.log('    L' + lv + '  ' + desc);
    console.log('\n  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
    for (const p of problems) console.log('    ! ' + p);
    console.log('\n  ' + graph['kg:standing']);
    console.log('\n  tip: --kgs --write > graph.jsonld emits the JSON-LD only');
  }
}

if (flag('ftx')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[FTX] Failure Taxonomy — the register as a hierarchy, not a list');
  const ftx = buildTaxonomy();
  const problems = verifyFTX(ftx);
  console.log(taxonomyBrief(ftx));
  console.log('\n  coverage  ' + ftx.coverage.classified + '/' + ftx.coverage.total + ' classified  ·  ' + (ftx.coverage.complete ? 'complete' : 'INCOMPLETE'));
  console.log('  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('dte')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[DTE] Directive Translation Engine — the graph as mandates');
  const graph = loadGraph();
  const result = translate(graph);
  const problems = [...verifyKGS(graph).map((p) => 'kgs: ' + p), ...verifyDirectives(result, { graph })];
  console.log(directiveBrief(result));
  console.log('\n  thresholds  coverage ≥ ' + DTE_DEFAULTS.minCoverageShare
    + '  ·  FNR ≤ ' + DTE_DEFAULTS.maxOptimizedFnr
    + '  ·  CI width ≤ ' + DTE_DEFAULTS.maxCiWidthForAction
    + '  ·  audit ≥ ' + DTE_DEFAULTS.minAuditScore);
  console.log('  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
  console.log('\n  tip: --dte --write > directives.json emits the directive set only');
}

if (flag('dam')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[DAM] Decision Authority Matrix — who may act on which directive');
  const graph = loadGraph();
  const dte = translate(graph);
  const dam = assignAuthority(dte);
  const problems = verifyDAM(dam, { dte });
  console.log(authorityBrief(dam));
  console.log('\n  tiers  ' + Object.entries(dam.byTier).map(([t, c]) => t + ':' + c).join('  ·  '));
  console.log('  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('flip')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[FLIP] Feedback Loop Integrity Protocol — the loop, and its refusal surface');
  let record = null;
  const raw = arg('flip-file', null);
  if (raw) {
    try {
      record = JSON.parse(readJsonFile(raw, 'utf8'));
    } catch (err) {
      console.log('  ! could not read --flip-file ' + raw + ': ' + (err && err.message));
      process.exit(2);
    }
  } else {
    record = flipCycle(loadGraph(), { operator: arg('operator', 'ops-lead'), parameter: arg('parameter', 'dtw.maxCiWidthForAction'), to: arg('to', 0.5), deficit: arg('deficit', 'D3') });
  }
  const problems = verifyFLIP(record);
  console.log(flipBrief(record));
  if (record.proposals && record.proposals.length) {
    console.log('\n  proposals');
    for (const p of record.proposals) {
      console.log('    ' + String(p.status).padEnd(24) + (p.parameter || '?') + (p.from !== undefined && p.to !== undefined ? '  ' + p.from + ' → ' + p.to : ''));
      for (const e of p.errors || []) console.log('      ! ' + e);
      if (p.replay && p.replay.reading) console.log('      ' + p.replay.reading);
      if (p.resolution && p.resolution.refusedBecause) console.log('      refused: ' + p.resolution.refusedBecause);
    }
  }
  if (record.applied && record.applied.ok) {
    console.log('\n  applied  ' + record.applied.revisionId);
    console.log('  ' + record.applied.reading);
  }
  console.log('\n  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('vsl')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[VSL] Value Statement Layer — three claims, each with its falsifier');
  const vsl = buildVSL();
  const problems = verifyVSL(vsl, { exists: (p) => existsSync(p) });
  console.log(vslBrief(vsl));
  console.log('\n' + '─'.repeat(74));
  console.log('[SNS] Sales Narrative Skeleton');
  console.log(snsBrief(vsl.sns));
  console.log('\n  — as read aloud —\n');
  for (const line of narrativeText(vsl.sns).split('\n')) console.log('  ' + line);
  console.log('\n  coverage  ' + vsl.coverage.answered + '/' + vsl.coverage.failures + ' historical failures answered'
    + (vsl.coverage.unaddressed.length ? '  ·  UNADDRESSED: ' + vsl.coverage.unaddressed.join(', ') : ''));
  console.log('  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('tca')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[TCA] Trust Contract Abstraction — the operational debt, client-facing');
  const tca = buildTCA();
  const problems = verifyTCA(tca);
  console.log(contractBrief(tca));

  // Assess the artefacts this repository actually ships: a contract that has
  // never been tested against a delivery is a brochure.
  const graph = minimalInstance();
  const dte = translate(graph);
  const dam = assignAuthority(dte);
  const delivery = [{
    id: 'examples/kgs-minimal.jsonld + directives-minimal.json',
    tiers: Array.from(new Set(dam.effective.map((r) => r.deficitClass))),
    directives: dam.effective.map((r) => ({ mandateId: r.mandateId, deficitClass: r.deficitClass })),
    hasBounds: graph['@graph'].filter((n) => /^tsw:|^vpc:|^tsf:/.test(n.type)).every((n) => Array.isArray(n.boundedBy) && n.boundedBy.length),
    hasProvenance: dte.live.every((m) => m.because.length > 0),
  }];
  for (const svc of SERVICE_TIERS) {
    const a = assessContract({ serviceTier: svc.id, corpus: delivery });
    console.log('\n  ' + svc.id + '  ' + a.status.padEnd(9) + '  ' + a.reading);
    for (const b of a.breaches) console.log('    ! ' + (b.kind || b.verdict) + '  ' + b.artefact + '  ' + b.detail);
  }

  console.log('\n  ' + TCA_STRUCTURAL_RULE.rule);
  console.log('\n  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('sct')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[SCT] The foundational assertion, its negative space, and the exit condition');
  const sct = buildSCT();
  const problems = [...verifyThesis(), ...verifyNegativeSpace(), ...verifyEC()];
  console.log(sctBrief(sct));

  // The boundary is not just announced; it is runnable. Two statements, one
  // inside the warranty and one outside it.
  console.log('\n  the boundary, applied:');
  for (const line of [
    'The window covers 82% of the generated sample.',
    'Acting on the window will cause a measurable rise in flows.',
  ]) {
    const r = outsideWarranty(line);
    console.log('    ' + (r.outside ? 'OUTSIDE' : 'inside ') + '  "' + line + '"');
    if (r.outside) console.log('             markers: ' + r.markers.join(', '));
  }

  // Refinement proposals, judged by the exit condition.
  const demo = [
    { id: 'add a second bounding edge to the window node', gain: 0.015, foundationDistance: 1 },
    { id: 'tighten the FNR ceiling by one declared step', gain: 0.06, foundationDistance: 1 },
    { id: 'average the audit components instead of conjoining them', gain: 0.40, foundationDistance: 0 },
  ];
  console.log('\n  refinement proposals:');
  for (const p of demo) {
    const v = assessRefinement(p);
    console.log('    ' + v.verdict.padEnd(10) + p.id + '  (gain ' + p.gain + ')');
    if (v.verdict !== 'REFINE') console.log('               ' + v.because);
  }

  console.log('\n  negative-space rungs  ' + NEGATIVE_SPACE.length + '  ·  causal markers screened  ' + CAUSAL_MARKERS.length);
  console.log('  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('am')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[AM] Aggregation Model — three views, one sentence');
  const graph = loadGraph();
  const dte = translate(graph);
  const dam = assignAuthority(dte);
  const am = buildAM({ graph });
  const problems = [...verifyKGS(graph).map((x) => 'kgs: ' + x), ...verifyAM(am), ...verifyIP()];
  console.log(amBrief(am));

  const tcaTier = arg('service', 'S2');
  const elapsed = arg('elapsed', null);
  const route = routeHold({ dam, tcaTier, elapsedHours: elapsed === null ? null : Number(elapsed) });
  console.log('\n  [IP] the HOLD branch, under service tier ' + tcaTier
    + (elapsed === null ? ' (no elapsed clock supplied)' : ' (elapsed ' + elapsed + 'h)'));
  if (!route.holds.length) {
    console.log('     ' + route.reading);
  } else {
    for (const h of route.holds) {
      console.log('     ' + h.mandateId + '  [' + h.grade + ']  ' + (h.domainName || '') + '  → ' + h.owner);
      console.log('        ' + h.nextAction);
      console.log('        contract: ' + h.contract.reading);
    }
    console.log('     ' + route.reading);
  }

  console.log('\n  journey  ' + IP_STEPS.length + ' steps  ·  ' + RISK_DOMAINS.length + ' risk domains  ·  '
    + REQUEST_KINDS.length + ' request kinds (observation vs rule change)');
  console.log('  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('uvg')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[UVG] Unified Verdict — the destination, then the reasoning');
  const history = l5History();
  const file = arg('graph', null);
  const graph = file ? JSON.parse(readJsonFile(file, 'utf8')) : minimalInstance();
  const dte = translate(graph);
  const dam = assignAuthority(dte);
  const tca = arg('tca', null);
  const corpus = uvgCorpus();
  let l5 = null;
  let stl = null;
  if (history.length >= 2) {
    const current = history[history.length - 1];
    const stateMu = arg('state-mu', null);
    const state = stateMu === null ? null : { signal: { available: true, mu: Number(stateMu) } };
    l5 = buildL5(history, { current, state });
    stl = triangulate({ exe: l5.exe, nd: l5.nd, dam });
  } else {
    console.log('  No reference class: the cascade will stop at step 3 and the fallback will answer.');
  }
  const decl = buildUVG({ facts: dte.facts, stl, l5, dam, tca, corpus });
  console.log(uvgBrief(decl));

  // The ladder, so a reader can see which rungs exist and which one they hold.
  console.log('\n  the ladder, ranked by commitment');
  for (const v of [...VERDICTS].sort((a, b) => a.rank - b.rank)) {
    const here = v.id === decl.verdict.id ? '→' : ' ';
    console.log(`   ${here} ${v.rank}  ${v.id.padEnd(18)} ${v.enforceable ? 'enforceable' : 'operational '}  ${v.headline}`);
  }
  console.log('\n  cascade definition');
  for (const c of CASCADE) console.log(`     ${c.step}. ${c.id.padEnd(4)} ${c.name.padEnd(26)} terminal when: ${c.terminalWhen}`);
  console.log('\n  the refusal is screened, not asserted: ' + (refusesFundsQuestion(decl.verdict.statement).clean ? 'the statement carries no funds promise' : 'FAILED'));
  const problems = verifyUVG(decl);
  console.log('  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('lookup')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[LOOKUP] the wallet lookup, with the whole stack injected');
  const popN = Number(arg('population', '64'));
  const popSeed = Number(arg('seed', '1'));
  const population = buildPopulation({ n: popN, seed: popSeed });
  // A HIT is demonstrable without knowing an address in advance: the sample is
  // seeded, so star N is a fixed, re-derivable address.
  const hitIndex = arg('hit-index', null);
  const address = hitIndex !== null
    ? (arg('kind', 'ethereum') === 'bitcoin'
      ? population.addresses[Number(hitIndex)].bitcoin
      : population.addresses[Number(hitIndex)].ethereum)
    : arg('address', null);
  if (!address) {
    process.stderr.write('lookup: --address <0x… | 1…> is required (or --hit-index N to look up a star in the seeded sample)\n');
    process.exit(2);
  }
  const history = l5History();
  const file = arg('graph', null);
  const graph = file ? JSON.parse(readJsonFile(file, 'utf8')) : minimalInstance();
  const dte = translate(graph);
  const dam = assignAuthority(dte);
  const tca = arg('tca', null);
  const corpus = uvgCorpus();
  let current = null;
  let facts = dte.facts;
  if (history.length >= 2) {
    current = history[history.length - 1];
    const stateMu = arg('state-mu', null);
    if (stateMu !== null) current = { ...current, signal: { available: true, mu: Number(stateMu) } };
  }
  const out = lookup({
    address, population, history, current, facts, dam, tca, corpus,
    kind: arg('kind', null),
  });
  console.log(lookupBrief(out));

  // The protocol's stage trace, so a reader can see what ran and what did not.
  console.log('\n  protocol trace');
  for (const t of out.trace) console.log(`   ${t.id}  ${t.name.padEnd(10)} ${t.status.padEnd(9)} ${t.detail}`);
  console.log('\n  action enumerator');
  for (const a of ACTION_TYPES) console.log(`   ${a.id === out.actionResolution?.actionType ? '→' : ' '} ${a.id.padEnd(20)} ${a.whoActs}`);
  console.log('\n  the refusal travels with the lookup: ' + (refusesFundsQuestion(out.actionResolution?.verdictText || '').clean ? 'no funds promise in the verdict text' : 'FAILED'));
  const problems = verifyLookup(out);
  console.log('  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('stl')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[STL] Strategic Triangulation · Resource Allocation · Systemic Feedback');
  const history = l5History();
  if (history.length < 2) {
    console.log('  No reference class, so no envelope, so no mode. Pass --cycles N or --series a,b,c.');
  } else {
    const current = history[history.length - 1];
    const stateMu = arg('state-mu', null);
    const state = stateMu === null ? null : { signal: { available: true, mu: Number(stateMu) } };
    const l5 = buildL5(history, { current, state });
    const graph = loadGraph();
    const dam = assignAuthority(translate(graph));

    // --gate-demo shows the fusion the layer exists for: a licensed mode under a
    // live authority finding, which is the case where a true projection is not
    // actionable. It is a demonstration, not a default, because the minimal
    // instance is permanently gated and would hide every mode behind it.
    const stl = triangulate({ exe: l5.exe, nd: l5.nd, dam: flag('gate-demo') ? dam : null });
    const s = buildSTL({ exe: l5.exe, nd: l5.nd, dam: flag('gate-demo') ? dam : null });
    console.log(stlBrief(s));

    console.log('\n  [STL] the decision framework');
    for (const mo of [...MODES, UNLICENSED]) {
      const active = mo.id === stl.mode.id ? '→' : ' ';
      console.log(`   ${active} ${mo.id}  ${mo.name.padEnd(22)} ${mo.when}`);
    }
    console.log('\n  dimensional note: ' + DIMENSIONAL_NOTE.substitution);

    console.log('\n  [RAM] resource demand');
    console.log(`     intensity         ${s.ram.intensity.slotsPerCycle} slots/cycle (${s.ram.intensity.multiple}× standing)`
      + ` = ${RAM_DEFAULTS.baseSlots} base + ${s.ram.intensity.fromMomentum} momentum + ${s.ram.intensity.fromTurbulence} turbulence + ${s.ram.intensity.fromNovelty} novelty`);
    console.log(`     diversification   ${s.ram.diversification.required.length}/${s.ram.diversification.portfolio}: `
      + s.ram.diversification.required.map((c) => c.id).join(', '));
    for (const c of s.ram.diversification.required) console.log(`        ${c.id.padEnd(20)} ${c.tier}  ${c.does}`);
    console.log(`     reserve           ${Math.round(s.ram.reserve.share * 100)}% (${s.ram.reserve.slots} slots) — ${s.ram.reserve.why}`);

    console.log('\n  [SFH] the two ledgers, and the one that does not close');
    for (const [k, l] of Object.entries(LEDGERS)) {
      console.log(`     ${k.padEnd(12)} ${l.question}`);
      console.log(`     ${''.padEnd(12)} feeds: ${l.feeds}${l.mayBeAutomatic ? ' (automatic)' : ' (not automatic)'}`);
    }
    console.log('     ' + referenceClassUpdate({}).doesNotClose);

    // The loop, demonstrated end to end so a reader can see it is a mechanism
    // and not a narrative: a registered action, five checked cycles that all
    // missed the band, and the proposal that follows.
    if (flag('loop-demo')) {
      // The band is the projection's OWN band, not a number typed into a demo:
      // an action registered under a prediction the envelope did not make would
      // be testing the demonstration rather than the mechanism.
      const band = l5.exe.slope.band
        ? { lower: l5.exe.slope.band[0], upper: l5.exe.slope.band[1] }
        : { lower: 0.44, upper: 0.49 };
      const register = registerAction({
        actId: 'demo-1', mode: stl.mode.id === '0' ? 'A' : stl.mode.id,
        prediction: band, intendedGoal: 'hold the window at the standing plan',
        operator: 'ops-lead',
      });
      // Five observed cycles, each half a band-width above the projection: a
      // systematic miss, which is the case the calibration ledger exists for.
      const halfWidth = Math.max(0.001, (band.upper - band.lower) / 2);
      const records = [];
      for (let i = 0; i < 5; i++) records.push(observeCycle({ action: register, observed: { mu: band.upper + halfWidth * (0.5 + i * 0.1) } }));
      const ledger = calibrationLedger(records);
      const out = outcomeLedger(records);
      const rc = referenceClassUpdate({ cycles: records.map((r) => ({ cycle: 'c', refitEligible: r.refitEligible })), records });
      const prop = recalibrationProposal(ledger, { operator: 'oversight-body' });
      console.log('\n  [SFH] the loop, closed');
      console.log(`     action      ${register.status} — ${register.falsifier}`);
      console.log(`     observation ${records[0].intervened ? 'INTERVENED' : 'natural'}, refit eligible: ${records[0].refitEligible}`);
      console.log(`     calibration ${ledger.verdict} (${ledger.coverage} coverage over ${ledger.records} checks, nominal ${ledger.nominal})`);
      console.log(`     outcome     ${out.rate} reached, feeds envelope: ${out.feedsEnvelope}`);
      console.log(`     quarantine  ${rc.quarantined.count} cycle(s) excluded from the fit`);
      console.log('     proposal    ' + (prop.ok
        ? `${prop.propose.parameter} → ${prop.propose.to} (${prop.direction}); needs ratification`
        : prop.reason));
    }

    const problems = [...verifySTL(stl), ...verifyRAM(s.ram), ...verifySFH(s.sfh)];
    console.log('\n  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
    for (const p of problems) console.log('    ! ' + p);
  }
}

if (flag('l5')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[L5] Extrapolation Envelope (ExE) and Novelty Detector (ND)');
  const history = l5History();
  if (history.length < 2) {
    console.log('  No reference class. Pass --cycles N (live runs, one design) or --history a.json,b.json.');
    console.log('  A projection needs a series; with one run there is a state and no trajectory, and the layer reports exactly that.');
  } else {
    const current = history[history.length - 1];
    // --state-mu TAKES A STATE THAT WAS MEASURED OUTSIDE THE SERIES and asks
    // the detector about it. Without it the detector is asked about the last
    // member of the reference class it was fitted on, which is a check, not a test.
    const stateMu = arg('state-mu', null);
    const state = stateMu === null ? null : { signal: { available: true, mu: Number(stateMu) } };
    const l5 = buildL5(history, { current, state });
    console.log(l5Brief(l5));
    const problems = [...verifyExE(l5.exe), ...verifyND(l5.nd), ...verifyModifiedContract(l5.contract)];
    console.log('\n  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
    for (const p of problems) console.log('    ! ' + p);
    if (l5.nd.fired) {
      console.log('\n  [ND] a fired event owes a Tier-2 disposition within ' + EXE_CONTRACT.noveltyObligation.windowHours + 'h.');
      console.log('       The disposition may not be a re-run: ' + EXE_CONTRACT.noveltyObligation.why);
      console.log('       A missed projection is ' + PROJECTION_BREACH.kind + '; the remedy is ' + PROJECTION_BREACH.remedy.split(',')[0] + '.');
    }
    console.log('\n  reference class  ' + REFERENCE_CLASS.forecasts.length + ' things forecast, ' + REFERENCE_CLASS.doesNotForecast.length + ' refused');
    for (const n of REFERENCE_CLASS.doesNotForecast) console.log('     ' + n.id + '  cannot forecast ' + n.cannot);
  }
}

if (flag('ip')) {
  console.log('\n' + '─'.repeat(74));
  console.log('[IP] Interaction Protocol — the journey, and its refusals');
  const graph = loadGraph();
  const dte = translate(graph);
  const dam = assignAuthority(dte);
  const tcaTier = arg('service', 'S2');
  const elapsed = arg('elapsed', null);
  const ip = buildIP({ dam, tcaTier, elapsedHours: elapsed === null ? null : Number(elapsed) });
  console.log(ipBrief(ip));
  const problems = verifyIP();
  console.log('\n  verification  ' + (problems.length ? problems.length + ' PROBLEM(S)' : 'clean'));
  for (const p of problems) console.log('    ! ' + p);
}

if (flag('json')) {
  console.log('\n' + JSON.stringify({
    schema: ATF_SCHEMA_ID,
    sample: n, bits, mass, seed, sihSeed,
    oracle_override: oracle || null,
    decision,
    trace,
  }, null, 2));
}

console.log('\n' + '─'.repeat(74));
console.log('The process is the profit: this run resolved informational debt, it did not move value.');
console.log('─'.repeat(74));
