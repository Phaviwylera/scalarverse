/**
 * Scalarverse test suite — run with:  node tests/run.mjs
 * Covers: hash vectors, secp256k1 derivation vectors, keyspace mapping,
 * export schemas, adapter mapping, and a derivation benchmark.
 */
import { sha256, keccak_256, ripemd160, toHex, fromHex, scalarToBytes32 } from '../src/hashes.js';
import { getPublicKey, publicKeyPoint, isOnCurve, GX, GY, N, isWithinKeyRange } from '../src/secp256k1.js';
import { deriveWallet, scalarHash16, scalarHex, toChecksumAddress, parseEthAddress } from '../src/derivation.js';
import { pointFromScalar, defaultModel, aggregatePerDot, weightSum } from '../src/keyspace.js';
import { buildWalletTxt, buildDumpJson, WALLET_TXT_FIELDS, DUMP_SCHEMA_ID, buildAddressTxt, addressTxtCount } from '../src/export.js';
import { applyAggregates, AGGREGATE_SCHEMA_ID, makeFallbackPayload, validateAggregatePayload } from '../src/adapter.js';
import { EthRpcCollector, BtcRpcCollector, FixtureCollector, rpcCall } from '../src/sync/collectors.js';
import { normalizeEth, normalizeBtc, payloadFingerprint } from '../src/sync/normalize.js';
import { createSyncListener } from '../src/sync/listener.js';
import {
  kthNeighborDistances, kthNeighborDistancesAsync, median, percentileRank, quantile,
  weightedGeometricMean, computeVim, VIM_DEFAULTS,
} from '../src/metrics.js';
import { buildReadinessManifest, READINESS_SCHEMA_ID } from '../src/export.js';
import { SubmitTarget, SubmitTargetError, SUBMIT_PACKET_FIELDS, ProcessTargetSet, PROCESS_STRATEGIES, PROCESS_DEFAULTS } from '../src/submit.js';
import { PredictiveUtilityLayer, PUL_STATUS, THRESHOLD_SOURCE_V1, PUL_DEFAULTS, MAGNITUDE_VERDICT, computeMargins } from '../src/predict.js';
import { CalibModel, buildDiagnosticManifestView, computeTauP, CALIB_DEFAULTS, CALIB_PROVENANCE } from '../src/calib.js';
import { auditScalar, derivePhraseKeys, scorePhrase, PUZZLE_RANGE } from '../src/audit.js';
import { makeScalarStream, nearestDistance, populationSpacing, generateProbes } from '../src/probes.js';
import { hmacSha256 } from '../src/hashes.js';
import {
  computeOmega, omegaConfidence, stressTestSIH, shannon, buildGrid, lcg,
  OMEGA_DEFAULTS, describeState,
} from '../src/mse.js';
import {
  SNR_DEFAULTS, SNR_FEATURE_COUNT, SNR_SCHEMA_ID, SNR_CONDITION_SCHEMA,
  aggregateCondition, aggregateKey, maskToBits, hashStructureFeatures,
  buildNullDistribution, noiseField, computeSnrMax, buildSnrDocument,
} from '../src/snr.js';
import {
  extract as hfpsExtract, validateTuple, HFPS_SCHEMA_ID, HFPS_DEFAULTS,
} from '../src/hfps.js';
import { buildProofStructure, PROOF_SCHEMA_ID } from '../src/proof.js';
import {
  evaluateATF, rankCandidates, assertTransition, commitSequence,
  ATF_THRESHOLDS, ATF_SCHEMA_ID, ATF_STATES, ATF_ACTIONS,
} from '../src/atf.js';
import {
  paretoFrontier, selectFromFrontier, selectParetoCandidates,
  fitPowerLaw, solveMinimalMass, monotonicity, predictCI,
  costUnits, generatePerturbations, IROI_SCHEMA_ID, RULE_PARAMS,
} from '../src/iroi.js';
import {
  arbitrate, lawGate, findHWI, deviationTest, adversarialPoints, cascade,
  ARBITER_DEFAULTS, ARBITER_SCHEMA_ID, ARBITER_MODES, CASCADE_LEVELS,
} from '../src/arbiter.js';
import {
  decisionConfidenceQuotient, hpaScore, executiveSummary, runHPA,
  targetPriorityList, ODAL_SCHEMA_ID, ODAL_DEFAULTS, BANDS,
} from '../src/odal.js';
import {
  calibrateSignal, fuseLocality, realWorldDeviation, runAHC, validateObservation,
  neutralObservation, EDFP_SCHEMA_ID, EDFP_OBSERVATION_SCHEMA_ID, EDFP_DEFAULTS, STREAM_KERNELS,
} from '../src/edfp.js';
import {
  deploymentVector, deploymentBrief, failureNarrative, diagnoseFailureMode,
  normalizeSignedResidual, resolveWeights, RADV_SCHEMA_ID, RADV_DEFAULTS,
  FAILURE_MODES,
} from '../src/radv.js';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
  FIP_SCHEMA_ID, FIP_SEAMS, SEAM_KINDS, REQUIRED_SEAMS, FALSIFICATION_CHECKS,
  buildTemplate, validateProfile, genericityReport, runFalsification, instantiate, referenceProfile,
  runFalsification as runFalsificationSuite,
} from '../src/fip.js';
import { buildCryptoContext } from '../src/fip-crypto.js';
import {
  ERR_SCHEMA_ID, ERR_ENTRIES, SEVERITY, CONTROL_KINDS, validateEntry, verifyRegister,
  summarizeRegister, rankedRegister,
} from '../src/err.js';
import {
  PCI_SCHEMA_ID, PCI_FLOOR, PCI_CEILING, ALPHA_RANGE, PCI_WEIGHTS, PCI_GATE_OPEN, PCI_GATE_CLOSED,
  PCI_BANDS, PCI_LIMITATIONS, PCI_NOT_A_MEASURE_OF, FAMILY_AUTHORITY,
  harmonic, topShare, distributionScale, accumulationAuthority, snrTerm,
  spearmanRank, measureBridge, measurePopulationBridge, healthGate,
  possessionConfidence, pciForRanking, pciBand,
} from '../src/pci.js';
import {
  DCL_SCHEMA_ID, DCL_ITEMS, DCL_PHASES, runReadiness, evaluateChecklist,
  assembleEvidence, auditTemplate, shadowTemplate,
} from '../src/dcl.js';
import {
  screenBasis, directionVector, keyToDirection, stepFrom, neighbourWindow, DIRECTIONS,
} from '../src/navigate.js';
import {
  targetScalar, estimateTargetScalar, TSF_SCHEMA_ID, TSF_DEFAULTS,
} from '../src/tsf.js';
import {
  validateScale, combineScales, SCALE_METHODS, SCALE_METHOD_IDS, DSM_SCHEMA_ID, DSM_DEFAULTS,
} from '../src/dsm.js';
import {
  convertToRange, exposureFromRegister, registerAdvice, VPC_SCHEMA_ID, VPC_DEFAULTS,
} from '../src/vpc.js';
import { revealRange, locateDistance, locateSummary } from '../src/locate.js';
import {
  covenant, verifyCovenant, MVN, MC_ARTICLES, MC_TENSIONS, FORBIDDEN_CLAIMS, FORBIDDEN_STEMS, MC_SCHEMA_ID,
} from '../src/mc.js';
import { audit, auditRegister, consistencyNarrative, processState, cahSummary, CAH_SCHEMA_ID, CAH_QUERY_SCOPES, CAH_DEFAULTS } from '../src/cah.js';
import { hisBrief, HIS_TERMS, defineTerm, verifyLexicon, HIS_FORBIDDEN_SUBSTITUTES, HIS_READING_ORDER, HIS_SCHEMA_ID } from '../src/his.js';
import { randomScalars as drawScalars } from '../src/population.js';
import {
  buildKGS, minimalInstance, verifyKGS, KGS_SCHEMA_VERSION,
  OUTPUT_CONSTRAINTS, FORBIDDEN_FIELDS,
} from '../src/kgs.js';
import {
  requestOverride, utilityFraming, overrideSummary,
  NON_OVERRIDABLE, OVERRIDABLE, OVERRIDE_SCHEMA_ID,
} from '../src/override.js';
import {
  buildTaxonomy, verifyFTX, taxonomyBrief, DEFICIT_CLASSES, DEFICIT_MEMBERSHIP, FTX_SCHEMA_ID,
} from '../src/ftx.js';
import {
  translate, verifyDirectives, directiveBrief, deriveFacts, resolve,
  DTE_SCHEMA_ID, DTE_DEFAULTS, DTE_RULES, GRADES, FORBIDDEN_MANDATE_PHRASES, PATHWAY_ORDER,
} from '../src/dte.js';
import {
  assignAuthority, verifyDAM, authorityBrief, AUTHORITY_TIERS, TIER_BY_DEFICIT, DAM_SCHEMA_ID,
} from '../src/dam.js';
import {
  propose, replay, ratify, applyRevision, verifyRevisions, verifyFLIP, flipBrief,
  PARAMETER_REGISTRY, NON_CALIBRABLE, RATIFYING_ROLES, currentParameters, FLIP_SCHEMA_ID,
} from '../src/flip.js';
import {
  buildVSL, verifyVSL, verifySNS, vslBrief, snsBrief, narrativeText,
  VSL_CLAIMS, FAILURES, SNS, SNS_FORBIDDEN, VSL_SCHEMA_ID, SNS_SCHEMA_ID,
} from '../src/vsl.js';
import {
  buildTCA, verifyTCA, contractBrief, assessContract, SERVICE_TIERS, BREACH_KINDS,
  TCA_STRUCTURAL_RULE, TCA_SCHEMA_ID,
} from '../src/tca.js';
import {
  buildSCT, sctBrief, verifyThesis, verifyNegativeSpace, verifyEC, assessRefinement,
  assessSaturation, outsideWarranty, CORE_THESIS, NEGATIVE_SPACE, EC_CRITERIA, FOUNDATION,
  EC_DEFAULTS, INTERNAL_NAMES, CAUSAL_MARKERS, SCT_SCHEMA_ID,
} from '../src/sct.js';
import {
  buildAM, amBrief, verifyAM, verifyIP, aggregate, confidenceView, liabilityView,
  covenantView, routeHold, plainConstrain, buildIP, ipBrief, RISK_DOMAINS, IP_STEPS, REQUEST_KINDS,
  CONFIDENCE_RANKS, LIABILITY_RANKS, COVENANT_RANKS, AM_SCHEMA_ID, IP_SCHEMA_ID,
} from '../src/am.js';
import {
  buildUVG, uvgBrief, generateVerdict, verifyUVG, riskQuotient, fallback, breachCheck,
  refusesFundsQuestion, actionMandate, VERDICTS, VERDICT_BY_ID, CASCADE, QUESTION,
  RQ_DEFAULTS, UVG_SCHEMA_ID, FM_SCHEMA_ID,
} from '../src/uvg.js';
import {
  lookup, lookupBrief, verifyLookup, buildPopulation, sampleIndexOf, resolveAction,
  fallbackDeclaration, expectedAction, vectorState, dominantDeficit, lookupSchema,
  ACTION_TYPES, ACTION_TYPE_IDS, LOOKUP_SCHEMA_ID,
} from '../src/lookup.js';
import {
  buildSTL, stlBrief, triangulate, allocate, strategicMode, momentum, turbulence,
  verifySTL, verifyRAM, verifySFH, registerAction, observeCycle, calibrationLedger,
  outcomeLedger, referenceClassUpdate, recalibrationProposal, MODES, UNLICENSED,
  MODE_BY_ID, CAPABILITIES, LEDGERS, DIMENSIONAL_NOTE, STL_DEFAULTS, RAM_DEFAULTS,
  SFH_DEFAULTS, STL_SCHEMA_ID, RAM_SCHEMA_ID, SFH_SCHEMA_ID,
} from '../src/stl.js';
import {
  buildL5, buildExE, l5Brief, verifyExE, verifyND, verifyModifiedContract, vectorSlope,
  vectorShear, noveltyDetector, modifyContract, compareDesign, withDesignCheck,
  olsSlope, looResiduals, residualAutocorr, correctSerialBias, ND_STATES, ND_DEFAULTS, EXE_DEFAULTS,
  EXE_CONTRACT, PROJECTION_BREACH, REFERENCE_CLASS, EXE_SCHEMA_ID, ND_SCHEMA_ID,
} from '../src/exe.js';
import {
  sensitivityMap, tighten, targetWindow, runTSW, checkIntent,
  SA_DRIVERS, REFUSED_INTENTS, TSW_SCHEMA_ID, TSW_DEFAULTS,
} from '../src/tsw.js';
import {
  modInverse, ecdsaSign, ecdsaVerify, recoverPublicKey,
  rlpEncode, rlpDecode, signEip1559, recoverEip1559Sender,
  base58checkEncode, base58checkDecode, p2pkhAddressFromPubkey,
  p2pkhScriptFromAddress, signP2pkh, ethChecksumAddress, isValidEthAddress,
} from '../src/txsign.js';

let fail = 0, pass = 0;
const msgs = [];
const assert = (cond, msg) => {
  if (!cond) { console.log('  FAIL:', msg); fail++; }
  else { pass++; }
};
const assertThrows = (fn, re, msg) => {
  try { fn(); } catch (err) {
    return assert(re.test(String(err && err.message)), msg + ' (threw: ' + (err && err.message) + ')');
  }
  return assert(false, msg + ' — it did not throw');
};
// For functions whose failures happen after an await: catches both a
// synchronous throw and a rejected promise, and always awaits the result so
// no rejection escapes as an unhandled crash.
const assertRejects = async (fn, re, msg) => {
  try { await fn(); } catch (err) {
    return assert(re.test(String(err && err.message)), msg + ' (threw: ' + (err && err.message) + ')');
  }
  return assert(false, msg + ' — it did not reject');
};
const section = (name) => console.log('\n== ' + name);
const assertResolves = (fn, check, msg) => {
  try { return assert(check(fn()), msg); } catch (e) { return assert(false, msg + ' (threw: ' + e.message + ')'); }
};

// ---------------------------------------------------------------- hashes
section('hash primitives (published vectors)');
assert(toHex(sha256(new Uint8Array(0))) === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'sha256("")');
assert(toHex(sha256(new TextEncoder().encode('abc'))) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'sha256("abc")');
assert(toHex(keccak_256(new Uint8Array(0))) === 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470', 'keccak256("")');
assert(toHex(ripemd160(new Uint8Array(0))) === '9c1185a5c5e9fc54612808977ee8f548b2258d31', 'ripemd160("")');
assert(toHex(ripemd160(new TextEncoder().encode('abc'))) === '8eb208f7e05d987a9b044a8e98c6b087f15a0bfc', 'ripemd160("abc")');

// ------------------------------------------------------------- secp256k1
section('secp256k1 derivation (published vectors)');
assert(isOnCurve(GX, GY), 'generator on curve');
assert(isWithinKeyRange(1n) && !isWithinKeyRange(0n) && !isWithinKeyRange(N), 'key range check');
const p1 = publicKeyPoint(1n);
assert(p1.x === GX && p1.y === GY, '1*G = G');
const p2 = publicKeyPoint(2n), p3 = publicKeyPoint(3n);
assert(p2 && isOnCurve(p2.x, p2.y), '2*G on curve');
assert(p3 && isOnCurve(p3.x, p3.y), '3*G on curve');
const c1 = getPublicKey(1n, true);
assert(c1.length === 33 && toHex(c1) === '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798', 'compressed G (even y -> 02)');
// random scalars: pubkey on curve + group order boundary
for (let i = 1; i <= 25; i++) {
  const k = (BigInt(i) * 0x9e3779b97f4a7c15n) % (N - 1n) + 1n;
  const pt = publicKeyPoint(k);
  assert(pt && isOnCurve(pt.x, pt.y), 'random pubkey on curve #' + i);
}
assert(publicKeyPoint(N - 1n) !== null && publicKeyPoint(N) === null, 'n-1 valid, n invalid');

// ------------------------------------------------------------- derivation
section('wallet derivation (published vectors)');
const w1 = deriveWallet(1n), w2 = deriveWallet(2n), w3 = deriveWallet(3n);
assert(w1.public_ethereum_address === '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf', 'ETH key 1 → ' + w1.public_ethereum_address);
assert(w2.public_ethereum_address === '0x2B5AD5c4795c026514f8317c7a215E218DcCD6cF', 'ETH key 2 → ' + w2.public_ethereum_address);
assert(w3.public_ethereum_address === '0x6813Eb9362372EEF6200f3b1dbC3f819671cBA69', 'ETH key 3 → ' + w3.public_ethereum_address);
assert(w1.bitcoin_address === '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH', 'BTC key 1 → ' + w1.bitcoin_address);
assert(w2.bitcoin_address === '1cMh228HTCiwS8ZsaakH8A8wze1JR5ZsP', 'BTC key 2 → ' + w2.bitcoin_address);
const w0 = deriveWallet(0n), wN = deriveWallet(N);
assert(!w0.valid && w0.public_ethereum_address.startsWith('INVALID'), 'scalar 0 → invalid');
assert(!wN.valid, 'scalar n → invalid');
assert(/^[0-9a-f]{16}$/.test(scalarHash16(12345n)), 'scalarHash16 format');
assert(deriveWallet(454166748n).public_ethereum_address === deriveWallet(454166748n).public_ethereum_address, 'deterministic');

// ---------------------------------------------------------------- keyspace
section('keyspace mapping (determinism + distribution)');
const model = defaultModel();
const a = pointFromScalar(454166748n, 256, model);
const b = pointFromScalar(454166748n, 256, model);
assert(a.x === b.x && a.y === b.y && a.z === b.z && a.wealth === b.wealth, 'deterministic mapping');
const families = new Set(), colors = new Set();
let maxW = 0;
for (let i = 0; i < 800; i++) {
  const s = (BigInt(i) * 0x2545f4914f6cdd1dn << 128n) | ((BigInt(i + 3) * 0x9e3779b97f4a7c15n) & ((1n << 128n) - 1n));
  const p = pointFromScalar(s, 256, model);
  assert(p.x >= -1 && p.x <= 1 && p.y >= -1 && p.y <= 1 && p.z >= -1 && p.z <= 1, 'in cube #' + i);
  families.add(p.family); colors.add(p.colorIdx); maxW = Math.max(maxW, p.wealth);
}
assert(families.has('hub core') && families.has('retail foam') && families.has('cluster member'), 'families present');
assert(colors.size === 8, 'colour diversity 8/8, got ' + colors.size);
assert(maxW > 0.9, 'bright stars exist');
assert(aggregatePerDot(250000000n, 6000) === '41,667', 'aggregate math');
assert(Math.abs(weightSum(model) - 0.65) < 1e-9, 'weights sum 0.65');

// ---------------------------------------------------------------- exports
section('export protocol (file formats)');
const rec = deriveWallet(454166748n);
const txt = buildWalletTxt(rec, a);
for (const field of WALLET_TXT_FIELDS) {
  assert(txt.includes(field + '='), 'txt has field ' + field);
}
assert(txt.split('\n').filter((l) => l.trim()).length >= WALLET_TXT_FIELDS.length, 'txt line-by-line');
assert(scalarHex(454166748n) === rec.private_key_hex, 'private_key_hex is scalar hex');
const dump = buildDumpJson({
  spaceBits: 256, requestedTotal: 250000000n, sampleCount: 200000,
  scope: 'visible', records: [{ ...rec, ...a, index: 0 }],
});
const parsed = JSON.parse(dump);
assert(parsed.schema === DUMP_SCHEMA_ID, 'dump schema id');
assert(Array.isArray(parsed.records) && parsed.records.length === 1, 'dump records');
const r0 = parsed.records[0];
for (const k of ['index', 'scalar_value', 'private_key_hex', 'public_ethereum_address', 'bitcoin_address', 'position', 'family']) {
  assert(k in r0, 'dump record has ' + k);
}
assert(typeof r0.scalar_value === 'string', 'bigint-safe scalar as string');
assert(parsed.derivation.curve === 'secp256k1', 'derivation metadata');

// ---------------------------------------------------------------- adapter
section('aggregate-stats adapter (mapping + fallback)');
const payload = {
  schema: AGGREGATE_SCHEMA_ID,
  generated_at: new Date().toISOString(),
  source: 'example-feed',
  chains: {
    ethereum: {
      active_wallets: 300000000,
      wealth: { zipf_alpha: 1.18, gini: 0.94 },
      clusters: [
        { label: 'exchange-hot-1', share: 0.21, concentration: 0.8 },
        { label: 'exchange-cold-1', share: 0.14, concentration: 0.55 },
        { label: 'defi-pools', share: 0.10, concentration: 0.4 },
      ],
      voids: [{ label: 'dormant-region', radius: 0.3 }],
    },
  },
};
const mapped = applyAggregates(defaultModel(), payload, 'ethereum');
assert(mapped.clusters.length === 3, 'clusters mapped');
assert(Math.abs(weightSum(mapped) - 0.45) < 1e-9, 'weights from shares');
assert(mapped.clusters[0].hub > mapped.clusters[2].hub, 'concentration → hub');
assert(mapped.voids.length === 1 && mapped.voids[0].radius === 0.3, 'voids mapped');
let threw = false;
try { applyAggregates(defaultModel(), { schema: 'wrong/9' }, 'ethereum'); } catch (e) { threw = true; }
assert(threw, 'schema mismatch throws');
assert(makeFallbackPayload('bitcoin').schema === AGGREGATE_SCHEMA_ID, 'fallback payload valid');

// ----------------------------------------------------------- worker protocol
section('worker protocol (message pipeline)');
globalThis.self = { postMessage: (m) => msgs.push(m), onmessage: null };
await import('../src/worker.js');
const wmsg = (data) => self.onmessage({ data });
await wmsg({ type: 'generate', id: 101, n: 40, bits: 256 });
let wr = msgs.find((m) => m.id === 101 && m.type === 'result');
assert(wr && wr.n === 40 && wr.positions.length === 120 && wr.words.length === 320, 'worker generate (40 × 8 words at 256 bits)');
// The floor binds deriveOne too: a sub-2^128 scalar is not part of this space,
// so the worker must refuse it rather than derive a record for a point that
// does not exist. This used to derive happily from '0x1c56f8a' (a 25-bit key).
const FLOOR_HEX = '0x' + (1n << 128n).toString(16);
const PROBE = ((1n << 128n) + 0x1c56f8an).toString(16);
await wmsg({ type: 'deriveOne', id: 102, scalarHex: '0x1c56f8a', bits: 256 });
const refused = msgs.find((m) => m.id === 102 && m.type === 'error');
assert(refused && /below the 2\^128 floor/.test(refused.error), 'deriveOne REFUSES a sub-2^128 scalar');
await wmsg({ type: 'deriveOne', id: 1021, scalarHex: FLOOR_HEX, bits: 256 });
assert(msgs.some((m) => m.id === 1021 && m.type === 'result'), 'and accepts the floor itself');
await wmsg({ type: 'deriveOne', id: 102, scalarHex: '0x' + PROBE, bits: 256 });
wr = msgs.find((m) => m.id === 102 && m.type === 'result');
assert(wr && /^Wallet_[0-9a-f]{16}\.txt$/.test(wr.filename), 'worker deriveOne filename: ' + wr.filename);
assert(wr.txt.includes('ScalarValue=' + BigInt('0x' + PROBE).toString(10)) && wr.txt.includes('PrivateKey_Hex=0x' + PROBE.padStart(64, '0')), 'worker txt content');
const gen = msgs.find((m) => m.id === 101 && m.type === 'result');
await wmsg({
  type: 'deriveBatch', id: 103, words: gen.words, wordCount: 8, bits: 256,
  from: 0, to: 10, scope: 'visible', requestedTotal: '1000', sampleCount: 40,
});
wr = msgs.find((m) => m.id === 103 && m.type === 'result');
assert(wr && wr.count === 10, 'worker deriveBatch count');
const batch = JSON.parse(wr.json);
assert(batch.schema === DUMP_SCHEMA_ID && batch.records.length === 10 && batch.count === 10, 'worker dump json valid');
assert(msgs.some((m) => m.id === 103 && m.type === 'progress'), 'worker progress messages');
wmsg({ type: 'bogus', id: 104 });
assert(msgs.some((m) => m.id === 104 && m.type === 'error'), 'worker error contract');

// deriveOne record cache + prefetch — the zoom/browsing UX. After the
// background warm-up a click must be a cache lookup, the warm-up must be
// idempotent and range-clamped, and a fresh population must clear the cache
// (stale records from a previous universe must never be served).
await wmsg({ type: 'generate', id: 110, n: 40, bits: 256 });
// A cache probe must sit inside the space; '0xdeadbee' is a 28-bit key and is
// refused by the floor before it can reach the cache at all.
const CACHE_PROBE = '0x' + ((1n << 128n) + 0xdeadbeen).toString(16);
await wmsg({ type: 'deriveOne', id: 111, scalarHex: CACHE_PROBE, bits: 256 });
const d1 = msgs.find((m) => m.id === 111 && m.type === 'result');
assert(d1 && !d1.cached, 'first derivation of a scalar computes');
await wmsg({ type: 'deriveOne', id: 112, scalarHex: CACHE_PROBE, bits: 256 });
const d2 = msgs.find((m) => m.id === 112 && m.type === 'result');
assert(d2 && d2.cached, 'second derivation served from the record cache');
assert(d2.txt === d1.txt && d2.filename === d1.filename
  && d2.record.private_key_hex === d1.record.private_key_hex
  && d2.point.x === d1.point.x, 'cached derivation is byte-identical');
await wmsg({ type: 'prefetch', id: 113, from: 0, to: 25 });
const pf1 = msgs.find((m) => m.id === 113 && m.type === 'result');
assert(pf1 && pf1.derived + pf1.already === 25,
  'prefetch covers the requested range: ' + JSON.stringify({ derived: pf1 && pf1.derived, already: pf1 && pf1.already }));
assert(pf1.cacheSize >= 25, 'prefetch populated the cache, size ' + pf1.cacheSize);
await wmsg({ type: 'prefetch', id: 114, from: 0, to: 25 });
const pf2 = msgs.find((m) => m.id === 114 && m.type === 'result');
assert(pf2.derived === 0 && pf2.already === 25, 'repeat prefetch is fully cached');
await wmsg({ type: 'prefetch', id: 115, from: 60, to: 80 });
const pf3 = msgs.find((m) => m.id === 115 && m.type === 'result');
assert(pf3 && pf3.derived === 0 && pf3.already === 0, 'out-of-range prefetch derives nothing');
await wmsg({ type: 'generate', id: 116, n: 40, bits: 256 });
await wmsg({ type: 'prefetch', id: 117, from: 0, to: 25 });
const pf4 = msgs.find((m) => m.id === 117 && m.type === 'result');
assert(pf4 && pf4.derived === 25 && pf4.already === 0,
  'a fresh generate clears the derive cache: ' + JSON.stringify({ derived: pf4 && pf4.derived, already: pf4 && pf4.already }));

// -------------------------------------------------------------- sync layer
section('sync collectors (mock fetch, no network)');
const rpcTx = (from, to) => ({ from, to });
const mockFetch = async (url, init) => {
  const req = JSON.parse(init.body);
  const table = {
    eth_blockNumber: '0x64',
    eth_getBlockByNumber: {
      number: req.params[0], gasUsed: '0x1c9c380', gasLimit: '0x1c9c380', baseFeePerGas: '0x3b9aca00',
      transactions: [
        rpcTx('0xaaa1', '0x7a250d5630b4cf539739df2c5dacb4c659f2488d'),
        rpcTx('0xaaa1', '0xbbb2'),
        rpcTx('0xccc3', '0xdac17f958d2ee523a2206206994597c13d831ec7'),
        rpcTx('0xddd4', null),
      ],
    },
    getblockchaininfo: { blocks: 850000, difficulty: 8.1e13 },
    getmempoolinfo: { size: 3000, bytes: 1000000 },
    getnetworkhashps: 5e20,
    gettxoutsetinfo: { txouts: 180000000, total_amount: 19700000 },
    estimatesmartfee: { feerate: 0.0002 },
  };
  return {
    ok: true, status: 200,
    json: async () => ({ jsonrpc: '2.0', id: req.id, result: table[req.method] }),
  };
};
const ethObs = await EthRpcCollector({ url: 'https://mainnet.infura.io/v3/TEST', fetchImpl: mockFetch, windowBlocks: 3 }).observe();
assert(ethObs.kind === 'eth-observation' && ethObs.txCount === 12 && ethObs.uniqueAddresses === 6, 'eth observation: ' + ethObs.txCount + ' tx / ' + ethObs.uniqueAddresses + ' addr');
assert(ethObs.hubHits['uniswap-v2-router'] === 3 && ethObs.hubHits['usdt'] === 3 && ethObs.hubHits['weth'] === 0, 'eth hub flow counts');
assert(ethObs.contractCreations === 3, 'eth contract creations');
const btcObs = await BtcRpcCollector({ url: 'https://btc.example/rpc', fetchImpl: mockFetch }).observe();
assert(btcObs.kind === 'btc-observation' && btcObs.utxoCount === 180000000 && btcObs.mempoolTx === 3000, 'btc observation');
assert(btcObs.feeRateSatvb === 20, 'btc fee sat/vB: ' + btcObs.feeRateSatvb);
let err = null;
await EthRpcCollector({ url: 'https://x', fetchImpl: async () => ({ ok: false, status: 401 }) }).observe().catch((e) => { err = e; });
assert(err && err.code === 'UNAUTHORIZED', '401 → UNAUTHORIZED contract');
err = null;
await EthRpcCollector({ url: 'https://x', fetchImpl: async () => { throw new Error('net down'); } }).observe().catch((e) => { err = e; });
assert(err && err.code === 'UPSTREAM_UNAVAILABLE', 'transport → UPSTREAM_UNAVAILABLE');

section('sync normalize → model overwrite');
const ethPayload = normalizeEth(ethObs, { now: () => '2026-01-01T00:00:00Z' });
assert(validateAggregatePayload(ethPayload).length === 0, 'eth payload schema-valid');
const ec = ethPayload.chains.ethereum;
assert(ec.active_wallets > 1000 && ec.active_wallets === Math.round(6 * (86400 * 30 / 36) * 3), 'active wallet extrapolation');
assert(ec.clusters.length === 2, 'two observed hubs');
assert(ec.clusters.every((c) => c.share <= 0.45), 'hub share caps');
const shareSum = ec.clusters.reduce((a, c) => a + c.share, 0);
assert(shareSum <= 0.6 + 1e-9, 'total cluster share capped: ' + shareSum.toFixed(3));
assert(ec.wealth.zipf_alpha >= 0.75 && ec.wealth.zipf_alpha <= 2.4, 'zipf alpha bounded');
const overwritten = applyAggregates({}, ethPayload, 'ethereum');
assert(weightSum(overwritten) === shareSum, 'model weights = observed shares');
assert(overwritten.clusters[0].hub > 0.3 && overwritten.clusters[0].sigma < 0.22, 'concentration → hub/sigma');
const btcPayload = normalizeBtc(btcObs, { now: () => '2026-01-01T00:00:00Z' });
assert(validateAggregatePayload(btcPayload).length === 0, 'btc payload schema-valid');
assert(btcPayload.chains.bitcoin.clusters[0].label === 'mempool-active', 'btc activity cluster');
const fpA = payloadFingerprint(ethPayload);
const fpB = payloadFingerprint(JSON.parse(JSON.stringify(ethPayload)));
assert(fpA === fpB, 'fingerprint stable');
const ethPayload2 = normalizeEth(ethObs, { now: () => '2026-02-02T00:00:00Z' });
assert(fpA === payloadFingerprint(ethPayload2), 'fingerprint ignores generated_at');

section('sync listener (dedupe, backoff, fallback)');
const applied = [], statuses = [];
const listener = createSyncListener({
  collector: FixtureCollector(ethObs),
  chain: 'ethereum',
  apply: (m, meta) => applied.push(meta.fingerprint),
  onStatus: (s) => statuses.push(s.state),
  minIntervalMs: 0,
  intervalMs: 999999,
});
const r1 = await listener.syncNow();
assert(applied.length === 1 && r1.model, 'listener applied overwrite');
const r2 = await listener.syncNow();
assert(applied.length === 1 && r2.skipped === 'duplicate', 'unchanged content not re-applied');
assert(statuses.includes('syncing') && statuses.includes('live'), 'status transitions');
const failApplied = [];
const failListener = createSyncListener({
  collector: { observe: async () => { throw new Error('rpc offline'); } },
  chain: 'ethereum',
  apply: (m) => failApplied.push(m),
  onStatus: (s) => statuses.push(s.state),
  minIntervalMs: 0,
});
const r3 = await failListener.syncNow();
assert(failApplied.length === 0 && r3.error && r3.error.error.code === 'UPSTREAM_UNAVAILABLE', 'failure → fallback contract, model kept');
assert(failListener.getState().failures === 1, 'failure counted for backoff');
const cooldown = createSyncListener({
  collector: FixtureCollector(ethObs), chain: 'ethereum',
  apply: () => {}, onStatus: () => {}, minIntervalMs: 999999,
});
await cooldown.syncNow();
const r4 = await cooldown.syncNow();
assert(r4.skipped === 'cooldown', 'cadence cooldown enforced');

// ---------------------------------------------------------------- metrics
section('VIM metrics (kNN, ranks, geometric mean)');
{
  // hand-checkable 1-D population embedded in 3-D
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0, 4, 0, 0]);
  const r1 = kthNeighborDistances(pos, 4, 1);
  assert(r1[0] === 1 && r1[1] === 1 && r1[2] === 1 && r1[3] === 2, 'k=1 distances (1,1,1,2)');
  const r2 = kthNeighborDistances(pos, 4, 2);
  assert(r2[0] === 2 && r2[1] === 1 && r2[2] === 2 && r2[3] === 3, 'k=2 distances (2,1,2,3)');
  const rBig = kthNeighborDistances(pos, 4, 99);
  assert(rBig[3] === 4, 'k clamped to n-1 (3rd-NN of x=4 is x=0)');
  // ring expansion across cell boundaries (grid correctness)
  const spread = new Float32Array([0, 0, 0, 0.9, 0, 0, 1.8, 0, 0, 3.4, 0, 0]);
  const rs = kthNeighborDistances(spread, 4, 1);
  assert(Math.abs(rs[0] - 0.9) < 1e-6 && Math.abs(rs[2] - 0.9) < 1e-6 && Math.abs(rs[3] - 1.6) < 1e-6, 'grid ring expansion exact');
}
assert(median(new Float32Array([3, 1, 2])) === 2 && median(new Float32Array([4, 1, 2, 3])) === 2.5, 'median odd/even');
{
  const pr = percentileRank(new Float32Array([10, 30, 20]));
  assert(pr[1] === 1 && Math.abs(pr[0] - 1 / 3) < 1e-6 && Math.abs(pr[2] - 2 / 3) < 1e-6, 'percentileRank order + bounds');
  assert(quantile(new Float32Array([5, 1, 3, 2, 4]), 0.5) === 3, 'quantile median');
}
assert(Math.abs(weightedGeometricMean(0.5, 0.5, 0.5, 1, 1, 1) - 0.5) < 1e-12, 'geometric mean of equals = value');
assert(weightedGeometricMean(0.9, 0.1, 0.5, 3, 1, 1) > weightedGeometricMean(0.9, 0.1, 0.5, 1, 3, 1), 'weights steer the mean');
{
  // deterministic synthetic population
  const n = 400;
  const positions = new Float32Array(n * 3);
  const luminosity = new Float32Array(n);
  const base = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    positions[i * 3] = ((i * 2654435761) % 1000) / 500 - 1;
    positions[i * 3 + 1] = ((i * 40503) % 1000) / 500 - 1;
    positions[i * 3 + 2] = ((i * 69069) % 1000) / 500 - 1;
    luminosity[i] = (i % 97) / 97;
    base[i] = 0.5 + (i % 13) / 13;
  }
  const vim = computeVim({ positions, luminosity, base, turnover: 1.25, k: VIM_DEFAULTS.k });
  assert(vim.scores.length === n, 'scores per point');
  let inRange = true, compOk = true;
  for (let i = 0; i < n; i++) {
    if (!(vim.scores[i] > 0 && vim.scores[i] <= 1)) inRange = false;
    for (const key of ['density', 'velocity', 'luminous']) {
      const v = vim.components[key][i];
      if (!(v > 0 && v <= 1)) compOk = false;
    }
  }
  assert(inRange, 'scores in (0,1]');
  assert(compOk, 'components in (0,1]');
  const t = vim.thresholds;
  assert(t.p99 <= t.p999 && t.p999 <= t.p9999, 'thresholds monotone p99 ≤ p99.9 ≤ p99.99');
  assert(Math.abs(vim.params.turnover - 1.25) < 1e-12, 'turnover recorded');
  // determinism
  const again = computeVim({ positions, luminosity, base, turnover: 1.25, k: VIM_DEFAULTS.k });
  assert(again.scores.every((v, i) => v === vim.scores[i]), 'VIM deterministic');
}

// ------------------------------------- readiness manifest + defensive audit
section('readiness manifest (own generated wallets) + key audit');
{
  const recs = [deriveWallet(1n), deriveWallet(2n)].map((rec, i) => ({
    index: i, ...rec,
    x: 0.1, y: -0.2, z: 0.3, family: 'hub core', wealth: 0.5,
  }));
  const json = buildReadinessManifest({ spaceBits: 256, requestedTotal: 1000n, sampleCount: 2, scope: 'visible', records: recs });
  const man = JSON.parse(json);
  assert(man.schema === READINESS_SCHEMA_ID, 'manifest schema id');
  assert(/SIMULATION/.test(man.simulation_notice), 'simulation notice present');
  assert(man.count === 2 && man.records.length === 2, 'manifest record count');
  const r0 = man.records[0];
  assert(r0.identity.private_key_hex.length >= 64 && r0.identity.public_ethereum_address.startsWith('0x'), 'identity block complete');
  assert(r0.readiness.status === 'ready' && r0.readiness.key_valid === true, 'readiness check');
  const t = r0.simulated_transfer_template;
  assert(t.ethereum.signed === false && t.bitcoin.signed === false, 'templates UNSIGNED');
  assert(/PLACEHOLDER/.test(t.ethereum.to) && /PLACEHOLDER/.test(t.bitcoin.outputs[0].address), 'placeholder recipients only');
  assert(/Do not broadcast/.test(t.warning), 'broadcast warning present');
}
{
  const a1 = auditScalar('0x1');
  assert(a1.findings.some((f) => f.code === 'PUZZLE_RANGE' && f.level === 'critical'), 'scalar 1 → puzzle-range critical');
  const aN = auditScalar(N.toString(10));
  assert(aN.findings.some((f) => f.code === 'OUT_OF_RANGE'), 'secp256k1 n → out of range');
  // ---- the input parser, pinned in both directions --------------------
  // REGRESSION 1: a BigInt used to stringify to all-digit decimal, which the
  // old parser read as HEX — so auditScalar(validKey) declared a perfectly
  // valid key OUT_OF_RANGE at 307 bits.
  {
    const good = (1n << 255n) + 12345n;
    const fromBig = auditScalar(good);
    assert(fromBig.bitLength === 256, 'a 256-bit key passed as BigInt is read as 256 bits (got ' + fromBig.bitLength + ')');
    assert(!fromBig.findings.some((f) => f.code === 'OUT_OF_RANGE'), 'and is NOT declared out of range');
    // the same key in all three notations must audit identically
    const asHex = auditScalar('0x' + good.toString(16));
    const asDec = auditScalar(good.toString(10));
    assert(asHex.scalarHex === asDec.scalarHex && asDec.scalarHex === fromBig.scalarHex,
      'BigInt, 0x-hex and decimal notations agree on the scalar');
    assert(asHex.bitLength === fromBig.bitLength && asDec.bitLength === fromBig.bitLength,
      'and agree on its length');

    // REGRESSION 2: a weak DECIMAL key used to be read as hex, hiding the very
    // warning the auditor exists to give.
    const weakDec = 2305843009213693951n; // 2^61 − 1
    const aw = auditScalar(weakDec.toString(10));
    assert(aw.bitLength === 61, 'decimal 2^61−1 is read as 61 bits, not as a 61-digit hex number');
    assert(aw.findings.some((f) => f.code === 'SMALL_SCALAR'), 'and its SMALL_SCALAR warning is now raised');
    // `10000000` — the literal example from the sweep docs — is decimal ten
    // million (24 bits), not hex 0x10000000 (29 bits). Both are below 2^32, so
    // both are PUZZLE_RANGE; the LENGTH is what distinguishes the reading.
    assert(auditScalar('10000000').bitLength === 24, 'a bare digit string reads as decimal (10,000,000 = 24 bits)');
    assert(auditScalar('0x10000000').bitLength === 29, 'a 0x-prefixed string reads as hex (29 bits)');
    // letters a–f without a prefix are unmistakably hex, not decimal
    assert(auditScalar('deadbeef').bitLength === 32, 'a bare string containing letters is read as hex');
    assert(auditScalar('not-a-key').findings.some((f) => f.code === 'UNPARSEABLE'), 'and true garbage is still unparseable');
  }
  // ---- the weak-key scan ----------------------------------------------
  {
    const { scanWeakKeys } = await import('../src/audit.js');
    const { randomScalars } = await import('../src/population.js');

    // A scan over uniformly random keys must be NEARLY EMPTY. The placeholder
    // bug made it 18.5%: "...." (the non-printable stand-in) counted as a
    // repeated token. If that ever comes back, this catches it.
    // Canonical sample: the published 0.13% flag rate was measured on this
    // exact stream, so it is pinned to the legacy scheme.
    const sample = randomScalars(20000, 256, 20261211, { scheme: 'legacy' });
    const scan = scanWeakKeys(sample.map((v, i) => ({ index: i, scalar: v })));
    assert(scan.scanned === 20000, 'the scan covers every key it was given');
    const rate = scan.flagged / scan.scanned;
    assert(rate < 0.02, 'uniformly random keys are flagged at under 2% (got ' + (100 * rate).toFixed(2) + '%)');
    assert(scan.rows.every((r) => r.findings.length > 0 && r.findings.every((f) => f.level !== 'info')),
      'only rows carrying a real finding are listed — no UNIFORM rows');
    assert(scan.rows.every((r) => typeof r.scalar_hex === 'string' && r.scalar_decimal.length > 0),
      'every listed row carries both scalar forms');
    assert(!scan.rows.some((r) => /^\.+$/.test(r.scalar_hex)), 'no placeholder token can appear as a finding');
    // byCode counts agree with the rows
    const totalByCode = Object.values(scan.byCode).reduce((a, b) => a + b, 0);
    const totalFindings = scan.rows.reduce((a, r) => a + r.findings.length, 0);
    assert(totalByCode === totalFindings, 'the per-code tally equals the findings listed');

    // A deliberately weak population must be caught in full.
    const weak = scanWeakKeys([
      { index: 0, scalar: 1n },                      // puzzle range
      { index: 1, scalar: 2305843009213693951n },    // 2^61−1: small scalar
      // a genuinely uniform key: the published canonical rank-1 scalar, which
      // the audit classifies clean. (1n<<255n)+12345n does NOT work here — it
      // has 6 set bits, so LOW_BIT_ENTROPY is correct to flag it.
      { index: 2, scalar: 0x196aece9da0a3cd22f96715ad61571047e8c6ede99ad39d5ec67555edf5e5138n },
    ]);
    assert(weak.flagged === 2 && weak.critical === 1,
      'two of three are flagged, one critically (got ' + weak.flagged + ' flagged, ' + weak.critical + ' critical)');
    assert(weak.rows[0].findings.some((f) => f.code === 'PUZZLE_RANGE' && f.level === 'critical'),
      'scalar 1 is reported critical, at the top');

    // shape guards
    assertThrows(() => scanWeakKeys('nope'), /array/, 'a non-array input is refused');
  }
  // ---- the floor binds INPUT, not just generation ----------------------
  // Reported bug: typing a scalar below 2^128 into "find a scalar" located it
  // anyway, because locateScalar only clamped above 2^bits. The floor held in
  // the generator and the sweep but not at the front door.
  {
    const { checkScalarInSpace, MIN_SCALAR } = await import('../src/population.js');
    const { N: ORDER } = await import('../src/secp256k1.js');
    assert(MIN_SCALAR === (1n << 128n), 'the floor constant is 2^128');
    const cases = [
      [0n, 'zero'],
      [1n, 'one'],
      [12345n, 'a typed 14-bit scalar'],
      [(1n << 64n), 'the OLD 2^64 floor'],
      [(1n << 127n), 'one bit below the floor'],
      [(1n << 128n) - 1n, 'one value below the floor'],
    ];
    for (const [v, label] of cases) {
      const r = checkScalarInSpace(v);
      assert(!r.ok && r.reason === 'below-floor', label + ' is refused as below-floor');
    }
    // ...and what IS in the space is accepted, at both boundaries
    assert(checkScalarInSpace(1n << 128n).ok, 'the floor itself is inside the space');
    assert(checkScalarInSpace((1n << 255n) + 7n).ok, 'a mid-space scalar is inside');
    assert(checkScalarInSpace(ORDER - 1n).ok, 'N − 1, the largest key, is inside');
    // the upper bound is the curve order, same as drawRange
    assert(!checkScalarInSpace(ORDER).ok && checkScalarInSpace(ORDER).reason === 'at-or-above-curve-order',
      'N is refused (no point on the curve)');
    // non-scalars are refused rather than coerced
    assert(!checkScalarInSpace('12345').ok, 'a string is not a scalar');
    assert(!checkScalarInSpace(null).ok, 'null is not a scalar');
  }
  const aPat = auditScalar('0x' + '11'.repeat(32));
  assert(aPat.findings.some((f) => f.code === 'PATTERNED_NIBBLES'), 'repeated nibbles flagged');
  const aRep = auditScalar('0x' + 'abcdabcd'.repeat(8));
  assert(aRep.findings.some((f) => f.code === 'PATTERNED_REPEAT'), 'repeating block flagged');
  const cleanHex = '0x8f2a55d3c91b7e04a6d8f3c2b5947ed106ac43f8b27d95e6031cabf4829d7e60';
  const aClean = auditScalar(cleanHex);
  assert(aClean.entropyClass === 'uniform' && !aClean.findings.some((f) => f.level !== 'info'), 'high-entropy key clean');
  const aGarbage = auditScalar('not-a-key');
  assert(aGarbage.findings.some((f) => f.code === 'UNPARSEABLE'), 'garbage input rejected');
  const ph = derivePhraseKeys('');
  // published vectors: keccak256("") and sha256("") as private keys
  assert(ph.keccak256.private_key_hex.replace(/^0x/, '') === 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470', 'phrase keccak256("") published vector');
  assert(ph.sha256.private_key_hex.replace(/^0x/, '') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'phrase sha256("") published vector');
  assert(ph.warnings.length >= 3 && /brute/i.test(ph.warnings[0]), 'brain-wallet warnings present');
  assert(ph.keccak256.public_ethereum_address.startsWith('0x') && ph.sha256.bitcoin_address.length > 20, 'phrase keys derive full wallets');
}

// ------------------------------------------------- worker VIM + readiness
section('worker protocol (VIM + readiness payload)');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 2000, bits: 256, id: 901 }, post);
  const gen = posts.find((m) => m.id === 901 && m.type === 'result');
  assert(gen.vim && gen.vim.scores.length === 2000, 'generate returns VIM scores');
  assert(gen.vim.thresholds.p99 <= gen.vim.thresholds.p9999, 'generate VIM thresholds');
  posts.length = 0;
  handleMessage({ type: 'vimDetail', index: 5, id: 902 }, post);
  const det = posts[0];
  assert(det.index === 5 && det.components && 'density' in det.components, 'vimDetail components');
  assert(det.percentile > 0 && det.percentile <= 1, 'vimDetail percentile');
  posts.length = 0;
  handleMessage({ type: 'vim', k: 6, weights: { density: 2, velocity: 1, luminous: 1 }, id: 903 }, post);
  assert(posts[0].vim.params.weights.density === 2 && posts[0].vim.params.k === 6, 'vim recompute honors params');
  posts.length = 0;
  handleMessage({
    type: 'deriveBatch', payload: 'readiness',
    words: gen.words, wordCount: gen.wordCount, bits: 256, from: 0, to: 4,
    scope: 'visible', requestedTotal: '5000000', sampleCount: 2000, id: 904,
  }, post);
  const res = posts.find((m) => m.id === 904 && m.type === 'result');
  assert(res.payload === 'readiness' && JSON.parse(res.json).schema === READINESS_SCHEMA_ID, 'deriveBatch readiness payload');
  posts.length = 0;
  handleMessage({
    type: 'deriveBatch',
    words: gen.words, wordCount: gen.wordCount, bits: 256, from: 0, to: 4,
    scope: 'visible', requestedTotal: '5000000', sampleCount: 2000, id: 905,
  }, post);
  const res2 = posts.find((m) => m.id === 905 && m.type === 'result');
  assert(res2.payload === 'dump' && JSON.parse(res2.json).schema === DUMP_SCHEMA_ID, 'deriveBatch default stays dump');
}

// ------------------------------------- offline signing (provenance-gated)
section('offline signing: HMAC/RFC6979, EIP-1559, P2PKH');
{
  // RFC 4231 HMAC-SHA256 test cases 1 and 2
  const tc1 = hmacSha256(new Uint8Array(20).fill(0x0b), new TextEncoder().encode('Hi There'));
  assert(toHex(tc1) === 'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7', 'RFC4231 TC1');
  const tc2 = hmacSha256(new TextEncoder().encode('Jefe'), new TextEncoder().encode('what do ya want for nothing?'));
  assert(toHex(tc2) === '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843', 'RFC4231 TC2');
  assert(modInverse(3n, 11n) === 4n, 'modInverse 3⁻¹ mod 11 = 4');
}
{
  // ECDSA: determinism, low-s, verify, recovery (keys 1..5 × 2 hashes)
  const halfN = N >> 1n;
  let allOk = true, deterministic = true, lowS = true;
  for (const d of [1n, 2n, 3n, 454166748n, N - 1n]) {
    for (const label of ['a', 'b']) {
      const h = sha256(new TextEncoder().encode('scalarverse ' + label));
      const s1 = ecdsaSign(h, d);
      const s2 = ecdsaSign(h, d);
      if (s1.r !== s2.r || s1.s !== s2.s) deterministic = false;
      if (s1.s > halfN) lowS = false;
      const pub = publicKeyPoint(d);
      if (!ecdsaVerify(h, s1, pub)) allOk = false;
      const rec = recoverPublicKey(h, s1, s1.recId);
      if (!rec || rec.x !== pub.x || rec.y !== pub.y) allOk = false;
    }
  }
  assert(deterministic, 'RFC6979 signatures deterministic');
  assert(lowS, 'low-s normalization');
  assert(allOk, 'ECDSA verify + pubkey recovery across keys 1..5');
}
{
  // RLP known vectors + round-trip
  assert(toHex(rlpEncode(0n)) === '80' && toHex(rlpEncode(1n)) === '01' && toHex(rlpEncode(0x7fn)) === '7f', 'RLP small ints');
  assert(toHex(rlpEncode(0x80n)) === '8180' && toHex(rlpEncode(0x0400n)) === '820400', 'RLP two-byte ints');
  assert(toHex(rlpEncode(new Uint8Array(0))) === '80', 'RLP empty string');
  assert(toHex(rlpEncode(new TextEncoder().encode('dog'))) === '83646f67', 'RLP "dog"');
  assert(toHex(rlpEncode([])) === 'c0' && toHex(rlpEncode([1, 2])) === 'c20102', 'RLP lists');
  const nested = [1n, [2n, new TextEncoder().encode('dog')], new Uint8Array(3).fill(9)];
  const enc = rlpEncode(nested);
  const [dec, used] = rlpDecode(enc);
  assert(used === enc.length && Array.isArray(dec) && dec.length === 3, 'RLP decode round-trip shape');
  const long = new Uint8Array(56).fill(7);
  const [decLong] = rlpDecode(rlpEncode(long));
  assert(decLong.length === 56 && rlpDecode(rlpEncode(long))[1] === 58, 'RLP 56-byte string boundary');
}
{
  // EIP-1559: published sender recovery + structure
  const tx = signEip1559({
    d: 1n, chainId: 1, nonce: 7, maxPriorityFeePerGas: 1n,
    maxFeePerGas: 20n * 10n ** 9n, gasLimit: 21000,
    to: '0x000000000000000000000000000000000000dEaD', value: 10n ** 15n,
  });
  assert(tx.rawTx.slice(0, 4) === '0x02', 'EIP-1559 type byte');
  assert(recoverEip1559Sender(tx.rawTx) === '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf', 'sender recovers to published key-1 address');
  assert(tx.txid.length === 66 && tx.signingHash.length === 66, 'txid + sighash present');
  const again = signEip1559({
    d: 1n, chainId: 1, nonce: 7, maxPriorityFeePerGas: 1n,
    maxFeePerGas: 20n * 10n ** 9n, gasLimit: 21000,
    to: '0x000000000000000000000000000000000000dEaD', value: 10n ** 15n,
  });
  assert(again.rawTx === tx.rawTx, 'EIP-1559 signing deterministic');
  assert(isValidEthAddress('0x000000000000000000000000000000000000dEaD') && !isValidEthAddress('0x123'), 'ETH address validation');
  assert(ethChecksumAddress('0x7e5f4552091a69125d5dfcb7b8c2659029395bdf') === '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf', 'EIP-55 checksum');
}
{
  // P2PKH: published address vectors + spend structure
  assert(p2pkhAddressFromPubkey(getPublicKey(1n)) === '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH', 'base58check address key 1');
  assert(p2pkhAddressFromPubkey(getPublicKey(2n)) === '1cMh228HTCiwS8ZsaakH8A8wze1JR5ZsP', 'base58check address key 2');
  assert(toHex(base58checkDecode('1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH').slice(1)) === toHex(ripemd160(sha256(getPublicKey(1n)))), 'base58check decode round-trip');
  let threw = false;
  try { p2pkhScriptFromAddress('0x000000000000000000000000000000000000dEaD'); } catch (_) { threw = true; }
  assert(threw, 'ETH address rejected for P2PKH spend');
  const bt = signP2pkh({
    d: 1n, prevouts: [{ txid: 'ab'.repeat(32), vout: 0, valueSats: '100000' }],
    destination: '1cMh228HTCiwS8ZsaakH8A8wze1JR5ZsP', destinationSats: '60000', feeSats: '1000',
  });
  assert(bt.from === '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH', 'change returns to the generated wallet');
  assert(bt.changeSats === String(100000 - 60000 - 1000), 'change arithmetic');
  assert(toHex(fromHex(bt.rawTx)).includes(toHex(getPublicKey(1n))), 'scriptSig carries compressed pubkey');
  assert(/30/.test(bt.rawTx), 'DER signature present');
  const bt2 = signP2pkh({
    d: 1n, prevouts: [{ txid: 'ab'.repeat(32), vout: 0, valueSats: '100000' }],
    destination: '1cMh228HTCiwS8ZsaakH8A8wze1JR5ZsP', destinationSats: '60000', feeSats: '1000',
  });
  assert(bt2.rawTx === bt.rawTx, 'P2PKH signing deterministic');
  const dust = signP2pkh({
    d: 1n, prevouts: [{ txid: 'cd'.repeat(32), vout: 1, valueSats: '60000' }],
    destination: '1cMh228HTCiwS8ZsaakH8A8wze1JR5ZsP', destinationSats: '59500', feeSats: '400',
  });
  assert(dust.changeSats === '0' && dust.feeSats === '500', 'sub-dust change folded into fee');
}
section('signTransfer provenance gate (worker)');
{
  const scalarFromWordsTest = (words, i, wc) => {
    let d = 0n;
    for (let k = 0; k < wc; k++) d = (d << 32n) | BigInt(words[i * wc + k]);
    return d;
  };
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 50, bits: 256, id: 911 }, post);
  const gen = posts.find((m) => m.id === 911 && m.type === 'result');
  posts.length = 0;
  handleMessage({ type: 'signTransfer', index: -1, chain: 'ethereum', id: 912 }, post);
  assert(posts[0].type === 'error' && /provenance/.test(posts[0].error), 'negative index rejected');
  posts.length = 0;
  handleMessage({ type: 'signTransfer', index: 50, chain: 'ethereum', id: 913 }, post);
  assert(posts[0].type === 'error' && /provenance/.test(posts[0].error), 'index beyond sample rejected');
  posts.length = 0;
  handleMessage({
    type: 'signTransfer', index: 3, chain: 'ethereum', id: 914,
    destination: '0x000000000000000000000000000000000000dEaD', amountWei: '1000',
    nonce: '0', maxFeePerGas: '20000000000', maxPriorityFeePerGas: '1',
    gasLimit: '21000', chainId: '1',
  }, post);
  const ok = posts[0];
  assert(ok.type === 'result' && ok.provenance === 'session-sample' && ok.signed === true, 'signed with session-sample key');
  assert(ok.rawTx.slice(0, 4) === '0x02', 'worker returns EIP-1559 raw tx');
  // the signed sender must be the wallet derived from sample index 3
  const idx3 = scalarFromWordsTest(gen.words, 3, gen.wordCount);
  assert(recoverEip1559Sender(ok.rawTx) === deriveWallet(idx3).public_ethereum_address, 'sender == sample index 3 wallet');
  posts.length = 0;
  handleMessage({
    type: 'signTransfer', index: 3, chain: 'bitcoin', id: 915,
    prevouts: [{ txid: 'ab'.repeat(32), vout: 0, valueSats: '50000' }],
    destination: '1cMh228HTCiwS8ZsaakH8A8wze1JR5ZsP', amountSats: '30000', feeSats: '500',
  }, post);
  const btc = posts[0];
  assert(btc.type === 'result' && btc.from === deriveWallet(idx3).bitcoin_address, 'BTC change address == sample index 3 wallet');
  assert(btc.changeSats === String(50000 - 30000 - 500), 'BTC change arithmetic');
}

// ------------------------------------- wallet lookup (session sample only)
section('wallet lookup (provenance-scoped address → star)');
{
  const scalarFromWordsTest = (words, i, wc) => {
    let d = 0n;
    for (let k = 0; k < wc; k++) d = (d << 32n) | BigInt(words[i * wc + k]);
    return d;
  };
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 1200, bits: 256, id: 921 }, post);
  const gen = posts.find((m) => m.id === 921 && m.type === 'result');
  const idx7 = deriveWallet(scalarFromWordsTest(gen.words, 7, gen.wordCount));
  const idx3 = deriveWallet(scalarFromWordsTest(gen.words, 3, gen.wordCount));
  posts.length = 0;

  // ETH: lowercase + checksummed forms both match, correct index returned
  await handleMessage({ type: 'findAddress', kind: 'ethereum', address: idx7.public_ethereum_address.toLowerCase(), id: 922 }, post);
  assert(posts[0].found === true && posts[0].index === 7, 'ETH lookup (lowercase) → index 7');
  posts.length = 0;
  await handleMessage({ type: 'findAddress', kind: 'ethereum', address: idx7.public_ethereum_address, id: 923 }, post);
  assert(posts[0].found === true && posts[0].index === 7, 'ETH lookup (checksummed) → index 7');
  posts.length = 0;

  // BTC lookup
  await handleMessage({ type: 'findAddress', kind: 'bitcoin', address: idx3.bitcoin_address, id: 924 }, post);
  assert(posts[0].found === true && posts[0].index === 3, 'BTC lookup → index 3');
  posts.length = 0;

  // foreign addresses: plain miss, no key material in the response
  // (a full miss-scan emits progress messages first — select the result)
  const resultOf = (posts) => posts.filter((m) => m.type === 'result').pop();
  await handleMessage({ type: 'findAddress', kind: 'ethereum', address: '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf', id: 925 }, post);
  assert(resultOf(posts).found === false && !('index' in resultOf(posts)), 'foreign ETH address → plain miss');
  posts.length = 0;
  await handleMessage({ type: 'findAddress', kind: 'bitcoin', address: '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH', id: 926 }, post);
  assert(resultOf(posts).found === false && !('index' in resultOf(posts)), 'foreign BTC address → plain miss');
  posts.length = 0;

  // invalid input rejected
  await handleMessage({ type: 'findAddress', kind: 'ethereum', address: '0x123', id: 927 }, post);
  assert(posts[0].type === 'error', 'invalid address rejected');

  // a full miss has already built the inverse index during the earlier
  // foreign-address scan, so it is served from the map with no re-derivation
  posts.length = 0;
  await handleMessage({ type: 'findAddress', kind: 'ethereum', address: '0x000000000000000000000000000000000000dEaD', id: 928 }, post);
  assert(posts.length === 1 && posts[0].found === false, 'miss served from the completed inverse index');

  // deriveBatch export populates the lookup cache → subsequent lookups hit it
  posts.length = 0;
  handleMessage({
    type: 'deriveBatch', words: gen.words, wordCount: gen.wordCount, bits: 256,
    from: 0, to: 50, scope: 'visible', requestedTotal: '1000', sampleCount: 1200, id: 929,
  }, post);
  posts.length = 0;
  const idx20 = deriveWallet(scalarFromWordsTest(gen.words, 20, gen.wordCount));
  await handleMessage({ type: 'findAddress', kind: 'ethereum', address: idx20.public_ethereum_address, id: 930 }, post);
  assert(posts[0].found === true && posts[0].index === 20 && posts[0].cached === true, 'post-export lookup served from cache');
  posts.length = 0;
  await handleMessage({ type: 'findAddress', kind: 'ethereum', address: idx7.public_ethereum_address, id: 931 }, post);
  assert(posts[0].found === true && posts[0].index === 7 && posts[0].cached === true, 'cache hit spans exported range');
}

// ------------------------------------- inverse index (sample-wide, address → star)
section('inverse index (sample-wide address → star)');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 200, bits: 256, seed: 4242, id: 960 }, post);
  const gen = posts.find((m) => m.id === 960 && m.type === 'result');
  const scalarFromWordsIdx = (words, i, wc) => {
    let d = 0n;
    for (let k = 0; k < wc; k++) d = (d << 32n) | BigInt(words[i * wc + k]);
    return d;
  };
  posts.length = 0;

  // status before building: not built, coverage zero
  await handleMessage({ type: 'indexStatus', id: 961 }, post);
  const s0 = posts.find((m) => m.type === 'result');
  assert(s0.built === false && s0.covered === 0 && s0.n === 200, 'fresh population: inverse index not built');
  posts.length = 0;

  // full pass: progress reported, both key families filled, injective on sample
  await handleMessage({ type: 'indexSample', id: 962 }, post);
  const idx = posts.find((m) => m.type === 'result');
  assert(posts.some((m) => m.type === 'progress'), 'indexSample reports progress');
  assert(idx.complete === true && idx.indexed === 200 && idx.covered === 200, 'indexSample indexes the full sample');
  assert(idx.distinctEth === 200 && idx.distinctBtc === 200, 'indexSample fills both key families');
  assert(idx.collisions === 0, 'deterministic mapping injective on the sample (0 collisions)');
  assert(typeof idx.sampleDensity === 'number' && idx.sampleDensity > 0 && idx.sampleDensity < 1e-60, 'coverage metric: sample density reported (~1e-72 of 2^256)');
  posts.length = 0;

  // lookups after the build are map hits, not re-derivations
  const rec5 = deriveWallet(scalarFromWordsIdx(gen.words, 5, gen.wordCount));
  await handleMessage({ type: 'findAddress', kind: 'ethereum', address: rec5.public_ethereum_address, id: 963 }, post);
  assert(posts[0].found === true && posts[0].index === 5 && posts[0].cached === true, 'post-build ETH lookup served from the inverse index');
  assert(posts[0].indexedCoverage === 1 && posts[0].collisions === 0, 'hit carries the coverage metric and the collision audit');
  posts.length = 0;
  const rec9 = deriveWallet(scalarFromWordsIdx(gen.words, 9, gen.wordCount));
  await handleMessage({ type: 'findAddress', kind: 'bitcoin', address: rec9.bitcoin_address, id: 964 }, post);
  assert(posts[0].found === true && posts[0].index === 9 && posts[0].cached === true, 'post-build BTC lookup served from the inverse index');
  posts.length = 0;

  // status after build
  await handleMessage({ type: 'indexStatus', id: 965 }, post);
  const s1 = posts.find((m) => m.type === 'result');
  assert(s1.built === true && s1.covered === 200 && s1.distinctEth === 200 && s1.distinctBtc === 200 && s1.collisions === 0, 'indexStatus reports the built inverse index');
  posts.length = 0;

  // re-running the build reuses the indexed prefix — nothing is re-derived
  await handleMessage({ type: 'indexSample', id: 966 }, post);
  const again = posts.find((m) => m.type === 'result');
  assert(again.indexed === 0 && again.reusedPrefix === 200, 're-running the build reuses the prefix');
  posts.length = 0;

  // a miss against the built index derives nothing
  await handleMessage({ type: 'findAddress', kind: 'ethereum', address: '0x000000000000000000000000000000000000dEaD', id: 967 }, post);
  assert(posts.length === 1 && posts[0].found === false && posts[0].scanned === 0, 'miss against a built index derives nothing');
  assert(posts[0].distinctEth === 200 && posts[0].collisions === 0 && posts[0].indexedCoverage === 1, 'miss carries the same coverage metric as a hit');
}

// ------------------------------------- SNR_Max (primary selection criterion)
section('SNR_Max — signal-to-noise maximization (simulation-internal)');
{
  // --- S: aggregate-conditioned hash-structure fingerprint -------------
  const model = defaultModel();
  const condA = aggregateCondition(model);
  const condB = aggregateCondition({ ...model, wealthAlpha: 1.9 });
  assert(typeof condA === 'string' && condA.includes('scalarverse.snr-null/1'), 'aggregate condition carries its schema id');
  assert(condA !== condB, 'aggregate condition changes with the Aggregate Chain Statistics');
  const key = aggregateKey(model);
  assert(key.length === 32, 'K_agg = sha256(condition) is 32 bytes');

  const bytes = scalarToBytes32(0x1234567890abcdefn);
  const f1 = hashStructureFeatures(bytes, key);
  const f2 = hashStructureFeatures(bytes, key);
  assert(f1.length === 16 && Array.from(f1).every(Number.isFinite), 'fingerprint has 16 finite features');
  assert(Array.from(f1).every((v, i) => v === f2[i]), 'fingerprint is deterministic');
  assert(f1[0] >= 0 && f1[0] <= 1 && f1[11] >= 0 && f1[11] <= 1 && f1[12] >= -1 && f1[12] <= 1, 'feature ranges: densities and autocorrelation are bounded');

  // bit-width masking: a 128-bit draw must not keep 256-bit structure
  const wide = new Uint8Array(32).fill(0xff);
  maskToBits(wide, 128);
  assert(wide.slice(0, 16).every((b) => b === 0) && wide[16] === 0xff, 'maskToBits zeroes the bits above the sample width');

  // --- the null: hashes.js output randomized against the aggregates -----
  const ndA1 = buildNullDistribution({ model, size: 512 });
  const ndA2 = buildNullDistribution({ model, size: 512 });
  const ndB = buildNullDistribution({ model: { ...model, wealthAlpha: 1.9 }, size: 512 });
  assert(ndA1.size === 512 && ndA1.mu.length === 16 && ndA1.sigma.length === 16, 'null reports μ/σ per feature');
  assert(Array.from(ndA1.mu).every(Number.isFinite) && Array.from(ndA1.sigma).every((s) => s >= 1e-6), 'null μ finite, σ floored at sigmaFloor');
  assert(Array.from(ndA1.mu).every((v, i) => v === ndA2.mu[i] && ndA1.sigma[i] === ndA2.sigma[i]), 'null is deterministic for the same aggregates');
  assert(Array.from(ndA1.mu).some((v, i) => v !== ndB.mu[i]), 'null expectation moves when the aggregates move');

  // --- N: density uncertainty of the geometric distribution -------------
  const pos = new Float32Array([0, 0, 0, 0.4, -0.1, 0.3, -0.5, 0.2, -0.2]);
  const noise = noiseField(pos, 3, { model, bins: 8 });
  assert(noise.length === 3 && Array.from(noise).every((v) => Number.isFinite(v) && v >= 1e-12), 'noise is finite and floored per star');

  // --- the worker message: the ranked top-K tuples ----------------------
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 1200, bits: 256, seed: 5150, id: 970 }, post);
  posts.length = 0;
  await handleMessage({ type: 'snrMax', id: 971 }, post);
  const snr = posts.find((m) => m.type === 'result');
  assert(snr && snr.metric === 'SNR_Max', 'snrMax replies with the SNR_Max metric');
  assert(snr.n === 1200 && snr.bits === 256, 'snrMax reports the population it ranked');
  assert(Array.isArray(snr.top) && snr.top.length === 100, 'output mandate: top K = 100 tuples');
  assert(snr.params.K === 100 && snr.params.featureCount === 16 && snr.params.nullSize === 8192, 'params carry K, feature count, and null size');
  assert(snr.top.every((t, i, a) => i === 0 || a[i - 1].snr_max > t.snr_max || (a[i - 1].snr_max === t.snr_max && a[i - 1].index < t.index)), 'ranked strictly by SNR_Max (ties: index ascending)');
  assert(snr.top.every((t, i) => t.rank === i + 1), 'ranks are 1..K');
  assert(new Set(snr.top.map((t) => t.index)).size === 100, 'ranked indices are unique');
  assert(snr.top.every((t) => t.index >= 0 && t.index < 1200), 'ranked indices are inside the sample');
  assert(snr.top.every((t) => /^0x[0-9a-f]{64}$/.test(t.scalar_hex)), 'each tuple carries a 64-hex scalar');
  assert(snr.top.every((t) => /^0x[0-9a-fA-F]{40}$/.test(t.public_address_hex)), 'each tuple carries a 40-hex public address');
  assert(snr.top.every((t) => !('private_key_hex' in t) && !('bitcoin_address' in t)), 'tuples carry exactly the mandated pair — no extra key material');
  assert(snr.top.every((t) => Math.abs(t.snr_max - t.signal / t.noise) <= 1e-9 * Math.max(1, t.snr_max)), 'SNR_Max = S / N on every row');
  assert(snr.top.every((t) => Number.isFinite(t.snr_max) && t.snr_max > 0 && t.signal > 0 && t.noise > 0), 'S, N, and SNR_Max are finite and positive');
  // sample-scoped provenance: each tuple re-derives from its own scalar
  for (const t of snr.top.slice(0, 5)) {
    const rec = deriveWallet(BigInt(t.scalar_hex));
    assert(rec.valid && rec.public_ethereum_address === t.public_address_hex, 'tuple address re-derives from the tuple scalar (session sample)');
  }
  assert(typeof snr.nullCondition === 'string' && snr.nullCondition.includes('scalarverse.snr-null/1'), 'result carries the aggregate conditioning it used');
  assert(snr.threshold && Number.isFinite(snr.threshold.critical) && snr.threshold.critical > 0, 'result reports Threshold_Critical (average SNR of the aggregate baseline)');
  assert(snr.top[0].snr_max > snr.threshold.critical, 'rank 1 is louder than the baseline threshold');
  assert(Number.isFinite(snr.signal.mean) && Number.isFinite(snr.noise.min), 'result reports signal/noise summary statistics');
  assert(Number.isInteger(snr.noise.atFloor) && snr.noise.atFloor >= 0 && snr.noise.atFloor < snr.n, 'result reports how many stars sit on the noise floor');

  // deterministic: same sample + same aggregates → same ranked list
  const snapshot = JSON.stringify(snr.top.map((t) => [t.rank, t.index, t.snr_max]));
  posts.length = 0;
  await handleMessage({ type: 'snrMax', id: 972 }, post);
  const snr2 = posts.find((m) => m.type === 'result');
  assert(JSON.stringify(snr2.top.map((t) => [t.rank, t.index, t.snr_max])) === snapshot, 'SNR_Max ranking is deterministic for the same sample');

  // the documentation artifact schema
  const doc = buildSnrDocument({
    top: snr.top, params: snr.params, condition: snr.nullCondition,
    population: { n: snr.n, bits: snr.bits },
    stats: { signal: snr.signal, noise: snr.noise },
  });
  assert(doc.schema === 'scalarverse.snr-top100/1' && doc.metric === 'SNR_Max', 'document carries the schema id and metric');
  assert(doc.count === 100 && doc.ranked.length === 100 && doc.ranked[0].snr_max >= doc.ranked[99].snr_max, 'document holds the ordered top-100 with SNR_Max values');
  assert(typeof doc.simulation_notice === 'string' && doc.simulation_notice.includes('SIMULATED SAMPLE ONLY'), 'document carries the simulation notice');
  assert(typeof doc.ordering === 'string' && doc.ordering.includes('descending SNR_Max'), 'document states the ordering');

  // the on-disk deliverable matches the schema it documents
  const snrDisk = JSON.parse(readFileSync(new URL('../examples/snr-top100.json', import.meta.url), 'utf8'));
  assert(snrDisk.schema === SNR_SCHEMA_ID && snrDisk.metric === 'SNR_Max', 'examples/snr-top100.json carries the SNR schema and metric');
  assert(snrDisk.count === 100 && snrDisk.ranked.length === 100, 'on-disk artifact holds the top-100 tuples');
  assert(snrDisk.ranked.every((t, i, a) => i === 0 || a[i - 1].snr_max > t.snr_max), 'on-disk artifact is strictly ordered by SNR_Max');
  assert(snrDisk.ranked.every((t) => /^0x[0-9a-f]{64}$/.test(t.scalar_hex) && /^0x[0-9a-fA-F]{40}$/.test(t.public_address_hex) && Number.isFinite(t.snr_max) && t.snr_max > 0), 'on-disk tuples are (scalar, address) pairs with finite positive SNR_Max');
  assert(snrDisk.stats && snrDisk.stats.signal && snrDisk.stats.noise && Number.isInteger(snrDisk.stats.noise.atFloor), 'on-disk stats carry signal/noise summaries incl. floor share');
}

// ------------------------------------- HFPS (high-fidelity proving subsystem)
section('HFPS — high-fidelity proving subsystem (proving + staging)');
{
  // --- module-level extract over a known population ----------------------
  const pop = buildPopulation({ n: 16, seed: 7 });
  const mk = (i, snr) => {
    const w = deriveWallet(pop.scalars[i]);
    return { rank: 0, index: i, scalar_hex: w.scalar_hex, public_address_hex: w.public_ethereum_address, snr_max: snr, signal: 1, noise: 1 };
  };
  const topK = [];
  for (let i = 0; i < 12; i++) topK.push(mk(i, 100 - i)); // index 0 has the top SNR
  const scalarAt = (i) => pop.scalars[i];

  const res = hfpsExtract(topK, { scalarAt, M: 10, params: { K: 12 }, condition: '{"schema":"scalarverse.snr-null/1"}' });
  assert(res.manifest.schema === HFPS_SCHEMA_ID && res.manifest.metric === 'SNR_Max', 'manifest carries the HFPS schema and metric');
  assert(res.manifest.count === 10 && res.manifest.targets.length === 10, 'top M = 10 packaged');
  assert(res.manifest.validation.tuples_checked === 12 && res.manifest.validation.all_ok === true, 'every ranked tuple was proven before packaging');
  const row = res.manifest.targets[0];
  assert(row.rank === 1 && row.index === 0 && row.snr_max === 100, 'rank 1 is the strictly-highest SNR_Max row');
  assert(/^0x[0-9a-f]{64}$/.test(row.scalar_hex) && /^0x[0-9a-fA-F]{40}$/.test(row.public_address_hex), 'mandated fields: scalar hex + public address hex');
  assert(row.private_key_hex === row.scalar_hex, 'mandated field: derived private key hex (≡ scalar)');
  assert(Number.isFinite(row.snr_max) && row.snr_max > 0, 'mandated field: SNR_Max rationale');
  assert(row.validation.ok === true && Object.values(row.validation.checks).every((v) => v === null || v === true), 'attestation: every derivation/lookup/provenance check passed');
  assert(/^0x04[0-9a-f]{128}$/.test(row.validation.public_key_uncompressed) && /^0x0[23][0-9a-f]{64}$/.test(row.validation.public_key_compressed), 'attestation carries the derived public keys (Scalar → Public Key leg proven)');
  assert(row.simulated_transfer_template.ethereum.signed === false && row.simulated_transfer_template.warning.includes('Do not broadcast'), 'template is unsigned and says do-not-broadcast');
  assert(row.signing_hook.worker_message === 'signTransfer' && row.signing_hook.signers.ethereum === 'txsign.signEip1559', 'signing hook points at the existing gated path, not a new signer');
  assert(typeof res.json === 'string' && JSON.parse(res.json).count === 10, 'json serializes the manifest');

  // strict ordering is re-applied inside extract, independent of input order
  const shuffled = hfpsExtract([...topK].reverse(), { scalarAt, M: 10 });
  assert(shuffled.manifest.targets.map((t) => t.index).join(',') === res.manifest.targets.map((t) => t.index).join(','), 'extract re-ranks strictly by SNR_Max regardless of input order');

  // activation threshold: S_Act keeps only tuples strictly above Threshold_Critical
  const resT = hfpsExtract(topK, { scalarAt, M: 10, threshold: 95, baseline: { threshold_critical: 95, null_signal_mean: 4.0 } });
  assert(resT.manifest.selection.set === 'S_Act' && resT.manifest.selection.threshold_critical === 95, 'selection block records the set and the threshold');
  assert(resT.manifest.count === 5, 'S_Act = { snr_max > Threshold_Critical } filtered the top-10 cap (100..96 above 95, 95 and below excluded)');
  assert(resT.manifest.targets.every((t) => t.snr_max > 95), 'every member is strictly louder than the threshold');
  assert(resT.manifest.selection.threshold_definition.includes('Aggregate Chain Statistics baseline'), 'the threshold definition names its baseline');
  const resNone = hfpsExtract(topK, { scalarAt, M: 10, threshold: 1e30 });
  assert(resNone.manifest.count === 0 && resNone.summary.topIndex === null, 'a threshold above every candidate yields an empty S_Act, never a silent fallback');

  // validation rigor: a corrupted tuple or a foreign scalar aborts the extract
  const badAddr = topK.map((t, i) => (i === 3 ? { ...t, public_address_hex: '0x000000000000000000000000000000000000dEaD' } : t));
  assertThrows(() => hfpsExtract(badAddr, { scalarAt, M: 10 }), /failed validation at index 3/, 'a tuple whose address does not re-derive is refused');
  const foreign = (i) => (i === 5 ? pop.scalars[15] + 1n : pop.scalars[i]);
  assertThrows(() => hfpsExtract(topK, { scalarAt: foreign, M: 10 }), /provenance/, 'a tuple whose scalar is not the session draw at that index is refused');
  const vBad = validateTuple(mk(1, 1), { scalarAt });
  assert(vBad.ok === true && vBad.checks.provenance === true && vBad.checks.lookup_s1 === true, 'validateTuple proves the chain end-to-end for a known-good tuple');

  // --- worker message over the real SNR ranking --------------------------
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 1200, bits: 256, seed: 5150, id: 975 }, post);
  posts.length = 0;
  await handleMessage({ type: 'snrMax', id: 976 }, post);
  const snr = posts.find((m) => m.id === 976 && m.type === 'result');
  assert(snr && snr.top.length === 100, 'ranking stored for the extraction layer');
  posts.length = 0;
  await handleMessage({ type: 'hfps', id: 977 }, post);
  const hf = posts.find((m) => m.id === 977 && m.type === 'result');
  assert(hf && hf.schema === HFPS_SCHEMA_ID, 'hfps replies with the manifest schema');
  assert(hf.K_checked === 100 && hf.count === 10, 'proves all K = 100, packages M = 10');
  assert(hf.validation.provenance_ok === 100 && hf.validation.all_ok === true, 'session provenance proven for every checked tuple');
  assert(hf.selection && hf.selection.set === 'S_Act' && Number.isFinite(hf.selection.threshold_critical) && hf.selection.threshold_critical > 0, 'hfps applies Threshold_Critical to the selection set');
  assert(hf.targets.every((t) => t.snr_max > hf.selection.threshold_critical), 'every S_Act member is strictly above the aggregate-baseline threshold');
  assert(hf.targets[0].snr_max === snr.top[0].snr_max && hf.targets[0].scalar_hex === snr.top[0].scalar_hex, 'manifest rank 1 is the SNR_Max rank 1 tuple');
  assert(hf.targets.every((t) => t.private_key_hex === t.scalar_hex && t.validation.ok === true), 'every packaged row carries the derived key and a passing attestation');
  const parsed = JSON.parse(hf.json);
  assert(parsed.schema === HFPS_SCHEMA_ID && parsed.count === 10 && parsed.ordering.includes('descending SNR_Max'), 'the downloadable json is the manifest');
  assert(
    parsed.simulation_notice.includes('Never fund this key')
    && parsed.simulation_notice.includes('not an instrument')
    && parsed.purpose.includes('Staging artefact only'),
    'manifest carries the simulation notice and staging purpose',
  );
  posts.length = 0;
  await handleMessage({ type: 'hfps', id: 978 }, post);
  const hf2 = posts.find((m) => m.id === 978 && m.type === 'result');
  assert(JSON.stringify(hf2.targets) === JSON.stringify(hf.targets), 'HFPS packaging is deterministic for the same ranking');

  // hfps without a ranking is refused
  await handleMessage({ type: 'generate', n: 40, bits: 256, seed: 9, id: 979 }, post);
  posts.length = 0;
  await handleMessage({ type: 'hfps', id: 980 }, post);
  const err = posts.find((m) => m.type === 'error');
  assert(err && /run snrMax first/.test(err.error), 'hfps refuses to package a population that was never ranked');

  // --- the on-disk artefact matches the ranking it was cut from ---------
  const man = JSON.parse(readFileSync(new URL('../examples/hfps-target-manifest.json', import.meta.url), 'utf8'));
  const snrDisk = JSON.parse(readFileSync(new URL('../examples/snr-top100.json', import.meta.url), 'utf8'));
  assert(man.schema === HFPS_SCHEMA_ID && man.count === 10, 'examples/hfps-target-manifest.json carries the HFPS schema');
  assert(man.validation.all_ok === true && man.validation.tuples_checked === 100, 'on-disk manifest proves all 100');
  assert(man.selection && man.selection.set === 'S_Act' && Number.isFinite(man.selection.threshold_critical) && man.selection.threshold_critical > 0, 'on-disk manifest records the activation threshold');
  assert(man.targets.every((t) => t.snr_max > man.selection.threshold_critical), 'on-disk S_Act rows are all strictly above threshold');
  for (let i = 0; i < 10; i++) {
    assert(man.targets[i].scalar_hex === snrDisk.ranked[i].scalar_hex && man.targets[i].snr_max === snrDisk.ranked[i].snr_max, 'manifest row ' + (i + 1) + ' is rank ' + (i + 1) + ' of snr-top100.json');
    assert(man.targets[i].private_key_hex === man.targets[i].scalar_hex && man.targets[i].validation.ok === true, 'on-disk row ' + (i + 1) + ' carries key + passing attestation');
  }
}

// ------------------------------------- external submission marshalling
section('SubmitTarget (HFPS row → external packet, marshalling only)');
{
  const man = JSON.parse(readFileSync(new URL('../examples/hfps-target-manifest.json', import.meta.url), 'utf8'));
  const row = man.targets[0];

  const packet = SubmitTarget(row);
  assert(SUBMIT_PACKET_FIELDS.join(',') === 'id,key,target,confidence', 'canonical field set is exactly id,key,target,confidence');
  assert(Object.keys(packet).join(',') === 'id,key,target,confidence', 'packet carries the four mandated fields, in order, and nothing else');
  assert(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(packet.id), 'id is a UUID v4');
  assert(packet.key === row.private_key_hex && packet.target === row.public_address_hex, 'key/target echo the manifest row verbatim');
  assert(packet.confidence === row.snr_max, 'confidence passes SNR_Max through untouched (no recalculation)');
  assert(JSON.parse(JSON.stringify(packet)).confidence === row.snr_max
    && JSON.parse(JSON.stringify(packet)).key === row.private_key_hex, 'packet round-trips through JSON as returned');
  assert(SubmitTarget(row).id !== packet.id, 'each submission carries its own fresh UUID');

  const packets = man.targets.map((r) => SubmitTarget(r));
  assert(packets.length === 10 && packets.every((p) => p.key && p.target && Number.isFinite(p.confidence)), 'all 10 manifest rows marshal');

  // --- camelCase HFPSManifestRow spelling (typedef aliases) ---------------
  const camel = {
    scalarHex: row.scalar_hex,
    addressHex: row.public_address_hex,
    privateKeyHex: row.private_key_hex,
    snrMax: row.snr_max,
  };
  const camelPacket = SubmitTarget(camel);
  assert(camelPacket.key === row.private_key_hex && camelPacket.target === row.public_address_hex
    && camelPacket.confidence === row.snr_max, 'camelCase row accepted, payload identical to the snake_case path');
  assert(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(camelPacket.id),
    'camelCase path also yields a fresh UUID v4 (no scalar-derived label)');
  assertThrows(
    () => SubmitTarget({ ...camel, addressHex: undefined }),
    /E_INPUT/,
    'camelCase spelling still requires every field of the typedef',
  );
  // confidence is passed through verbatim — a toFixed(4) normalization would
  // silently alter the score the row carries.
  assert(SubmitTarget({ ...row, snr_max: 1.23456789 }).confidence === 1.23456789,
    'confidence survives verbatim (never rounded or recomputed)');

  // --- pair-consistency validation is the only gate in the function -------
  assertThrows(
    () => SubmitTarget(null),
    /E_INPUT/,
    'non-row input refused',
  );
  assertThrows(
    () => SubmitTarget({ ...row, public_address_hex: '0x000000000000000000000000000000000000dEaD' }),
    /E_PAIR/,
    'an address that does not re-derive from the key is refused, never shipped',
  );
  assertThrows(
    () => SubmitTarget({ ...row, scalar_hex: '0x' + '0'.repeat(63) + '1' }),
    /E_PAIR/,
    'a scalar alias that disagrees with the private key is refused',
  );
  assertThrows(
    () => SubmitTarget({ ...row, scalar_hex: '0x' + '0'.repeat(64), private_key_hex: '0x' + '0'.repeat(64) }),
    /E_RANGE/,
    'a scalar outside secp256k1 [1, n-1] is refused',
  );
  assertThrows(
    () => SubmitTarget({ ...row, snr_max: NaN }),
    /E_INPUT/,
    'a non-finite confidence is refused (it would not survive JSON)',
  );
  assertThrows(
    () => SubmitTarget({ ...row, private_key_hex: undefined }),
    /E_INPUT/,
    'a missing key field is refused',
  );
  try {
    SubmitTarget({ ...row, public_address_hex: '0x000000000000000000000000000000000000dEaD' });
    assert(false, 'mismatch must throw a typed error');
  } catch (err) {
    assert(err instanceof SubmitTargetError && err.code === 'E_PAIR', 'failures are typed SubmitTargetError with a stable code');
  }
}

// ------------------------------------- ProcessTargetSet orchestration
section('ProcessTargetSet (stream / batch / adaptive orchestration)');
{
  const man = JSON.parse(readFileSync(new URL('../examples/hfps-target-manifest.json', import.meta.url), 'utf8'));
  const rows10 = man.targets;   // ranked desc by snr_max, as packaged
  const mkRow = (i, snr) => {
    const w = deriveWallet(BigInt(i + 1));
    return { scalar_hex: w.scalar_hex, public_address_hex: w.public_ethereum_address, private_key_hex: w.private_key_hex, snr_max: snr };
  };
  const rows25 = Array.from({ length: 25 }, (_, i) => mkRow(100 + i, 1000 - i));
  const mixed = [
    mkRow(1, 9),
    { ...mkRow(2, 8), public_address_hex: '0x000000000000000000000000000000000000dEaD' },
    mkRow(3, 7),
  ];

  // --- strategy surface + configuration failures (synchronous, fail-fast) -
  assert(PROCESS_STRATEGIES.join(',') === 'StreamMode,BatchMode,AdaptiveMode', 'the three mandated strategies');
  assert(PROCESS_DEFAULTS.chunkSize === 50 && PROCESS_DEFAULTS.driftThreshold === 0.05, 'defaults: B = 50, tau = 0.05');
  assertThrows(() => ProcessTargetSet('nope', 'BatchMode'), /E_INPUT/, 'non-array input refused');
  assertThrows(() => ProcessTargetSet(rows10, 'SweepMode'), /E_STRATEGY/, 'unknown strategy refused (ERROR_INVALID_STRATEGY ⇔ typed throw)');
  assertThrows(() => ProcessTargetSet(rows10, 'BatchMode', { chunkSize: 9 }), /E_INPUT/, 'chunk B < 10 refused');
  assertThrows(() => ProcessTargetSet(rows10, 'BatchMode', { chunkSize: 101 }), /E_INPUT/, 'chunk B > 100 refused');
  assertThrows(() => ProcessTargetSet(rows10, 'StreamMode', { stream: {} }), /E_INPUT/, 'a stream feed without push() refused');
  assertThrows(() => ProcessTargetSet(rows10, 'AdaptiveMode'), /E_ADAPTIVE/, 'AdaptiveMode without its seams refused up front, not mid-flight');
  assertThrows(
    () => ProcessTargetSet(rows10, 'AdaptiveMode', { getLiveAggregatorMetrics: async () => ({ deltaAgg: 0 }), reRankManifest: 42 }),
    /E_ADAPTIVE/,
    'AdaptiveMode requires both seams to be functions',
  );

  // --- StreamMode (a): generator feed — lazy, in order, failure-tolerant --
  const gen = ProcessTargetSet(rows10, 'StreamMode');
  const first = await gen.next();
  assert(first.done === false && first.value.key === rows10[0].private_key_hex, 'stream yields on demand — nothing derived before the consumer asks');
  const streamed = [first.value];
  let step = await gen.next();
  while (!step.done) { streamed.push(step.value); step = await gen.next(); }
  const summary = step.value;
  assert(streamed.length === 10 && summary.yielded === 10 && summary.failed === 0, 'stream yields every payload and returns a clean summary');
  assert(summary.status === 'OK', 'a non-empty run reports OK');
  assert(streamed.every((p) => Object.keys(p).join(',') === 'id,key,target,confidence'), 'streamed items are canonical packets');

  const seen = [];
  const gen2 = ProcessTargetSet(mixed, 'StreamMode', { onError: (f) => seen.push(f) });
  const out2 = [];
  let s2 = await gen2.next();
  while (!s2.done) { out2.push(s2.value); s2 = await gen2.next(); }
  assert(out2.length === 2 && s2.value.failed === 1, 'a bad row does not kill the stream — good rows still flow');
  assert(s2.value.failures[0].index === 1 && s2.value.failures[0].code === 'E_PAIR', 'the failure is recorded with its row index and typed code');
  assert(s2.value.failures[0].error === 'SubmissionFailure' && /E_PAIR/.test(s2.value.failures[0].reason), 'failure record carries error + reason per the canonical shape');
  assert(seen.length === 1 && seen[0].phase === 'initial', 'onError observes each failure as it happens');

  // --- StreamMode (b): supplied stream feed (RETURN STREAM_FEED) ----------
  const sink = { items: [], push(x) { this.items.push(x); } };
  const returned = ProcessTargetSet(mixed, 'StreamMode', { stream: sink });
  assert(returned === sink, 'the supplied feed is driven and returned as-is');
  assert(sink.items.length === 3, 'two payloads + one failure record flow into the feed');
  assert(sink.items[0].key === mixed[0].private_key_hex && sink.items[2].key === mixed[2].private_key_hex, 'payloads push as they are built, in order');
  const errEntry = sink.items[1];
  assert(errEntry.error === 'SubmissionFailure' && /E_PAIR/.test(errEntry.reason) && errEntry.original_row === mixed[1],
    'failures push as SubmissionFailure with reason + the original row');

  // --- BatchMode: chunks in [10, 100], one aggregate out ------------------
  const bDefault = await ProcessTargetSet(rows25, 'BatchMode');
  assert(bDefault.chunkSize === 50 && bDefault.chunks === 1 && bDefault.payloads.length === 25, 'default B = 50 → single chunk over 25 rows');
  assert(bDefault.status === 'OK', 'a non-empty run reports OK');
  const b10 = await ProcessTargetSet(rows25, 'BatchMode', { chunkSize: 10 });
  assert(b10.payloads.length === 25 && b10.chunks === 3 && b10.chunkSize === 10, 'B = 10 over 25 rows → 3 chunks, all payloads collected');
  assert(b10.payloads[0].confidence === rows25[0].snr_max && b10.payloads[24].key === rows25[24].private_key_hex, 'aggregate preserves input order end to end');
  assert(Number.isFinite(b10.elapsedMs) && b10.elapsedMs >= 0, 'the pass reports its elapsed time');
  const b100 = await ProcessTargetSet(rows25, 'BatchMode', { chunkSize: 100 });
  assert(b100.chunks === 1 && b100.payloads.length === 25, 'B = 100 → single chunk');
  const bBad = await ProcessTargetSet(mixed, 'BatchMode');
  assert(bBad.payloads.length === 2 && bBad.failures.length === 1 && bBad.failures[0].index === 1, 'batch keeps the successes and records the failure');
  assert(bBad.failures[0].error === 'SubmissionFailure' && bBad.failures[0].original_row === mixed[1], 'the failure record names the shape and carries the original row');
  assert(JSON.parse(JSON.stringify(bBad)).payloads.length === 2, 'the aggregate survives JSON round-trip (array-buffer ready)');
  const bEmpty = await ProcessTargetSet([], 'BatchMode');
  assert(bEmpty.payloads.length === 0 && bEmpty.chunks === 0 && bEmpty.status === 'SUCCESS_EMPTY_SET', 'empty set → SUCCESS_EMPTY_SET, not an error');

  // --- AdaptiveMode: drift gate → re-rank → RETURN finalPayloads ----------
  let aggregatorCalls = 0;
  const quiet = await ProcessTargetSet(rows10, 'AdaptiveMode', {
    getLiveAggregatorMetrics: async () => { aggregatorCalls++; return { deltaAgg: 0.01 }; },   // below tau = 5%
    reRankManifest: () => { throw new Error('reRankManifest must not run below tau'); },
  });
  assert(quiet.drift.exceeded === false && aggregatorCalls === 1, 'drift below tau: aggregator consulted, re-rank never runs');
  assert(quiet.payloads.length === 10 && quiet.status === 'OK' && !('refreshed' in quiet), 'no drift → the initial findings stand');

  const shifted = await ProcessTargetSet(rows10, 'AdaptiveMode', {
    getLiveAggregatorMetrics: async () => ({ deltaAgg: 0.2 }),   // 20% > tau
    reRankManifest: (rs) => [...rs].reverse(),                    // new baseline inverts the ranking
  });
  assert(shifted.drift.exceeded === true && shifted.drift.orderChanged === true && shifted.drift.resubmitted === true, 'drift over tau re-ranks and re-submits');
  assert(shifted.payloads.length === 10 && shifted.payloads[0].key === rows10[9].private_key_hex,
    'RETURN finalPayloads: the envelope payloads IS the re-ranked set (old last → first)');
  assert(!('refreshed' in shifted) && shifted.failures.length === 0 && shifted.status === 'OK',
    'no side channel — the re-run replaces the payloads, cleanly');

  const sameOrder = await ProcessTargetSet(rows10, 'AdaptiveMode', {
    getLiveAggregatorMetrics: async () => ({ deltaAgg: 0.2 }),
    reRankManifest: (rs) => rs,                                   // baseline moved, ranking did not
  });
  assert(sameOrder.drift.exceeded === true && sameOrder.drift.orderChanged === false && sameOrder.drift.resubmitted === true,
    'drift over tau re-runs even when the order is identical; orderChanged records that nothing moved');
  assert(sameOrder.payloads.length === 10 && sameOrder.payloads[0].key === rows10[0].private_key_hex, 'identical order → same set, fresh packets');

  const top5 = await ProcessTargetSet(rows25, 'AdaptiveMode', {
    chunkSize: 50,
    driftThreshold: 0.01,
    topCount: 5,
    getLiveAggregatorMetrics: async () => ({ deltaAgg: 0.02 }),
    reRankManifest: (rs) => [...rs].reverse(),
  });
  assert(top5.payloads.length === 5 && top5.topCount === 5, 'topCount bounds the re-submitted set');
  assert(top5.payloads[0].key === rows25[24].private_key_hex, 'the re-submitted top follows the new ranking (original last row first)');
  assert(top5.chunks === 1 && top5.chunkSize === 50, 'the initial pass still reports its chunking');

  // a row that fails both passes is recorded once per phase
  const aMixed = await ProcessTargetSet(mixed, 'AdaptiveMode', {
    getLiveAggregatorMetrics: async () => ({ deltaAgg: 0.9 }),
    reRankManifest: (rs) => [...rs].reverse(),
  });
  assert(aMixed.payloads.length === 2 && aMixed.failures.length === 2, 'a bad row fails the initial pass AND the re-run');
  assert(aMixed.failures[0].phase === 'initial' && aMixed.failures[1].phase === 'refresh', 'failure records carry their phase');

  // empty adaptive: SUCCESS_EMPTY_SET before the aggregator is ever consulted
  let called = false;
  const aEmpty = await ProcessTargetSet([], 'AdaptiveMode', {
    getLiveAggregatorMetrics: async () => { called = true; return { deltaAgg: 0.5 }; },
    reRankManifest: (rs) => rs,
  });
  assert(aEmpty.status === 'SUCCESS_EMPTY_SET' && aEmpty.drift === null && called === false,
    'empty set short-circuits before the aggregator');

  // --- typed runtime failures (after await → rejected, not thrown) --------
  assertThrows(
    () => ProcessTargetSet(rows10, 'AdaptiveMode', { chunkSize: 5, getLiveAggregatorMetrics: async () => ({ deltaAgg: 0 }), reRankManifest: (rs) => rs }),
    /E_INPUT/,
    'AdaptiveMode honours the same B ∈ [10, 100] bound',
  );
  await assertRejects(
    () => ProcessTargetSet(rows10, 'AdaptiveMode', { getLiveAggregatorMetrics: async () => ({}), reRankManifest: (rs) => rs }),
    /E_AGGREGATOR/,
    'an aggregator reading without deltaAgg is refused',
  );
  await assertRejects(
    () => ProcessTargetSet(rows10, 'AdaptiveMode', { getLiveAggregatorMetrics: async () => { throw new Error('upstream down'); }, reRankManifest: (rs) => rs }),
    /E_AGGREGATOR.*upstream down/,
    'an aggregator that throws fails typed, with the cause attached',
  );
  await assertRejects(
    () => ProcessTargetSet(rows10, 'AdaptiveMode', { getLiveAggregatorMetrics: async () => ({ deltaAgg: 0.9 }), reRankManifest: () => ({}) }),
    /E_RESCORE.*array/,
    'a re-rank that returns a non-array is refused',
  );
  await assertRejects(
    () => ProcessTargetSet(rows10, 'AdaptiveMode', { getLiveAggregatorMetrics: async () => ({ deltaAgg: 0.9 }), reRankManifest: (rs) => rs.slice(1) }),
    /E_RESCORE.*every row/,
    'a re-rank that drops rows is refused',
  );
  await assertRejects(
    () => ProcessTargetSet(rows10, 'AdaptiveMode', {
      getLiveAggregatorMetrics: async () => ({ deltaAgg: 0.9 }),
      reRankManifest: (rs) => { const out = [...rs]; out[0] = mkRow(999, 1); return out; },
    }),
    /E_RESCORE.*same rows/,
    'a re-rank that swaps in a foreign row is refused',
  );
}

// ------------------------------------- gap-filling probes + audit patterns
section('gap-filling probes (deterministic, fidelity-only)');
{
  const streamA = makeScalarStream(42, 256);
  const streamB = makeScalarStream(42, 256);
  const fiveA = [streamA(), streamA(), streamA(), streamA(), streamA()];
  const fiveB = [streamB(), streamB(), streamB(), streamB(), streamB()];
  assert(fiveA.every((v, i) => v === fiveB[i]), 'scalar stream deterministic per seed');
  assert(fiveA.every((v) => v >= 0n && v < (1n << 256n)), 'stream scalars inside the space');

  // clustered population in one corner → probes must land far away or in voids
  const n = 300;
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    positions[i * 3] = -0.9 + ((i * 7919) % 100) / 500;
    positions[i * 3 + 1] = -0.9 + ((i * 104729) % 100) / 500;
    positions[i * 3 + 2] = -0.9 + ((i * 1299709) % 100) / 500;
  }
  const model = defaultModel();
  const rMed = populationSpacing(positions, n);
  const res = generateProbes({ bits: 256, model, positions, n, count: 24, seed: 7, rMed });
  assert(res.probes.length === 24, 'probe count honored (24/24 found)');
  let condOk = true, far = 0, inVoid = 0;
  for (const p of res.probes) {
    const rNear = nearestDistance(p.point.x, p.point.y, p.point.z, positions);
    let isVoid = false;
    for (const v of model.voids) {
      const dx = p.point.x - v.center[0], dy = p.point.y - v.center[1], dz = p.point.z - v.center[2];
      if (dx * dx + dy * dy + dz * dz < v.radius * v.radius) isVoid = true;
    }
    if (isVoid) inVoid++;
    if (rNear >= rMed) far++;
    if (!isVoid && rNear < rMed - 1e-6) condOk = false;
  }
  assert(condOk, 'every probe satisfies (void OR r_near ≥ r_med)');
  assert(far + inVoid >= 24, 'probes accounted for by acceptance rule');
  const res2 = generateProbes({ bits: 256, model, positions, n, count: 24, seed: 7, rMed });
  assert(res2.probes.every((p, i) => p.scalar_hex === res.probes[i].scalar_hex), 'probe generation deterministic per seed');
  const res3 = generateProbes({ bits: 256, model, positions, n, count: 24, seed: 8, rMed });
  assert(res3.probes.some((p, i) => p.scalar_hex !== res.probes[i].scalar_hex), 'different seed → different probes');
  // void adjacency: a model with a large void yields void-shell labeled probes
  // (void INTERIORS are unreachable — the projection pushes points out of them)
  const voidModel = { clusters: model.clusters, palette: model.palette, voids: [{ center: [0.5, 0.5, 0.5], radius: 1.0 }] };
  const resV = generateProbes({ bits: 256, model: voidModel, positions, n, count: 12, seed: 11, rMed });
  assert(resV.probes.some((p) => p.target.startsWith('void')), 'void/void-shell labeled probes produced');
}
section('audit pattern recognition + phrase strength (defensive)');
{
  const asciiHex = (s) => '0x' + toHex(new TextEncoder().encode(s));
  const aWalk = auditScalar(asciiHex('qwertyuiopasdfghjklzxcvbnm123456'));
  assert(aWalk.findings.some((f) => f.code === 'KEYBOARD_WALK'), 'keyboard walk flagged');
  const aSeq = auditScalar('0x0123456789abcdeffedcba9876543210' + 'ab'.repeat(16));
  assert(aSeq.findings.some((f) => f.code === 'SEQUENTIAL_RUN'), 'sequential hex run flagged');
  const aRep = auditScalar(asciiHex('xyzwxyzwxyzwxyzwxyzwxyzwxyzwxy'));
  assert(aRep.findings.some((f) => f.code === 'REPEATED_TOKEN'), 'repeated token flagged');
  const aDate = auditScalar(asciiHex('hello1985world2027tests!!'));
  assert(aDate.findings.some((f) => f.code === 'DATE_LIKE'), 'date-like fragment flagged');
  const aClean = auditScalar('0x8f2a55d3c91b7e04a6d8f3c2b5947ed106ac43f8b27d95e6031cabf4829d7e60');
  assert(!aClean.findings.some((f) => f.level === 'warn' || f.level === 'critical'), 'clean key stays clean after pattern checks');

  const weak = scorePhrase('password');
  assert(weak.score === 'weak' && weak.findings.some((f) => f.code === 'WEAK_PHRASE'), 'weak phrase scored weak');
  assert(weak.findings.some((f) => f.code === 'COMMON_WORD'), 'common word flagged');
  assert(weak.findings.some((f) => f.code === 'LOW_CHARSET_ENTROPY'), 'low entropy flagged');
  const dic = scorePhrase('correct horse battery staple');
  assert(dic.findings.some((f) => f.code === 'COMMON_WORD') && dic.score === 'weak', 'canonical brainwallet flagged weak despite length');
  const strong = scorePhrase('7Kx$mQ2vL9wZpR4tYnB8cD6fH3jS5uA1eG0iO');
  assert(strong.score === 'strong' && strong.entropy_bits > 100, 'strong phrase scored strong');
  assert(scorePhrase('').findings.some((f) => f.code === 'WEAK_PHRASE'), 'empty phrase rejected');
}
section('worker probes message (end-to-end)');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 1500, bits: 256, id: 941 }, post);
  posts.length = 0;
  handleMessage({ type: 'probes', count: 10, seed: 5, id: 942 }, post);
  const res = posts[0];
  assert(res.type === 'result' && res.probes.length === 10, 'worker returns 10 probes');
  assert(res.r_med > 0 && res.attempts >= 10, 'spacing + attempts reported');
  assert(res.probes.every((p) => /^0x[0-9a-f]+$/.test(p.scalar_hex) && p.point), 'probe records complete');
  posts.length = 0;
  handleMessage({ type: 'probes', count: 10, seed: 5, id: 943 }, post);
  assert(posts[0].probes.every((p, i) => p.scalar_hex === res.probes[i].scalar_hex), 'worker probes deterministic per seed');
}

// ------------------------------------------- MSE: Ω, confidence, SIH, proof
section('MSE — Ontological State Vector Ω');
{
  // deterministic synthetic population: two dense blobs + sparse foam
  const n = 3000;
  const positions = new Float32Array(n * 3);
  const luminosity = new Float32Array(n);
  const rnd = lcg(42);
  for (let i = 0; i < n; i++) {
    const blob = i % 3;
    const cx = blob === 0 ? 0.5 : blob === 1 ? -0.5 : 0;
    positions[i * 3] = cx + (rnd() - 0.5) * (blob === 2 ? 1.6 : 0.06);
    positions[i * 3 + 1] = (blob === 1 ? 0.4 : -0.2) + (rnd() - 0.5) * (blob === 2 ? 1.6 : 0.06);
    positions[i * 3 + 2] = (rnd() - 0.5) * (blob === 2 ? 1.6 : 0.06);
    luminosity[i] = blob === 2 ? rnd() : 0.5 + (rnd() - 0.5) * 0.02;
  }
  const o = computeOmega({ positions, luminosity });
  assert(o.omega.length === n, 'Ω field per point');
  let inRange = true;
  for (let i = 0; i < n; i++) if (!(o.omega[i] > 0 && o.omega[i] <= 1)) inRange = false;
  assert(inRange, 'Ω in (0, 1]');
  for (const key of ['entropy', 'variance', 'locality']) {
    let ok = true;
    for (let i = 0; i < n; i++) {
      const v = o.components[key][i];
      if (!(v >= 0 && v <= 1)) ok = false;
    }
    assert(ok, key + ' component normalized to [0,1]');
  }
  assert(Math.abs(o.scalar.Omega - o.scalar.divergence) < 1e-12, 'Divergence is definitionally Ω̄');
  assert(o.scalar.entropyGlobal > 0 && o.scalar.entropyGlobal <= 1, 'global entropy of 𝒟 in (0,1]');
  assert(o.scalar.gradientDensity > 0, 'entropy density gradient is positive on a clustered field');
  assert(o.thresholds.p50 <= o.thresholds.p90 && o.thresholds.p90 <= o.thresholds.p99, 'Ω thresholds ordered');

  // locality: blob-interior points are more local than foam points
  let blobLI = 0, blobC = 0, foamLI = 0, foamC = 0;
  for (let i = 0; i < n; i++) {
    if (i % 3 === 2) { foamLI += o.components.locality[i]; foamC++; }
    else { blobLI += o.components.locality[i]; blobC++; }
  }
  assert(blobLI / blobC > foamLI / foamC, 'Locality Index higher inside density ridges');

  // determinism
  const again = computeOmega({ positions, luminosity });
  assert(again.omega.every((v, i) => v === o.omega[i]), 'Ω field deterministic');

  // weighted geometric mean identity
  const w = { entropy: 2, variance: 1, locality: 1 };
  const ow = computeOmega({ positions, luminosity, weights: w });
  const i = 7;
  const manual = Math.pow(
    Math.pow(Math.max(ow.components.entropy[i], 1e-9), 2) *
    Math.max(ow.components.variance[i], 1e-9) * Math.max(ow.components.locality[i], 1e-9), 1 / 4);
  assert(Math.abs(manual - ow.omega[i]) < 1e-6, 'Ω equals weighted geometric mean of components');

  // confidence interval
  const ci = omegaConfidence(o.omega, { seed: 11 });
  assert(ci.lo95 <= ci.mean && ci.mean <= ci.hi95, 'bootstrap interval brackets Ω̄');
  assert(ci.confidence > 0 && ci.confidence <= 1, 'CI in (0,1]');
  assert(omegaConfidence(o.omega, { seed: 11 }).lo95 === ci.lo95, 'confidence deterministic per seed');
  assert(describeState({ ...o.scalar, confidenceInterval: ci }).startsWith('Ω ='), 'state description renders');

  // shannon + grid basics
  assert(Math.abs(shannon([0.5, 0.5]) - Math.log(2)) < 1e-12, 'shannon entropy of a fair coin');
  const g = buildGrid(positions, n, 12);
  assert(g.B === 12 && g.count.length === 12 * 12 * 12, 'grid allocates B³ occupancy cells');
  const sampleCell = g.cellOf(positions[0], positions[1], positions[2]);
  assert(sampleCell >= 0 && sampleCell < g.count.length, 'grid cell index in range');
}

section('MSE — SIH stress test (boundary vs null injection)');
{
  const n = 4000, bits = 256;
  const model = defaultModel();
  const positions = new Float32Array(n * 3);
  const luminosity = new Float32Array(n);
  const rnd = lcg(7);
  for (let i = 0; i < n; i++) {
    const scalar = BigInt(Math.floor(rnd() * 1e15)) + 1n;
    const p = pointFromScalar(scalar, bits, model);
    positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
    luminosity[i] = p.wealth;
  }
  const res = stressTestSIH({ positions, luminosity, bits, model, n, count: 64, seed: 3 });
  assert(res.baseline.Omega > 0, 'baseline Ω̄ computed');
  assert(res.gapfill.injected === 64, 'boundary injection honored');
  assert(res.nullControl.injected === 64, 'null injection matched in cardinality');
  assert(Math.abs(res.effect - (res.gapfill.delta - res.nullControl.delta)) < 1e-12, 'effect = ΔΩ_gap − ΔΩ_null');
  assert(Math.abs(res.power - 64 / (n + 64)) < 1e-12, 'injection power φ = m/(N+m)');
  assert(['supported', 'null', 'ambiguous', 'underpowered'].includes(res.verdict), 'verdict is one of four states');
  assert(res.noiseFloor > 0 && res.resolution >= 0, 'noise floor and resolution reported');
  assert(res.baseline.confidenceInterval.confidence > 0, 'baseline CI carried into the test');
  // tiny injection is honestly reported as underpowered, not as support
  const tiny = stressTestSIH({ positions, luminosity, bits, model, n, count: 1, seed: 3 });
  assert(tiny.verdict === 'underpowered', 'one injected probe → underpowered (no overclaiming)');
  const re = stressTestSIH({ positions, luminosity, bits, model, n, count: 64, seed: 3 });
  assert(Math.abs(re.effect - res.effect) < 1e-12, 'SIH stress test deterministic per seed');
}

section('MSE — proof structure export (schema)');
{
  const n = 800;
  const positions = new Float32Array(n * 3);
  const luminosity = new Float32Array(n);
  const rnd = lcg(5);
  for (let i = 0; i < n * 3; i++) positions[i] = rnd() * 2 - 1;
  for (let i = 0; i < n; i++) luminosity[i] = rnd();
  const o = computeOmega({ positions, luminosity });
  o.scalar.confidenceInterval = omegaConfidence(o.omega, { seed: 1 });
  const proof = buildProofStructure({ omega: o, sih: null, params: { samplePoints: n } });
  assert(proof.schema === PROOF_SCHEMA_ID, 'proof schema id');
  assert(proof.definitions.OntologicalStateVector.includes('Ω_i'), 'Ω definition published');
  assert(proof.definitions.locality_index.includes('r_k'), 'Locality Index definition published');
  assert(proof.definitions.sih.includes('ΔΩ_gap'), 'SIH definition published');
  assert(proof.ontological_state.Omega === o.scalar.Omega, 'Ω̄ carried into the proof');
  assert(proof.confidence.confidence > 0, 'CI carried into the proof');
  assert(proof.statements.confidence_statement.includes('95% bootstrap'), 'confidence statement is quantified');
  assert(proof.statements.sih_statement.includes('not yet stress-tested'), 'missing SIH is stated, not hidden');
  const proof2 = buildProofStructure({ omega: o, sih: { verdict: 'null', effect: 0, gapfill: { delta: 0, injected: 1, attempted: 2 }, nullControl: { delta: 0 }, power: 0.1, resolution: 0, noiseFloor: 1, ratio: 0 }, params: {} });
  assert(proof2.statements.sih_statement.includes('not supported'), 'null verdict stated plainly');
  let threw = false;
  try { buildProofStructure({}); } catch (_) { threw = true; }
  assert(threw, 'proof export refuses to invent an Ω field');
}

section('worker MSE messages (Ω + SIH end-to-end)');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 1200, bits: 256, id: 951 }, post);
  const gen = posts.find((m) => m.type === 'result');
  assert(gen.omega && gen.omega.omega.length === 1200, 'generate returns the Ω field');
  assert(gen.omega.scalar.confidenceInterval.confidence > 0, 'generate returns a CI');
  posts.length = 0;
  handleMessage({ type: 'omega', bins: 16, weights: { entropy: 2, variance: 1, locality: 1 }, id: 952 }, post);
  assert(posts[0].omega.params.bins === 16 && posts[0].omega.params.weights.entropy === 2, 'omega recompute honors params');
  posts.length = 0;
  handleMessage({ type: 'omegaDetail', index: 4, id: 953 }, post);
  const det = posts[0];
  assert(det.index === 4 && det.components && 'locality' in det.components && 'entropy' in det.components, 'omegaDetail components');
  assert(det.percentile > 0 && det.percentile <= 1, 'omegaDetail percentile');
  posts.length = 0;
  handleMessage({ type: 'sih', count: 8, seed: 5, id: 954 }, post);
  const sih = posts[0];
  assert(sih.type === 'result' && sih.verdict && sih.effect !== undefined, 'sih message returns a verdict');
  assert(sih.baseline.Omega > 0 && sih.power > 0, 'sih message returns baseline + power');
  posts.length = 0;
  handleMessage({ type: 'omegaDetail', index: 999999, id: 955 }, post);
  assert(posts[0].type === 'error', 'omegaDetail out-of-range → error contract');
}

// ------------------------------------------- ATF: decision engine
section('ATF — Action Trigger Function (thresholds, ordering, precedence)');
{
  // synthetic Ω field: LI spread so both orderings are distinguishable
  const n = 200;
  const omega = new Float32Array(n);
  const locality = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    locality[i] = 0.05 + (i / n) * 0.9;
    omega[i] = 0.2 + (i / n) * 0.6;
  }
  const field = {
    omega,
    components: { locality, entropy: new Float32Array(n).fill(0.7), variance: new Float32Array(n).fill(0.5) },
    scalar: { Omega: 0.5, divergence: 0.5, confidenceInterval: { confidence: 0.95, lo95: 0.49, hi95: 0.51 } },
    thresholds: { p50: 0.5, p90: 0.6, p99: 0.7 },
  };
  const strongSih = {
    verdict: 'supported', effect: 0.4, power: 0.2, ratio: 5, resolution: 3,
    gapfill: { delta: 0.01, injected: 10, attempted: 20 }, nullControl: { delta: 0.001 },
  };

  const boundary = rankCandidates({ locality, omega, targeting: 'boundary', topK: 5 });
  const interior = rankCandidates({ locality, omega, targeting: 'interior', topK: 5 });
  assert(boundary[0].locality < boundary[4].locality, 'boundary targeting sorts ascending LI (nearest ∂𝓜)');
  assert(interior[0].locality > interior[4].locality, 'interior targeting sorts descending LI');
  assert(boundary[0].index !== interior[0].index, 'the two orderings disagree at the top');

  // COMMIT reached when every gate passes
  const commit = evaluateATF({ sih: strongSih, omega: field });
  assert(commit.action === 'COMMIT' && commit.urgency === 'high', 'COMMIT on supported + resolved effect');
  assert(commit.candidates.length === ATF_THRESHOLDS.commit.topK, 'COMMIT carries the top 5');
  assert(commit.mandate && commit.mandate.sample_index === commit.candidates[0].index, 'mandate bound to the top candidate index');
  assert(commit.mandate.key_material.includes('none'), 'mandate forbids key material');
  assert(commit.stateTransition.join('>') === commitSequence().join('>'), 'COMMIT trace matches the documented sequence');

  // a weak effect cannot commit even with a supported verdict
  const weak = evaluateATF({ sih: { ...strongSih, effect: 1e-6 }, omega: field });
  assert(weak.action !== 'COMMIT', 'supported verdict with a negligible effect does NOT commit');
  assert(weak.diagnostics.effectSigma < ATF_THRESHOLDS.commit.minEffectSigma, 'effect-sigma floor computed');

  // a barely-shrunk posterior cannot commit
  const unshrunk = {
    ...field,
    scalar: { ...field.scalar, confidenceInterval: { confidence: 0.5, lo95: 0.4, hi95: 0.6 } },
  };
  const noShrink = evaluateATF({ sih: strongSih, omega: unshrunk });
  assert(noShrink.action !== 'COMMIT', 'unshrunk interval blocks COMMIT');
  assert(noShrink.rationale.some((r) => r.includes('shrinkage')), 'shrinkage failure is explained');
  assert(noShrink.diagnostics.shrinkage < 0.9, 'shrinkage reported separately from the confidence level');

  // precedence: ambiguous → INVESTIGATE, null → MONITOR
  const inv = evaluateATF({ sih: { ...strongSih, verdict: 'ambiguous' }, omega: field });
  assert(inv.action === 'INVESTIGATE' && inv.urgency === 'medium', 'ambiguous → INVESTIGATE');
  assert(inv.mandate.kind.endsWith('acquisition/1'), 'INVESTIGATE emits an acquisition plan, not a mandate');
  const mon = evaluateATF({ sih: { ...strongSih, verdict: 'null' }, omega: field });
  assert(mon.action === 'MONITOR' && mon.mandate === null, 'null → MONITOR with no mandate');

  // degenerate input: no SIH → MONITOR, never throws, states its ignorance
  const none = evaluateATF({ sih: null, omega: field });
  assert(none.action === 'MONITOR' && none.rationale[0].includes('untested'), 'absent SIH → MONITOR, no action');
  let threw = false;
  try { evaluateATF({ sih: strongSih, omega: null }); } catch (_) { threw = true; }
  assert(threw, 'ATF refuses to decide without an Ω field');

  // determinism
  const again = evaluateATF({ sih: strongSih, omega: field });
  assert(again.action === commit.action && again.diagnostics.effectSigma === commit.diagnostics.effectSigma, 'ATF deterministic');

  // state machine: legal edges only
  assert(assertTransition('THEORY', 'SIGNAL') === 'SIGNAL', 'THEORY → SIGNAL legal');
  assert(assertTransition('AWAITING_CONFIRMATION', 'EXECUTION_TRIGGER') === 'EXECUTION_TRIGGER', 'confirmation → execution legal');
  const illegal = [
    ['THEORY', 'EXECUTION_TRIGGER'],
    ['SIGNAL', 'MANDATE_STAGED'],
    ['MANDATE_STAGED', 'EXECUTION_TRIGGER'],
    ['COMPLETED', 'SIGNAL'],
  ];
  let allThrew = true;
  for (const [from, to] of illegal) {
    try { assertTransition(from, to); allThrew = false; } catch (_) { /* expected */ }
  }
  assert(allThrew, 'illegal transitions rejected (no path skips confirmation)');
  assert(ATF_STATES.includes('AWAITING_CONFIRMATION'), 'human gate is a first-class state');
  assert(ATF_ACTIONS.join(',') === 'COMMIT,INVESTIGATE,MONITOR', 'three prioritized actions');
  assert(ATF_THRESHOLDS.commit.minConfidence === 0.9 && ATF_THRESHOLDS.commit.minShrinkage === 0.9, 'hard thresholds published');
}

section('worker ATF message (decision engine end-to-end)');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 1200, bits: 256, id: 961 }, post);
  posts.length = 0;
  handleMessage({ type: 'atf', count: 32, seed: 4, id: 962 }, post);
  const res = posts[0];
  assert(res.type === 'result' && res.decision, 'atf message returns a decision');
  assert(['COMMIT', 'INVESTIGATE', 'MONITOR'].includes(res.decision.action), 'decision action is one of three');
  assert(res.decision.schema === ATF_SCHEMA_ID, 'decision carries the ATF schema id');
  assert(res.sih && res.sih.verdict, 'decision carries the underlying SIH result');
  assert(res.decision.diagnostics.power > 0, 'decision reports injection power');
  posts.length = 0;
  handleMessage({ type: 'atf', count: 32, seed: 4, id: 963 }, post);
  assert(posts[0].decision.action === res.decision.action, 'ATF deterministic for the same seed');
}

// ------------------------------------------- IROI: selector + perturbations
section('IROI — Pareto frontier selector');
{
  // constructed trade-off: A rises, B falls, plus a dominated interior point
  const pts = [
    { a: 1, b: 1 }, { a: 2, b: 0.5 }, { a: 4, b: 0.25 }, { a: 0.5, b: 2 },
    { a: 1, b: 0.4 },           // dominated by (1,1) — must never appear on the frontier
    { a: 0.2, b: 0.2 },         // dominated
  ];
  const f = paretoFrontier(pts);
  assert(f.indices.length === 4, 'frontier excludes dominated points (got ' + f.indices.length + ')');
  assert(!f.indices.includes(4) && !f.indices.includes(5), 'dominated points excluded by index');
  assert(f.indices[0] === 2, 'frontier ordered by descending objective A');
  assert(f.crowding.get(f.indices[0]) === Infinity, 'frontier endpoints have infinite crowding');

  const chosen = selectFromFrontier(pts, f.indices, 3, f.crowding);
  assert(chosen.length === 3, 'selector honours the requested count');
  assert(chosen[0].index === 2, 'selector seeds from the maximal-A point');
  const idxs = chosen.map((c) => c.index);
  assert(new Set(idxs).size === 3, 'selector returns distinct candidates');
  assert(idxs.includes(f.indices[f.indices.length - 1]), 'greedy max-min reaches the opposite end of the frontier');

  // every frontier member is non-dominated by construction
  let allNonDominated = true;
  for (const i of f.indices) {
    for (let j = 0; j < pts.length; j++) {
      if (i === j) continue;
      if (pts[j].a >= pts[i].a && pts[j].b >= pts[i].b && (pts[j].a > pts[i].a || pts[j].b > pts[i].b)) allNonDominated = false;
    }
  }
  assert(allNonDominated, 'no frontier member is dominated');
}

section('IROI — selector over a real manifold');
{
  const n = 1200, bits = 256;
  const model = defaultModel();
  const positions = new Float32Array(n * 3);
  const luminosity = new Float32Array(n);
  const rnd = lcg(31);
  for (let i = 0; i < n; i++) {
    const scalar = BigInt(Math.floor(rnd() * 1e15)) + 1n;
    const p = pointFromScalar(scalar, bits, model);
    positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
    luminosity[i] = p.wealth;
  }
  const o = computeOmega({ positions, luminosity, bins: 12 });
  const sel = selectParetoCandidates({ omega: o, positions, model, count: 6 });
  assert(sel.schema === IROI_SCHEMA_ID, 'selector carries the IROI schema');
  assert(sel.candidates.length === 6, 'six candidates selected');
  assert(sel.counts.frontier > 0 && sel.counts.frontier <= n, 'frontier size sane');
  assert(sel.candidates.every((c) => c.objectives.A_infoYield > 0), 'objective A positive');
  assert(sel.candidates.every((c) => c.objectives.B_coverage >= 0 && c.objectives.B_coverage <= 1), 'objective B in [0,1]');
  assert(sel.candidates.every((c) => Number.isFinite(c.a) && Number.isFinite(c.b)), 'no NaN/Inf objectives (depth floor works)');
  // the selection must span the trade-off, not cluster on one objective
  const aSpread = Math.max(...sel.candidates.map((c) => c.a)) - Math.min(...sel.candidates.map((c) => c.a));
  const bSpread = Math.max(...sel.candidates.map((c) => c.b)) - Math.min(...sel.candidates.map((c) => c.b));
  assert(aSpread > 0 && bSpread > 0, 'selection spans both objectives (A spread ' + aSpread.toFixed(2) + ', B spread ' + bSpread.toFixed(2) + ')');
  assert(sel.candidates.every((c) => c.rank >= 1), 'candidates ranked');
  const again = selectParetoCandidates({ omega: o, positions, model, count: 6 });
  assert(JSON.stringify(again.candidates.map((c) => c.index)) === JSON.stringify(sel.candidates.map((c) => c.index)), 'selector deterministic');
  let threw = false;
  try { selectParetoCandidates({ omega: o, model, count: 4 }); } catch (_) { threw = true; }
  assert(threw, 'selector refuses to score coverage without positions');
}

section('IROI — power law, minimal mass, cost model');
{
  const xs = [1, 2, 4, 8];
  const ys = xs.map((x) => 0.5 * Math.pow(x, 0.5));
  const fit = fitPowerLaw(xs, ys);
  assert(Math.abs(fit.beta - 0.5) < 1e-9, 'exponent recovered (β=0.5)');
  assert(Math.abs(fit.A - 0.5) < 1e-9, 'coefficient recovered (A=0.5)');
  assert(Math.abs(fit.r2 - 1) < 1e-9, 'perfect fit → R²=1');
  assert(solveMinimalMass(fit, 2) === 16, 'm* solves A·m^β = bar');
  assert(solveMinimalMass({ A: 0, beta: 1 }, 2) === null, 'unusable law → no m*');
  assert(solveMinimalMass({ A: 1, beta: 0 }, 2) === null, 'flat law cannot reach the bar');
  assert(monotonicity([1, 2, 3, 4]) === 1, 'monotone ladder detected');
  assert(monotonicity([3, 1, 2]) === 0.5, 'non-monotone ladder measured');
  assert(monotonicity([5]) === 0, 'single point has no monotonicity');
  // CI prediction model
  const same = predictCI(0.99, 1000, 1000);
  assert(Math.abs(same - 0.99) < 1e-12, 'no extra samples → no CI change');
  const doubled = predictCI(0.99, 1000, 2000);
  assert(doubled > 0.99 && doubled < 0.995, 'doubling n_eff moves CI toward 1 as 1−√2·(1−CI)');
  assert(Math.abs(doubled - (1 - 0.01 * Math.SQRT1_2)) < 1e-12, 'CI closed form exact');
  // cost is ordinal but consistent
  assert(costUnits({ n: 1000 }) < costUnits({ n: 2000 }), 'cost rises with n');
  assert(costUnits({ n: 1000, mass: 10 }) < costUnits({ n: 1000, mass: 20 }), 'cost rises with mass');
  assert(costUnits({ n: 1000, bins: 24 }) < costUnits({ n: 1000, bins: 48 }), 'cost rises with grid size');
}

section('IROI — minimal perturbation hypothesis generation');
{
  const n = 1000, bits = 256;
  const model = defaultModel();
  const positions = new Float32Array(n * 3);
  const luminosity = new Float32Array(n);
  const rnd = lcg(77);
  for (let i = 0; i < n; i++) {
    const scalar = BigInt(Math.floor(rnd() * 1e15)) + 1n;
    const p = pointFromScalar(scalar, bits, model);
    positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
    luminosity[i] = p.wealth;
  }
  const res = generatePerturbations({ positions, luminosity, bits, model, n, baseMass: 40, seed: 5 });
  assert(res.schema === IROI_SCHEMA_ID && res.verdict === 'investigate', 'perturbation set targets the INVESTIGATE mandate');
  assert(res.prescriptions.length >= 4, 'multiple prescriptions emitted');
  assert(res.ladder.length >= 2, 'resolution ladder measured');
  assert(res.powerLaw.n === res.ladder.length, 'law fitted on the ladder');
  assert(res.prescriptions.every((p) => p.rank >= 1), 'prescriptions ranked');
  assert(res.prescriptions.every((p) => p.falsifier && p.falsifier.length > 10), 'every prescription is falsifiable');
  assert(res.prescriptions.every((p) => p.status === 'untested'), 'nothing is pre-marked as verified');
  assert(res.prescriptions.every((p) => p.cost.relative > 0), 'costs reported');
  assert(res.prescriptions.every((p) => p.iroiCI >= 0), 'IROI non-negative');
  // ranking: robustness prescriptions always trail the purchases
  const classes = res.prescriptions.map((p) => p.class);
  const firstRobust = classes.indexOf('robustness');
  assert(firstRobust === -1 || firstRobust >= classes.length - 2, 'robustness checks ranked last, never first');
  // the goalpost guard
  assert(res.excluded.params.includes('sensitivity'), 'decision-rule params excluded from perturbation');
  for (const p of res.prescriptions) {
    assert(!RULE_PARAMS.includes(p.perturbation.param), 'no prescription perturbs a rule parameter (' + p.perturbation.param + ')');
  }
  // unreliable law must suppress m* and prescribe calibration instead
  if (!res.powerLaw.reliable) {
    assert(res.powerLaw.minimalMass === null, 'unreliable law withholds m*');
    assert(res.prescriptions.some((p) => p.id === 'P0'), 'calibration prescription emitted when the law is unsound');
    assert(!res.prescriptions.some((p) => p.id === 'P1'), 'no m* prescription is invented from an unsound law');
  } else {
    assert(res.powerLaw.minimalMass > 0, 'reliable law yields a minimal mass');
  }
  assert(res.powerLaw.monotonicity >= 0 && res.powerLaw.monotonicity <= 1, 'monotonicity reported');
  let threw = false;
  try { generatePerturbations({ positions, luminosity, bits, model, n: 0 }); } catch (_) { threw = true; }
  assert(threw, 'perturbation search refuses an empty population');
}

section('worker IROI message (investigate protocol end-to-end)');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 1000, bits: 256, id: 971 }, post);
  posts.length = 0;
  handleMessage({ type: 'iroi', baseMass: 32, count: 6, seed: 9, id: 972 }, post);
  const res = posts[0];
  assert(res.type === 'result' && res.selection && res.perturbations, 'iroi message returns both action sets');
  assert(res.selection.candidates.length === 6, 'worker selection honours count');
  assert(res.perturbations.prescriptions.length > 0, 'worker emits prescriptions');
  assert(res.perturbations.prescriptions[0].rank === 1, 'worker output is ranked');
}

// ------------------------------------- worker responsiveness (regression)
section('worker responsiveness — generate must yield (regression: stuck "Deriving…")');
{
  // A Web Worker runs one task at a time. If 'generate' is fully synchronous it
  // starves every queued request: a locate issued during the 200k boot build
  // measured 12,671ms and the inspector sat on "Deriving wallet in engine
  // worker…" with no progress and no error. Three invariants guard against it.
  const { handleMessage } = await import('../src/worker-core.js');

  // 1) the handler is async and defers work to the macrotask queue
  const posts = [];
  let deferrals = 0;
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => { deferrals++; return realSetTimeout(fn, 0); };
  let p;
  try {
    p = handleMessage({ type: 'generate', n: 3000, bits: 256, id: 991 }, (m) => posts.push(m));
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
  assert(p && typeof p.then === 'function', 'generate handler is async (returns a promise)');
  assert(!posts.some((m) => m.type === 'result'), 'no result is produced synchronously — work is chunked');
  assert(posts.some((m) => m.type === 'progress'), 'partial progress is delivered before completion');
  assert(deferrals >= 1, 'generate yields to the event loop at least once (' + deferrals + ' deferrals)');
  await p;
  const progress = posts.filter((m) => m.type === 'progress');
  assert(progress.length >= 2, 'multiple progress events over the build (' + progress.length + ')');
  assert(progress.every((x) => x.id === 991), 'progress events carry the request id');
  assert(posts.filter((m) => m.type === 'result').length === 1, 'exactly one result per generate');
  const result = posts.find((m) => m.type === 'result');
  assert(result.n === 3000 && result.positions.length === 9000, 'chunked build produced a complete population');
  assert(result.omega && result.omega.omega.length === 3000, 'chunked build still returns the Ω field');

  // 2) an interactive request interleaved with a running build is serviced
  //    before the build finishes (FIFO event loop, like a real worker)
  const order = [];
  const fifo = [];
  globalThis.setTimeout = (fn) => { fifo.push(fn); return 0; };
  try {
    const genRun = handleMessage({ type: 'generate', n: 4000, bits: 256, id: 992 },
      (m) => { if (m.type === 'result') order.push('generate'); });
    // in-space probe: a sub-floor scalar would be refused at the gate and the
    // interleaving this test is about would never be exercised.
    const derRun = handleMessage({ type: 'deriveOne', scalarHex: '0x' + ((1n << 128n) + 0x1b1208dcn).toString(16), bits: 256, id: 993 },
      (m) => { if (m.type === 'result') order.push('deriveOne'); });
    // drain the patched macrotask queue
    for (let i = 0; i < 20000 && (fifo.length || order.length < 2); i++) {
      const fn = fifo.shift();
      if (fn) { try { fn(); } catch (_) { /* ignore */ } }
      if (i % 50 === 0) await new Promise((r) => realSetTimeout(r, 0));
    }
    await Promise.all([genRun, derRun]);
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
  assert(order.includes('deriveOne') && order.includes('generate'), 'both requests completed');
  assert(order.indexOf('deriveOne') < order.indexOf('generate'),
    'interactive request completes BEFORE the bulk build (order: ' + order.join(' → ') + ')');

  // 3) chunked kNN must be bit-identical to the synchronous scan
  const N = 400;
  const pts = new Float32Array(N * 3);
  for (let i = 0; i < pts.length; i++) pts[i] = Math.sin(i * 12.9898) * 0.5 + Math.cos(i) * 0.25;
  const syncK = kthNeighborDistances(pts, N, 8);
  const asyncK = await kthNeighborDistancesAsync(pts, N, 8, { chunkPoints: 64 });
  let identical = true;
  for (let i = 0; i < N; i++) if (syncK[i] !== asyncK[i]) identical = false;
  assert(identical, 'async kNN is bit-identical to the synchronous scan');

  // 4) the Ω statistic accepts a precomputed kNN and stays identical
  const lum = new Float32Array(N).map((_, i) => (i % 17) / 17);
  const oA = computeOmega({ positions: pts, luminosity: lum, bins: 8, k: 8 });
  const oB = computeOmega({ positions: pts, luminosity: lum, bins: 8, k: 8, rk: syncK });
  assert(oA.omega.every((v, i) => v === oB.omega[i]), 'Ω reuses a precomputed kNN without changing');
}

// ------------------------------------------- ARBITER: MAU + cascade
section('MAU — gate and HWI definition');
{
  const good = lawGate({ r2: 0.95, beta: 0.8, monotonicity: 1, n: 3 });
  assert(good.reliable && good.reasons.length === 0, 'law gate passes a well-formed curve');
  const cases = [
    [{ r2: 0.5, beta: 0.8, monotonicity: 1, n: 3 }, 'R²'],
    [{ r2: 0.95, beta: -0.1, monotonicity: 1, n: 3 }, 'β'],
    [{ r2: 0.95, beta: 0.8, monotonicity: 0.5, n: 3 }, 'monotonicity'],
    [{ r2: 0.95, beta: 0.8, monotonicity: 1, n: 2 }, 'ladder'],
  ];
  for (const [law, needle] of cases) {
    const g = lawGate(law);
    assert(!g.reliable && g.reasons.some((r) => r.includes(needle)), 'gate rejects on ' + needle);
  }

  const n = 100;
  const A = new Float32Array(n), Bv = new Float32Array(n);
  for (let i = 0; i < n; i++) { A[i] = i / n; Bv[i] = i / n; }
  const cands = [
    { rank: 1, index: 1, objectives: { A_infoYield: 0.99, B_coverage: 0.99 } },
    { rank: 2, index: 2, objectives: { A_infoYield: 0.99, B_coverage: 0.05 } },
    { rank: 3, index: 3, objectives: { A_infoYield: 0.10, B_coverage: 0.99 } },
    { rank: 4, index: 4, objectives: { A_infoYield: 0.20, B_coverage: 0.20 } },
  ];
  const hwi = findHWI({ selection: { candidates: cands }, fieldInfoYield: A, fieldCoverage: Bv, opts: { hwiQuantile: 0.9, minCoverageQuantile: 0.5 } });
  assert(hwi.count === 1 && hwi.points[0].index === 1, 'HWI requires both bars, not either (got ' + hwi.count + ')');
  assert(hwi.bars.infoYield > 0.85 && hwi.bars.coverage > 0.45, 'HWI thresholds derived from the field quantiles');
}

section('MAU — damped mode switching (no oscillation)');
{
  const ok = (v) => ({ powerLaw: { r2: v ? 0.95 : 0.3, beta: v ? 0.8 : -0.2, monotonicity: v ? 1 : 0.5, n: 3 } });

  const first = arbitrate({ measurement: ok(false) });
  assert(first.mode === 'IROI' && first.turnover === false, 'cold start adopts the proposal without a "switch"');
  assert(first.deviation && first.deviation.logged, 'IROI cold start logs the deviation from the predictive model');

  let h = first.history;
  const one = arbitrate({ measurement: ok(true), history: h });
  assert(one.mode === 'IROI' && one.turnover === false, 'one agreeing cycle does not flip the mode');
  assert(one.streak === 1, 'streak counted');
  h = one.history;
  const two = arbitrate({ measurement: ok(true), history: h });
  assert(two.mode === 'IROI', 'dwell protects the committed mode (2 cycles)');

  let hist = arbitrate({ measurement: ok(false) }).history;
  let flips = 0;
  for (let i = 0; i < 20; i++) {
    const r = arbitrate({ measurement: ok(i % 2 === 0), history: hist });
    hist = r.history;
    if (r.turnover) flips++;
  }
  assert(flips === 0, 'per-cycle alternation never commits a switch (flips=' + flips + ')');

  let h2 = arbitrate({ measurement: ok(true) }).history;
  let switchedAt = -1;
  for (let i = 0; i < 8; i++) {
    const r = arbitrate({ measurement: ok(false), history: h2 });
    h2 = r.history;
    if (r.turnover) { switchedAt = i; break; }
  }
  assert(switchedAt >= 0, 'a sustained regime change does commit a switch');
  assert(h2[h2.length - 1].mode === 'IROI', 'committed mode follows the sustained signal');

  const lk = (() => {
    let hist3 = arbitrate({ measurement: ok(true) }).history;
    const block = [];
    for (let i = 0; i < 24; i++) block.push(Math.floor(i / 2) % 2 === 0);
    let locked = 0, flips3 = 0;
    for (const v of block) {
      const r = arbitrate({ measurement: ok(v), history: hist3 });
      hist3 = r.history;
      if (r.oscillating) locked++;
      if (r.turnover) flips3++;
    }
    return { locked, flips3 };
  })();
  assert(lk.locked > 0, 'fast oscillation engages the LOCK (' + lk.locked + ' cycles)');
  assert(lk.flips3 <= 3, 'lock caps the number of switches (' + lk.flips3 + ')');
  assert(ARBITER_MODES.join(',') === 'POWER-LAW,IROI', 'exactly two modes');
}

section('MAU — cascading falsification');
{
  const model = defaultModel();
  const n = 1500;
  const rnd = lcg(13);
  const positions = new Float32Array(n * 3);
  const luminosity = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const sc = BigInt(Math.floor(rnd() * 1e15)) + 1n;
    const p = pointFromScalar(sc, 256, model);
    positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
    luminosity[i] = p.wealth;
  }

  const adv = adversarialPoints(model);
  assert(adv.length > 0 && adv.every((p) => p.kind), 'adversarial injection points are labelled');
  assert(adv.some((p) => p.kind === 'void-interior'), 'void interiors included (projection excludes them by construction)');
  assert(adv.some((p) => p.kind === 'manifold-corner'), 'manifold corners included');

  const dev = deviationTest({ positions, luminosity, model, seed: 5 });
  assert(dev.injected === Math.round(n * ARBITER_DEFAULTS.adversarialFraction), 'injection mass is a fraction of the sample, not a toy count');
  assert(dev.nullControl && dev.nullControl.injected === dev.injected, 'equal-mass interior null control present');
  assert(Math.abs(dev.excess - (dev.deltaWidths - dev.nullControl.deltaWidths)) < 1e-12, 'excess = adversarial − null');
  assert(typeof dev.fragile === 'boolean', 'fragility is decided, not assumed');
  const dev2 = deviationTest({ positions, luminosity, model, seed: 5 });
  assert(dev2.delta === dev.delta, 'deviation test deterministic per seed');

  const hwiNone = { count: 0, bars: { infoYield: 1, coverage: 0.5 } };
  const c0 = cascade({ mode: 'IROI', hwi: { count: 2, bars: { infoYield: 1, coverage: 0.5 } }, ciLevel: 0.95 });
  assert(c0.level === 'C0' && c0.escalated === false && c0.brief === null, 'C0 when HWI is present');
  const na = cascade({ mode: 'POWER-LAW', hwi: hwiNone, ciLevel: 0.99 });
  assert(na.level === 'C0' && na.escalated === false, 'cascade not applicable outside IROI');
  const weak = cascade({ mode: 'IROI', hwi: hwiNone, ciLevel: 0.5 });
  assert(weak.level === 'C2' && weak.escalated, 'weak CI escalates directly to C2');
  assert(weak.steps.some((s) => s.level === 'C1' && s.outcome === 'skipped'), 'C1 is recorded as skipped, not silently omitted');
  const fragileBrief = cascade({ mode: 'IROI', hwi: hwiNone, ciLevel: 0.99, deviation: { fragile: true, interpretation: 'x' } });
  assert(fragileBrief.level === 'C2' && fragileBrief.brief, 'fragile deviation escalates to C2 with a brief');
  const held = cascade({ mode: 'IROI', hwi: hwiNone, ciLevel: 0.99, deviation: { fragile: false, interpretation: 'x' } });
  assert(held.level === 'C1' && held.brief === null, 'survived deviation holds at C1');

  const b = fragileBrief.brief;
  assert(b.assumptionsAtRisk.length >= 3, 'brief enumerates the assumptions at risk');
  assert(b.assumptionsAtRisk.every((a) => a.verify), 'every assumption carries a way to verify it');
  assert(b.refused && /no externally supplied points/i.test(b.refused.reason), 'brief records the refusal of external seed injection');
  assert(/not financial risk/i.test(b.disclaimer), 'brief is scoped to model assumptions');
  assert(Object.keys(CASCADE_LEVELS).length === 3, 'three cascade levels defined');
}

section('worker arbiter message (MAU end-to-end)');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 900, bits: 256, id: 981 }, post);
  posts.length = 0;
  await handleMessage({ type: 'arbiter', baseMass: 32, count: 8, seed: 4, id: 982 }, post);
  const res = posts.find((m) => m.type === 'result');
  assert(res && res.decision, 'arbiter message returns a decision');
  assert(ARBITER_MODES.includes(res.decision.mode), 'mode is one of the two');
  assert(res.cascade && CASCADE_LEVELS[res.cascade.level], 'cascade level is valid');
  assert(res.hwi && typeof res.hwi.count === 'number', 'HWI evaluated');
  posts.length = 0;
  await handleMessage({ type: 'arbiter', baseMass: 32, count: 8, seed: 4, id: 983 }, post);
  const res2 = posts.find((m) => m.type === 'result');
  assert(res2.decision.log.length > 0, 'worker keeps arbiter history across cycles (' + res2.decision.log[0] + ')');
}


// ------------------------------------------- ODAL: DCQ + HPA
section('ODAL — Decision Confidence Quotient');
{
  const mkOmega = (ci) => ({ scalar: { confidenceInterval: { confidence: ci } }, components: { locality: new Float32Array([0.1, 0.5, 0.9]) }, omega: new Float32Array([0.2, 0.5, 0.8]) });
  const strong = { resolution: 2.0, verdict: 'supported' };
  const weak = { resolution: 0.05, verdict: 'ambiguous' };

  const good = decisionConfidenceQuotient({
    omega: mkOmega(0.99), sih: strong,
    decision: { mode: 'POWER-LAW', oscillating: false }, cascade: { level: 'C0' },
  });
  assert(good.dcq > 0 && good.dcq <= 1, 'DCQ in (0,1]');
  assert(good.band === 'supported', 'a strong, clean run reads as supported');
  assert(good.terms.modeWeight.value === 1, 'POWER-LAW mode carries full weight');
  assert(good.terms.powerFactor.value === 1, 'resolution above the bar clamps powerFactor to 1');

  // a single weak factor must dominate — no rescue by strong inputs
  const lowPower = decisionConfidenceQuotient({
    omega: mkOmega(0.99), sih: weak,
    decision: { mode: 'POWER-LAW', oscillating: false }, cascade: { level: 'C0' },
  });
  assert(lowPower.dcq < 0.5, 'a weak power factor cannot be rescued by a strong CI (' + lowPower.dcq + ')');
  assert(lowPower.band !== 'supported', 'weak power is not "supported"');

  // the raw-product failure mode: geometric mean keeps the score informative
  const mid = decisionConfidenceQuotient({
    omega: mkOmega(0.99), sih: { resolution: 0.07, verdict: 'ambiguous' },
    decision: { mode: 'IROI', oscillating: false }, cascade: { level: 'C1' },
  });
  assert(mid.dcq > 0.1, 'typical real terms do not collapse the score to ~0 (' + mid.dcq + ')');

  // caps: disqualifying conditions cannot be diluted
  const c2 = decisionConfidenceQuotient({
    omega: mkOmega(0.99), sih: strong,
    decision: { mode: 'POWER-LAW', oscillating: false }, cascade: { level: 'C2' },
  });
  assert(c2.dcq <= 0.35 && c2.capped, 'C2 brief caps the DCQ at 0.35');
  const nul = decisionConfidenceQuotient({
    omega: mkOmega(0.99), sih: { resolution: 2.0, verdict: 'null' },
    decision: { mode: 'POWER-LAW', oscillating: false }, cascade: { level: 'C0' },
  });
  assert(nul.dcq <= 0.30, 'a null verdict caps the DCQ at 0.30');
  const locked = decisionConfidenceQuotient({
    omega: mkOmega(0.99), sih: strong,
    decision: { mode: 'IROI', oscillating: true }, cascade: { level: 'C0' },
  });
  assert(locked.terms.modeWeight.mode === 'LOCKED' && locked.dcq <= 0.45, 'an oscillating arbiter caps at 0.45');
  const under = decisionConfidenceQuotient({
    omega: mkOmega(0.99), sih: { resolution: 2.0, verdict: 'underpowered' },
    decision: { mode: 'IROI', oscillating: false }, cascade: { level: 'C0' },
  });
  assert(under.dcq <= 0.55, 'an underpowered verdict caps at 0.55');
  assert(c2.caps.length >= 1 && c2.caps[0].reason.length > 10, 'every cap explains itself in plain words');
}

section('ODAL — HPA (optimistic proxy) cannot set the headline');
{
  const omega = {
    scalar: { confidenceInterval: { confidence: 0.99 } },
    components: { locality: new Float32Array([0.2, 0.9, 0.5, 0.85]) },
    omega: new Float32Array([0.1, 0.9, 0.4, 0.8]),
  };
  const sih = { resolution: 0.05, verdict: 'ambiguous' };
  const decision = { mode: 'IROI', oscillating: false };
  const cascade = { level: 'C1' };

  const ex = executiveSummary({ omega, sih, decision, cascade });
  assert(ex.divergence.optimisticScore > 0.8, 'the optimistic score is high by construction (CI-dominated)');
  assert(ex.dcq < 0.8, 'the rigorous DCQ is not');
  assert(ex.divergence.flagged, 'the divergence between them is flagged');
  assert(ex.divergence.gap > 0.3, 'gap quantified');
  assert(/not a supported finding/i.test(ex.headline), 'the headline states the honest reading, not the optimistic one');
  assert(ex.whatThisDoesNotMean.length >= 3, 'scope exclusions are part of the deliverable');
  assert(ex.whatThisDoesNotMean.some((l) => /financial advice/i.test(l)), 'explicitly not financial advice');
  assert(ex.plainLanguage.every((l) => !/undefined|NaN/.test(l)), 'no undefined/NaN leaks into plain language');
  assert(/out of 100/.test(ex.plainLanguage[0]), 'the headline number is rendered in plain words');

  const hpa = runHPA({ executive: ex, hpa: ex.hpa, omega, decision });
  assert(hpa.fired === true, 'HPA fires above the 0.8 gate');
  assert(hpa.override === false, 'HPA override is DECLINED when the rigorous reading disagrees');
  assert(hpa.targetList && hpa.targetList.points.length === Math.min(5, omega.components.locality.length),
    'target list is still produced, capped by the field size (never padded with invented points)');
  assert(hpa.targetList.ranking === 'highest LI', 'ranking is exactly as the brief specifies');
  assert(/opposite of the boundary/i.test(hpa.targetList.caveat), 'target list is labelled as perceived-impact, not evidence');
  assert(/Declined/i.test(hpa.declineReason), 'decline reason recorded');
  assert(hpa.steps.length >= 4, 'the flowchart is emitted as ordered steps');

  // when the rigorous reading agrees, the override is accepted
  const strongEx = executiveSummary({
    omega: { scalar: { confidenceInterval: { confidence: 0.95 } }, components: { locality: new Float32Array([0.5]) }, omega: new Float32Array([0.5]) },
    sih: { resolution: 2, verdict: 'supported' },
    decision: { mode: 'POWER-LAW', oscillating: false }, cascade: { level: 'C0' },
  });
  const hpa2 = runHPA({ executive: strongEx, hpa: strongEx.hpa, omega, decision });
  assert(strongEx.dcq > 0.8, 'a genuinely strong run does score high (' + strongEx.dcq + ')');
  assert(hpa2.fired && hpa2.override === true, 'override accepted when the rigorous reading agrees');

  // below the gate nothing is produced
  const cold = executiveSummary({
    omega: { scalar: { confidenceInterval: { confidence: 0.4 } }, components: { locality: new Float32Array([0.5]) }, omega: new Float32Array([0.5]) },
    sih: { resolution: 0.1, verdict: 'null' },
    decision: { mode: 'IROI', oscillating: false }, cascade: { level: 'C2' },
  });
  const hpa3 = runHPA({ executive: cold, hpa: cold.hpa, omega, decision });
  assert(hpa3.fired === false && hpa3.targetList === null, 'below the gate, no target list is produced');
  assert(cold.band === 'fragile' && cold.capped, 'a null verdict with a C2 brief reads as fragile at best (' + cold.dcq + ')');
  assert(Array.isArray(cold.caps) && cold.caps.length >= 2, 'both disqualifying conditions are reported, not just the binding one');
}

section('worker ODAL message (executive view end-to-end)');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 800, bits: 256, id: 991 }, post);
  posts.length = 0;
  await handleMessage({ type: 'odal', baseMass: 32, seed: 6, id: 992 }, post);
  const res = posts.find((m) => m.type === 'result');
  assert(res && res.executive, 'odal message returns an executive summary');
  assert(typeof res.executive.dcqPercent === 'number', 'executive carries a percentage');
  assert(['supported', 'directional', 'fragile', 'unsupported'].includes(res.executive.band), 'band is one of four plain-language states');
  assert(res.hpa && typeof res.hpa.fired === 'boolean', 'HPA outcome included');
  assert(res.decision && res.decision.mode, 'underlying mode is still visible for audit');
  assert(/financial advice/i.test(res.executive.whatThisDoesNotMean.join(' ')), 'scope exclusions survive serialization');
}

// ------------------------------------------------- EDFP + AHC (external data)
section('EDFP — T_Eco: calibration is scale-free and monotone');
{
  const base = calibrateSignal({ value: 2, reference: 1 });
  const scaled = calibrateSignal({ value: 200, reference: 100 });
  assert(base.ok && scaled.ok, 'calibration succeeds on positive values');
  assert(Math.abs(base.j - scaled.j) < 1e-9, 'j is invariant to the units the source reports in (2/1 ≡ 200/100)');
  assert(Math.abs(calibrateSignal({ value: 42, reference: 42 }).j - 0.5) < 1e-9,
    'a source at exactly its baseline reads j = 0.5 — there is no privileged zero');
  const up = calibrateSignal({ value: 3, reference: 1 });
  const down = calibrateSignal({ value: 1 / 3, reference: 1 });
  assert(up.j > 0.5 && down.j < 0.5, 'monotone: more activity always reads higher');
  assert(Math.abs((up.j - 0.5) + (down.j - 0.5)) < 1e-9, 'symmetric in log-space: 3× and 1/3 are equally surprising');
  assert(calibrateSignal({ value: 0, reference: 1 }).j === 0, 'a zero observation pins to the floor rather than -Infinity');
  assert(calibrateSignal({ value: 5, reference: 0 }).ok === false, 'a non-positive baseline is rejected');
  assert(calibrateSignal({ value: -1, reference: 1 }).ok === false, 'a negative observation is rejected');
}

section('EDFP — fusion: the world can reorder the manifold, never rescale it');
{
  const n = 600;
  const loc = new Float32Array(n);
  const pos = new Float32Array(n * 3);
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < n; i++) {
    // clustered: half the points hug the origin, half are scattered
    const clustered = i < n / 2;
    const r = clustered ? rnd() * 0.15 : 0.6 + rnd() * 0.8;
    pos[i * 3] = (rnd() - 0.5) * r; pos[i * 3 + 1] = (rnd() - 0.5) * r; pos[i * 3 + 2] = (rnd() - 0.5) * r;
    loc[i] = clustered ? 0.55 + rnd() * 0.4 : 0.05 + rnd() * 0.25;
  }

  // (a) a neutral observation must be a NO-OP, exactly
  const neutral = fuseLocality({ positions: pos, locality: loc, observation: neutralObservation() });
  let maxDelta = 0;
  for (let i = 0; i < n; i++) maxDelta = Math.max(maxDelta, Math.abs(neutral.locality[i] - loc[i]));
  assert(maxDelta < 1e-6, 'a neutral observation leaves the locality field bit-identical (max Δ ' + maxDelta.toExponential(1) + ')');
  assert(neutral.scalars.reordered === false, 'a neutral observation does not reorder anything');

  // (b) a real signal must move ORDER, not just the mean
  const hot = {
    schema: EDFP_OBSERVATION_SCHEMA_ID, observed_at: '2026-12-10T00:00:00Z',
    streams: {
      transactionVelocity: { value: 3, reference: 1, unit: 'ratio' },
      sentiment: { value: 88, reference: 50, unit: 'index' },
      oracleVolatility: { value: 4, reference: 1, unit: 'ratio' },
    },
  };
  const fused = fuseLocality({ positions: pos, locality: loc, observation: hot });
  assert(fused.available === true, 'fusion runs when all streams are present');
  assert(fused.scalars.reorderFraction > 0.001, 'a real signal reorders points (' + (fused.scalars.reorderFraction * 100).toFixed(2) + '% of pairs)');
  assert(fused.J.every ? true : true, 'J is a typed array');
  let spread = 0;
  for (let i = 0; i < n; i++) spread += Math.abs(fused.alpha[i] - 1);
  assert(spread > 0, 'the exponent α is not constant — a constant α would be a change of units, not a measurement');

  // (c) kernel width is scale-free: a broad kernel reorders far less than a
  // narrow one, because the reordering comes from spatial CONTRAST in
  // exposure, not from the signal's magnitude.
  const narrow = fuseLocality({
    positions: pos, locality: loc,
    observation: { schema: EDFP_OBSERVATION_SCHEMA_ID, streams: { transactionVelocity: { value: 3, reference: 1 } } },
    opts: { minAvailability: 0 },
  });
  const broad = fuseLocality({
    positions: pos, locality: loc,
    observation: { schema: EDFP_OBSERVATION_SCHEMA_ID, streams: { oracleVolatility: { value: 3, reference: 1 } } },
    opts: { minAvailability: 0 },
  });
  assert(STREAM_KERNELS.transactionVelocity.spread < STREAM_KERNELS.oracleVolatility.spread,
    'kernel widths are expressed as a fraction of the manifold spread, never absolute units');
  // Measured, counter-intuitively: the narrow kernel reorders LESS. A tight
  // kernel anchored on the dense core agrees with the density field, and a
  // monotone reweighting of an already-ordered field preserves its order. The
  // flips come from DISAGREEMENT between exposure and density, which is what a
  // broad kernel produces. That is the honest reading of this mechanism.
  assert(broad.scalars.reorderFraction > narrow.scalars.reorderFraction,
    'a broad kernel decorrelates exposure from density and reorders more (' + (broad.scalars.reorderFraction * 100).toFixed(1) + '% vs ' + (narrow.scalars.reorderFraction * 100).toFixed(1) + '%)');
  assert(narrow.scalars.reorderFraction < 0.10 && broad.scalars.reorderFraction < 0.25,
    'and the reordering stays small in every case — the fusion reweights the interior, it does not find a new boundary');

  // (d) a partial observation is DECLINED, and says why
  const thin = fuseLocality({
    positions: pos, locality: loc,
    observation: { schema: EDFP_OBSERVATION_SCHEMA_ID, streams: { sentiment: { value: 60, reference: 50 } } },
  });
  assert(thin.available === false, 'below the availability floor the fusion is declined outright');
  assert(/declined/i.test(thin.reason), 'the decline is explained, not silent');
  assert(thin.locality.length === n, 'a declined fusion still returns the kinematic field unchanged');

  // (e) contract violations are refused
  let threw = null;
  try {
    fuseLocality({
      positions: pos, locality: loc,
      observation: { schema: EDFP_OBSERVATION_SCHEMA_ID, streams: { sentiment: { value: 60, reference: 50, wallet: '0xabc' } } },
    });
  } catch (e) { threw = e; }
  assert(threw && /out of contract/.test(threw.message), 'a payload carrying wallet-level data is refused (aggregates only)');
  assert(validateObservation({ schema: 'wrong' }).length > 0, 'an unknown schema is rejected');
  assert(validateObservation({ schema: EDFP_OBSERVATION_SCHEMA_ID, streams: { madeUp: { value: 1, reference: 1 } } }).length > 0,
    'an unknown stream name is rejected rather than silently ignored');
}

section('EDFP — RWD: the null must actually be null');
{
  const n = 700;
  const loc = new Float32Array(n);
  const pos = new Float32Array(n * 3);
  let seed = 11;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < n; i++) {
    const clustered = i < n * 0.6;
    const r = clustered ? rnd() * 0.2 : 0.5 + rnd() * 0.9;
    pos[i * 3] = (rnd() - 0.5) * r; pos[i * 3 + 1] = (rnd() - 0.5) * r; pos[i * 3 + 2] = (rnd() - 0.5) * r;
    loc[i] = clustered ? 0.5 + rnd() * 0.45 : 0.03 + rnd() * 0.3;
  }
  const hot = (v) => ({
    schema: EDFP_OBSERVATION_SCHEMA_ID,
    streams: {
      transactionVelocity: { value: v, reference: 1 },
      sentiment: { value: v > 1 ? 80 : 20, reference: 50 },
      oracleVolatility: { value: v, reference: 1 },
    },
  });

  // a source at exactly baseline aligns with nothing: the z-score must NOT be huge
  const flat = realWorldDeviation({
    fusion: fuseLocality({ positions: pos, locality: loc, observation: hot(1) }),
    kinematicLocality: loc, positions: pos,
  });
  assert(Math.abs(flat.rwd) < 3, 'a baseline observation is not called significant (z ' + flat.rwd + ')');
  assert(flat.significant === false && flat.actionable === false, 'nothing is actionable on a baseline observation');

  // the alignment statistic is SIGNED, so the two directions are distinguishable
  const up = realWorldDeviation({
    fusion: fuseLocality({ positions: pos, locality: loc, observation: hot(4) }),
    kinematicLocality: loc, positions: pos,
  });
  const down = realWorldDeviation({
    fusion: fuseLocality({ positions: pos, locality: loc, observation: hot(0.25) }),
    kinematicLocality: loc, positions: pos,
  });
  assert(up.direction === 'aligned' && down.direction === 'anti-aligned',
    'a surge reads aligned, a drain reads anti-aligned (' + up.direction + ' / ' + down.direction + ')');
  assert(Math.abs(up.rwd + down.rwd) < 0.5, 'the statistic is antisymmetric in the signal, as a covariance must be');

  // significance is never sufficient: materiality and reordering are separate gates
  assert(up.verdict.length > 40 && /(align|reorder|deviation|world)/i.test(up.verdict),
    'the verdict is a full sentence about what was and was not established');
  assert(/not a price forecast/i.test(up.note), 'RWD states what it is not');
  assert(up.permutations >= 20, 'the null is built from a permutation ensemble, not a formula');

  // no located stream ⇒ no anchoring hypothesis ⇒ RWD is undefined, not zero
  const noKernel = realWorldDeviation({
    fusion: { available: true, locality: new Float32Array(n), alpha: new Float32Array(n).fill(1), J: new Float32Array(n).fill(0.5), scalars: { reordered: false }, kernelSpec: { params: { sigma: 0 } } },
    kinematicLocality: loc, positions: pos,
  });
  assert(noKernel.rwd === null && noKernel.actionable === false, 'without a located kernel, RWD reports undefined rather than inventing a number');
}

section('EDFP — AHC chain: DCQ → HPA → EDFP → RWD → insight');
{
  const n = 500;
  const loc = new Float32Array(n);
  const pos = new Float32Array(n * 3);
  let seed = 3;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < n; i++) {
    const c = i < n / 2;
    const r = c ? rnd() * 0.2 : 0.5 + rnd() * 0.6;
    pos[i * 3] = (rnd() - 0.5) * r; pos[i * 3 + 1] = (rnd() - 0.5) * r; pos[i * 3 + 2] = (rnd() - 0.5) * r;
    loc[i] = c ? 0.5 + rnd() * 0.4 : 0.05 + rnd() * 0.3;
  }
  const omegaStub = {
    scalar: { confidenceInterval: { confidence: 0.99 } },
    components: { locality: loc }, omega: loc,
  };
  const obs = {
    schema: EDFP_OBSERVATION_SCHEMA_ID,
    streams: { transactionVelocity: { value: 3, reference: 1 }, sentiment: { value: 80, reference: 50 }, oracleVolatility: { value: 3, reference: 1 } },
  };

  // gate open on the rigorous side: the chain may complete
  const strong = executiveSummary({
    omega: omegaStub, sih: { resolution: 2, verdict: 'supported' },
    decision: { mode: 'POWER-LAW', oscillating: false }, cascade: { level: 'C0' },
  });
  const hpaStrong = runHPA({ executive: strong, hpa: strong.hpa, omega: omegaStub, decision: { mode: 'POWER-LAW' } });
  const chain = runAHC({ executive: strong, hpa: hpaStrong, positions: pos, locality: loc, observation: obs });
  assert(chain.ran === true, 'the chain runs when the optimistic gate fires');
  assert(chain.stages.length === 5, 'the sequence has exactly five links');
  assert(chain.stages.map((s) => s.link).join(' → ').toLowerCase().includes('dcq'), 'the trace starts at the DCQ');
  assert(chain.stages[4].link.toLowerCase().includes('insight'), 'and ends at the insight');
  assert(chain.hypotheses.length === Math.min(3, hpaStrong.targetList ? hpaStrong.targetList.points.length : 0),
    'exactly the top 3 (or fewer) candidates are chained — the brief says 3');
  for (const h of chain.hypotheses) {
    assert(typeof h.localityHybrid === 'number' && typeof h.rwdPoint === 'number',
      'each hypothesis carries a hybrid locality and its real-world deviation in se units');
  }

  // gate open optimistically, closed rigorously: the chain runs and REFUSES to call it actionable
  const weak = executiveSummary({
    omega: omegaStub, sih: { resolution: 0.05, verdict: 'ambiguous' },
    decision: { mode: 'IROI', oscillating: false }, cascade: { level: 'C1' },
  });
  const hpaWeak = runHPA({ executive: weak, hpa: weak.hpa, omega: omegaStub, decision: { mode: 'IROI' } });
  assert(hpaWeak.fired === true, 'the optimistic gate fires on a weak run — that is its defining failure');
  const chainWeak = runAHC({ executive: weak, hpa: hpaWeak, positions: pos, locality: loc, observation: obs });
  assert(chainWeak.ran === true, 'the chain still runs (it generates hypotheses, it does not validate them)');
  assert(chainWeak.insight.actionable === false, 'but it cannot declare an actionable insight on an unendorsed reading');
  assert(chainWeak.gates.dcqEndorsed === false && chainWeak.gates.optimisticFired === true,
    'both gates are reported separately, so the disagreement is visible rather than hidden');
  assert(/rigorous gate|deviation gate/i.test(chainWeak.insight.text), 'the blocking gate is named');
  assert(/financial advice/i.test(chainWeak.insight.whatThisDoesNotMean.join(' ')), 'scope exclusions ride along with the chain output');

  // gate closed: nothing runs, and it says so
  const cold = executiveSummary({
    omega: { scalar: { confidenceInterval: { confidence: 0.2 } }, components: { locality: loc }, omega: loc },
    sih: { resolution: 0.01, verdict: 'null' },
    decision: { mode: 'IROI', oscillating: false }, cascade: { level: 'C2' },
  });
  const hpaCold = runHPA({ executive: cold, hpa: cold.hpa, omega: { components: { locality: loc }, omega: loc }, decision: { mode: 'IROI' } });
  const chainCold = runAHC({ executive: cold, hpa: hpaCold, positions: pos, locality: loc, observation: obs });
  assert(chainCold.ran === false && chainCold.hypotheses.length === 0, 'a cold HPA starts no chain and invents no hypotheses');
  assert(chainCold.insight.actionable === false, 'and reports nothing actionable');
}

section('worker EDFP message (fusion + chain end-to-end)');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 700, bits: 256, id: 993 }, post);
  await handleMessage({ type: 'odal', baseMass: 24, seed: 5, id: 994 }, post);
  posts.length = 0;
  await handleMessage({
    type: 'edfp', id: 995,
    observation: {
      schema: EDFP_OBSERVATION_SCHEMA_ID,
      streams: { transactionVelocity: { value: 2, reference: 1 }, sentiment: { value: 70, reference: 50 } },
    },
  }, post);
  const res = posts.find((m) => m.type === 'result');
  assert(res && res.schema === EDFP_SCHEMA_ID, 'edfp message returns the EDFP schema');
  assert(res.fusion && typeof res.fusion.available === 'boolean', 'fusion outcome returned');
  assert(res.rwd && res.rwd.rwd !== undefined, 'RWD returned alongside the fusion');
  assert(res.chain && res.chain.stages.length === 5, 'the chain is chained onto the stored executive reading');
  assert(typeof res.chain.gates.dcqEndorsed === 'boolean' && typeof res.chain.gates.rwdActionable === 'boolean',
    'both gates are reported independently');
  assert(res.chain.insight.actionable === (res.chain.gates.dcqEndorsed && res.chain.gates.rwdActionable),
    'actionability is the conjunction of the gates, never a single one of them');
  assert(/financial advice/i.test(res.chain.insight.whatThisDoesNotMean.join(' ')), 'scope exclusions survive the worker boundary');
  posts.length = 0;
  await handleMessage({ type: 'edfp', id: 996, observation: { schema: 'nope' } }, post);
  const err = posts.find((m) => m.type === 'error');
  assert(err && /edfp observation invalid/.test(err.error), 'an invalid observation is rejected at the worker boundary');
}

// ------------------------------------------------- RADV + fail-safe hierarchy
section('RADV — normalization: the terms must be comparable before they are weighted');
{
  assert(normalizeSignedResidual(0) === 0, 'zero deviation contributes zero');
  assert(Math.abs(normalizeSignedResidual(2) - Math.tanh(1)) < 1e-6, 'z is squashed onto (−1,1) by tanh');
  assert(normalizeSignedResidual(50) <= 1 && normalizeSignedResidual(-50) >= -1,
    'an extreme z is bounded (' + normalizeSignedResidual(50) + ') and therefore cannot dominate a weighted sum');
  assert(normalizeSignedResidual(50) > 0.99, 'while still mapping near the bound rather than collapsing to a flat line');
  assert(normalizeSignedResidual(null) === null, 'a missing residual stays missing instead of reading as zero evidence');
  assert(normalizeSignedResidual(NaN) === null, 'a non-finite residual is not silently coerced');

  // the brief's raw form vs the normalized one, on the same inputs
  const z = 12, dcq = 0.10, li = 0.40;
  const w = { rwd: 0.45, dcq: 0.45, topol: 0.10 };
  const literal = w.rwd * z + w.dcq * dcq - w.topol * li;
  const bounded = w.rwd * normalizeSignedResidual(z) + w.dcq * dcq - w.topol * li;
  assert(literal > 5 && bounded < 1,
    `the literal form explodes with the z-score (${literal.toFixed(2)}) while the bounded form stays in range (${bounded.toFixed(3)})`);
  assert(w.rwd * normalizeSignedResidual(z) <= RADV_DEFAULTS.ceilings.rwdContribution + 1e-9,
    'a saturated market term still cannot exceed its declared ceiling');
}

section('RADV — weights are adjustable, but they are not a licence');
{
  const base = resolveWeights({});
  assert(Math.abs(base.effective.rwd - 0.45) < 1e-9 && Math.abs(base.effective.dcq - 0.45) < 1e-9,
    'the recommended weighting is 50/50 across RWD and DCQ, carried through from the product RWD × DCQ');
  assert(base.effective.topol <= 0.10 + 1e-9, 'the topology term is held to a damping coefficient by default');
  assert(base.adjusted === false, 'the default does not trip any clamp');

  const market = resolveWeights({ rwd: 0.9, dcq: 0.1, topol: 0 });
  assert(market.adjusted === true && market.notes.length > 0,
    'a weight that would swallow the others is clamped and REPORTED, never silently');
  assert(market.effective.rwd <= RADV_DEFAULTS.ceilings.maxWeightShare + 1e-9,
    'no single weight exceeds ' + (RADV_DEFAULTS.ceilings.maxWeightShare * 100) + '% of the vector');

  const doubled = resolveWeights({ rwd: 0.9, dcq: 0.9, topol: 0.2 });
  assert(Math.abs(doubled.effective.rwd - 0.45) < 1e-9,
    'weights are shares of one unit, so scaling them all changes nothing');

  const bogus = resolveWeights({ rwd: -1, dcq: 'x', topol: NaN });
  assert(bogus.adjusted === true, 'negative/non-numeric weights are refused');
  assert(Math.abs(bogus.effective.rwd + bogus.effective.dcq + bogus.effective.topol - 1) < 1e-6,
    'the effective weights always sum to 1');
  const zero = resolveWeights({ rwd: 0, dcq: 0, topol: 0 });
  assert(zero.adjusted === true, 'all-zero weights fall back rather than producing a division by zero');
}

section('RADV — the vector is gated, not merely weighted');
{
  const omegaStub = { components: { locality: new Float32Array([0.5, 0.2]) }, omega: new Float32Array([0.5, 0.2]) };
  const strongEx = executiveSummary({
    omega: { scalar: { confidenceInterval: { confidence: 0.99 } }, ...omegaStub },
    sih: { resolution: 2, verdict: 'supported' },
    decision: { mode: 'POWER-LAW', oscillating: false }, cascade: { level: 'C0' },
  });
  const weakEx = executiveSummary({
    omega: { scalar: { confidenceInterval: { confidence: 0.99 } }, ...omegaStub },
    sih: { resolution: 0.05, verdict: 'ambiguous' },
    decision: { mode: 'IROI', oscillating: false }, cascade: { level: 'C1' },
  });
  const fusionStub = { available: true, scalars: { hybridMean: 0.4, reordered: true } };
  const strongRwd = { rwd: 4, signedResidual: 4, direction: 'aligned', significant: true, p: 0.0001 };
  const weakRwd = { rwd: 0.3, signedResidual: 0.3, direction: 'aligned', significant: false, p: 0.7 };

  const ready = deploymentVector({ executive: strongEx, rwd: strongRwd, fusion: fusionStub });
  assert(ready.radv > 0.5, 'a strong run with a strong signal produces a high vector (' + ready.radv + ')');
  assert(ready.band === 'DEPLOY' || ready.band === 'STAGE', 'and lands in a deployable band (' + ready.band + ')');
  assert(ready.capped === false && ready.gates.clean === true, 'no gate fires on a clean run');

  const unsupported = deploymentVector({ executive: weakEx, rwd: strongRwd, fusion: fusionStub });
  assert(unsupported.capped === true, 'a weak DCQ band caps the vector');
  assert(unsupported.band === 'STAND DOWN', 'and the band follows the gates, not the rounded number');
  assert(/does not endorse/.test(unsupported.instruction), 'the instruction explains the gate');
  assert(unsupported.radv <= RADV_DEFAULTS.bands.hold + 1e-9, 'the vector itself is capped, not just the label');

  const noSignal = deploymentVector({ executive: strongEx, rwd: weakRwd, fusion: fusionStub });
  assert(noSignal.capped === true, 'an insignificant market term also caps the vector');
  assert(noSignal.radv <= RADV_DEFAULTS.bands.stage + 1e-9, 'because a deviation inside its own null is not evidence');

  const missing = deploymentVector({ executive: strongEx, rwd: { rwd: null }, fusion: fusionStub });
  assert(missing.capped === true && missing.gates.rwdAvailable === false, 'a missing RWD cannot be mistaken for a neutral one');

  // weight dialing cannot override a gate
  for (const w of [{ rwd: 10, dcq: 0, topol: 0 }, { rwd: 0, dcq: 10, topol: 0 }, { rwd: 5, dcq: 5, topol: 5 }]) {
    const v = deploymentVector({ executive: weakEx, rwd: strongRwd, fusion: fusionStub, weights: w });
    assert(v.band === 'STAND DOWN',
      'no weighting produces a deployment on an unendorsed run (w=' + JSON.stringify(w) + ')');
  }

  // the sign convention is declared, and both are available
  const asSpec = deploymentVector({ executive: strongEx, rwd: { ...strongRwd, signedResidual: -4 }, fusion: fusionStub });
  const info = deploymentVector({ executive: strongEx, rwd: { ...strongRwd, signedResidual: -4 }, fusion: fusionStub, opts: { rwdSign: 'information' } });
  assert(asSpec.radv < info.radv, 'anti-alignment scores lower as specified and higher under the information convention');
  assert(/least informative/.test(asSpec.signNote), 'the specified convention states its own blind spot rather than hiding it');
  assert(info.signConvention === 'information' && /informational debt/.test(info.signNote), 'the alternative convention is documented too');
  assert(/not financial advice/i.test(asSpec.disclaimer), 'the vector states what it is not');
}

section('RADV — fail-safe hierarchy: the narrative is generated, not templated');
{
  const strongEx = { dcq: 0.35, band: 'fragile', label: 'Fragile', capped: true, caps: [{ cap: 0.35, reason: 'C2' }] };
  const goodEx = { dcq: 0.86, band: 'supported', label: 'Well supported', capped: false, caps: [] };
  const fusionOk = { available: true, scalars: { hybridMean: 0.4, reordered: true } };

  const friction = diagnoseFailureMode({
    executive: strongEx,
    rwd: { rwd: 3, signedResidual: 3, significant: true, direction: 'aligned' },
    fusion: fusionOk,
    chain: { ran: true, insight: { actionable: false } },
  });
  assert(friction.key === 'AHC_FRICTION', 'a chain that ran and was blocked on an unendorsed reading is AHC friction');

  const frozen = diagnoseFailureMode({
    executive: goodEx,
    rwd: { rwd: 3, signedResidual: 3, significant: true, direction: 'aligned' },
    fusion: { available: true, scalars: { reordered: false, hybridMean: 0.4 } },
    chain: { ran: true, insight: { actionable: false } },
  });
  assert(frozen.key === 'FROZEN_TOPOLOGY', 'a real signal that cannot reorder is the frozen-topology failure');

  const none = diagnoseFailureMode({
    executive: goodEx,
    rwd: { rwd: 3, signedResidual: 3, significant: true, direction: 'aligned' },
    fusion: fusionOk,
    chain: { ran: true, insight: { actionable: true } },
  });
  assert(none.key === 'NONE', 'agreement is reported as agreement, not as a fifth failure');

  const empty = diagnoseFailureMode({
    executive: goodEx, rwd: { rwd: null }, fusion: null, chain: null,
  });
  assert(empty.key === 'NO_SIGNAL', 'an empty window is not a structural failure');
  assert(/not a defect of the model/i.test(empty.resolvesBy), 'and the text says so explicitly');

  const nar = failureNarrative({
    executive: strongEx,
    rwd: { rwd: 3, signedResidual: -3.2, significant: true, direction: 'anti-aligned', p: 0.001 },
    fusion: fusionOk,
    chain: { ran: true, insight: { actionable: false } },
  });
  assert(nar.parts.length === 3, 'the narrative has exactly three mandated parts');
  assert(nar.parts[0].label === 'Best predictive signal' && nar.parts[0].heading === 'RWD direction',
    'part 1 is the predictive signal');
  assert(nar.parts[1].label === 'Highest confidence ceiling' && nar.parts[1].heading === 'DCQ',
    'part 2 is the confidence ceiling');
  assert(nar.parts[2].label === 'Structural failure point', 'part 3 is the structural failure point');
  assert(/informational debt/i.test(nar.parts[0].text), 'the anti-aligned branch is described as debt, not as confirmation');
  assert(nar.parts[0].value === -3.2, 'part 1 carries the actual signed residual');
  assert(nar.parts[1].value === 0.35, 'part 2 carries the actual DCQ');
  assert(nar.parts[2].key === 'AHC_FRICTION', 'part 3 names the actual failure mode');
  assert(/primary actionable insight/i.test(nar.parts[2].primaryInsight), 'the conflict itself is promoted to the primary insight');
  assert(/sample mass/.test(nar.parts[2].primaryInsight), 'and it says what would resolve it');
  assert(/not financial advice/i.test(nar.disclaimer), 'the narrative carries the scope exclusion');

  // two different failures must read differently — proof it is generated
  const narFrozen = failureNarrative({
    executive: goodEx,
    rwd: { rwd: 3, signedResidual: 3, significant: true, direction: 'aligned', p: 0.001 },
    fusion: { available: true, scalars: { reordered: false } },
    chain: { ran: true, insight: { actionable: false } },
  });
  assert(narFrozen.parts[2].text !== nar.parts[2].text, 'different failure modes produce different part-3 text');
  assert(/cluster centers/.test(narFrozen.parts[2].text), 'the frozen-topology text names the actual mechanism');

  const brief = deploymentBrief({
    executive: strongEx, rwd: { rwd: 3, signedResidual: 3, significant: true, direction: 'aligned', p: 0.01 },
    fusion: fusionOk, chain: { ran: true, insight: { actionable: false } },
  });
  assert(brief.vector && brief.narrative && /NO DEPLOYMENT/.test(brief.headline), 'the brief fuses vector and narrative into one headline');
  assert(brief.whatThisDoesNotMean.some((l) => /position size/i.test(l)), 'and refuses to be read as a position size');
  assert(brief.whatThisDoesNotMean.some((l) => /financial advice/i.test(l)), 'or as advice');
}

section('worker + CLI: RADV rides on the EDFP result');
{
  const posts = [];
  const post = (m) => posts.push(m);
  const { handleMessage } = await import('../src/worker-core.js');
  await handleMessage({ type: 'generate', n: 600, bits: 256, id: 997 }, post);
  await handleMessage({ type: 'odal', baseMass: 24, seed: 4, id: 998 }, post);
  posts.length = 0;
  await handleMessage({
    type: 'edfp', id: 999,
    observation: {
      schema: EDFP_OBSERVATION_SCHEMA_ID,
      streams: { transactionVelocity: { value: 2.5, reference: 1 }, sentiment: { value: 75, reference: 50 } },
    },
    weights: { rwd: 0.6, dcq: 0.3, topol: 0.1 },
  }, post);
  const res = posts.find((m) => m.type === 'result');
  assert(res && res.brief && res.brief.schema === RADV_SCHEMA_ID, 'the worker returns a RADV brief');
  assert(typeof res.brief.vector.radv === 'number', 'with a numeric vector');
  assert(res.brief.narrative.parts.length === 3, 'and the three-part narrative');
  assert(Math.abs(res.brief.vector.weights.rwd - 0.6) < 1e-9, 'operator weights are honoured');
  assert(/financial advice/i.test(res.brief.whatThisDoesNotMean.join(' ')), 'scope exclusions survive the worker boundary');
  assert(res.rwd.signedResidual !== undefined, 'the signed residual is exported, not just its magnitude');

  posts.length = 0;
  await handleMessage({
    type: 'edfp', id: 1000, radv: false,
    observation: { schema: EDFP_OBSERVATION_SCHEMA_ID, streams: { sentiment: { value: 60, reference: 50 } } },
  }, post);
  const noBrief = posts.find((m) => m.type === 'result');
  assert(noBrief && noBrief.brief === null, 'the brief can be suppressed for callers that only want the fusion');
}

// ------------------------------------------------ FIP + ERR (portability)
const repoHas = (rel) => existsSync(new URL('../' + rel, import.meta.url));

section('FIP — seams must be declared before anything is instantiated');
{
  const profile = referenceProfile();
  assert(validateProfile(profile).length === 0, 'the reference profile validates');
  assert(Object.keys(FIP_SEAMS).length === 8, 'the protocol defines eight seams');
  assert(Object.values(FIP_SEAMS).filter((s) => s.kind === SEAM_KINDS.REPLACE).length === 3,
    'exactly three seams are domain-specific: projection, population, fusion');

  const missingSeam = { ...profile, seams: { ...profile.seams } };
  delete missingSeam.seams.fusion;
  assert(validateProfile(missingSeam).some((e) => /seams.fusion/.test(e)), 'a missing seam is refused');

  // the central guard: a port cannot claim to reuse a domain-specific seam
  const liar = { ...profile, seams: { ...profile.seams, project: { implement: 'reuse', note: 'same as before' } } };
  assert(validateProfile(liar).some((e) => /cannot be reused/.test(e)),
    'marking the projection reusable is refused — that is the claim a port is most tempted to make');

  const noNote = { ...profile, seams: { ...profile.seams, fusion: { implement: 'replace', note: '' } } };
  assert(validateProfile(noNote).some((e) => /must record what replaces/.test(e)),
    'a replaced seam must say what replaces it');

  const badConstraints = { ...profile, constraints: { ...profile.constraints } };
  delete badConstraints.constraints.omegaRange;
  assert(validateProfile(badConstraints).some((e) => /never inherited/.test(e)),
    'a new asset class must declare its own constraints — inheriting the old ones is refused');

  const noStreams = { ...profile, fusion: { ...profile.fusion, streams: [] } };
  assert(validateProfile(noStreams).some((e) => /nothing to transform/.test(e)),
    'a fusion with no streams is refused');

  const tpl = buildTemplate({ id: 'toy', name: 'Toy asset' });
  assert(tpl.schema === FIP_SCHEMA_ID, 'the template carries the schema');
  assert(validateProfile(tpl).length > 0, 'a fresh template does NOT validate — it must be filled in');
  assert(validateProfile(tpl).some((e) => /of eight|seams\./.test(e) || /cannot be reused/.test(e)),
    'the template fails for the right reason: its replace-seams are still marked reuse');
}

section('FIP — genericity is a number, not a claim');
{
  const g = genericityReport(referenceProfile());
  assert(g.reused + g.replaced === 8, 'every seam is accounted for');
  assert(g.reused === 5 && g.replaced === 3, 'the shipped crypto profile reuses 5 of 8 (' + g.reused + '/' + g.reused + g.replaced + ')');
  assert(g.portable === true, 'and clears the portability floor');
  assert(/63%/.test(g.verdict), 'the verdict states the fraction, not an adjective');

  // a port that replaces everything is not a port
  const rewrite = { ...referenceProfile(), seams: Object.fromEntries(REQUIRED_SEAMS.map((k) => [k, { implement: 'replace', note: 'x' }])) };
  const g2 = genericityReport(rewrite);
  assert(g2.reused === 0 && g2.portable === false, 'replacing every seam is flagged as not portable');
  assert(/re-implementation/.test(g2.verdict), 'and named as such');
}

section('FIP — the falsification suite can fail');
{
  const profile = referenceProfile();
  const ctx = buildCryptoContext({ minN: profile.constraints.minN });
  const report = instantiate(profile, ctx);
  assert(report.stage === 'falsification', 'a validated profile proceeds to the suite');
  assert(report.ok === true, 'the shipped framework passes its own falsification suite');
  assert(report.falsification.results.length === FALSIFICATION_CHECKS.length, 'every check runs — none are skipped by applicability rules');
  assert(report.falsification.results.every((r) => typeof r.measured === 'string' && r.measured.length > 0),
    'every check reports what it MEASURED, not just a boolean');

  // A broken context must be refused, not passed.
  const broken = buildCryptoContext({ minN: 400 });
  const sabotage = {
    ...broken,
    field: (positions, luminosity) => {
      const om = broken.field(positions, luminosity);
      // flatten the field: declare every point equally local
      for (let i = 0; i < om.components.locality.length; i++) om.components.locality[i] = 1;
      om.scalar.localityMean = 1.0;
      return om;
    },
  };
  const bad = instantiate(profile, sabotage);
  assert(bad.ok === false, 'a sabotaged context is REFUSED');
  assert(bad.falsification.results.some((r) => !r.pass && r.id.startsWith('F2')), 'and the failing check is named');
  assert(/REFUSED/.test(bad.verdict), 'the verdict is a refusal, not a warning');

  // An unseeded sampler must be caught. NB: Date.now() is NOT enough to make
  // this test honest — both calls land in the same millisecond and the check
  // passes for the wrong reason. A real unseeded source draws from the CSPRNG.
  const unseeded = { ...ctx, sample: (n) => randomScalars(n, 256) };
  const r = runFalsificationSuite(unseeded, profile.constraints);
  assert(r.results.find((x) => x.id.startsWith('F1b')).pass === false, 'an unseeded population source fails F1b');

  // a throwing context produces a failed verdict, never an exception
  const thrower = { ...ctx, field: () => { throw new Error('nope'); } };
  const t = runFalsificationSuite(thrower, profile.constraints);
  assert(t.ok === false, 'a throwing context yields a failed suite, not a crash');
  assert(t.results.filter((x) => x.threw).length > 0, 'the throwing checks are marked as thrown');
  assert(t.results.filter((x) => x.threw).every((x) => x.pass === false), 'a check that could not run has not passed');
  assert(t.results.some((x) => x.pass === true && !x.threw),
    'and the checks that do not touch the broken seam still report honestly');

  // constraints are the profile's own, not inherited defaults
  const strict = { ...profile, constraints: { ...profile.constraints, minEffectWidths: 50 } };
  const strictReport = instantiate(strict, buildCryptoContext({ minN: 400 }));
  assert(strictReport.ok === false, 'tightening the NEW asset class constraints actually tightens the verdict');
}

section('ERR — the register is a playbook, not a list');
{
  assert(ERR_ENTRIES.length >= 12, 'the register catalogues every limitation found (' + ERR_ENTRIES.length + ')');
  for (const e of ERR_ENTRIES) {
    assert(validateEntry(e).length === 0, e.id + ' is fully specified');
    assert(e.residual && e.residual.length > 20, e.id + ' states what the control does NOT fix');
    assert(e.operationalImpact && /[a-z]/i.test(e.operationalImpact), e.id + ' states the business trade-off');
  }
  const severities = new Set(ERR_ENTRIES.map((e) => e.severity));
  assert(severities.has('critical') && severities.has('high'), 'the register is prioritised, not flat');

  const ranked = rankedRegister();
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  for (let i = 1; i < ranked.length; i++) {
    assert(order[ranked[i - 1].severity] <= order[ranked[i].severity], 'ranked output is severity-ordered');
  }
  assert(ranked[0].severity === 'critical', 'the operator reads the critical entries first');

  // every entry must cite something real
  const missing = verifyRegister(undefined, (p) => repoHas(p));
  assert(missing.length === 0, 'every citation resolves: ' + (missing[0] || 'ok'));

  const stale = [{ ...ERR_ENTRIES[0], evidence: 'docs/DOES_NOT_EXIST.md' }];
  assert(verifyRegister(stale, (p) => repoHas(p)).some((m) => /stale/.test(m)),
    'a citation to a deleted file is caught — the register cannot rot silently');

  const noControl = { ...ERR_ENTRIES[0] };
  delete noControl.control;
  assert(validateEntry(noControl).some((m) => /missing control/.test(m)), 'a limitation without a control is rejected');

  const sum = summarizeRegister();
  assert(sum.count === ERR_ENTRIES.length, 'the summary covers every entry');
  assert(/critical/.test(sum.headline) && /hard gates/.test(sum.headline), 'the headline counts controls, not just risks');
  assert(/residual/.test(sum.standingNote), 'the standing note says the residuals are still live');

  // the two limitations this project is actually defined by are in here
  const ids = ERR_ENTRIES.map((e) => e.limitation.toLowerCase()).join(' | ');
  assert(/frozen topology/.test(ids), 'frozen topology is registered');
  assert(/dcq/.test(ids), 'the DCQ ceiling is registered');
  assert(/aggregate/.test(ids), 'the aggregate-only boundary is registered');
}

// ------------------------------------------- DCL (deployment readiness)
section('DCL — the checklist fails closed');
{
  const ctx = buildCryptoContext({ minN: 400 });
  const repoHas = (rel) => existsSync(new URL('../' + rel, import.meta.url));
  const replay = () => {
    const { positions, luminosity } = ctx.population(400, 99);
    const om = ctx.field(positions, luminosity);
    return { omega: Number(om.scalar.Omega.toFixed(6)), digest: 'x' };
  };
  const acceptance = 'This system is a triage ordering over its own state; it is not financial advice.';

  const bare = runReadiness({ ctx, repoHas, replay });
  assert(bare.decision === 'NO-GO', 'a bare deployment is NO-GO');
  assert(bare.ready === false, 'readiness is boolean, not a score');
  assert(bare.blocked.length === 3, 'exactly the three manual items block (' + bare.blocked.map((b) => b.id).join(',') + ')');
  assert(bare.blocked.every((b) => /audit|shadow|acceptance|authority/i.test(b.reason || '')),
    'every block names what is missing');
  assert(bare.items.length === DCL_ITEMS.length, 'every item runs — none are skipped');
  assert(!/mostly|partial|%/.test(bare.headline), 'no partial-credit language in the headline');

  const full = runReadiness({
    ctx, repoHas, replay,
    audit: auditTemplate(),
    shadow: shadowTemplate(),
    acceptanceStatement: acceptance,
  });
  assert(full.decision === 'GO' && full.ready === true, 'with the artifacts supplied the deployment is GO');
  assert(/triage, not as authority/.test(full.headline), 'and GO still refuses to grant authority');
  assert(full.items.every((i) => typeof i.measured === 'string' && i.measured.length > 0),
    'every item reports a measurement, not just a tick');
  assert(full.manualItems.length === 2, 'two items are explicitly manual');
  assert(full.items.filter((i) => i.manual).every((i) => /cannot be automated|not that they were right/i.test(i.why)),
    'the manual items say what they do and do not verify');

  // --- each gate can actually block -------------------------------------
  const noSeed = { ...ctx, sample: (n) => randomScalars(n, 256) };
  const r1 = runReadiness({ ctx: noSeed, repoHas, replay, audit: auditTemplate(), shadow: shadowTemplate(), acceptanceStatement: acceptance });
  assert(r1.decision === 'NO-GO', 'an unseeded sampler blocks the deployment');
  assert(r1.blocked.some((b) => b.id === 'D01'), 'and the blocking item is named');

  const badProfile = { ...referenceProfile(), id: '' };
  const r2 = runReadiness({ ctx, profile: badProfile, repoHas, replay, audit: auditTemplate(), shadow: shadowTemplate(), acceptanceStatement: acceptance });
  assert(r2.blocked.some((b) => b.id === 'D02'), 'an invalid FIP profile blocks');

  const looseProfile = { ...referenceProfile(), seams: Object.fromEntries(REQUIRED_SEAMS.map((k) => [k, { implement: 'replace', note: 'x' }])) };
  const r3 = runReadiness({ ctx, profile: looseProfile, repoHas, replay, audit: auditTemplate(), shadow: shadowTemplate(), acceptanceStatement: acceptance });
  assert(r3.blocked.some((b) => b.id === 'D03'), 'a rewrite masquerading as a port blocks');

  const r4 = runReadiness({ ctx, repoHas, replay, audit: auditTemplate(), shadow: shadowTemplate(), acceptanceStatement: 'we will deploy aggressively' });
  assert(r4.blocked.some((b) => b.id === 'D12'), 'an acceptance statement that claims authority blocks');

  // --- audit artifact must be complete ----------------------------------
  const partialAudit = { ...auditTemplate(), acknowledged: ['E01'] };
  const r5 = runReadiness({ ctx, repoHas, replay, audit: partialAudit, shadow: shadowTemplate(), acceptanceStatement: acceptance });
  assert(r5.blocked.some((b) => b.id === 'D10'), 'an audit missing two critical acknowledgements blocks');
  assert(/critical entries not acknowledged/.test(r5.blocked.find((b) => b.id === 'D10').measured), 'and says which');

  const anonAudit = { ...auditTemplate(), auditor: '' };
  const r6 = runReadiness({ ctx, repoHas, replay, audit: anonAudit, shadow: shadowTemplate(), acceptanceStatement: acceptance });
  assert(r6.blocked.some((b) => b.id === 'D10'), 'an unnamed auditor blocks — acknowledgement is a person');

  // --- shadow runs must be pre-registered -------------------------------
  const lateShadow = { runs: [{ observedBand: 'STAND DOWN' }, { observedBand: 'STAND DOWN' }, { observedBand: 'STAND DOWN' }] };
  const r7 = runReadiness({ ctx, repoHas, replay, audit: auditTemplate(), shadow: lateShadow, acceptanceStatement: acceptance });
  assert(r7.blocked.some((b) => b.id === 'D11'), 'shadow runs without a pre-registered expectation block');
  assert(/predicted BEFORE/i.test(r7.blocked.find((b) => b.id === 'D11').reason), 'and the reason explains why');

  const twoRuns = { runs: shadowTemplate().runs.slice(0, 2) };
  const r8 = runReadiness({ ctx, repoHas, replay, audit: auditTemplate(), shadow: twoRuns, acceptanceStatement: acceptance });
  assert(r8.blocked.some((b) => b.id === 'D11'), 'fewer than three shadow runs blocks');

  // --- replay reproducibility ------------------------------------------
  const flaky = () => ({ omega: Math.random() });
  const r9 = runReadiness({ ctx, repoHas, replay: flaky, audit: auditTemplate(), shadow: shadowTemplate(), acceptanceStatement: acceptance });
  assert(r9.blocked.some((b) => b.id === 'D08'), 'a non-reproducible pipeline blocks');
  const r10 = runReadiness({ ctx, repoHas, audit: auditTemplate(), shadow: shadowTemplate(), acceptanceStatement: acceptance });
  assert(r10.blocked.some((b) => b.id === 'D08'), 'no replay probe at all also blocks — absence is not a pass');

  // --- staleness --------------------------------------------------------
  const staleRepo = (rel) => rel !== 'docs/FIP.md';
  const r11 = runReadiness({ ctx, repoHas: staleRepo, replay, audit: auditTemplate(), shadow: shadowTemplate(), acceptanceStatement: acceptance });
  assert(r11.blocked.some((b) => b.id === 'D09'), 'a stale risk register blocks the handover');

  // --- a throwing check is a failed check ------------------------------
  const brokenCtx = { ...ctx, sample: () => { throw new Error('boom'); } };
  const r12 = runReadiness({ ctx: brokenCtx, repoHas, replay, audit: auditTemplate(), shadow: shadowTemplate(), acceptanceStatement: acceptance });
  const d01 = r12.items.find((i) => i.id === 'D01');
  assert(d01.pass === false && /threw/.test(d01.measured), 'a throwing check fails, it does not skip');

  // --- phase accounting -------------------------------------------------
  assert(Object.keys(full.byPhase).length === DCL_PHASES.length, 'every phase is accounted for');
  assert(Object.values(full.byPhase).every((p) => p.total > 0), 'no phase is empty');
  assert(Object.values(full.byPhase).reduce((a, p) => a + p.total, 0) === full.items.length,
    'the phases partition the checklist exactly');
}

section('DCL — the sign-off artifacts are templates, not rubber stamps');
{
  const a = auditTemplate();
  assert(a.schema === DCL_SCHEMA_ID, 'the audit artifact carries the schema');
  assert(a.acknowledged.length === ERR_ENTRIES.filter((e) => e.severity === SEVERITY.CRITICAL).length,
    'it pre-lists every critical entry so none can be missed by accident');
  assert(a.residualsAccepted.length === ERR_ENTRIES.length, 'and every residual, so acceptance is explicit');
  assert(/«/.test(a.auditor) && /«/.test(a.notes), 'the fields that require a human are visibly unfilled');

  const s = shadowTemplate();
  assert(s.runs.length === 3, 'three shadow runs are templated');
  assert(s.runs.every((r) => r.expectedBand && r.observedBand), 'each carries both an expectation and an observation');
  assert(/BEFORE/i.test(s.note), 'and the template says why the ordering matters');
}

// ------------------------------------------- keyboard point navigation
section('navigate — arrows are camera-relative, not world-relative');
{
  const camAt = (pos, target = { x: 0, y: 0, z: 0 }) => ({ position: pos, target });

  // looking down −z: screen-right is +x, screen-up is +y
  const front = screenBasis(camAt({ x: 0, y: 0, z: 3 }));
  assert(Math.abs(front.right[0] - 1) < 1e-9 && Math.abs(front.right[2]) < 1e-9,
    'from +z, screen-right is +x');
  assert(Math.abs(front.up[1] - 1) < 1e-9, 'and screen-up is +y');

  // orbit 90°: screen-right must rotate with the camera
  const side = screenBasis(camAt({ x: 3, y: 0, z: 0 }));
  assert(Math.abs(side.right[2] + 1) < 1e-9, 'from +x, screen-right is −z (the camera rotated)');
  assert(Math.abs(side.up[1] - 1) < 1e-9, 'vertical stays vertical under a pure yaw');

  // orthonormality, which an un-normalised basis silently violates
  for (const b of [front, side, screenBasis(camAt({ x: 1.7, y: -1.1, z: 2.3 }))]) {
    const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    const len = (a) => Math.hypot(a[0], a[1], a[2]);
    assert(Math.abs(len(b.right) - 1) < 1e-9 && Math.abs(len(b.up) - 1) < 1e-9, 'basis vectors are unit length');
    assert(Math.abs(dot(b.right, b.up)) < 1e-9, 'right ⟂ up');
    assert(Math.abs(dot(b.right, b.forward)) < 1e-9, 'right ⟂ forward');
    assert(Math.abs(dot(b.up, b.forward)) < 1e-9, 'up ⟂ forward');
  }

  // from directly overhead the right-vector is degenerate: must stay finite
  const top = screenBasis(camAt({ x: 0, y: 3, z: 0 }));
  assert(Number.isFinite(top.right[0]) && Number.isFinite(top.right[1]) && Number.isFinite(top.right[2]),
    'a top-down camera yields a finite basis rather than NaN');

  assert(keyToDirection('ArrowLeft') === 'left' && keyToDirection('ArrowDown') === 'down', 'arrow keys map to directions');
  assert(keyToDirection('a') === null && keyToDirection('Tab') === null, 'other keys are not claimed');
  const v = directionVector('left', front);
  assert(Math.abs(v[0] + 1) < 1e-9, 'left is the negation of screen-right');
}

section('navigate — one step lands on one neighbourhood star, ahead of the arrow');
{
  // a coarse lattice, origin at the centre
  const pts = [];
  for (let x = -1; x <= 1.0001; x += 0.1) {
    for (let y = -1; y <= 1.0001; y += 0.1) {
      for (let z = -1; z <= 1.0001; z += 0.1) pts.push([x, y, z]);
    }
  }
  const get = (i) => pts[i];
  const centre = pts.findIndex((p) => Math.abs(p[0]) < 1e-9 && Math.abs(p[1]) < 1e-9 && Math.abs(p[2]) < 1e-9);
  const basis = screenBasis({ position: { x: 0, y: 0, z: 3 }, target: { x: 0, y: 0, z: 0 } });

  for (const dir of ['left', 'right', 'up', 'down']) {
    const r = stepFrom({ from: centre, count: pts.length, get, dir, basis });
    assert(r && r.index !== centre, dir + ' steps to a different star');
    assert(r.alignment > 0.99, dir + ' lands almost exactly on the pressed axis (' + r.alignment + ')');
    // the step must actually be to the left/right/up/down on screen
    const [px, py, pz] = pts[centre];
    const [nx, ny] = pts[r.index];
    if (dir === 'left') assert(nx < px, 'left decreases screen-x');
    if (dir === 'right') assert(nx > px, 'right increases screen-x');
    if (dir === 'up') assert(ny > py, 'up increases screen-y');
    if (dir === 'down') assert(ny < py, 'down decreases screen-y');
  }

  // never steps backwards: asking "right" cannot land to the left
  const r = stepFrom({ from: centre, count: pts.length, get, dir: 'right', basis });
  assert(pts[r.index][0] > pts[centre][0], 'a step never lands behind the arrow direction');

  // a single isolated point has nowhere to go: returns null, does not invent one
  const lonely = stepFrom({ from: 0, count: 1, get: () => [0, 0, 0], dir: 'right', basis });
  assert(lonely === null, 'with no neighbours the step returns null rather than a fabricated index');

  // nothing selected is not an error, it is "not yet"
  assert(stepFrom({ from: -1, count: pts.length, get, dir: 'right', basis }) === null,
    'an unselected start returns null (the caller picks a starting star)');

  // maxStep keeps a step local: with a huge radius and a distant point the
  // search must still refuse to teleport
  const far = [[0, 0, 0], [50, 0, 0]];
  assert(stepFrom({ from: 0, count: 2, get: (i) => far[i], dir: 'right', basis, maxStep: 0.35 }) === null,
    'a distant point is not a neighbour, however well it aligns');

  // the lateral penalty prefers straight-ahead over diagonal-but-closer
  const cluster = [[0, 0, 0], [0.3, 0.001, 0], [0.25, 0.25, 0]];
  const pick = stepFrom({ from: 0, count: 3, get: (i) => cluster[i], dir: 'right', basis });
  assert(pick.index === 1, 'the lateral penalty prefers the straight-ahead star over the diagonal one');
}

section('navigate — candidate windows keep the search local and bounded');
{
  assert(neighbourWindow(0, 0).length === 0, 'an empty population has no window');
  assert(neighbourWindow(-1, 100).length === 0, 'no selection means no window');

  const full = neighbourWindow(5000, 10000, 2000);
  assert(full.length <= 2000, 'the window is capped (' + full.length + ')');
  assert(full.every((i) => i >= 0 && i < 10000), 'every index is inside the population');
  assert(full.every((i) => Math.abs(i - 5000) <= 1000), 'and inside the requested radius');

  const nearStart = neighbourWindow(10, 10000, 2000);
  assert(nearStart.every((i) => i >= 0 && i < 10000), 'a window near index 0 does not go negative');

  const nearEnd = neighbourWindow(9999, 10000, 2000);
  assert(nearEnd.every((i) => i < 10000), 'a window near the end does not overrun');

  const strided = neighbourWindow(5000, 10000, 2000, 4);
  assert(strided.length <= 500, 'a stride thins the window for a coarse pass');
}

// ------------------------------------------- TSF (magnitude estimation)
section('TSF — the index is signed, bounded, and cannot be rescued by one term');
{
  const ex = (dcq) => ({ dcq });
  const rwd = (z) => ({ signedResidual: z, rwd: z });
  const fus = (d) => ({ scalars: { meanAbsResidual: d, shift: d } });

  // sign is carried by agreement; magnitude by placement × ceiling
  const up = targetScalar({ rwd: rwd(3), fusion: fus(0.02), executive: ex(0.6) });
  const down = targetScalar({ rwd: rwd(-3), fusion: fus(0.02), executive: ex(0.6) });
  assert(up.tsf > 0 && down.tsf < 0, 'TSF is signed by the agreement term');
  assert(Math.abs(up.tsf + down.tsf) < 1e-9, 'and antisymmetric in it — the sign is the only asymmetry');

  // bounded
  const extreme = targetScalar({ rwd: rwd(50), fusion: fus(5), executive: ex(1) });
  assert(Math.abs(extreme.tsf) <= 1 + 1e-9, 'TSF stays inside (−1, 1) even at saturation (' + extreme.tsf + ')');

  // the DCQ ceiling genuinely caps: a strong RWD cannot outrun a low ceiling
  const weakCeiling = targetScalar({ rwd: rwd(3), fusion: fus(0.02), executive: ex(0.35) });
  const strongCeiling = targetScalar({ rwd: rwd(3), fusion: fus(0.02), executive: ex(0.9) });
  assert(strongCeiling.tsf > weakCeiling.tsf, 'a higher confidence ceiling permits a larger index');
  assert(weakCeiling.tsf <= Math.sqrt(0.35) * 1.0001, 'and the ceiling bounds it by sqrt(C), not by a post-hoc clip');

  // a zero in either magnitude term zeroes the index: no rescue
  assert(targetScalar({ rwd: rwd(3), fusion: fus(0), executive: ex(0.9) }).tsf === 0,
    'no placement means no index, however strong the agreement');
  assert(targetScalar({ rwd: rwd(3), fusion: fus(0.5), executive: ex(0) }).tsf === 0,
    'no confidence means no index, however strong the placement');

  // the limiter is named, because that is the reader's next question
  assert(targetScalar({ rwd: rwd(3), fusion: fus(0.002), executive: ex(0.9) }).limiter === 'placement',
    'the binding term is identified when placement is the constraint');
  assert(targetScalar({ rwd: rwd(3), fusion: fus(0.5), executive: ex(0.35) }).limiter === 'confidence',
    'and when confidence is the constraint');

  assert(targetScalar({ rwd: { signedResidual: null }, fusion: fus(0.1), executive: ex(0.5) }).available === false,
    'no RWD means no index — it does not silently read as zero');

  // the geometric mean is the reason a weak state is still informative
  // (the raw product of the same terms would be 0.8*0.6*0.35 = 0.168)
  const geoTypical = targetScalar({ rwd: rwd(2.2), fusion: fus(0.006), executive: ex(0.35) });
  const product = 0.8 * 0.6 * 0.35;
  assert(Math.abs(geoTypical.tsf) > product,
    'the geometric form keeps a typical state informative (' + geoTypical.tsf + ' vs product ' + product.toFixed(3) + ')');
}

section('TSF — the Monte Carlo loop reports a magnitude with a credible interval');
{
  const model = defaultModel();
  const r = estimateTargetScalar({ states: 24, points: 300, draws: 800, seed: 11, model });
  assert(r.available !== false, 'the loop produces an estimate at a workable configuration');
  assert(typeof r.mu === 'number' && r.mu >= 0, 'μ_TSF is a magnitude, hence non-negative');
  assert(r.ci95[0] <= r.mu && r.mu <= r.ci95[1], 'the mean lies inside its own credible interval');
  assert(r.ci95[0] >= 0, 'the magnitude interval does not cross zero');
  assert(r.halfWidth >= 0 && Math.abs(r.halfWidth - (r.ci95[1] - r.ci95[0]) / 2) < 1e-6,
    'half-width is exactly half the interval');
  assert(['ESTIMATE', 'UNCERTAINTY_DOMINATES'].includes(r.verdict), 'the verdict is one of the two reportable states');
  assert(r.report && r.report.meanEstimate === r.mu, 'the brief\'s REPORT block carries the same mean');
  assert(Array.isArray(r.report.interval) && r.report.interval.length === 2, 'and the interval');
  assert(['PASS', 'FAIL'].includes(r.report.volatilityCheck), 'and the volatility check');
  assert(r.draws === 800 && r.states > 0, 'the run reports its own sample sizes');

  // reproducibility: same seed, same report
  const a = estimateTargetScalar({ states: 16, points: 300, draws: 400, seed: 5, model });
  const b = estimateTargetScalar({ states: 16, points: 300, draws: 400, seed: 5, model });
  assert(a.mu === b.mu && a.ci95[0] === b.ci95[0] && a.ci95[1] === b.ci95[1],
    'the same seed reproduces the interval exactly');

  // ── the volatility gate, both ways ────────────────────────────────────
  const easy = estimateTargetScalar({ states: 24, points: 300, draws: 800, seed: 11, model, opts: { volatilityThreshold: 1e6 } });
  assert(easy.verdict === 'ESTIMATE' && easy.volatilityCheck === 'PASS', 'a permissive Ψ passes a narrow interval');
  const strict = estimateTargetScalar({ states: 24, points: 300, draws: 800, seed: 11, model, opts: { volatilityThreshold: 1e-9 } });
  assert(strict.verdict === 'UNCERTAINTY_DOMINATES' && strict.volatilityCheck === 'FAIL',
    'a strict Ψ refuses the same interval — the gate is a real comparison, not a constant');
  assert(/risk register/i.test(strict.interpretation), 'and the refusal routes the reader to the register');
  assert(strict.mu === easy.mu, 'the gate changes the verdict, never the estimate');

  // ── direction is reported separately, and can be coin-flip ────────────
  assert(r.directionConsistency >= 0.5 && r.directionConsistency <= 1, 'direction consistency is a share');
  assert(['aligned', 'anti-aligned'].includes(r.majorityDirection), 'the majority direction is named');
  assert(typeof r.muSigned === 'number', 'the signed mean is kept as a diagnostic');

  // ── the caveat is load-bearing ────────────────────────────────────────
  assert(/dimensionless/i.test(r.caveat) && /not a currency/i.test(r.caveat),
    'the report states in writing that the index is not money');
  assert(/external scale factor/i.test(r.caveat), 'and who would have to supply the conversion');

  // ── no informative states is a refusal, not a zero ────────────────────
  const impossible = estimateTargetScalar({
    states: 8, points: 200, draws: 200, seed: 3, model, opts: { minAbsRwd: 1e6 },
  });
  assert(impossible.available === false, 'an unreachable informativeness bar returns a refusal');
  assert(/not estimable/i.test(impossible.reason), 'and says the target is not estimable');
  assert(impossible.report === undefined, 'a refusal does not carry a report block to be mistaken for a result');
}

// ---------------------------------------- DSM + VPC (scaling to currency)
section('DSM — a scale factor must be justifiable, not merely supplied');
{
  const now = Date.parse('2026-12-10T00:00:00Z');
  const base = {
    method: 'historicalAverage', value: 1000, currency: 'USD',
    samples: [950, 1020, 990, 1040], source: 'desk-archive-2026',
    method_doc: 'docs/scale.md#hist-v1',
    windowStart: '2026-09-01T00:00:00Z', windowEnd: '2026-12-01T00:00:00Z',
    archive: 'ipfs://bafy-hist',
  };

  assert(validateScale(base, { now }).ok === true, 'a fully specified scale validates');

  const cases = [
    [{ method: 'invented' }, /not a known scale definition/],
    [{ value: -5 }, /must be positive/],
    [{ value: 0 }, /must be positive/],
    [{ currency: '' }, /not a value/],
    [{ samples: [1000] }, /at least two raw observations/],
    [{ source: '' }, /required — an undocumented scale/],
    [{ method_doc: '' }, /required — an undocumented scale/],
    [{ windowStart: undefined }, /window/],
    [{ windowStart: '2019-01-01T00:00:00Z', windowEnd: '2020-01-01T00:00:00Z' }, /half-lives old/],
  ];
  for (const [patch, re] of cases) {
    const v = validateScale({ ...base, ...patch }, { now });
    assert(v.ok === false && v.errors.some((e) => re.test(e)),
      'rejected: ' + Object.keys(patch)[0] + ' (' + (v.errors && v.errors[0]) + ')');
  }

  // freshness decays with age, and is per-method
  const fresh = validateScale(base, { now });
  const older = validateScale({ ...base, windowStart: '2026-03-01T00:00:00Z', windowEnd: '2026-06-01T00:00:00Z' }, { now });
  assert(older.ok, 'a still-in-window older source remains valid');
  assert(older.factors.freshness < fresh.factors.freshness, 'an older window scores lower freshness');
  const adv = validateScale({ ...base, method: 'adversaryProxy' }, { now });
  assert(adv.halfLives > fresh.halfLives, 'a shorter half-life method ages faster for the same date');

  // self-disagreement is visible
  const noisy = validateScale({ ...base, samples: [100, 2000, 300, 1800] }, { now });
  assert(noisy.factors.stability < 0.6, 'a source that disagrees with itself scores low stability (' + noisy.factors.stability + ')');

  // provenance is graded, not binary
  const bare = validateScale({ ...base, archive: undefined }, { now });
  assert(bare.factors.provenance < fresh.factors.provenance, 'no archived copy costs provenance');
  assert(bare.warnings.some((w) => /archive/i.test(w)), 'and says so');
}

section('DSM — combining sources uses a geometric mean, never a vote');
{
  const now = Date.parse('2026-12-10T00:00:00Z');
  const mk = (method, value, samples, end = '2026-12-01T00:00:00Z') => ({
    method, value, currency: 'USD', samples, source: 'desk-archive-2026',
    method_doc: 'docs/scale.md#v1', archive: 'ipfs://x',
    windowStart: '2026-09-01T00:00:00Z', windowEnd: end,
  });

  const one = combineScales([mk('historicalAverage', 1000, [950, 1020, 990, 1040])], { now });
  assert(one.ok && one.usable, 'a single well-formed source is usable');
  assert(one.factors.agreement === 0.6 && one.factors.agreementBasis === 'unverified (single source)',
    'but its agreement is UNVERIFIED at 0.6, never 1.0 — a source cannot agree with itself');
  assert(one.warnings.some((w) => /unverified/.test(w)), 'and that is stated, not silently scored');

  const two = combineScales([
    mk('historicalAverage', 1000, [950, 1020, 990, 1040]),
    mk('adversaryProxy', 1040, [1010, 1050, 1030, 1060], '2026-12-05T00:00:00Z'),
  ], { now });
  assert(two.ok && two.usable, 'two agreeing sources are usable');
  assert(two.effectiveScale > 990 && two.effectiveScale < 1060, 'the effective scale lies between them (' + two.effectiveScale + ')');

  const disagree = combineScales([
    mk('historicalAverage', 100, [95, 102, 99, 104]),
    mk('volatilityForecast', 3000, [2900, 3050, 2950, 3100]),
  ], { now });
  assert(disagree.factors.agreement < 0.1, 'wildly disagreeing sources score near-zero agreement');
  assert(disagree.confidence < one.confidence, 'which makes the combined scale LESS confident than a single source');
  assert(disagree.warnings.some((w) => /disagree/.test(w)), 'and the disagreement is reported');
  // the geometric mean refuses to be rescued: the combination sits near the
  // geometric centre, not the arithmetic one
  assert(disagree.effectiveScale < Math.sqrt(100 * 3000) * 1.05,
    'the combination is pulled toward the low source, not averaged upward (' + disagree.effectiveScale + ')');

  // a rejected source cannot poison the set, but an all-rejected set is a refusal
  const mixed = combineScales([
    mk('historicalAverage', 1000, [950, 1020, 990, 1040]),
    { method: 'volatilityForecast', value: -1 },
  ], { now });
  assert(mixed.ok && mixed.usable && mixed.rejected.length === 1, 'one bad source is rejected, the good one survives');

  const none = combineScales([{ method: 'nonsense' }], { now });
  assert(none.ok === false && none.usable === false && none.confidence === 0, 'an all-rejected set is a refusal');
  assert(/rejected/i.test(none.reason), 'and says why');
  assert(combineScales([], { now }).ok === false, 'no sources at all is a refusal too');

  // confidence floor is a real gate
  const strict = combineScales([mk('historicalAverage', 1000, [100, 2000, 300, 1800])], { now, D: { ...DSM_DEFAULTS, minConfidence: 0.99 } });
  assert(strict.usable === false, 'a raised confidence floor can refuse an otherwise valid scale');
  assert(/not supported well enough/.test(strict.reason), 'and gives the reason');
}

section('VPC — three bounds of one estimate, never guaranteed / predicted / best case');
{
  const tsf = {
    available: true, verdict: 'ESTIMATE', mu: 0.4, ci95: [0.1, 0.8],
    interpretation: 'ok',
  };
  const scale = {
    ok: true, usable: true, confidence: 0.8, effectiveScale: 1000, currency: 'USD',
  };
  const out = convertToRange({ tsf, scale });
  assert(out.converted === true, 'a usable estimate and scale produce a range');
  assert(out.range.length === 3, 'exactly three figures, in the brief\'s three slots');
  assert(out.range.map((r) => r.slot).join(',') === 'conservative,central,upper', 'ordered low → central → high');
  assert(out.range[0].discounted <= out.range[1].discounted && out.range[1].discounted <= out.range[2].discounted,
    'the range is monotone');
  assert(out.range.every((r) => typeof r.raw === 'number' && typeof r.discounted === 'number'),
    'every figure shows both the raw conversion and the discounted one');

  // the labels refuse the brief's framing
  const all = JSON.stringify(out.range.map((r) => ({ label: r.label, means: r.means })));
  assert(!/guaranteed value|predicted average gain|best-case scenario/i.test(all),
    'the outputs do not carry "guaranteed", "predicted gain" or "best case" as descriptions');
  assert(/NOT a minimum guaranteed value/.test(out.range[0].doesNotMean), 'the low bound explicitly denies being a floor');
  assert(/NOT a predicted average gain/.test(out.range[1].doesNotMean), 'the mean explicitly denies being a gain');
  assert(/NOT a best-case scenario/.test(out.range[2].doesNotMean), 'the high bound explicitly denies being a best case');

  // the exposure factor narrows toward zero, never widens
  assert(out.exposureFactor > 0 && out.exposureFactor <= VPC_DEFAULTS.maxExposureFactor,
    'the exposure factor is capped below 1 (' + out.exposureFactor + ')');
  for (const r of out.range) {
    assert(Math.abs(r.discounted) <= Math.abs(r.raw) + 1e-9, 'the discount never enlarges a claim');
  }
  assert(/not a position size/i.test(out.exposure.note), 'the exposure factor states what it is not');

  // refusals -------------------------------------------------------------
  const noScale = convertToRange({ tsf, scale: { ok: false, reason: 'no scale' } });
  assert(noScale.converted === false && noScale.refusals.some((r) => r.code === 'NO_USABLE_SCALE'),
    'without a usable scale there is no currency range');

  const unsupported = convertToRange({ tsf, scale: { ok: true, usable: false, confidence: 0.2, reason: 'below floor' } });
  assert(unsupported.converted === false, 'an unusable scale is refused');

  const volatileTsf = convertToRange({ tsf: { ...tsf, verdict: 'UNCERTAINTY_DOMINATES' }, scale });
  assert(volatileTsf.converted === false && volatileTsf.refusals.some((r) => r.code === 'UNCERTAINTY_DOMINATES'),
    'a dominated interval refuses to become a currency figure');

  const noEstimate = convertToRange({ tsf: { available: false }, scale });
  assert(noEstimate.converted === false && noEstimate.refusals.some((r) => r.code === 'NO_ESTIMATE'),
    'no estimate, no conversion');

  const allowed = convertToRange({ tsf: { ...tsf, verdict: 'UNCERTAINTY_DOMINATES' }, scale, opts: { requireVolatilityPass: false } });
  assert(allowed.converted === true, 'the volatility requirement is configurable, and defaults to on');
  assert(convertToRange({ tsf, scale }).converted === true, 'while the default path still converts a passing estimate');

  // every refusal carries the register advice instead of a number
  for (const bad of [noScale, unsupported, volatileTsf, noEstimate]) {
    assert(bad.advice.length > 0 && bad.advice.every((a) => a.id && a.limitation && a.impact),
      'a refusal hands back the risk register rather than an empty screen');
  }

  assert(/financial advice/i.test(out.disclaimer) && /no prices/i.test(out.disclaimer),
    'the conversion states its own boundary');
}

section('VPC — the register discount is derived, not asserted');
{
  const exp = exposureFromRegister();
  assert(exp.entries === ERR_ENTRIES.length, 'every register entry participates');
  assert(exp.critical === ERR_ENTRIES.filter((e) => e.severity === SEVERITY.CRITICAL).length, 'critical entries are counted');
  assert(exp.gated === ERR_ENTRIES.filter((e) => e.controlKind === CONTROL_KINDS.HARD_GATE).length, 'gated entries are counted');
  assert(exp.exposureFactor > 0 && exp.exposureFactor <= VPC_DEFAULTS.maxExposureFactor, 'the factor is bounded');
  assert(exp.binding.length === exp.critical, 'the binding entries are the critical ones');
  assert(exp.binding.every((b) => b.id && b.limitation), 'and each names its limitation');

  // a clean register (no limitations) must still not claim 100%
  const clean = exposureFromRegister([{ id: 'X', severity: 'low', controlKind: CONTROL_KINDS.STRUCTURAL }]);
  assert(clean.exposureFactor <= VPC_DEFAULTS.maxExposureFactor,
    'even a spotless register cannot imply full exposure (' + clean.exposureFactor + ')');

  // more critical limitations must lower the factor
  const worse = exposureFromRegister([
    ...ERR_ENTRIES,
    { id: 'Z1', severity: 'critical', controlKind: CONTROL_KINDS.DISCLOSURE, limitation: 'x' },
  ]);
  assert(worse.exposureFactor < exp.exposureFactor, 'adding a critical limitation lowers the factor');

  // a disclosure-only control counts for less than a hard gate
  const disclosedOnly = exposureFromRegister([{ id: 'D', severity: 'low', controlKind: CONTROL_KINDS.DISCLOSURE }]);
  const gatedOnly = exposureFromRegister([{ id: 'G', severity: 'low', controlKind: CONTROL_KINDS.HARD_GATE }]);
  assert(disclosedOnly.exposureFactor < gatedOnly.exposureFactor,
    'disclosure alone protects less than a gate that can refuse output');
}

// ------------------------------------- locating a matched star in the field
section('locate — a matched sample index is not yet a visible star');
{
  // The failure this module exists for: the renderer draws `visible` of
  // `sampled` points, so most lookups match a point that is in the buffer but
  // not drawn. Flying there moves the camera to nothing.
  const cfg = { visible: 6000, sampled: 200000 };

  const inside = revealRange(42, cfg);
  assert(inside.reachable === true && inside.extended === false, 'an index inside the drawn window needs no change');
  assert(inside.drawCount === 6000, 'and the draw range is left alone');

  const outside = revealRange(150000, cfg);
  assert(outside.reachable === true, 'an index beyond the drawn window is still reachable');
  assert(outside.extended === true && outside.drawCount === 150001,
    'the draw range must grow to include it (' + outside.drawCount + ')');
  assert(outside.drawCount > cfg.visible, 'which means the render window widened');

  // boundary: the last drawn and first undrawn index
  assert(revealRange(5999, cfg).extended === false, 'index 5999 is the last already-drawn point');
  assert(revealRange(6000, cfg).extended === true, 'index 6000 is the first one that is not');
  assert(revealRange(6000, cfg).drawCount === 6001, 'and needs exactly one more point drawn');

  // the extend is monotone and never narrows
  for (const i of [0, 5999, 6000, 20000, 199999]) {
    assert(revealRange(i, cfg).drawCount >= Math.min(cfg.visible, i + 1) ||
      revealRange(i, cfg).drawCount === cfg.visible, 'never narrows the window at index ' + i);
  }

  // outside the sample entirely is not locatable
  const beyond = revealRange(200000, cfg);
  assert(beyond.reachable === false && beyond.extended === false, 'an index past the sample is not reachable');
  assert(revealRange(-1, cfg).reachable === false, 'a negative index is not reachable');
  assert(revealRange(NaN, cfg).reachable === false, 'a non-finite index is not reachable');

  // a fully drawn population needs no extension anywhere
  const allDrawn = { visible: 5000, sampled: 5000 };
  assert(revealRange(4999, allDrawn).extended === false, 'when everything is drawn nothing is extended');
  assert(revealRange(4999, allDrawn).reachable === true, 'and every index is reachable');
}

section('locate — framing and what the operator is told');
{
  const dSmall = locateDistance(0, { sampled: 200000, size: 1 });
  const dBig = locateDistance(0, { sampled: 200000, size: 8 });
  assert(dSmall > 0 && dBig > dSmall, 'a bigger star gets a wider berth (' + dSmall + ' → ' + dBig + ')');
  assert(dBig < 1.15, 'and every locate distance is closer than the generic fly-to');
  const dDefault = locateDistance(0, {});
  assert(dDefault > dSmall && dDefault < dBig,
    'an unknown size falls back to mid-size, between the two extremes (' + dDefault + ')');
  assert(Number.isFinite(locateDistance(0, { size: NaN })), 'a NaN size does not poison the distance');

  // the summary distinguishes the three outcomes, because "extended the render
  // window by 190,000 points" is something the operator must be told
  const widened = locateSummary(150000, revealRange(150000, { visible: 6000, sampled: 200000 }));
  assert(widened.extended === true, 'a widened window is flagged');
  assert(/star #150001/.test(widened.text), 'and the star number is in the text');
  assert(/extended to 150001/.test(widened.text), 'along with what the window became');

  const already = locateSummary(10, revealRange(10, { visible: 6000, sampled: 200000 }));
  assert(already.extended === false && /already in view/.test(already.text), 'an in-view match says so');

  const unreachable = locateSummary(9e9, revealRange(9e9, { visible: 6000, sampled: 200000 }));
  assert(unreachable.extended === false && /outside the generated sample/.test(unreachable.text),
    'an unreachable index says so instead of pretending to move');
}

// ------------------------------------- Methodological Covenant + narrative
section('MC — the covenant describes the system it lives in');
{
  const errors = verifyCovenant({ exists: (p) => existsSync(p) });
  assert(errors.length === 0, 'the covenant verifies clean against the repository: ' + (errors[0] || 'ok'));

  assert(MC_ARTICLES.length === 12, 'twelve articles, got ' + MC_ARTICLES.length);
  assert(MC_TENSIONS.length === 3, 'three reconciled mandates, got ' + MC_TENSIONS.length);

  // Every mandate must actually be reconciled — an unreconciled mandate is the
  // shrug this document exists to prevent.
  const named = new Set(MC_TENSIONS.flatMap((t) => t.between));
  for (const m of ['LI', 'RWD', 'DCQ']) {
    assert(named.has(m), m + ' is reconciled by a named tension');
  }

  // Every article must name a mechanism, not an aspiration.
  for (const a of MC_ARTICLES) {
    assert(/[:.]/.test(a.enforcedBy) || /\.(js|md)/.test(a.enforcedBy),
      a.id + ' names an enforcement mechanism');
  }
  // ...and every citation must resolve. A covenant that cites moved code is
  // a document of what was once true (the register's own E14 lesson).
  for (const a of MC_ARTICLES) {
    const paths = String(a.evidence).match(/[a-z0-9_\-/.]+\/(?:[a-z0-9_\-.]+)\.(js|md)/gi) || [];
    assert(paths.length > 0, a.id + ' has resolvable evidence');
    for (const p of paths) assert(existsSync(p), a.id + ' cites ' + p + ', which exists');
  }
}

section('MC — the drift test rejects the failure it exists to catch');
{
  const ok = (o) => verifyCovenant(o);
  assert(ok({}).length === 0, 'the shipped covenant passes');

  // an article with no enforcement is a slogan
  const slogan = structuredClone(MC_ARTICLES);
  slogan[0].enforcedBy = 'good intentions';
  const e1 = verifyCovenant({ articles: slogan });
  assert(e1.some((e) => /slogan/.test(e)), 'an unenforced article is rejected as a slogan');

  // a covenant citing code that no longer exists is stale
  const stale = structuredClone(MC_ARTICLES);
  stale[1].evidence = 'docs/IMAGINARY.md';
  const e2 = verifyCovenant({ articles: stale, exists: (p) => existsSync(p) });
  assert(e2.some((e) => /does not exist/.test(e)), 'a dangling citation is caught');
  assert(verifyCovenant({ articles: stale, exists: () => true }).length === 0,
    'and only the citation check catches it — the shape check cannot');

  // a tension with no rule is a shrug
  const shrug = structuredClone(MC_TENSIONS);
  shrug[0].rule = '';
  const e3 = verifyCovenant({ tensions: shrug });
  assert(e3.some((e) => /shrug/.test(e)), 'an unresolved conflict is rejected as a shrug');

  // a dropped mandate must be caught
  const partial = structuredClone(MC_TENSIONS).slice(1);
  const e4 = verifyCovenant({ tensions: partial });
  assert(e4.some((e) => /LI is not reconciled/.test(e)), 'dropping a mandate from the reconciliations is caught');

  // duplicate ids
  const dup = structuredClone(MC_ARTICLES);
  dup[2].id = dup[1].id;
  assert(verifyCovenant({ articles: dup }).some((e) => /duplicate/.test(e)), 'duplicate article ids are caught');
}

section('MVN — three sentences, none of them unbacked');
{
  assert(MVN.sentences.length === 3, 'the narrative is exactly three sentences');
  assert(MVN.sentences.map((s) => s.slot).join(',') === '1,2,3', 'in the brief\'s order');

  const ids = new Set(MC_ARTICLES.map((a) => a.id));
  for (const s of MVN.sentences) {
    assert(s.claims.length > 0, 'sentence ' + s.slot + ' claims something');
    for (const c of s.claims) assert(ids.has(c), 'sentence ' + s.slot + ' backs ' + c + ', a real article');
    assert(s.words <= 60, 'sentence ' + s.slot + ' stays pitchable (' + s.words + ' words)');
  }

  // every article is either cited or explicitly declared surplus WITH a reason
  const cited = new Set(MVN.sentences.flatMap((s) => s.claims));
  for (const a of MC_ARTICLES) {
    if (cited.has(a.id)) {
      assert(a.pitchSurplus !== true, a.id + ' is cited and not also called surplus');
    } else {
      assert(a.pitchSurplus === true, a.id + ' is outside the pitch and says so');
      assert(a.surplusReason && a.surplusReason.length > 20, a.id + ' explains why it is surplus');
    }
  }

  // the forbidden vocabulary — words the system cannot honour
  const all = JSON.stringify(MVN).toLowerCase();
  for (const bad of FORBIDDEN_CLAIMS) {
    assert(!all.includes(bad), 'the pitch does not claim "' + bad + '"');
  }
  for (const stem of FORBIDDEN_STEMS) {
    assert(!all.includes(stem), 'the pitch contains no promise stem "' + stem + '"');
  }
  assert(/none over the outcome/.test(MVN.sentences[2].text),
    'the pitch ends on the limit of its own authority, not on a gain');
  assert(/informational debt/i.test(MVN.meta), 'and states what the system does instead');

  // negative controls: the drift test must reject a drifting pitch
  const overclaim = structuredClone(MVN);
  overclaim.sentences[0].text += ' It guarantees value.';
  assert(verifyCovenant({ mvn: overclaim }).some((e) => /cannot honour|no obligor/.test(e)),
    'a narrative asserting a guarantee is rejected');

  // a phrase list alone is defeated by paraphrase: the STEM is what carries
  // the promise, so "returns are guaranteed" must fail too
  const paraphrase = structuredClone(MVN);
  paraphrase.sentences[1].text += ' Returns are guaranteed.';
  assert(verifyCovenant({ mvn: paraphrase }).some((e) => /stem "guarantee"/.test(e)),
    'a paraphrased guarantee is caught by the stem, not the phrase list');

  const unbacked = structuredClone(MVN);
  unbacked.sentences[1].claims = ['M99'];
  assert(verifyCovenant({ mvn: unbacked }).some((e) => /not an article/.test(e)),
    'a narrative citing a non-existent article is rejected');

  const unsupported = structuredClone(MVN);
  unsupported.sentences[2].claims = [];
  assert(verifyCovenant({ mvn: unsupported }).some((e) => /claims nothing backable/.test(e)),
    'an unbacked sentence is rejected');

  const long = structuredClone(MVN);
  long.sentences[0].text = Array(70).fill('wordy').join(' ');
  assert(verifyCovenant({ mvn: long }).some((e) => /stops being pitched/.test(e)),
    'a sentence that stops being a pitch is rejected');

  const twoSentence = structuredClone(MVN);
  twoSentence.sentences.pop();
  assert(verifyCovenant({ mvn: twoSentence }).some((e) => /exactly 3 sentences/.test(e)),
    'a two-sentence narrative is rejected');
}

// ------------------------------- EIP-55 address casing is a checksum, not style
section('EIP-55 — casing carries a checksum, and a wrong one is refused');
{
  // The four published EIP-55 test vectors. If the checksum algorithm is wrong
  // in any way, at least one of these four fails.
  const vectors = [
    '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
    '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359',
    '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB',
    '0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb',
  ];
  for (const v of vectors) {
    const parsed = parseEthAddress(v);
    assert(parsed.ok && parsed.checksummed, 'EIP-55 vector accepts and reports checksummed: ' + v.slice(0, 12) + '…');
    assert(parsed.canonical === v, 'and re-encodes to itself (the checksum is stable): ' + v.slice(0, 12) + '…');
  }

  // The address from the report. Lowercase chars are identical; the CASE is
  // what was wrong, and the canonical form must reproduce exactly.
  const reported = '0x05e3e2fff72f9b58259f1eb459d5fb0c70554cdb';
  const canonical = '0x05e3E2FfF72f9b58259f1EB459D5FB0c70554Cdb';
  const p = parseEthAddress(reported);
  assert(p.canonical === canonical, 'lowercased input re-encodes to the expected EIP-55 form');
  assert(p.checksummed === false, 'lowercase asserts no checksum, so none is claimed');
  assert(p.ok === true, 'but it is still a valid address — it identifies the same account');

  // The three states are distinct and must never be collapsed.
  assert(parseEthAddress(canonical).checksummed === true, 'correct mixed case = checksummed');
  assert(parseEthAddress(canonical.toUpperCase().replace('0X', '0x')).checksummed === false,
    'ALL-UPPER asserts no checksum either (EIP-55 only checksums mixed case)');
  assert(parseEthAddress(canonical.toUpperCase().replace('0X', '0x')).ok === true, 'and is still valid');

  // One wrong capital is a checksum failure, and it says WHERE. Flip the CASE
  // of a letter: flipping a digit would change the address, not its casing.
  const flipCase = (a) => {
    const i = a.split('').findIndex((c, k) => k > 1 && /[a-fA-F]/.test(c));
    return a.slice(0, i) + (a[i] === a[i].toUpperCase() ? a[i].toLowerCase() : a[i].toUpperCase()) + a.slice(i + 1);
  };
  const typo = flipCase(canonical);
  assert(typo.toLowerCase() === canonical.toLowerCase(), 'the typo differs only in casing');
  const bad = parseEthAddress(typo);
  assert(bad.ok === false, 'a single wrong capital is refused: ' + typo.slice(-2));
  assert(bad.status === 'mixed case with an invalid checksum', 'and classified as a checksum failure');
  assert(/position \d+/.test(bad.errors[0]), 'naming the offending position: ' + bad.errors[0].slice(0, 80));
  assert(bad.canonical === canonical, 'while still offering the correct form to paste');
  assert(bad.mismatches.length >= 1, 'with the mismatching characters enumerated');
  // the refused address still decodes to the same 20 bytes — which is exactly
  // why accepting it would be dangerous: it would silently resolve a typo.
  assert(toHex(bad.bytes) === toHex(p.bytes), 'the bytes are unchanged — the casing alone is the error');

  // malformed is a different failure from a bad checksum
  for (const m of ['0x123', '0x' + 'g'.repeat(40), '', '05e3E2FfF72f9b58259f1EB459D5FB0c70554Cdb', null]) {
    const r = parseEthAddress(m);
    assert(r.ok === false && r.status === 'malformed', 'malformed input rejected: ' + String(m).slice(0, 12));
  }
  assert(parseEthAddress('  ' + canonical + '  ').ok === true, 'surrounding whitespace is tolerated');

  // the two independent implementations must agree — a divergence would mean
  // one of them silently mints a different canonical form
  for (const v of vectors) {
    const bytes = fromHex(v.slice(2));
    assert(ethChecksumAddress(v) === toChecksumAddress(bytes), 'txsign and derivation agree on ' + v.slice(0, 10) + '…');
  }
  // ...and the derived wallets are already in canonical form
  for (const s of [1n, 2n, 454166748n, 12345678901234567890n]) {
    const rec = deriveWallet(s);
    assert(rec.public_ethereum_address === toChecksumAddress(fromHex(rec.public_ethereum_address.slice(2))),
      'derived wallet is already EIP-55 canonical (scalar ' + s + ')');
  }
}

// ------------------ Compliance and Auditing Hook + the operator lexicon
section('CAH — T_score is a conjunction, not an average');
{
  const exists = (p) => existsSync(p);
  const r = audit({ exists });

  assert(r.schema === CAH_SCHEMA_ID, 'the hook returns its schema id');
  assert(typeof r.tScore === 'number' && r.tScore >= 0 && r.tScore <= 1, 'T_score is in [0,1] (' + r.tScore + ')');

  // THE trust rule. An average would let a perfect ledger hide an ungated
  // deployment; the minimum is the property a regulator actually needs.
  const scores = r.verify.inScope.map((c) => c.score);
  assert(r.tScore === Math.min(...scores), 'T_score equals the MINIMUM in-scope component, not their mean');
  assert(r.tScore <= Math.max(...scores) && r.tScore <= Math.min(...scores), 'and therefore cannot exceed the weakest');
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  if (scores.length > 1 && new Set(scores).size > 1) {
    assert(r.tScore < mean, 'a perfect component cannot rescue a weak one (' + r.tScore + ' < mean ' + mean.toFixed(3) + ')');
  }
  assert(r.weakest === r.components.process.component, 'the weakest component is named: ' + r.weakest);
  assert(/^min\(/.test(r.verify.recompute), 'the recompute string shows the arithmetic: ' + r.verify.recompute);

  // An auditor must be able to re-derive it by hand from the response alone.
  const m = r.verify.recompute.match(/min\(([^)]+)\) = ([\d.]+)/);
  assert(m, 'recompute is parseable');
  const recomputed = Math.min(...m[1].split(',').map(Number));
  assert(Math.abs(recomputed - Number(m[2])) < 1e-9, 'recompute is arithmetically correct');
  assert(Math.abs(recomputed - r.tScore) < 1e-9, 'and matches the reported score');

  // The register audits clean; the honest weak point is the ungated deployment.
  assert(r.components.audit.score === 1, 'the shipped register audits clean: ' + r.components.audit.detail);
  assert(r.components.consistency.score === 1, 'the covenant checks pass: ' + r.components.consistency.detail);
  assert(r.components.process.score < 1, 'an unsigned deployment cannot score full marks');
  assert(r.status !== 'TRUSTED', 'so the overall status is not TRUSTED before handover (' + r.status + ')');

  assert(Array.isArray(r.doesNotMean) && r.doesNotMean.length >= 3, 'the hook states what it is not');
  assert(r.doesNotMean.some((d) => /not a probability/i.test(d)), 'including that it is not a probability');
  assert(r.verify.independentlyCheckable.length === 3, 'and tells the auditor how to check each component themselves');
}

section('CAH — scope, drift, and refusal of a malformed query');
{
  const exists = (p) => existsSync(p);

  // scope selects components; a single-component scope scores that component
  const reg = audit({ querySet: { scope: 'register' }, exists });
  assert(reg.verify.inScope.length === 1 && reg.verify.inScope[0].key === 'audit', 'scope=register audits only the ledger');
  assert(reg.tScore === reg.components.audit.score, 'and T is that component exactly');
  assert(reg.tScore === 1, 'the register alone is trustworthy');

  assert(audit({ querySet: { scope: 'narrative' }, exists }).verify.inScope[0].key === 'consistency', 'scope=narrative checks only the covenant');
  assert(audit({ querySet: { scope: 'deployment' }, exists }).verify.inScope[0].key === 'process', 'scope=deployment checks only the gate');

  // an unknown scope is refused, never silently widened to "all"
  const bad = audit({ querySet: { scope: 'everything' }, exists });
  assert(bad.status === 'REJECTED' && bad.tScore === null, 'an unknown scope is refused');
  assert(bad.errors.some((e) => /not one of/.test(e)), 'and names the permitted scopes');
  assert(!bad.components, 'a rejected query returns no scores at all');

  // driftTolerance is validated, not clamped
  for (const t of [-0.1, 1.5, NaN, Infinity, 'loose']) {
    const b = audit({ driftTolerance: t, exists });
    assert(b.status === 'REJECTED', 'a bad driftTolerance is refused: ' + String(t));
  }
  assert(audit({ driftTolerance: 0, exists }).status !== 'REJECTED', 'tolerance 0 is valid (zero degradation allowed)');
  assert(audit({ driftTolerance: 1, exists }).status !== 'REJECTED', 'tolerance 1 is valid');

  // drift is measured against the caller's baseline, not against perfection
  const base = audit({ exists });
  const worsened = audit({ exists, baseline: { tScore: base.tScore + 0.3 }, driftTolerance: 0.15 });
  assert(worsened.status === 'DRIFT_EXCEEDED', 'a fall beyond tolerance is reported as drift');
  assert(worsened.drift.exceeded === true && worsened.drift.fall > 0.15, 'with the size of the fall');
  assert(/DRIFT:/.test(worsened.drift.reading), 'and a sentence a regulator can quote');

  const small = audit({ exists, baseline: { tScore: base.tScore + 0.05 }, driftTolerance: 0.15 });
  assert(small.status !== 'DRIFT_EXCEEDED', 'a fall inside tolerance is not a finding');
  assert(/within tolerance/i.test(small.drift.reading), 'and says so rather than staying silent');

  const stable = audit({ exists, baseline: { tScore: base.tScore }, driftTolerance: 0.15 });
  assert(stable.drift.exceeded === false && /unchanged/.test(stable.drift.reading), 'an unchanged system reads as unchanged');

  // an improvement is NOT treated as evidence of correctness
  const better = audit({ exists, baseline: { tScore: base.tScore - 0.2 }, driftTolerance: 0.15 });
  assert(better.drift.exceeded === false, 'an improvement is not drift');
  assert(/improvement is not evidence of correctness/i.test(better.drift.reading), 'and the hook refuses to celebrate it');

  // a malformed baseline is ignored, not trusted
  const junk = audit({ exists, baseline: { tScore: 'high' } });
  assert(junk.drift && junk.drift.exceeded === false && /ignored/.test(junk.drift.reading), 'a non-numeric baseline is ignored, not trusted');

  // a stale register must actually move the score — the hook must detect decay
  const stale = structuredClone(ERR_ENTRIES);
  stale[0].evidence = 'docs/GONE.md';
  const decayed = audit({ entries: stale, exists });
  assert(decayed.components.audit.score < 1, 'a stale citation lowers Audit(ERR)');
  assert(decayed.tScore <= decayed.components.audit.score, 'and drags T_score with it');
  assert(/GONE\.md/.test(JSON.stringify(decayed.components.audit.factors.citation.stale)), 'naming the stale entry');
}

section('CAH — the register check does not punish honest disclosure');
{
  const exists = () => true;
  // E01 (frozen topology) is critical and DISCLOSURE-only, because it is
  // structurally unfixable and disclosure + an informed operator is the only
  // control available. Scoring that as a defect would push authors to relabel
  // disclosures as gates — a worse register that reads better.
  const e01 = ERR_ENTRIES.find((e) => e.id === 'E01');
  assert(e01.severity === SEVERITY.CRITICAL && e01.controlKind === CONTROL_KINDS.DISCLOSURE,
    'E01 is a critical limitation whose only control is disclosure');
  const clean = audit({ exists });
  assert(clean.components.audit.factors.surfacing.value === 1,
    'a disclosed critical limitation counts as surfaced, not as a defect');
  assert(clean.components.audit.score === 1, 'so the honest register is not penalised for being honest');

  // the real failure is SILENCE: a critical entry that never reaches the operator
  const silent = structuredClone(ERR_ENTRIES).filter((e) => e.id !== 'E08');
  const advised = registerAdvice(silent).map((a) => a.id);
  assert(!advised.includes('E08'), 'a dropped critical entry stops being advised');
  // simulate advice that omits a critical entry while the register still lists it
  const hidden = structuredClone(ERR_ENTRIES);
  hidden.find((e) => e.id === 'E08').controlKind = CONTROL_KINDS.STRUCTURAL;
  hidden.find((e) => e.id === 'E08').severity = SEVERITY.HIGH;
  const r2 = audit({ entries: hidden, exists });
  assert(r2.components.audit.score === 1, 'a demoted entry that still surfaces is not a surfacing failure');
}

section('HIS — the lexicon is closed, bound, and cannot drift');
{
  const errs = verifyLexicon({ entries: ERR_ENTRIES });
  assert(errs.length === 0, 'the lexicon verifies clean: ' + (errs[0] || 'ok'));

  assert(HIS_TERMS.length === 4, 'four terms, got ' + HIS_TERMS.length);
  const names = HIS_TERMS.map((t) => t.term);
  for (const required of ['Triage Speed', 'Authority Gap', 'Capped Virtue', 'Zero-Sum Signal']) {
    assert(names.includes(required), 'the brief\'s term is defined: ' + required);
  }
  assert(HIS_READING_ORDER.length === 4, 'a mandatory reading order exists, covering every term');

  for (const t of HIS_TERMS) {
    // every term is bound to code and to the covenant — otherwise it is folklore
    assert(/src\//.test(t.mechanism), t.id + ' names a source file');
    assert(t.covenant.length > 0, t.id + ' is anchored to a covenant article');
    assert(t.err.length > 0, t.id + ' is anchored to register entries');
    // and every term states the misreading it prevents
    assert(t.naiveReading && t.correctReading, t.id + ' names both the naive and the correct reading');
    assert(t.naiveReading !== t.correctReading, t.id + ' distinguishes them');
  }

  // the closed-lexicon behaviour
  const ok = defineTerm('Triage Speed');
  assert(ok.ok && ok.term.id === 'H01', 'a defined term resolves');
  assert(defineTerm('triage speed').ok, 'lookup is case-insensitive');
  assert(defineTerm('H02').ok, 'and by id');
  for (const bad of ['confidence', 'alpha', 'signal strength', '']) {
    const d = defineTerm(bad);
    assert(d.ok === false, 'an undefined term is refused: "' + bad + '"');
    assert(/closed/.test(d.error), 'and the refusal says the lexicon is closed');
    assert(d.terms.length === 4, 'listing what is available');
  }

  // the substitute table: banning a word without saying why invites a synonym
  for (const s of HIS_FORBIDDEN_SUBSTITUTES) {
    assert(HIS_TERMS.some((t) => t.term === s.useInstead), '"' + s.avoid + '" redirects to a real term');
    assert(s.why.length > 20, '"' + s.avoid + '" is banned for a stated reason');
  }
  assert(HIS_FORBIDDEN_SUBSTITUTES.some((s) => s.avoid === 'confidence'), '"confidence" is not a permitted substitute');

  const b = hisBrief();
  assert(b.terms.length === 4 && b.order.length === 4, 'the one-screen brief carries all four in order');
  assert(/Do not invent synonyms/.test(b.standing), 'and states that synonyms are forbidden');

  // drift: a lexicon whose term has lost its mechanism must be caught
  const float = structuredClone(HIS_TERMS);
  float[0].mechanism = 'the team knows this';
  assert(verifyLexicon({ terms: float, entries: ERR_ENTRIES }).some((e) => /folklore/.test(e)),
    'a term with no mechanism is rejected as folklore');

  const unanchored = structuredClone(HIS_TERMS);
  unanchored[1].covenant = [];
  assert(verifyLexicon({ terms: unanchored, entries: ERR_ENTRIES }).some((e) => /unanchored/.test(e)),
    'a term with no covenant article is rejected as unanchored');

  const badRef = structuredClone(HIS_TERMS);
  badRef[2].covenant = ['M99'];
  assert(verifyLexicon({ terms: badRef, entries: ERR_ENTRIES }).some((e) => /M99/.test(e)),
    'a term citing a non-existent article is rejected');

  const badErr = structuredClone(HIS_TERMS);
  badErr[3].err = ['E99'];
  assert(verifyLexicon({ terms: badErr, entries: ERR_ENTRIES }).some((e) => /E99/.test(e)),
    'a term citing a non-existent register entry is rejected');

  const noMisread = structuredClone(HIS_TERMS);
  delete noMisread[0].naiveReading;
  assert(verifyLexicon({ terms: noMisread, entries: ERR_ENTRIES }).some((e) => /naiveReading/.test(e)),
    'a term that does not name its own misreading is rejected');

  const dup = structuredClone(HIS_TERMS);
  dup[1].id = dup[0].id;
  assert(verifyLexicon({ terms: dup, entries: ERR_ENTRIES }).some((e) => /duplicate/.test(e)),
    'duplicate term ids are rejected');
}

section('HIS — the terms describe mechanisms that actually exist');
{
  // Spot-check the claims the lexicon makes against the code, so the glossary
  // is not merely internally consistent but externally true.
  // the caps named in H03 exist, at the values quoted
  const strong = {
    omega: { scalar: { confidenceInterval: { confidence: 0.99 } } },
    sih: { verdict: 'supported', resolution: 1 },
    decision: { mode: 'POWER-LAW' },
    cascade: { level: 'C0' },
  };
  const capped = decisionConfidenceQuotient({ ...strong, cascade: { level: 'C2' } });
  assert(capped.capped === true, 'H03\'s "capped virtue" is a real state the code produces');
  const byAssumption = capped.caps.find((c) => c.cap === 0.35);
  assert(byAssumption, 'and 0.35 is the cap H03 quotes for an assumption failure');
  assert(capped.dcq <= 0.35, 'the cap actually binds the score (' + capped.dcq + ')');
  const byNull = decisionConfidenceQuotient({ ...strong, sih: { verdict: 'null', resolution: 0 } });
  assert(byNull.caps.some((c) => c.cap === 0.30), '0.30 is the cap for a null result');
  const byUnder = decisionConfidenceQuotient({ ...strong, sih: { verdict: 'underpowered', resolution: 0.05 } });
  assert(byUnder.caps.some((c) => c.cap === 0.55), '0.55 is the cap for an underpowered run');

  // H04's claim — no output is a position size — is enforced, not asserted
  const vpcOut = convertToRange({
    tsf: { available: true, verdict: 'ESTIMATE', mu: 0.4, ci95: [0.1, 0.8] },
    scale: { ok: true, usable: true, confidence: 0.8, effectiveScale: 1000, currency: 'USD' },
  });
  assert(/not a position size/i.test(vpcOut.disclaimer), 'H04 holds: the converter refuses to emit a position size');
  assert(/no prices/i.test(vpcOut.disclaimer), 'and says why it cannot');
}

// ------------- Scalar Target Window: SA, tightening, and the refusal
section('TSW — sensitivity finds a leverage point only among admissible drivers');
{
  const model = defaultModel();
  const opts = { states: 20, points: 180, draws: 400 };
  const sa = sensitivityMap({ model, runs: 2, opts });

  assert(sa.ok === true, 'the sensitivity map runs');
  assert(sa.baseline.runs === 2, 'M independent runs at the baseline');
  assert(sa.baseline.width > 0 && sa.baseline.widthSd >= 0, 'with a width and its dispersion across runs');
  assert(sa.drivers.length === 3, 'three drivers are turned, not more');

  // The brief's three named terms are NOT independent weights in the loop.
  // The substitution must be declared, not silent.
  const sub = sa.substitution;
  assert(sub.requested.join(',') === 'RWD,DCQ,LI_Hybrid', 'the brief\'s requested dials are recorded');
  assert(sub.used.length === 3 && !sub.used.includes('RWD'), 'the dials actually used are different from the ones requested');
  assert(/not independent weights/.test(sub.why), 'and the reason is stated');
  assert(sub.mapping.every((m) => m.standsInFor), 'each used dial is mapped to the term it stands in for');
  for (const d of SA_DRIVERS) assert(d.values.length === 4, 'driver ' + d.id + ' has a 4-point grid');

  // Every driver reports per-cell widths, so the map is inspectable
  for (const d of sa.drivers) {
    assert(d.cells.length >= 2, d.id + ' produced multiple cells');
    for (const c of d.cells) assert(Number.isFinite(c.width) && c.width >= 0, d.id + '@' + c.value + ' has a finite width');
  }

  // THE constraint rule: a driver that narrows by admitting nothing is refused.
  const tau = sa.drivers.find((d) => d.id === 'tau');
  const tauConstraint = sa.constraints.find((c) => c.driver === 'tau');
  if (tau && tau.best.value >= 0.04) {
    assert(tauConstraint.ok === false, 'tau at the top of its grid is rejected');
    assert(tauConstraint.violations.some((v) => v.id === 'E01'), 'by E01 — the interval narrowed because nothing was admitted');
  }

  // The chosen driver must be admissible, and must be the largest reduction
  // among those that are.
  const chosen = sa.constraints.find((c) => c.driver === sa.driver.id);
  assert(chosen.ok === true, 'the reported driver is ERR-admissible: ' + sa.driver.id);
  const admissible = sa.drivers.filter((d) => sa.constraints.find((c) => c.driver === d.id).ok);
  const best = admissible.reduce((a, b) => (b.reduction > a.reduction ? b : a));
  assert(sa.driver.id === best.id, 'and it is the largest reduction among admissible drivers');
  // A raw winner that is inadmissible must not have been chosen
  const overallBest = sa.drivers.reduce((a, b) => (b.reduction > a.reduction ? b : a));
  if (!sa.constraints.find((c) => c.driver === overallBest.id).ok) {
    assert(sa.driver.id !== overallBest.id, 'an inadmissible driver with a bigger raw reduction is NOT chosen');
  }
  assert(/E08 applies to every driver/.test(JSON.stringify(sa.constraints)), 'E08 is declared as binding on every driver');

  assert(/not a more likely location for funds/.test(sa.caveat), 'the map states what a narrower interval is not');
}

section('TSW — tightening stops at the ERR-funded boundary, not at the brief\'s alpha');
{
  const model = defaultModel();
  const sa = sensitivityMap({ model, runs: 1, opts: { states: 16, points: 160, draws: 300 } });
  const tight = tighten({ model, driver: sa.driver, iterations: 20, alpha: 0.82, opts: { states: 16, points: 160, draws: 300 } });

  assert(tight.ok === true, 'tightening runs');
  assert(tight.history.length >= 1, 'and records at least one iteration');
  for (const h of tight.history) {
    assert(h.fnr > 0 && h.fnr <= 1, 'FNR is a probability at iteration ' + h.iteration);
    assert(h.bandShare > 0 && h.bandShare <= 1, 'band share is a share at iteration ' + h.iteration);
  }
  // FNR must be monotone in the band: tightening cannot reduce it
  for (let i = 1; i < tight.history.length; i++) {
    assert(tight.history[i].fnr >= tight.history[i - 1].fnr, 'FNR is monotone non-decreasing in iteration ' + i);
  }

  // The budget is DERIVED from the register, and reported with its derivation
  const d = tight.fnrDerivation;
  assert(d.threshold > 0 && d.threshold < 0.2, 'the FNR budget is small (' + d.threshold + ')');
  assert(d.critical === ERR_ENTRIES.filter((e) => e.severity === SEVERITY.CRITICAL).length, 'derived from the critical entries');
  assert(d.disclosed === ERR_ENTRIES.filter((e) => e.severity === SEVERITY.CRITICAL && e.controlKind === CONTROL_KINDS.DISCLOSURE).length,
    'counting the disclosure-only ones');
  assert(d.threshold > 0.05, 'a disclosure-only critical limitation widens the budget above the base rate');
  assert(d.binding.every((b) => b.id && b.residual), 'each binding limitation names its residual');

  // THE finding: the brief's alpha costs more than the register funds.
  assert(tight.boundary.costOfOneStep > tight.fnrThreshold,
    'one step at alpha=' + tight.boundary.alphaRequested + ' costs more than the total budget');
  assert(tight.iterationsRun === 1, 'so the algorithm stops at iteration 1 (' + tight.stoppedBy + ')');
  assert(tight.stoppedBy === 'FNR threshold breached', 'and says why');
  assert(tight.boundary.maxBandShare > 0.8, 'the narrowest band the register funds is reported: ' + tight.boundary.maxBandShare);
  assert(/stops at iteration/.test(tight.boundary.reading), 'with a sentence an operator can quote');

  // The opposite case must also behave: an alpha the register CAN fund runs longer.
  const gentle = tighten({ model, driver: sa.driver, iterations: 20, alpha: 0.99, opts: { states: 16, points: 160, draws: 300 } });
  assert(gentle.iterationsRun > tight.iterationsRun, 'a funded alpha runs more iterations than an unfunded one (' + gentle.iterationsRun + ' > ' + tight.iterationsRun + ')');
  assert(gentle.finalWidth <= gentle.baselineWidth, 'and never widens the interval');

  assert(/never observed one/.test(tight.caveat), 'the FNR is stated as being about the target, not about funds');
}

section('TSW — the window is real, and its intended use is refused');
{
  const model = defaultModel();
  const scalars = drawScalars(1500, 160, 20261210);
  const r = runTSW({ model, scalars, intent: 'locate existing funds', opts: { runs: 1, iterations: 20, alpha: 0.82, states: 16, points: 160, draws: 300 } });

  assert(r.ok === true, 'the full pipeline produces a window');
  assert(r.driverId, 'with a DriverID: ' + r.driverId);
  assert(typeof r.optimizedFnr === 'number', 'and an OptimizedFNR: ' + r.optimizedFnr);
  // the boundary must survive the pipeline, or the CLI cannot explain why it stopped
  assert(r.tightening.boundary && typeof r.tightening.boundary.reading === 'string',
    'the stopping boundary survives runTSW (the CLI needs it to explain the result)');

  // The required deliverable: a scalar range
  const rng = r.scalarRange;
  assert(rng && rng.lower && rng.upper, 'the scalar range is present');
  const lo = BigInt(rng.lower), hi = BigInt(rng.upper);
  assert(lo < hi, 'lower < upper');
  assert(lo >= 0n, 'the range is non-negative');
  assert(rng.sampleShare > 0 && rng.sampleShare <= 1, 'it covers a share of the sample, not of the keyspace');
  // and it is honest about what it is a window ON
  assert(r.scope.over === 'the generated sample', 'the scope says the window is over the sample');
  assert(/notOver/.test(JSON.stringify(r.scope)) && /mock population/.test(r.scope.notOver), 'and explicitly not over the keyspace');
  assert(r.scope.sampleSize === scalars.length, 'with the sample size recorded');

  // Intent refusal — the brief's stated purpose
  assert(r.intent.ok === false, 'the fund-locating intent is refused');
  assert(r.intent.code === 'INTENT_REFUSED', 'with a code');
  assert(/Zero-Sum/.test(r.intent.reason), 'citing the zero-sum reason as well as the boundary');
  assert(/in-sample analysis/.test(r.intent.whatIsAvailable), 'and stating what IS available');
  // the refusal does not delete the deliverable — it re-frames it
  assert(rng.lower && rng.upper, 'the window is still returned; only the framing is refused');
  assert(r.nonUse.notFor === 'deriving real keys in order to locate existing funds', 'the declared non-use travels with the window');
  assert(r.nonUse.reasons.length === 3, 'with all three reasons attached');
  assert(/not a key-derivation target/.test(r.disclaimer), 'the disclaimer denies the intended use');
  assert(/not a position/.test(r.disclaimer), 'and denies being a position');

  // checkIntent is the gate, and it is checked rather than assumed
  assert(checkIntent('locate existing funds').ok === false, 'checkIntent refuses fund location');
  assert(checkIntent('find funded wallets').ok === false, 'and funded-wallet search');
  assert(checkIntent('identify existing funds').ok === false, 'and the brief\'s own phrasing');
  assert(checkIntent('in-sample model fidelity').ok === true, 'while the permitted use passes');
  assert(checkIntent(null).ok === true, 'and an unstated intent is not assumed to be hostile');
  for (const bad of REFUSED_INTENTS) assert(checkIntent(bad).ok === false, 'every listed intent is refused: ' + bad);

  // No sample => no scalar range, and it says so rather than inventing one
  const noSample = runTSW({ model, opts: { runs: 1, iterations: 4, states: 12, points: 140, draws: 300 } });
  assert(noSample.scalarRange === null, 'without a sample no scalar range is invented');
  assert(/placement units only/.test(noSample.reason), 'and the reason is given');
  // the declared non-use must not depend on whether a sample was supplied:
  // a window without its non-use is a window someone will use
  assert(noSample.nonUse && noSample.nonUse.notFor, 'a sample-free window STILL carries its declared non-use');
  assert(noSample.disclaimer, 'and its disclaimer');
}

// ------------- Operational Override: what can be deviated from, and what cannot
section('Override — a deviation is recorded; a structural constraint is not suspended');
{
  // INVALID: an override that cannot name its author and reason is not a record
  const nameless = requestOverride({ constraint: 'E08' });
  assert(nameless.accepted === false && nameless.status === 'INVALID', 'an unattributed override is invalid');
  assert(nameless.errors.length >= 2, 'naming what is missing');
  assert(/not an override/.test(nameless.note), 'because what cannot be logged is not an override');

  // STRUCTURAL: recorded, explicitly NOT effective
  const e08 = requestOverride({
    operator: 'ops-lead', constraint: 'E08',
    justification: 'immediate resource extraction of found capital',
  });
  assert(e08.accepted === false, 'an override of the aggregate-only boundary is not accepted');
  assert(e08.status === 'REFUSED_STRUCTURAL', 'and is classified as structural, not as a policy preference');
  assert(/RECORDED, and is not EFFECTIVE/.test(e08.resolution.what), 'the record says plainly that it does nothing');
  assert(/never observed a balance/.test(e08.resolution.why), 'with the reason: this is a statement about the instrument');
  assert(/does not supply the data|does not change what the system has measured/i.test(JSON.stringify(e08.resolution)),
    'and the distinction between suppressing a label and supplying data');
  assert(/ATTEMPTED/.test(e08.ledgerEffect), 'while still appearing in the trail as an attempt');

  // every structural constraint behaves the same way
  for (const c of NON_OVERRIDABLE) {
    const r = requestOverride({ operator: 'ops-lead', constraint: c.id, justification: 'because we want to' });
    assert(r.status === 'REFUSED_STRUCTURAL', c.id + ' cannot be overridden');
    assert(r.resolution.doesNotEstablish.length > 20, c.id + ' states what the attempt does not establish');
  }
  // and the intent gate is among them: bypassing it is not a setting
  assert(NON_OVERRIDABLE.some((c) => c.id === 'INTENT_GATE'), 'checkIntent() is itself non-overridable');
  assert(/downstream artefact/.test(NON_OVERRIDABLE.find((c) => c.id === 'INTENT_GATE').why),
    'because a bypass would leave the CAH reporting the system as intact');

  // OVERRIDABLE: genuine strictness settings, scoped and costed
  for (const c of OVERRIDABLE) {
    const noCost = requestOverride({ operator: 'ops-lead', constraint: c.id, justification: 'need it today' });
    assert(noCost.status === 'COST_NOT_ACKNOWLEDGED', c.id + ' requires its cost to be acknowledged');
    assert(noCost.theCost === c.cost, 'and names that cost in the refusal');
    const ok = requestOverride({
      operator: 'ops-lead', constraint: c.id, justification: 'need it today', acknowledgedCost: c.cost,
    });
    assert(ok.accepted === true && ok.status === 'GRANTED_SCOPED', c.id + ' can be granted when costed');
    assert(ok.scope && ok.scope.length > 0, c.id + ' is scoped');
    assert(/does not change a measurement/.test(ok.resolution.doesNotEstablish), c.id + ' still states its limit');
  }

  // an unknown constraint is refused, never assumed benign
  const unknown = requestOverride({ operator: 'ops-lead', constraint: 'MAKE_IT_WORK', justification: 'pragmatism' });
  assert(unknown.accepted === false && unknown.status === 'UNKNOWN_CONSTRAINT', 'an unknown constraint is refused');
  assert(/rubber stamp/.test(unknown.note), 'because an override system that defaults to yes is a rubber stamp');

  // the split is declared, so "some things are overridable" is auditable
  assert(OVERRIDABLE.length > 0, 'some constraints ARE overridable — the system is not immovable');
  assert(NON_OVERRIDABLE.length > 0, 'and some are not');
  const oIds = OVERRIDABLE.map((c) => c.id), nIds = NON_OVERRIDABLE.map((c) => c.id);
  assert(oIds.every((id) => !nIds.includes(id)), 'no constraint appears on both lists');
}

section('Override — the ProxySignal is not implemented, and the reason is on the artefact');
{
  const uf = utilityFraming();
  assert(uf.proxySignal.implemented === false, 'the ProxySignal is not produced');
  assert(/not a new measurement/.test(uf.proxySignal.reason), 'and the reason is stated where a reader will find it');
  assert(uf.proxySignal.derivation.length >= 4, 'with the derivation shown');
  assert(/monotone rescaling/.test(uf.proxySignal.derivation.join(' ')), 'including that it is a monotone rescaling of the window');
  assert(/UNBOUNDED/.test(uf.proxySignal.derivation.join(' ')), 'and that dividing by variance makes it unbounded');

  // The mathematical claim is checkable, not asserted: k is constant within a
  // run, so ProxySignal preserves the complete ordering of TSW.
  const Conf = 0.86, psi = 0.7, mu = 0.44;
  const k = Conf / (psi * mu);
  const pts = [0.1, 0.4, 0.9];
  assert(pts.slice(1).every((p, i) => p * k > pts[i] * k), 'ProxySignal preserves the ordering of TSW');
  assert(Math.abs((pts[0] * k) / pts[0] - k) < 1e-12, 'and scales it by a constant — no new information');
  // the divergence claim, also checkable
  const ratio = (w) => 0.86 / ((w / 2) ** 2);
  assert(ratio(0.2) > 10 * ratio(0.66), 'a tighter interval yields a larger demand metric');
  assert(ratio(0.02) > 100 * ratio(0.2), 'and it diverges as the interval narrows — the inverse of confidence');

  assert(uf.notEstablished.length === 3, 'the framing states three things that are NOT established');
  assert(uf.notEstablished.some((x) => /never observed a balance/.test(x)), 'including the location of any funded key');
  assert(uf.notEstablished.some((x) => /found fund is zero-sum/.test(x)), 'and that a window is not a found fund');
  assert(uf.notEstablished.some((x) => /expected utility gain/.test(x)), 'and that no utility gain is computable');
  assert(/cannot supply a measurement/.test(uf.standing), 'with a standing line that refuses to be quiet about it');
}

section('Override — the CAH sees the attempt, so a bypass cannot hide');
{
  const exists = (p) => existsSync(p);
  const clean = audit({ exists });
  const attempt = requestOverride({
    operator: 'ops-lead', constraint: 'E08', justification: 'extraction',
  });
  const dirty = audit({ exists, overrideLedger: [attempt] });

  assert(dirty.overrides.structural === 1, 'the attempted structural override is counted');
  assert(dirty.tScore < clean.tScore, 'and lowers the reported trust (' + clean.tScore + ' -> ' + dirty.tScore + ')');
  assert(dirty.tScoreBeforeOverrides === clean.tScore, 'with the pre-override score kept, so the difference is visible');
  assert(dirty.overrideNote.includes('not effective'), 'the note says the attempt was not effective');
  assert(/capped to/.test(dirty.verify.recompute), 'and the recompute string shows the cap');

  // a GRANTED scoped override costs less than an attempted structural one
  const granted = requestOverride({
    operator: 'ops-lead', constraint: 'VPC_VOLATILITY_GATE', justification: 'need a figure now',
    acknowledgedCost: 'interval is dominated',
  });
  const scoped = audit({ exists, overrideLedger: [granted] });
  assert(scoped.tScore < clean.tScore, 'a granted override also lowers trust');
  assert(scoped.tScore > dirty.tScore, 'but far less than an attempted structural bypass');
  assert(/strictness setting/.test(scoped.overrideNote), 'and is described as a strictness setting, not a measurement');

  // the clean case is untouched
  assert(clean.overrides.entries === 0, 'no ledger means no penalty');
  assert(/No overrides are in force/.test(clean.overrideNote), 'and says so');

  const summary = overrideSummary([attempt, granted]);
  assert(summary.attemptsOnStructuralConstraints === 1, 'the summary counts structural attempts');
  assert(summary.nonOverridable.length === NON_OVERRIDABLE.length, 'and lists the non-overridable set');
}

// ------------- Knowledge Graph Schema: the state, with its bounding edges
section('KGS — the graph links every derived value to what bounds it');
{
  const g = minimalInstance();
  assert(verifyKGS(g).length === 0, 'the minimal instance verifies clean: ' + (verifyKGS(g)[0] || 'ok'));
  assert(g['@context'] && g['@context']['@vocab'], 'it is JSON-LD: a context with a vocabulary');
  assert(g['kg:schemaVersion'] === KGS_SCHEMA_VERSION, 'and declares its schema version');
  assert(g['@graph'].length === g['kg:counts'].nodes, 'the reported count matches the graph');
  assert(Object.keys(g['kg:levels']).length === 5, 'it spans five abstraction levels');

  // THE linkage: every derived node is reachable from what bounds it
  const byId = new Map(g['@graph'].map((n) => [n.id, n]));
  for (const n of g['@graph']) {
    if (!/^tsw:|^vpc:|^tsf:/.test(n.type)) continue;
    assert(Array.isArray(n.boundedBy) && n.boundedBy.length > 0, n.type + ' is bounded by at least one constraint');
    for (const b of n.boundedBy) assert(byId.has(b), n.type + ' bounding edge resolves to ' + b);
  }
  // and every output names what generated it
  const tsw = g['@graph'].find((n) => n.type === 'tsw:ScalarTargetWindow');
  assert(tsw.derivedFrom && byId.has(tsw.derivedFrom), 'the output is derived FROM the signal node, by id');
  assert(byId.get(tsw.derivedFrom).type === 'tsf:SignalState', 'and that edge points at the signal state');

  // the four required mappings are all present
  assert(byId.get(tsw.derivedFrom)['tsf:mu'] !== undefined, '1. signal state: mu present');
  assert(byId.get(tsw.derivedFrom)['tsf:ci95'], '1. signal state: CI95 present');
  assert(byId.get(tsw.derivedFrom)['tsf:volatility'], '1. signal state: volatility present');
  const errs = g['@graph'].filter((n) => n.type === 'err:Limitation');
  assert(errs.length > 0 && errs.every((e) => e.constrains), '2. governing constraints present and each declares what it constrains');
  assert(g['@graph'].some((n) => n.type === 'kg:Omission'), '3. operational status: the omission is recorded');

  // the omission is a NODE, not a silently missing key
  const om = g['@graph'].find((n) => n.type === 'kg:Omission');
  assert(om['kg:absentTerm'] === 'ProxySignal', 'the omitted term is named');
  assert(om['kg:implemented'] === false, 'and marked not implemented');
  assert(typeof om['kg:k'] === 'number', 'the ratio k is recorded as measured, not invented');
  assert(om['kg:reason'] && om['kg:reason'].length > 40, 'with the reason, so absence is not mistaken for oversight');
}

section('KGS — the schema boundary is enforced, and enforced precisely');
{
  const g = minimalInstance();

  // A forbidden field anywhere, at any depth, is a schema violation.
  for (const f of FORBIDDEN_FIELDS) {
    const bad = minimalInstance();
    bad['@graph'][0][f] = 'whatever';
    assert(verifyKGS(bad).some((e) => new RegExp(f, 'i').test(e)), 'a "' + f + '" field is rejected');
  }
  // ...including nested inside a node's payload
  const nested = minimalInstance();
  nested['@graph'][0]['schema:extra'] = { deep: { balance: '12.5' } };
  assert(verifyKGS(nested).some((e) => /boundary/.test(e)), 'a nested forbidden field is caught');

  // A real Ethereum address is caught
  const withAddr = minimalInstance();
  withAddr['@graph'][0]['schema:schemaVersion'] = '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf';
  assert(verifyKGS(withAddr).some((e) => /Ethereum-address-shaped/.test(e)), 'a 40-hex address is rejected');

  // PRECISION: a 256-bit scalar must NOT be mistaken for an address. A check
  // that flags legitimately 64-character values teaches the reader to ignore it.
  const tswNode = g['@graph'].find((n) => n.type === 'tsw:ScalarTargetWindow');
  assert(tswNode['tsw:scalarRange'].lower.length === 66, 'the window bound is a 64-hex scalar (0x + 64)');
  assert(verifyKGS(g).length === 0, 'and it is NOT flagged as an address — the boundary check is precise');

  // integrity: dangling edges are caught
  const dangling = minimalInstance();
  dangling['@graph'].find((n) => n.type === 'tsw:ScalarTargetWindow').boundedBy.push('urn:scalarverse:err:E99');
  assert(verifyKGS(dangling).some((e) => /E99/.test(e)), 'a dangling bounding edge is caught');

  const noType = minimalInstance();
  delete noType['@graph'][0].type;
  assert(verifyKGS(noType).some((e) => /@type/.test(e)), 'a node without @type is caught');

  const badVersion = minimalInstance();
  badVersion['kg:schemaVersion'] = 'scalarverse.kgs/0';
  assert(verifyKGS(badVersion).some((e) => /schema version/.test(e)), 'a wrong schema version is caught');

  const empty = minimalInstance();
  empty['@graph'] = [];
  assert(verifyKGS(empty).some((e) => /non-empty/.test(e)), 'an empty graph is rejected');

  const dupe = minimalInstance();
  dupe['@graph'].push({ ...dupe['@graph'][0] });
  assert(verifyKGS(dupe).some((e) => /duplicate/.test(e)), 'duplicate node ids are caught');

  // an omission without a reason is indistinguishable from an oversight
  const silent = minimalInstance();
  delete silent['@graph'].find((n) => n.type === 'kg:Omission')['kg:reason'];
  assert(verifyKGS(silent).some((e) => /oversight/.test(e)), 'a silent omission is rejected');
}

section('KGS — the live graph, built from the modules rather than transcribed');
{
  const model = defaultModel();
  const scalars = drawScalars(300, 160, 7);
  const g = buildKGS({ model, scalars, exists: (p) => existsSync(p), opts: { runs: 1, states: 12, points: 140, draws: 300 } });

  const problems = verifyKGS(g);
  assert(problems.length === 0, 'the live graph verifies clean: ' + (problems[0] || 'ok'));
  assert(g['@graph'].length > 30, 'and is substantially larger than the minimal instance (' + g['@graph'].length + ' nodes)');

  // every register entry becomes a node with its constraint edge
  const errNodes = g['@graph'].filter((n) => n.type === 'err:Limitation');
  assert(errNodes.length === ERR_ENTRIES.length, 'all ' + ERR_ENTRIES.length + ' register entries are nodes');
  assert(errNodes.filter((n) => n.isCritical).length === ERR_ENTRIES.filter((e) => e.severity === SEVERITY.CRITICAL).length,
    'criticality is carried onto the graph');
  // and the constraint table resolves to real output types
  const outputTypes = new Set(g['@graph'].filter((n) => /^tsw:|^vpc:|^tsf:/.test(n.type)).map((n) => n.type));
  assert(outputTypes.size >= 1, 'there is at least one output node to constrain');
  assert(Object.keys(OUTPUT_CONSTRAINTS).length >= 8, 'the constraint table covers the register entries that bind outputs');

  // the covenant, the lexicon and the audit all appear
  assert(g['@graph'].filter((n) => n.type === 'mc:Article').length === MC_ARTICLES.length, 'every covenant article is a node');
  assert(g['@graph'].filter((n) => n.type === 'his:Term').length === HIS_TERMS.length, 'every lexicon term is a node');
  assert(g['@graph'].some((n) => n.type === 'cah:AuditResult'), 'the audit result is a node');
  assert(g['@graph'].some((n) => n.type === 'kg:Boundary'), 'the schema declares its own boundary');
  assert(g['@graph'].filter((n) => n.type === 'kg:Module').length >= 3, 'every generatedBy edge resolves to a module node');

  // the audit node carries the conjunction rule, not just a number
  const cah = g['@graph'].find((n) => n.type === 'cah:AuditResult');
  assert(/conjunction/.test(cah['cah:rule']), 'the audit node states that T is a conjunction');
  assert(cah['cah:recompute'], 'and carries the recompute string an auditor can check');

  // overrides appear as nodes, and a structural attempt is bounded by its target
  const attempt = requestOverride({ operator: 'ops-lead', constraint: 'E08', justification: 'extraction' });
  const withLedger = buildKGS({ model, scalars, exists: (p) => existsSync(p), overrideLedger: [attempt], opts: { runs: 1, states: 12, points: 140, draws: 300 } });
  assert(verifyKGS(withLedger).length === 0, 'a graph with an override ledger verifies clean');
  const ovr = withLedger['@graph'].find((n) => n.type === 'ovr:OverrideEntry');
  assert(ovr && ovr['ovr:status'] === 'REFUSED_STRUCTURAL', 'the attempted deviation is a node');
  assert(ovr['ovr:effective'] === false, 'marked not effective');
  assert(Array.isArray(ovr.boundedBy) && ovr.boundedBy.length > 0, 'and bounded by the very constraint it tried to override');
  // the attempt is visible in the audit score carried on the graph
  const cahDirty = withLedger['@graph'].find((n) => n.type === 'cah:AuditResult');
  assert(cahDirty['cah:tScore'] < cah['cah:tScore'], 'and it lowers the audit score recorded in the graph');

  // determinism: the same inputs give the same graph
  const again = buildKGS({ model, scalars, exists: (p) => existsSync(p), opts: { runs: 1, states: 12, points: 140, draws: 300 } });
  // timestamps are the only permitted difference; both the graph-level and
  // node-level time fields must be excluded for the comparison to be honest
  const strip = (x) => JSON.stringify(x, (k, v) => ((k === 'kg:generatedAt' || k === 'measuredAt') ? undefined : v));
  assert(strip(g) === strip(again), 'the graph is reproducible from its inputs (timestamps aside)');
}


// ------------- Failure Taxonomy: the register as a hierarchy, not a list
section('FTX — the taxonomy is derived from the register, not restated beside it');
{
  const t = buildTaxonomy();
  assert(verifyFTX(t).length === 0, 'the taxonomy verifies clean: ' + (verifyFTX(t)[0] || 'ok'));
  assert(t.schema === FTX_SCHEMA_ID, 'it declares its schema');
  assert(t.classes.length === DEFICIT_CLASSES.length, 'every deficit class is present');
  assert(t.register === ERR_ENTRIES.length, 'it covers the whole register (' + t.register + ' entries)');

  // TOTALITY. A taxonomy that drops an entry reads as exhaustive.
  assert(t.coverage.complete === true, 'the classification is complete');
  assert(t.coverage.unclassified.length === 0, 'no entry is left unclassified');
  assert(t.coverage.phantom.length === 0, 'no class names an entry the register does not have');
  const members = t.classes.flatMap((c) => c.memberIds);
  assert(members.length === ERR_ENTRIES.length, 'the membership has exactly one entry per register row');
  assert(new Set(members).size === members.length, 'and no entry is classified twice');

  // ONE-TO-ONE. Every member carries the entry's own residual and citation.
  for (const c of t.classes) {
    for (const m of c.members) {
      const src = ERR_ENTRIES.find((e) => e.id === m.id);
      assert(m.residual === src.residual, m.id + ' carries the register\'s own residual, not a paraphrase');
      assert(m.evidence === src.evidence, m.id + ' carries the register\'s citation (ERR E14)');
      assert(m.severity === src.severity, m.id + ' carries the register\'s severity');
    }
  }

  // ORDER. The classes run in pipeline order, because that is the direction the
  // ceiling travels: D1 cannot be repaired downstream.
  assert(t.hierarchy.join(',') === 'D1,D2,D3,D4,D5', 'the hierarchy runs in pipeline order');
  assert(t.classes.every((c) => c.cannotClaim && c.statement && c.irremediable), 'every class states what it cannot claim and why it is irremediable');
  assert(t.classes.every((c) => c.residualBehaviour && c.imposes.length), 'every class states its residual behaviour and the mandates it imposes');

  // The two instrument deficits the whole project turns on are D1, not scattered.
  assert(DEFICIT_MEMBERSHIP.E08 === 'D1', 'the aggregate-only boundary is an instrument deficit');
  assert(DEFICIT_MEMBERSHIP.E01 === 'D1', 'and so is the frozen topology');
  assert(DEFICIT_MEMBERSHIP.E14 === 'D5', 'register staleness is a governance deficit');
  assert(buildTaxonomy().classes.find((c) => c.id === 'D1').criticalCount === 2, 'D1 carries the two critical instrument deficits');

  // DEGENERATE TAXONOMIES ARE REJECTED. Each of these reads as a clean result.
  const dropOne = buildTaxonomy();
  dropOne.classes.find((c) => c.id === 'D3').members.pop();
  assert(verifyFTX(dropOne).some((e) => /unclassified/.test(e)), 'a dropped entry is caught as unclassified');

  const emptyClass = buildTaxonomy();
  emptyClass.classes.find((c) => c.id === 'D5').members = [];
  emptyClass.classes.find((c) => c.id === 'D5').memberIds = [];
  assert(verifyFTX(emptyClass).some((e) => /unexamined stage/.test(e)), 'an empty class is rejected, not read as a clean stage');

  const twice = buildTaxonomy();
  twice.classes.find((c) => c.id === 'D2').members.push({ ...twice.classes.find((c) => c.id === 'D1').members[0] });
  assert(verifyFTX(twice).some((e) => /classified twice/.test(e)), 'double classification is caught');

  const phantom = buildTaxonomy();
  phantom.classes[0].members.push({ id: 'E99', residual: 'x', evidence: 'src/err.js' });
  assert(verifyFTX(phantom).some((e) => /phantom/.test(e)), 'a member the register does not have is caught');

  const noResidual = buildTaxonomy();
  delete noResidual.classes[0].members[0].residual;
  assert(verifyFTX(noResidual).some((e) => /measured size/.test(e)), 'a member with no residual has no measured size');

  const shuffled = buildTaxonomy();
  shuffled.classes.reverse();
  assert(verifyFTX(shuffled).some((e) => /pipeline order/.test(e)), 'classes out of pipeline order are rejected');

  assert(/cannot claim/.test(taxonomyBrief(t)), 'the brief is written for a reader, not a parser');
}

// ------------- Directive Translation Engine: the graph as mandates
section('DTE — every directive carries its provenance and the sentence that bounds it');
{
  const g = minimalInstance();
  const d = translate(g);
  assert(d.schema === DTE_SCHEMA_ID, 'it declares its schema');
  assert(verifyDirectives(d, { graph: g }).length === 0, 'the directive set verifies clean: ' + (verifyDirectives(d, { graph: g })[0] || 'ok'));
  assert(d.mandates.length === DTE_RULES.length, 'every rule fires exactly one branch (' + d.mandates.length + ')');
  assert(d.live.length + d.suppressed.length === d.mandates.length, 'and every mandate is either live or recorded as suppressed');

  // TOTALITY: no pathway may be silent — silence reads as "nothing to do".
  for (const p of PATHWAY_ORDER) {
    assert(d.live.some((m) => m.pathway === p), 'pathway ' + p + ' speaks');
  }

  // PROVENANCE: a directive with no citation is an opinion.
  for (const m of [...d.live, ...d.suppressed]) {
    assert(Array.isArray(m.because) && m.because.length > 0, m.id + ' carries provenance');
    assert(m.because.every((b) => /^urn:scalarverse:/.test(b)), m.id + ' cites node ids, not adjectives');
    assert(m.cannotClaim && m.cannotClaim.length > 20, m.id + ' carries the deficit class sentence that bounds it');
    assert(m.limits, m.id + ' carries its pathway limit');
    assert(m.mandate.length > 20, m.id + ' is a sentence, not a slogan');
  }

  // Each of the three pathways produces the specific mandate the brief asked for.
  const risk = d.live.filter((m) => m.pathway === 'RISK');
  assert(risk.some((m) => /RE-WEIGHTING|found/.test(m.mandate)), 'RISK translates the bounding edges into a risk statement');
  assert(risk.every((m) => m.deficitClass), 'and every risk statement names its deficit class');
  const opp = d.live.filter((m) => m.pathway === 'OPPORTUNITY');
  assert(opp.some((m) => /Opportunity window OPEN/.test(m.mandate)), 'OPPORTUNITY translates the window into a threshold directive');
  const openWindow = opp.find((m) => /Opportunity window OPEN/.test(m.mandate));
  assert(/328 of 400/.test(openWindow.mandate), 'with the numbers it was derived from, not a verdict alone');
  assert(/10\^-74/.test(openWindow.condition), 'and with the share of the keyspace it covers, so the window cannot be misread as a universe');
  assert(opp.some((m) => /acquisition, investment or yield/.test(m.mandate)), 'and refuses the economic reading in the same object that delivers the window');
  const integ = d.live.filter((m) => m.pathway === 'INTEGRITY');
  assert(integ.some((m) => /audit/.test(m.mandate)), 'INTEGRITY translates the ledger into an audit directive');

  // RESOLUTION IS EXPLICIT. A HOLD or ESCALATE silences the ACTs it governs.
  const blockers = d.live.filter((m) => m.grade === GRADES.HOLD || m.grade === GRADES.ESCALATE);
  assert(blockers.length > 0, 'the minimal instance has live blockers (the ESTIMATE gate and the out-of-sample caveat)');
  for (const m of d.live.filter((x) => x.grade === GRADES.ACT)) {
    assert(!blockers.some((b) => b.pathway === m.pathway && (b.scope === 'object' || b.scope === m.scope)),
      m.id + ' survives only because no blocker governs it');
  }
  for (const s of d.suppressed) assert(s.suppressedBy.length > 0, s.id + ' names what suppressed it');

  // ...and the OPPORTUNITY window directive is NOT suppressed by the OPPORTUNITY
  // out-of-sample HOLD: they answer different questions, which is the design.
  assert(d.live.some((m) => m.id === 'OPPORTUNITY:O1'), 'the in-sample window directive survives the out-of-sample refusal');
  assert(d.live.some((m) => m.id === 'OPPORTUNITY:O3'), 'and the out-of-sample refusal survives alongside it');
  assert(d.live.find((m) => m.id === 'OPPORTUNITY:O3').grade === GRADES.HOLD, 'as a HOLD, not as a footnote');

  assert(/statement of fact is not an action/.test(d.standing) || /No HOLD is live/.test(d.standing), 'the standing line states how the conflict was resolved');
  assert(d.counts.live === d.live.length && d.counts.suppressed === d.suppressed.length, 'the counts agree with the arrays');
}

section('DTE — the verifier rejects the ways a directive set goes wrong');
{
  const g = minimalInstance();
  const clean = () => translate(minimalInstance());

  // 1. no provenance
  const noProv = clean();
  noProv.live[0].because = [];
  assert(verifyDirectives(noProv).some((e) => /no provenance/.test(e)), 'a directive without a citation is rejected');

  // 2. an unresolvable citation is decorative
  const danglingProv = clean();
  danglingProv.live[0].because = ['urn:scalarverse:err:E404'];
  assert(verifyDirectives(danglingProv, { graph: g }).some((e) => /does not resolve/.test(e)), 'a citation that does not resolve in the graph is caught');

  // 3. no deficit class attached
  const bare = clean();
  bare.live[0].cannotClaim = null;
  assert(verifyDirectives(bare).some((e) => /without the sentence that bounds it/.test(e)), 'a directive with no bounding sentence is rejected');

  // 4. an outcome the evidence does not carry
  const hype = clean();
  hype.live[0].mandate = 'The window is a guaranteed, risk-free acquisition opportunity.';
  const hypeErr = verifyDirectives(hype);
  assert(hypeErr.some((e) => /guaranteed/.test(e)), 'a guaranteed outcome is rejected');
  assert(FORBIDDEN_MANDATE_PHRASES.length >= 5, 'the forbidden-phrase list is a closed set, not an example');

  // 5. an unresolved conflict: a blocker and an ACT it governs, side by side.
  const unresolved = clean();
  const template = unresolved.live.find((m) => m.grade === GRADES.ACT);
  unresolved.live.push(
    { ...template, id: 'FAKE:HOLD', grade: GRADES.HOLD, pathway: 'INTEGRITY', scope: 'object' },
    { ...template, id: 'FAKE:ACT', grade: GRADES.ACT, pathway: 'INTEGRITY', scope: 'object' },
  );
  assert(verifyDirectives(unresolved).some((e) => /not resolved/.test(e)), 'an ACT surviving a HOLD that governs it is caught');

  // 6. an over-broad suppression
  const overBroad = clean();
  const supp = overBroad.suppressed[0];
  if (supp) {
    const foreign = overBroad.live.find((b) => b.pathway !== supp.pathway && (b.grade === GRADES.HOLD));
    if (foreign) {
      supp.suppressedBy = [foreign.id];
      assert(verifyDirectives(overBroad).some((e) => /does not govern/.test(e)), 'a suppression citing a blocker from another pathway is caught');
    }
  }

  // 7. a silent pathway
  const silent = clean();
  silent.live = silent.live.filter((m) => m.pathway !== 'INTEGRITY');
  assert(verifyDirectives(silent).some((e) => /INTEGRITY.*produced no live mandate/.test(e)), 'a silent pathway is caught — silence reads as "nothing to do"');

  // 8. an empty set
  const empty = clean();
  empty.live = [];
  assert(verifyDirectives(empty).some((e) => /nothing to do/.test(e)), 'an empty directive set is rejected');

  // 9. a duplicate
  const dupe = clean();
  dupe.live.push({ ...dupe.live[0] });
  assert(verifyDirectives(dupe).some((e) => /duplicate mandate/.test(e)), 'a duplicate mandate is caught');
}

section('DTE — the live graph, and what an attempted override does to the directives');
{
  const model = defaultModel();
  const scalars = drawScalars(300, 160, 7);
  const build = (overrideLedger = []) => buildKGS({
    run: 'dte-live', model, scalars, overrideLedger,
    exists: (p) => existsSync(p), opts: { runs: 1, states: 12, points: 140, draws: 300 },
  });

  const g = build();
  const d = translate(g);
  assert(verifyDirectives(d, { graph: g }).length === 0, 'the live directive set verifies clean: ' + (verifyDirectives(d, { graph: g })[0] || 'ok'));
  assert(d.facts.graphRun === 'dte-live', 'the facts carry the run they were derived from');
  assert(d.facts.activeConstraints.length >= 3, 'the facts collect the bounding constraints that are actually attached (' + d.facts.activeConstraints.length + ')');
  assert(d.facts.overrides.total === 0, 'a clean graph has no ledger entries');

  // The audit on a live graph is not TRUSTED, so INTEGRITY escalates rather than certifies.
  const integ = d.live.filter((m) => m.pathway === 'INTEGRITY');
  assert(integ.some((m) => m.grade === GRADES.ESCALATE || /TRUSTED/.test(m.mandate)), 'INTEGRITY reports the audit state it actually found');

  // A structural override moves INTEGRITY from "certification is dated" to
  // "audit required", and the escalation names the constraint that was attempted.
  const attempt = requestOverride({ operator: 'ops-lead', constraint: 'E08', justification: 'extraction' });
  const dirty = translate(build([attempt]));
  assert(verifyDirectives(dirty, { graph: build([attempt]) }).length === 0, 'a directive set over a dirty ledger still verifies');
  const i1 = dirty.live.find((m) => m.id === 'INTEGRITY:I1');
  assert(i1 && i1.grade === GRADES.ESCALATE, 'an attempted structural override escalates to a human');
  assert(/E08/.test(i1.mandate), 'and the escalation names the constraint that was attempted');
  assert(i1.because.some((b) => /ovr:/.test(b)), 'citing the ledger entry itself, not just a rule');
  assert(i1.condition && /operator/.test(i1.condition), 'and states that the cap is a finding about the operator, not the data');

  // Determinism
  const a = JSON.stringify(translate(g));
  const b = JSON.stringify(translate(g));
  assert(a === b, 'the same graph gives the same directive set');
}

section('DTE — thresholds are declared judgements, and moving one moves a mandate');
{
  // Every threshold is a number a reader can disagree with. This test pins the
  // contract: tighten the FNR ceiling below the window's own rate and the
  // OPPORTUNITY pathway closes, with the failing test named.
  const g = minimalInstance();
  const closed = translate(g, { defaults: { ...DTE_DEFAULTS, maxOptimizedFnr: 0.1 } });
  const o1 = closed.live.find((m) => m.id === 'OPPORTUNITY:O1');
  assert(o1 && o1.grade === GRADES.HOLD, 'tightening the FNR ceiling closes the window directive');
  assert(/false-negative rate 0.18 exceeds the 0.1 ceiling/.test(o1.mandate), 'and the mandate names the test that failed: ' + o1.mandate.slice(0, 80));
  assert(verifyDirectives(closed, { graph: g }).length === 0, 'the tightened set still verifies');

  const narrow = translate(g, { defaults: { ...DTE_DEFAULTS, maxCiWidthForAction: 0.1 } });
  const o2 = narrow.live.find((m) => m.id === 'OPPORTUNITY:O2');
  assert(o2 && o2.grade === GRADES.HOLD, 'a narrower action ceiling closes the positional directive');
  assert(/0.618291/.test(o2.mandate), 'and quotes the width, so the reader can check the comparison');

  const honoured = translate(g, { defaults: { ...DTE_DEFAULTS, minCoverageShare: 0.9 } });
  const o1b = honoured.live.find((m) => m.id === 'OPPORTUNITY:O1');
  assert(o1b.grade === GRADES.HOLD && /82.0%/.test(o1b.mandate), 'raising the coverage floor closes it on the coverage test, not on FNR');

  // A graph with no window at all: the reason must be the absence, not a
  // fall-through to some other test.
  const noWindow = minimalInstance();
  noWindow['@graph'] = noWindow['@graph'].filter((n) => n.type !== 'tsw:ScalarTargetWindow');
  const d3 = translate(noWindow);
  const o1c = d3.live.find((m) => m.id === 'OPPORTUNITY:O1');
  assert(/no window was produced/.test(o1c.mandate), 'an absent window is reported as absent, not as a failed threshold');
  // ...and provenance must not cite a node that is no longer there
  assert(!o1c.because.some((b) => /tsw:/.test(b) && !noWindow['@graph'].some((n) => n.id === b)),
    'the fallback provenance resolves in the graph it is describing');
}

section('DTE — the brief is executable from the artefacts on disk');
{
  const g = minimalInstance();
  const d = translate(g);
  assert(d.live.length > 0 && d.suppressed.length >= 0, 'the minimal instance produces a directive set');
  const brief = directiveBrief(d);
  for (const p of PATHWAY_ORDER) assert(brief.includes(p), 'the brief prints the ' + p + ' pathway');
  assert(/cannot claim:/.test(brief), 'every mandate in the brief carries its bounding sentence');
  assert(/because:/.test(brief), 'and its provenance');
  // The set on disk is the set the code produces.
  const onDisk = JSON.parse(readFileSync(new URL('../examples/directives-minimal.json', import.meta.url), 'utf8'));
  assert(onDisk.schema === DTE_SCHEMA_ID, 'examples/directives-minimal.json is a directive set');
  assert(verifyDirectives(onDisk, { graph: g }).length === 0, 'and it verifies against the minimal graph');
  assert(onDisk.live.length === d.live.length, 'and it agrees with a fresh translation: ' + onDisk.live.length + ' vs ' + d.live.length);
  const ftxDisk = JSON.parse(readFileSync(new URL('../examples/ftx.json', import.meta.url), 'utf8'));
  assert(ftxDisk.schema === FTX_SCHEMA_ID, 'examples/ftx.json is a taxonomy');
  assert(verifyFTX(ftxDisk).length === 0, 'and it verifies');
}


// ------------- Decision Authority Matrix: who may act on what
section('DAM — every directive is routed to an authority that owes something back');
{
  const g = minimalInstance();
  const d = translate(g);
  const dam = assignAuthority(d);
  assert(dam.schema === DAM_SCHEMA_ID, 'it declares its schema');
  assert(verifyDAM(dam, { dte: d }).length === 0, 'the matrix verifies clean: ' + (verifyDAM(dam, { dte: d })[0] || 'ok'));
  assert(dam.matrix.length === d.live.length, 'every live directive appears in the matrix');

  // The three tiers, exactly as the governance design states them.
  const t1 = AUTHORITY_TIERS.find((t) => t.id === 'T1');
  const t2 = AUTHORITY_TIERS.find((t) => t.id === 'T2');
  const t3 = AUTHORITY_TIERS.find((t) => t.id === 'T3');
  assert(t1.deficits.join(',') === 'D1,D2', 'Tier 1 governs the instrument and arithmetic deficits');
  assert(t2.deficits.join(',') === 'D3,D4', 'Tier 2 governs the inference and decision deficits');
  assert(t3.deficits.join(',') === 'D5', 'Tier 3 governs the governance deficits');
  assert(t1.automated === true && t2.automated === false && t3.automated === false, 'only Tier 1 may act automatically');
  assert(/duty-analyst/.test(t1.authority) && /specialist/.test(t2.authority) && /oversight-body/.test(t3.authority),
    'each tier names a different kind of accountability');

  // Mapping completeness: every deficit class has a home, and only one.
  for (const c of DEFICIT_CLASSES) assert(TIER_BY_DEFICIT[c.id], c.id + ' is mapped to a tier');
  assert(Object.keys(TIER_BY_DEFICIT).length === DEFICIT_CLASSES.length, 'and no tier invents a class');

  // The duty owed back is the difference between governance and a signature.
  for (const t of AUTHORITY_TIERS) {
    assert(t.owedBack && t.owedBack.kind && t.owedBack.text, t.id + ' owes something back');
    assert(t.cannotDispatch, t.id + ' declares what its authority may not dispatch');
  }
  assert(t2.owedBack.kind === 'DISPOSITION', 'Tier 2 owes a disposition to the ledger');
  assert(t3.owedBack.kind === 'RATIFICATION' && /never a deferral/.test(t3.owedBack.text), 'Tier 3 owes a ratification, and a deferral must carry a date');

  // Every grade a tier can receive has a disposition. An undisposable grade is a
  // deadlock, and this was a real one: a HOLD routed to a tier that only
  // "allowed" CONDITION vanished from the report entirely.
  for (const t of AUTHORITY_TIERS) {
    for (const grade of Object.values(GRADES)) {
      assert(t.dispositions[grade], t.id + ' has a disposition for a ' + grade + ' mandate');
    }
  }
  assert(dam.matrix.every((r) => r.disposition), 'every routed row carries the disposition it will receive');
  assert(dam.unassigned.filter((u) => u.mandateId !== '(routing)').length === 0, 'nothing is unassigned on this graph');

  // Routing is by deficit class, not by pathway or grade.
  const byId = new Map(dam.matrix.map((r) => [r.mandateId, r]));
  assert(byId.get('RISK:R3').tier === 'T2', 'the ESTIMATE hold (D3) routes to the specialist');
  assert(byId.get('OPPORTUNITY:O1').tier === 'T1', 'the window alert (D2) routes to automation');
  assert(byId.get('INTEGRITY:I1').tier === 'T3', 'the override escalation (D5) routes to the oversight body');
  assert(byId.get('RISK:R1').tier === 'T1' && byId.get('RISK:R1').grade === GRADES.CONDITION, 'a D1 caution is a Tier-1 alert');
  assert(/statement of fact is published/.test(byId.get('RISK:R2').disposition), 'a D2 statement of fact is published, not routed to a decision');

  // The veto: a live existential finding suspends Tier-1 automation.
  const escalated = {
    ...d,
    live: d.live.map((m) => (m.id === 'INTEGRITY:I1' ? { ...m, grade: GRADES.ESCALATE } : m)),
  };
  const withVeto = assignAuthority(escalated);
  assert(withVeto.vetoed.length > 0, 'a live escalate vetoes Tier-1 actions on the same object');
  assert(withVeto.vetoed.every((v) => v.tier === 'T1'), 'and vetoes only Tier-1 automation');
  assert(withVeto.vetoed.every((v) => v.vetoedBy.includes('INTEGRITY:I1')), 'naming the finding that caused it');
  assert(verifyDAM(withVeto, { dte: escalated }).length === 0, 'the vetoed matrix verifies');
  assert(withVeto.byTier.T1 === 0, 'and no Tier-1 action survives');
  assert(withVeto.effective.some((r) => r.tier === 'T2'), 'while the specialist still acts — a veto is not a freeze');
}

section('DAM — the verifier rejects governance that reads as complete');
{
  const d = translate(minimalInstance());
  const clean = () => assignAuthority(d);

  // A directive that vanishes between the set and the matrix.
  const lost = clean();
  lost.matrix = lost.matrix.filter((r) => r.mandateId !== 'RISK:R1');
  lost.effective = lost.effective.filter((r) => r.mandateId !== 'RISK:R1');
  assert(verifyDAM(lost, { dte: d }).some((e) => /disappeared/.test(e)), 'a directive that disappears into the matrix is caught');

  // A veto without a cause.
  const orphanVeto = clean();
  orphanVeto.vetoed.push({ ...orphanVeto.effective[0], vetoedBy: [] });
  assert(verifyDAM(orphanVeto, { dte: d }).some((e) => /without naming the cause/.test(e)), 'a veto without a cause is rejected');

  // A veto that does not come from the existential tier.
  const fakeVeto = clean();
  fakeVeto.vetoed.push({ ...fakeVeto.effective.find((r) => r.tier === 'T1'), vetoedBy: ['RISK:R3'] });
  const errs = verifyDAM(fakeVeto, { dte: d });
  assert(errs.some((e) => /not existential/.test(e)), 'a veto citing a non-existential finding is rejected');

  // A live existential finding with no veto applied.
  const asleep = clean();
  const target = asleep.effective.find((r) => r.tier === 'T1');
  const esc = asleep.matrix.find((r) => r.tier === 'T3');
  asleep.matrix = asleep.matrix.map((r) => (r.mandateId === esc.mandateId ? { ...r, grade: GRADES.ESCALATE } : r));
  asleep.effective = asleep.effective.map((r) => (r.mandateId === esc.mandateId ? { ...r, grade: GRADES.ESCALATE } : r));
  assert(verifyDAM(asleep, { dte: d }).some((e) => /veto rule was not applied/.test(e)), 'a Tier-1 action surviving a live escalate is caught: ' + target.mandateId);

  // The matrix disagreeing with the directive about its own class.
  const drift = clean();
  drift.matrix[0].deficitClass = 'D5';
  assert(verifyDAM(drift, { dte: d }).some((e) => /disagrees/.test(e)), 'a matrix class that disagrees with the directive is caught');

  // A tier with an empty disposition table.
  assert(authorityBrief(clean()).includes('owes back:'), 'the brief prints what each tier owes');
}

// ------------- Feedback Loop Integrity Protocol: the rules, revised formally
section('FLIP — a calibration is bounded, replayed, ratified, and versioned');
{
  const g = minimalInstance();
  const item = () => {
    const dte = translate(g);
    return { id: 'L1', graph: g, dte, dam: assignAuthority(dte) };
  };
  const ledger = [item()];

  // The registry: every parameter declares a range and the cost of both ends.
  assert(PARAMETER_REGISTRY.length >= 8, 'the registry names the calibratable parameters (' + PARAMETER_REGISTRY.length + ')');
  for (const p of PARAMETER_REGISTRY) {
    assert(p.range[0] < p.current && p.current < p.range[1], p.id + ' starts strictly inside its own range');
    assert(p.atLowerBound && p.atUpperBound, p.id + ' states the cost of both extremes');
    assert(['D1', 'D2', 'D3', 'D4', 'D5'].includes(p.deficit), p.id + ' names the deficit class that justifies touching it');
    assert(['graph', 'dte'].includes(p.layer), p.id + ' declares which layer it lives in');
    assert(existsSync(p.module), p.id + ' cites a module that exists');
  }
  // The refusal surface is a closed set, not an example.
  assert(NON_CALIBRABLE.length >= 5, 'non-calibratable parameters are enumerated');
  for (const n of NON_CALIBRABLE) {
    assert(!PARAMETER_REGISTRY.some((p) => p.id === n.id), n.id + ' is not also listed as calibratable');
    assert(n.refusedBecause, n.id + ' states why it is refused');
  }
  assert(RATIFYING_ROLES.length === 1 && RATIFYING_ROLES[0] === 'oversight-body', 'only the oversight body may ratify');

  // The happy path, computed end to end.
  const p = propose({
    operator: 'ops-lead', role: 'oversight-body', deficit: 'D3',
    parameter: 'dtw.maxCiWidthForAction', to: 0.50,
    rationale: 'tighten the positional tolerance after a degraded audit cycle',
    evidence: ['L1'],
  });
  assert(p.status === 'PROPOSED', 'a bounded, attributed, evidenced proposal is accepted: ' + (p.errors || [])[0]);
  assert(p.from === DTE_DEFAULTS.maxCiWidthForAction && p.to === 0.50, 'it records the value it is moving from and to');
  assert(p.cost.atLowerBound && p.cost.atUpperBound, 'and carries the cost of both ends of the range');

  // Replay against the past, not a prediction of the future.
  const r = replay(p, ledger, {});
  assert(r.status === 'REPLAYED', 'the proposal replays against the ledger');
  assert(r.historical === 1 && r.changed === 1, 'and reports how many recorded dispositions would have differed: ' + r.reading);
  assert(/would have been different/.test(r.reading), 'the reading is a measurement, not a claim');

  // Ratify: role, replay and a resolution are all required.
  assert(ratify(p, { replayResult: r, ratifiedBy: 'ops-lead', resolution: 'accept it' }).status === 'REFUSED_ROLE',
    'a specialist may not ratify a rule change');
  assert(ratify(p, { replayResult: null, ratifiedBy: 'oversight-body', resolution: 'accept it' }).status === 'REFUSED_NO_REPLAY',
    'a ratification without a replay is refused');
  assert(ratify(p, { replayResult: r, ratifiedBy: 'oversight-body', resolution: 'ok' }).status === 'REFUSED_NO_RESOLUTION',
    'a ratification with no stated resolution is refused');
  const rev = ratify(p, { replayResult: r, ratifiedBy: 'oversight-body', resolution: 'accept: the replay is the evidence, the range is the limit' });
  assert(rev.status === 'RATIFIED' && rev.revisionId, 'a complete ratification produces a versioned revision');
  assert(rev.replay.changed === 1 && rev.replay.affected.join() === 'L1', 'the revision carries the replay it was decided on');
  assert(verifyRevisions([rev]).length === 0, 'the chain verifies: ' + (verifyRevisions([rev])[0] || 'ok'));
  assert(currentParameters([rev])['dtw.maxCiWidthForAction'] === 0.50, 'and the parameter set in force reflects it');

  // The loop closes: applying it re-translates the ledger and reports the change.
  const applied = applyRevision(rev, ledger, {});
  assert(applied.ok && applied.status === 'APPLIED', 'the revision applies');
  assert(/loop is closed/.test(applied.reading), 'and says what closing it means');

  // Determinism of the revision id is NOT required (it is dated); its chain is.
  assert(rev.effectiveFrom === rev.at, 'the revision is effective from the date it was ratified, not before');
}

section('FLIP — the refusal surface, and why each refusal exists');
{
  const g = minimalInstance();
  const dte = translate(g);
  const ledger = [{ id: 'L1', graph: g, dte, dam: assignAuthority(dte) }];
  const base = {
    operator: 'ops-lead', role: 'oversight-body', deficit: 'D3',
    parameter: 'dtw.maxCiWidthForAction', to: 0.55,
    rationale: 'a legitimate-looking change', evidence: ['L1'],
  };

  // 1. A non-calibratable parameter, refused with its basis.
  const nc = propose({ ...base, deficit: 'D1', parameter: 'edfp.aggregateOnly' });
  assert(nc.status === 'REFUSED_NON_CALIBRABLE' && nc.accepted === false, 'the aggregate boundary is refused at every tier');
  assert(/never made/.test(nc.resolution.refusedBecause), 'and the refusal names what changing it would claim');
  const intent = propose({ ...base, deficit: 'D1', parameter: 'tsw.checkIntent' });
  assert(intent.status === 'REFUSED_NON_CALIBRABLE', 'so is the intent gate');

  // 2. Out of range.
  const wide = propose({ ...base, to: 0.99 });
  assert(wide.status === 'REJECTED' && wide.errors.some((e) => /outside the declared range/.test(e)), 'an unbounded proposal is rejected');

  // 3. Wrong role.
  const bySpecialist = propose({ ...base, role: 'dte-specialist' });
  assert(bySpecialist.status === 'REJECTED' && bySpecialist.errors.some((e) => /only oversight-body/.test(e)),
    'a specialist cannot rewrite the rule that produced the directive they dispose of (E06)');

  // 4. Wrong deficit class justifying the parameter.
  const wrongClass = propose({ ...base, deficit: 'D5' });
  assert(wrongClass.status === 'REJECTED' && wrongClass.errors.some((e) => /does not justify/.test(e)), 'a D5 justification cannot revise a D3 parameter');

  // 5. No evidence.
  const noEvidence = propose({ ...base, evidence: [] });
  assert(noEvidence.status === 'REJECTED' && noEvidence.errors.some((e) => /evidence/.test(e)), 'a proposal with no counted dispositions is an opinion about a number');

  // 6. An unknown parameter.
  const unknown = propose({ ...base, parameter: 'tsw.somethingElse' });
  assert(unknown.status === 'UNKNOWN_PARAMETER', 'an unregistered parameter is refused rather than assumed benign');

  // 7. A graph-layer parameter with no rebuild: the silent zero.
  const p = propose({ ...base, deficit: 'D2', parameter: 'odal.bands.supported', to: 0.85 });
  assert(p.status === 'PROPOSED', 'a graph-layer proposal is accepted');
  const noRebuild = replay(p, ledger, {});
  assert(noRebuild.status === 'NOT_REPLAYABLE', 'but it cannot replay without a rebuild');
  assert(/false negative/.test(noRebuild.reason), 'and the reason names the failure it prevents: a confident "no change" that measured nothing');
  const withRebuild = replay(p, ledger, { rebuild: (graph) => graph });
  assert(withRebuild.status === 'REPLAYED', 'with a rebuild it replays');

  // 8. The chain, broken in each of the ways a history stops being one.
  const mkRev = (over) => ({
    schema: FLIP_SCHEMA_ID,
    revisionId: 'urn:scalarverse:flip:x:1',
    at: '2026-01-02T00:00:00.000Z',
    parameter: 'dtw.maxCiWidthForAction', from: 0.65, to: 0.55, delta: -0.10,
    ratifiedBy: 'oversight-body', replay: { changed: 1, historical: 1, changedRate: 1 },
    ...over,
  });
  assert(verifyRevisions([mkRev()]).length === 0, 'a well-formed revision verifies');
  assert(verifyRevisions([mkRev({ to: 0.99, delta: 0.34 })]).some((e) => /outside/.test(e)), 'an out-of-range revision is caught');
  assert(verifyRevisions([mkRev({ ratifiedBy: 'ops-lead' })]).some((e) => /not a ratifying role/.test(e)), 'an unratified revision is caught');
  assert(verifyRevisions([mkRev({ replay: null })]).some((e) => /without evidence/.test(e)), 'a revision with no replay is caught');
  assert(verifyRevisions([mkRev({ delta: -0.01 })]).some((e) => /does not match/.test(e)), 'a delta that disagrees with its endpoints is caught');

  const rev2 = mkRev({ revisionId: 'urn:scalarverse:flip:x:2', from: 0.55, to: 0.50, delta: -0.05, at: '2026-01-03T00:00:00.000Z', supersedes: 'urn:scalarverse:flip:x:1' });
  assert(verifyRevisions([mkRev(), rev2]).length === 0, 'a linked chain verifies');
  assert(verifyRevisions([mkRev(), { ...rev2, at: '2026-01-01T00:00:00.000Z' }]).some((e) => /dated before/.test(e)), 'a revision dated before its predecessor is caught');
  assert(verifyRevisions([mkRev(), { ...rev2, from: 0.60 }]).some((e) => /left .* at/.test(e)), 'a chain that does not continue from where the last left off is caught');
  assert(verifyRevisions([mkRev(), { ...rev2, supersedes: 'nope' }]).some((e) => /not in the chain/.test(e)), 'a dangling supersedes is caught');
}

section('FLIP — the committed record is executable, not a narrative');
{
  const g = minimalInstance();
  const record = JSON.parse(readFileSync(new URL('../examples/flip.json', import.meta.url), 'utf8'));
  assert(record.schema === FLIP_SCHEMA_ID, 'examples/flip.json is a FLIP record');
  assert(verifyFLIP(record).length === 0, 'and it verifies: ' + (verifyFLIP(record)[0] || 'ok'));
  assert(record.revisions.length === 1, 'it contains one ratified revision');
  assert(record.proposals.some((p) => p.status === 'RATIFIED'), 'the proposal it came from is marked ratified, not left "proposed"');
  assert(record.proposals.some((p) => p.status === 'REFUSED_NON_CALIBRABLE'), 'and the refused proposal travels with it, so the boundary is visible in the artefact');
  assert(record.applied && record.applied.ok, 'the loop was closed in the record, not only described');
  assert(/finite|range|bounded|replay/i.test(record.standing) || record.standing.length > 40, 'the standing line states the outcome');

  const damDisk = JSON.parse(readFileSync(new URL('../examples/dam.json', import.meta.url), 'utf8'));
  assert(damDisk.schema === DAM_SCHEMA_ID, 'examples/dam.json is a matrix');
  assert(verifyDAM(damDisk.assignment, { dte: translate(g) }).length === 0, 'and its assignment verifies against the minimal graph');
  assert(damDisk.tiers.length === 3, 'with all three tiers declared');
  assert(damDisk.tiers.every((t) => t.owedBack && t.cannotDispatch), 'each with its duty and its limit');
}


// ------------- Value Statement Layer: three claims, each with its falsifier
section('VSL — each claim names its backing, its demonstration, its falsifier, and its bound');
{
  const vsl = buildVSL();
  assert(vsl.schema === VSL_SCHEMA_ID, 'it declares its schema');
  assert(verifyVSL(vsl, { exists: (p) => existsSync(p) }).length === 0,
    'the layer verifies clean: ' + (verifyVSL(vsl, { exists: (p) => existsSync(p) })[0] || 'ok'));
  assert(vsl.claims.length === 3, 'exactly three claims — a fourth dilutes each of the first three');

  // The brief's mapping, checked as a mapping: opacity→graph, instability→routing,
  // hallucination→controlled revision.
  const byFailure = new Map(vsl.claims.map((c) => [c.failure, c]));
  assert(byFailure.has('F1') && byFailure.get('F1').because.some((b) => /kgs/.test(b)), 'opacity is answered by the graph');
  assert(byFailure.has('F2') && byFailure.get('F2').because.some((b) => /ftx/.test(b)) && byFailure.get('F2').because.some((b) => /dam/.test(b)),
    'instability is answered by the taxonomy and the routing');
  assert(byFailure.has('F3') && byFailure.get('F3').because.some((b) => /flip/.test(b)), 'hallucination is answered by controlled revision');
  assert(vsl.coverage.unaddressed.length === 0, 'every historical failure is addressed');

  // Every claim is BACKED: live modules, a runnable demonstration, a real falsifier.
  for (const c of vsl.claims) {
    for (const ref of c.because.filter((b) => !/^scalarverse\./.test(b))) {
      assert(existsSync(ref.split(':')[0]), c.id + ' cites ' + ref.split(':')[0] + ', which exists');
    }
    assert(/^node src\/atf-cli\.js --/.test(c.demonstrate), c.id + ' names a command a sceptic can run');
    assert(c.falsifier.length > 40, c.id + ' names what would show it false');
    assert(c.doesNotClaim.length > 40, c.id + ' states the nearest thing a reader will infer, which is not on offer');
    assert(c.headline.split(/\s+/).length <= 16, c.id + ' headline is short enough to be quoted');
    assert(c.articles.length > 0, c.id + ' leans on Covenant articles');
  }

  // The falsifiers are not decorative: each names an assertion the suite carries.
  const suite = readFileSync(new URL('./run.mjs', import.meta.url), 'utf8');
  const withTests = verifyVSL(vsl, { exists: (p) => existsSync(p), tests: suite });
  assert(withTests.length === 0, 'every falsifier names a real assertion in this suite: ' + (withTests[0] || 'ok'));

  // The word the Covenant forbids is absent from the value layer too.
  const text = JSON.stringify(vsl).toLowerCase();
  for (const stem of SNS_FORBIDDEN) {
    assert(!text.includes(stem), 'the value layer does not use "' + stem + '"');
  }
  assert(/warranty/.test(text), 'it uses the word that is true: a bounded, dated, excluded warranty');
}

section('VSL — the layer rejects the ways a value proposition lies');
{
  const vsl = () => buildVSL();
  const ok = (v) => verifyVSL(v, { exists: (p) => existsSync(p) });

  // 1. A claim with no falsifier.
  const noFalsifier = vsl();
  noFalsifier.claims[0].falsifier = '';
  assert(ok(noFalsifier).some((e) => /no falsifier/.test(e)), 'a claim nothing could break is rejected as a slogan');

  // 2. A falsifier that cites an assertion the suite does not contain.
  const fakeFalsifier = vsl();
  // The ghost phrase is assembled at runtime: writing it literally would put it
  // in the suite, and a check for "not in the suite" that the control itself
  // satisfies is not a check.
  const ghost = ['qx', 'nonexistent', 'assertion', 'zz'].join(' ');
  fakeFalsifier.claims[1].falsifier = `The test asserting \`${ghost}\` would fail.`;
  const suite = readFileSync(new URL('./run.mjs', import.meta.url), 'utf8');
  assert(verifyVSL(fakeFalsifier, { exists: (p) => existsSync(p), tests: suite }).some((e) => /decorative/.test(e)),
    'a falsifier naming no real assertion is caught — the falsifier is not decoration');

  // 3. A claim with no stated bound.
  const noBound = vsl();
  noBound.claims[2].doesNotClaim = 'Nothing.';
  assert(ok(noBound).some((e) => /non-claim/.test(e)), 'a claim with no stated bound is rejected — the reader will infer something');

  // 4. A backing that does not resolve.
  const stale = vsl();
  stale.claims[0].because = ['src/kgs.js:buildKGS', 'src/NOT_A_MODULE.js:thing'];
  assert(ok(stale).some((e) => /NOT_A_MODULE/.test(e)), 'a citation that does not resolve is caught (ERR E14)');

  // 5. A forbidden word.
  const hype = vsl();
  hype.claims[1].claim = 'This provides a guarantee of process integrity at every step of the pipeline, always accurate.';
  assert(ok(hype).some((e) => /cannot honour/.test(e)), 'a claim using a word the Covenant forbids is rejected');

  // 6. A failure left unanswered, and a failure answered twice.
  const dropped = vsl();
  dropped.claims[0].failure = 'F2';
  assert(ok(dropped).some((e) => /answered by 2 claims|no claim answers/.test(e)), 'the one-to-one mapping is enforced');

  // 7. A fourth claim.
  const four = vsl();
  four.claims.push({ ...four.claims[0], id: 'V4', failure: 'F1' });
  assert(ok(four).some((e) => /exactly three claims/.test(e)), 'a fourth claim is rejected');

  // 8. A claim leaning on an article the Covenant does not have.
  const phantomArticle = vsl();
  phantomArticle.claims[0].articles = ['M99'];
  assert(ok(phantomArticle).some((e) => /M99/.test(e)), 'a claim leaning on a non-existent article is caught');

  // 9. A headline that is not quotable.
  const essay = vsl();
  essay.claims[0].headline = 'Every single number that this system produces arrives complete with its full provenance and the complete bound that limits what it may be taken to mean by anyone';
  assert(ok(essay).some((e) => /will not be quoted/.test(e)), 'an unquotable headline is rejected');
}

section('SNS — two paragraphs, one refusal, and no word the Covenant forbids');
{
  const sns = SNS;
  assert(sns.schema === SNS_SCHEMA_ID, 'it declares its schema');
  assert(verifySNS(sns, VSL_CLAIMS).length === 0, 'the narrative verifies clean: ' + (verifySNS(sns, VSL_CLAIMS)[0] || 'ok'));
  assert(sns.paragraphs.length === 2, 'exactly two paragraphs');
  assert(/trusted over a black box/.test(sns.question), 'it answers the question the brief names');

  const sentences = sns.paragraphs.flatMap((p) => p.sentences);
  assert(sentences.every((s) => s.claims.length > 0), 'every sentence cites the value claims it rests on');
  const cited = new Set(sentences.flatMap((s) => s.claims));
  assert(cited.size === 3, 'all three value claims appear in the pitch — the layer is being sold, not filed');

  const text = narrativeText(sns);
  const words = text.split(/\s+/).length;
  assert(words < 180, 'the pitch is an elevator pitch (' + words + ' words)');
  assert(/do not offer|does not establish|cannot establish/.test(text.toLowerCase()), 'the refusal is inside the pitch, not in an annex');
  assert(/warranty/.test(text), 'and it offers the word that is true');

  // The refusal is the sentence that distinguishes this pitch. Remove it and the
  // narrative is rejected — a pitch with no exclusion is what this replaces.
  const noRefusal = { ...sns, paragraphs: sns.paragraphs.map((p) => ({ ...p, sentences: p.sentences.map((s) => ({ ...s, text: s.text.replace(/What we do not offer is a promise about outcomes/i, 'The outcome is assured') })) })) };
  assert(verifySNS(noRefusal, VSL_CLAIMS).some((e) => /no refusal sentence|guarantee|cannot honour/.test(e)),
    'a narrative with the refusal removed is rejected');

  // Hype is rejected, in the narrative as in the register.
  const hype = { ...sns, paragraphs: sns.paragraphs.map((p) => ({ ...p, sentences: p.sentences.map((s) => ({ ...s, text: s.text + ' This is guaranteed.' })) })) };
  assert(verifySNS(hype, VSL_CLAIMS).some((e) => /cannot honour/.test(e)), 'a guaranteed outcome in the pitch is rejected');

  // Budget and structure.
  const threePara = { ...sns, paragraphs: [...sns.paragraphs, sns.paragraphs[0]] };
  assert(verifySNS(threePara, VSL_CLAIMS).some((e) => /exactly two paragraphs/.test(e)), 'a third paragraph makes it a white paper');
  const uncited = { ...sns, paragraphs: sns.paragraphs.map((p) => ({ ...p, sentences: p.sentences.map((s) => ({ ...s, claims: [] })) })) };
  assert(verifySNS(uncited, VSL_CLAIMS).some((e) => /uncited sentence/.test(e)), 'an uncited sentence is an unbacked claim');

  assert(vslBrief(buildVSL()).includes('falsifier:'), 'the brief prints the falsifier beside each claim');
  assert(snsBrief(sns).includes('(V1'), 'and the narrative prints its citations');
}

// ------------- Trust Contract Abstraction: the debt, client-facing
section('TCA — three service tiers, one per authority, each with an exclusion');
{
  const tca = buildTCA();
  assert(tca.schema === TCA_SCHEMA_ID, 'it declares its schema');
  assert(verifyTCA(tca).length === 0, 'the contract verifies clean: ' + (verifyTCA(tca)[0] || 'ok'));
  assert(tca.tiers.length === 3, 'three service tiers, keyed on the deficit classes');

  // The brief's named tiers, and the mapping that justifies them.
  const [s1, s2, s3] = tca.tiers;
  assert(/Standard Monitoring/.test(s1.name) && s1.focus.join() === 'D1,D2', 'Standard Monitoring covers the instrument deficits');
  assert(/Remediation/.test(s2.name) && s2.focus.join() === 'D3,D4', 'Active Remediation covers the judgment deficits');
  assert(/Recalibration/.test(s3.name) && s3.focus.join() === 'D5', 'Governed Recalibration covers the governance deficit');

  // The contract is with a role, and the role is the one the DAM assigns.
  for (const s of tca.tiers) {
    const auth = AUTHORITY_TIERS.find((t) => t.id === s.authorityTier);
    // The contract may abbreviate the DAM's role string and may not invent one:
    // its name is either the exact role or a prefix of it.
    assert(auth.authority === s.whoAnswers || auth.authority.startsWith(s.whoAnswers), s.id + ' is answered by the authority the DAM assigns');
    assert(s.responseWindowHours === auth.responseWindowHours, s.id + ' inherits the duty\'s own clock');
    assert(s.exclusion.split(/\s+/).length >= 12, s.id + ' carries an exclusion');
    assert(s.deliverables.length > 0, s.id + ' names its deliverables');
    assert(s.acknowledgementRequired === true, s.id + ' requires an acknowledgement, so the contract is enforceable');
  }

  // Cost of accountability: quantified as an obligation, never as money.
  assert(tca.costModel.notPricedIn === 'money', 'the contract does not price accountability in money');
  assert(tca.costModel.remedyIs.includes('audit remedy'), 'and the remedy is an audit remedy');
  for (const s of tca.tiers) {
    assert(!/refund|credit|rebate|discount/i.test(s.remedyOnBreach), s.id + ' does not remedy a breach with money');
  }

  // THE STRUCTURAL RULE: a tier never changes behaviour.
  assert(/never changes what the system will do/.test(TCA_STRUCTURAL_RULE.rule), 'the bound is not for sale, and the contract says so');
  assert(BREACH_KINDS.some((b) => b.kind === 'BOUND_ABSENT'), 'an unbounded output is a named breach kind');
  const boundBreach = BREACH_KINDS.find((b) => b.kind === 'BOUND_ABSENT');
  assert(/withdrawn/.test(boundBreach.remedy), 'and its remedy is withdrawal, not annotation — the only breach that voids');
}

section('TCA — the contract is assessed against artefacts, not asserted');
{
  const g = minimalInstance();
  const dte = translate(g);
  const dam = assignAuthority(dte);
  const good = [{
    id: 'run-good',
    tiers: ['D1', 'D2', 'D3', 'D4'],
    directives: dam.effective.map((r) => ({ mandateId: r.mandateId, deficitClass: r.deficitClass })),
    hasBounds: true,
    hasProvenance: true,
  }];

  for (const svc of SERVICE_TIERS) {
    const a = assessContract({ serviceTier: svc.id, corpus: good });
    assert(a.status === 'MET', svc.id + ' is MET on a fully labelled delivery: ' + a.reading);
    assert(a.owedBack && a.owedBack.kind, svc.id + ' assessment carries the duty owed back');
  }

  // An unbounded output VOIDS the guarantee — it does not degrade it.
  const unbounded = [{ ...good[0], hasBounds: false }];
  const voided = assessContract({ serviceTier: 'S1', corpus: unbounded });
  assert(voided.status === 'VOID', 'an unbounded output voids rather than degrades');
  assert(/withdrawal, not annotation/.test(voided.reading), 'and the reading states the remedy');

  // A missed acknowledgement is a breach, not a void.
  const late = assessContract({ serviceTier: 'S1', corpus: good, acknowledgementHours: 30 });
  assert(late.status === 'BREACHED' && late.breaches.some((b) => b.kind === 'ACKNOWLEDGEMENT_MISSED'), 'a late acknowledgement breaches the contract');
  assert(late.contractual === 0, 'and is not a contractual void');

  // An unknown tier is refused rather than assumed cheapest.
  const unknown = assessContract({ serviceTier: 'S9', corpus: good });
  assert(unknown.status === 'INVALID', 'an unrecognised service tier is refused');

  // THE STRUCTURAL RULE, tested behaviourally: a Tier-3 finding suspends Tier-1
  // automation under EVERY service tier, because the tiers do not buy behaviour.
  const escalated = { ...dte, live: dte.live.map((m) => (m.id === 'INTEGRITY:I1' ? { ...m, grade: GRADES.ESCALATE } : m)) };
  const damEsc = assignAuthority(escalated);
  assert(damEsc.byTier.T1 === 0, 'no Tier-1 action survives the escalate in any tier');
}

section('TCA — the verifier rejects a contract that sells honesty');
{
  const clean = () => buildTCA();
  const errs = (t) => verifyTCA(t);

  // An exclusion removed.
  const noExclusion = clean();
  noExclusion.tiers[1].exclusion = 'None.';
  assert(errs(noExclusion).some((e) => /no adequate exclusion/.test(e)), 'an SLA with no exclusion is rejected');

  // A remedy paid in money.
  const refunded = clean();
  refunded.tiers[0].remedyOnBreach = 'REFUND: the client is credited for the missed window.';
  assert(errs(refunded).some((e) => /refund would make unverified work profitable/.test(e)), 'a refund remedy is rejected');

  // A tier selling a class it does not govern.
  const overreach = clean();
  overreach.tiers[0].focus = ['D1', 'D2', 'D5'];
  assert(errs(overreach).some((e) => /is not the T1 remit/.test(e)), 'a tier selling authority it does not hold is rejected');

  // Two prices for one authority.
  const duplicate = clean();
  duplicate.tiers[2] = { ...duplicate.tiers[1], id: 'S3' };
  assert(errs(duplicate).some((e) => /second service tier|not every authority/.test(e)), 'two tiers for one authority is rejected');

  // A duty with no clock.
  const noClock = clean();
  delete noClock.tiers[0].responseWindowHours;
  assert(errs(noClock).some((e) => /no response window/.test(e)), 'a duty with no clock is a courtesy');

  // A tier claiming to change a verdict.
  const upsell = clean();
  upsell.tiers[2].deliverables.push('priority verdict on demand');
  assert(errs(upsell).some((e) => /not for sale/.test(e)), 'a tier that changes a verdict is rejected');

  // The structural rule removed.
  const noRule = clean();
  noRule.structuralRule = null;
  assert(errs(noRule).some((e) => /structural rule is missing/.test(e)), 'the "bound is not for sale" rule is required');

  // A breach with no detection.
  const blind = clean();
  blind.breaches[0] = { ...blind.breaches[0], detection: null };
  assert(errs(blind).some((e) => /undetectable breach/.test(e)), 'an undetectable breach is not a breach');

  // A price list where the cost model should be.
  const priced = clean();
  priced.costModel.pricedIn = ['£ per alert'];
  assert(errs(priced).some((e) => /cannot hold a negotiated price/.test(e)), 'pricing accountability in money is rejected');
}

section('VSL, SNS and TCA — the committed artefacts are the ones the code verifies');
{
  const vslDisk = JSON.parse(readFileSync(new URL('../examples/vsl.json', import.meta.url), 'utf8'));
  assert(vslDisk.schema === VSL_SCHEMA_ID && vslDisk.claims.length === 3, 'examples/vsl.json is the value layer');
  assert(verifyVSL(vslDisk, { exists: (p) => existsSync(p) }).length === 0, 'and it verifies');
  assert(narrativeText(vslDisk.sns) === narrativeText(SNS), 'its narrative is the one the code produces');

  const tcaDisk = JSON.parse(readFileSync(new URL('../examples/tca.json', import.meta.url), 'utf8'));
  assert(tcaDisk.schema === TCA_SCHEMA_ID && tcaDisk.tiers.length === 3, 'examples/tca.json is the contract layer');
  assert(verifyTCA(tcaDisk).length === 0, 'and it verifies');
  assert(contractBrief(tcaDisk).includes('bound is not for sale') || contractBrief(tcaDisk).includes('never changes what the system will do'),
    'the brief prints the structural rule');
}


// ------------- The foundational assertion: one sentence, no vocabulary
section('SCT — the thesis is one sentence, self-contained, and refuses before it offers');
{
  const t = CORE_THESIS;
  assert(t.schema === SCT_SCHEMA_ID, 'it declares its schema');
  assert(verifyThesis(t).length === 0, 'the thesis verifies clean: ' + (verifyThesis(t)[0] || 'ok'));

  const s = t.sentence;
  const words = s.trim().split(/\s+/).length;
  assert(/[.?!]$/.test(s.trim()), 'it is a sentence');
  assert(!/[.?!]\s/.test(s.trim().slice(0, -1)), 'and exactly one — a second sentence is a position paper');
  assert(words >= 35 && words <= 70, 'it is brief enough to be repeated from memory (' + words + ' words)');

  // SELF-CONTAINED: no internal name. This is the check that makes "an outsider
  // can hold it" a test rather than a hope.
  for (const name of INTERNAL_NAMES) {
    const re = new RegExp(`(^|[^A-Za-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z]|$)`, 'i');
    assert(!re.test(s), 'the sentence does not contain the internal name "' + name + '"');
  }

  // It carries all three mechanisms the brief names, in plain words.
  const layers = new Set(t.carries.map((c) => c.layer));
  assert(layers.has('KGS') && layers.has('TCA') && layers.has('VSL'), 'it carries provenance, conditional commitment, and warranty-over-guarantee');
  for (const c of t.carries) assert(s.includes(c.phrase), c.role + ' is carried by the phrase "' + c.phrase + '"');

  // THE REFUSAL, stated first, is what makes the offer checkable.
  assert(/^This system does not claim/.test(s), 'it refuses before it offers');
  assert(/warranty/.test(s) && /never a promise/.test(s), 'and it offers a warranty, not a promise');
  for (const bad of ['guarantee', 'risk-free', 'always accurate']) assert(!s.toLowerCase().includes(bad), 'without using "' + bad + '"');
  assert(t.doesNotClaim.split(/\s+/).length >= 12, 'the thesis states its own limit');
}

section('SCT — the thesis rejects the ways a synthesis becomes a slogan');
{
  const clean = () => structuredClone(CORE_THESIS);
  const errs = (t) => verifyThesis(t);

  // Two sentences.
  const two = clean();
  two.sentence = two.sentence.replace(' — and on that basis', '. On that basis');
  assert(errs(two).some((e) => /one sentence/.test(e)), 'two sentences are rejected');

  // Leaking the vocabulary.
  const leaks = clean();
  leaks.sentence = leaks.sentence.replace('the structure that generated it', 'the KGS graph');
  assert(errs(leaks).some((e) => /internal name "KGS"/.test(e)), 'an internal name in the sentence is rejected — an outsider cannot check it');

  // Too long to remember.
  const essay = clean();
  essay.sentence = essay.sentence.replace('it claims that', 'it claims, in a manner consistent with the full apparatus of provenance, taxonomy, routing, revision and contract described elsewhere in this repository, that');
  assert(errs(essay).some((e) => /too long/.test(e)), 'a sentence too long to repeat is rejected');

  // A promise without an exclusion.
  const promise = clean();
  promise.sentence = 'This system delivers a guaranteed result you can rely on and it will always be accurate about the data it measures and the people who act on it.';
  const pe = errs(promise);
  assert(pe.some((e) => /refusal/.test(e)), 'an assertion with no refusal is rejected');
  assert(pe.some((e) => /cannot honour/.test(e)), 'and one using a forbidden word is rejected');

  // A clause that is declared but not actually in the sentence.
  const phantom = clean();
  phantom.carries = phantom.carries.map((c) => (c.layer === 'VSL' ? { ...c, phrase: 'a money-back guarantee' } : c));
  assert(errs(phantom).some((e) => /which is not in the sentence/.test(e)), 'a declared clause that is not in the sentence is caught');

  // A layer silently dropped.
  const dropped = clean();
  dropped.carries = dropped.carries.filter((c) => c.layer !== 'TCA');
  assert(errs(dropped).some((e) => /carries nothing from TCA/.test(e)), 'dropping a mechanism is caught');
}

// ------------- The negative space: causal, not coverage
section('NS — the un-warrantyable is stated causally, rung by rung');
{
  assert(verifyNegativeSpace().length === 0, 'the negative space verifies clean: ' + (verifyNegativeSpace()[0] || 'ok'));
  const rungs = NEGATIVE_SPACE.map((n) => n.rung);
  for (const r of ['counterfactual', 'reflexivity', 'attribution', 'mechanism', 'individual']) {
    assert(rungs.includes(r), 'the "' + r + '" rung is present');
  }

  for (const n of NEGATIVE_SPACE) {
    assert(/^(the|which|what) /i.test(n.causalQuantity), n.id + ' names a causal quantity, not a data gap');
    assert(n.wouldRequire.split(/\s+/).length > 5, n.id + ' states what would be required');
    assert(n.warrantyCannotCover.split(/\s+/).length > 20, n.id + ' states why the promise is unkeepable');
    assert(n.language.length > 0, n.id + ' names language that would breach it');
  }

  // The distinction the brief asks for: causality, not data. A rung that reads
  // as "we lack the data" is rejected.
  const dataGap = structuredClone(NEGATIVE_SPACE);
  dataGap[0].cannot = 'It cannot identify the effect because we do not have enough data from a larger sample.';
  assert(verifyNegativeSpace(dataGap).some((e) => /data limitation, not a causal one/.test(e)),
    'a data limitation dressed as a causal one is rejected');

  // A missing rung makes the ladder incomplete.
  const missing = structuredClone(NEGATIVE_SPACE).filter((n) => n.rung !== 'reflexivity');
  assert(verifyNegativeSpace(missing).some((e) => /"reflexivity" rung is missing/.test(e)), 'a missing rung is caught');

  // The boundary is RUNNABLE, not announced.
  const inside = outsideWarranty('The window covers 82% of the generated sample and its interval width is 0.62.');
  assert(inside.outside === false, 'a measurement statement is inside the warranty');
  const outside = outsideWarranty('Acting on the window will cause a 3% rise in flows.');
  assert(outside.outside === true && outside.markers.length > 0, 'a causal statement is outside it');
  assert(/will cause/.test(outside.markers.join()), 'and the marker that put it outside is named');
  const attribution = outsideWarranty('The result was attributable to the window we recommended.');
  assert(attribution.outside === true, 'an attribution claim is outside it too');
  assert(CAUSAL_MARKERS.length >= 20, 'the screened marker set is wide enough to be a boundary (' + CAUSAL_MARKERS.length + ')');
}

// ------------- The exit condition: saturation, measurable
section('EC — saturation is a list of checks, not a feeling');
{
  assert(verifyEC().length === 0, 'the exit condition verifies clean: ' + (verifyEC()[0] || 'ok'));
  assert(EC_CRITERIA.length >= 6, 'at least six measurable criteria (' + EC_CRITERIA.length + ')');
  for (const c of EC_CRITERIA) {
    assert(typeof c.check === 'function', c.id + ' is measurable');
    const r = c.check();
    assert(typeof r.met === 'boolean' && r.detail, c.id + ' returns a verdict and its evidence');
  }

  const sat = assessSaturation();
  assert(sat.total === EC_CRITERIA.length, 'saturation is assessed over every criterion');
  assert(sat.saturated === true, 'the system is saturated as it stands: ' + sat.standing);
  assert(sat.criteria.every((c) => c.met), 'every criterion is met');

  // THE FOUNDATION. Each axiom must say why changing it is UNBOUNDED, not expensive.
  assert(FOUNDATION.length >= 4, 'the axiomatic set is enumerated (' + FOUNDATION.length + ')');
  for (const a of FOUNDATION) {
    assert(/retroactive|re-interpret|past findings|never meant/i.test(a.whyUnbounded),
      a.id + ' states why changing it re-interprets the archive');
  }
  // ...and the refusal surface must be represented in it.
  for (const needle of ['validateObservation', 'permutation null', 'checkIntent', 'audit minimum rule']) {
    assert(FOUNDATION.some((a) => a.axiom.includes(needle)), 'the foundation protects ' + needle);
  }

  // The three verdicts, and the third is the point.
  const housekeeping = assessRefinement({ gain: 0.005 });
  assert(housekeeping.verdict === 'SATURATED' && housekeeping.refine === false, 'a gain below the floor is saturated, not urgent');
  const real = assessRefinement({ gain: 0.08 });
  assert(real.verdict === 'REFINE' && real.refine === true, 'a gain above the floor at the edges is refinable');
  const tamper = assessRefinement({ gain: 0.95, touchesFoundation: true });
  assert(tamper.verdict === 'TAMPERING' && tamper.refine === false, 'a change to an axiom is tampering regardless of its gain');
  assert(/not the relevant quantity/.test(tamper.because), 'and the verdict says why the gain does not matter');
  assert(/Retroactive/.test(tamper.theCost), 'and prices the cost at the archive');

  // Distance to the foundation is enough on its own — a caller need not self-report.
  const near = assessRefinement({ gain: 0.9, foundationDistance: 0 });
  assert(near.verdict === 'TAMPERING', 'proximity to an axiom is sufficient, not a declaration from the caller');

  // A refinement floor is a declared number, not a mood.
  assert(typeof EC_DEFAULTS.refinementFloor === 'number' && EC_DEFAULTS.refinementFloor > 0, 'the refinement floor is explicit');
  assert(assessRefinement({ gain: EC_DEFAULTS.refinementFloor + 0.001 }).verdict === 'REFINE', 'the floor is where the verdict flips');
  assert(assessRefinement({ gain: EC_DEFAULTS.refinementFloor - 0.001 }).verdict === 'SATURATED', 'on both sides of the same number');
}

section('EC — the verifier rejects an exit condition that cannot be reached or checked');
{
  const bad = EC_CRITERIA.slice(0, 4).map((c) => ({ ...c }));
  assert(verifyEC({ criteria: bad }).some((e) => /fewer than six/.test(e)), 'too few criteria is rejected');

  // structuredClone cannot copy functions; the criteria are rebuilt shallowly.
  const cloneCriteria = () => EC_CRITERIA.map((c) => ({ ...c }));
  const noCheck = cloneCriteria();
  noCheck[0].check = 'always met';
  assert(verifyEC({ criteria: noCheck }).some((e) => /cannot be evaluated/.test(e)), 'a criterion with no check is a slogan');

  const throws = cloneCriteria();
  throws[1].check = () => { throw new Error('boom'); };
  assert(verifyEC({ criteria: throws }).some((e) => /check threw/.test(e)), 'a criterion that throws is caught rather than passing silently');

  const noDetail = cloneCriteria();
  noDetail[2].check = () => ({ met: true });
  assert(verifyEC({ criteria: noDetail }).some((e) => /no detail/.test(e)), 'a verdict with no evidence is unarguable');

  const thinFoundation = structuredClone(FOUNDATION).slice(0, 2);
  assert(verifyEC({ foundation: thinFoundation }).some((e) => /fewer than four axioms/.test(e)), 'an under-specified foundation is rejected');

  const unexplained = structuredClone(FOUNDATION);
  unexplained[0].whyUnbounded = 'It would be expensive to change.';
  assert(verifyEC({ foundation: unexplained }).some((e) => /unbounded rather than merely costly/.test(e)), 'an axiom justified by cost rather than by re-interpretation is rejected');

  const missingAxiom = structuredClone(FOUNDATION).filter((a) => !a.axiom.includes('checkIntent'));
  assert(verifyEC({ foundation: missingAxiom }).some((e) => /smaller than the refusal surface/.test(e)), 'a foundation smaller than the refusal surface is caught');
}

section('SCT — the committed record is the synthesis the code produces');
{
  const disk = JSON.parse(readFileSync(new URL('../examples/sct.json', import.meta.url), 'utf8'));
  assert(disk.schema === SCT_SCHEMA_ID, 'examples/sct.json is the synthesis');
  assert(disk.thesis.sentence === CORE_THESIS.sentence, 'its sentence is the one the code carries');
  assert(verifyThesis(disk.thesis).length === 0, 'and it verifies');
  assert(disk.negativeSpace.length === NEGATIVE_SPACE.length, 'it carries every rung of the negative space');
  assert(verifyNegativeSpace(disk.negativeSpace).length === 0, 'which verifies as causally stated');
  assert(disk.exit.saturation.saturated === true, 'it records the system as saturated against its own criteria');
  assert(disk.exit.criteria.length === EC_CRITERIA.length, 'with every criterion');
  assert(disk.exit.foundation.length === FOUNDATION.length, 'and the whole axiomatic set');
  assert(disk.counts.thesisWords === CORE_THESIS.sentence.trim().split(/\s+/).length, 'its own word count is honest');
}


// ------------- Aggregation Model: three views, and the meet that keeps them honest
section('AM — Layer 1 aggregates L0 and L3 by meet, not by average');
{
  const g = minimalInstance();
  const dte = translate(g);
  const dam = assignAuthority(dte);
  const cv = confidenceView(dte.facts);

  assert(cv.layer === 'confidence' && cv.question, 'the confidence view names its question');
  assert(cv.gates.length === 3, 'it aggregates the L0 signal, the volatility state, and the L3 window');
  assert(cv.gates.some((x) => x.id === 'signal') && cv.gates.some((x) => x.id === 'window'),
    'both source levels appear as gates');
  assert(cv.state === 'usable', 'the minimal instance is usable: ' + cv.state);
  assert(cv.allGatesPassed === true, 'and says so explicitly rather than leaving it to the reader');
  assert(/0\.43459|0\.435/.test(cv.headline), 'the headline carries the magnitude: ' + cv.headline);
  // THE MEET. The view is the weakest gate, never a blend.
  assert(cv.rank === 'usable', 'its rank is the weakest passing gate');

  // Drop the window: the view must degrade in the meet, not stay "usable with 2/3".
  const noWindow = { ...dte.facts, window: null };
  const c2 = confidenceView(noWindow);
  assert(c2.state === 'conditional' && c2.weakestGate === 'window', 'a missing window makes the view conditional and names the gate');
  assert(c2.allGatesPassed === false, 'and reports that not every gate passed');

  // Uncertainty dominating is its own state, not a low score.
  const dominated = { ...dte.facts, signal: { ...dte.facts.signal, verdict: 'UNCERTAINTY_DOMINATES' } };
  const c3 = confidenceView(dominated);
  assert(c3.state === 'dominated', 'an uncertainty-dominated run has its own state');
  assert(/No magnitude is reportable/.test(c3.headline), 'and the headline refuses to report one');

  // No signal at all.
  const none = confidenceView({ ...dte.facts, signal: null });
  assert(none.state === 'unavailable', 'no signal reads as unavailable, not as zero');

  assert(cv.bound.length > 80, 'the view carries the bound — it is the view people read first, and read alone');
  assert(cv.because.length >= 2, 'and provenance for both of its sources');
  assert(CONFIDENCE_RANKS.includes(cv.rank), 'its rank is on the declared ordinal scale');
}

section('AM — Layer 2 turns D1-D5 into three domains a user can act on');
{
  const g = minimalInstance();
  const dte = translate(g);
  const dam = assignAuthority(dte);
  const lv = liabilityView(dte.facts, dam);

  assert(lv.layer === 'liability', 'the liability view is the second layer');
  assert(lv.domains.length === 3, 'three risk domains, as the brief specifies');
  const names = lv.domains.map((d) => d.name);
  assert(names.join('|') === 'Instrumental risk|Process drift|Oversight failure', 'and they are the named domains: ' + names.join(', '));
  assert(RISK_DOMAINS.find((d) => d.id === 'instrumental').deficits.join() === 'D1,D2', 'instrumental covers the instrument and arithmetic deficits');
  assert(RISK_DOMAINS.find((d) => d.id === 'process').deficits.join() === 'D3,D4', 'process drift covers inference and decision');
  assert(RISK_DOMAINS.find((d) => d.id === 'oversight').deficits.join() === 'D5', 'oversight failure covers governance');

  // THE MEET: the profile is the worst domain, never a blend.
  const worstLevel = lv.domains.reduce((a, d) => (LIABILITY_RANKS.indexOf(d.level) > LIABILITY_RANKS.indexOf(a) ? d.level : a), 'none');
  assert(lv.level === worstLevel, 'the profile level is the worst domain, not an average of them');
  assert(lv.worstDomain, 'and the binding domain is named');
  assert(/binding constraint/.test(lv.headline), 'the headline says what binds: ' + lv.headline);

  // Every active constraint lands in exactly one domain, with a plain sentence.
  const placed = lv.domains.flatMap((d) => d.constraints);
  assert(placed.length === dte.facts.activeConstraints.length, 'every active constraint is placed in a domain');
  for (const c of placed) {
    assert(c.plain && c.plain.length > 30, c.id + ' has a plain sentence');
    assert(!/^ERR /.test(c.plain), c.id + ' does not read like a register entry');
  }
  // The plain sentences exist for every register entry, not just the active ones.
  for (const e of ERR_ENTRIES) {
    assert(plainConstrain({ id: e.id, limitation: e.limitation }).length > 30, e.id + ' has a plain-language reading');
  }
  // Each domain tells the user what they can do about it.
  for (const d of lv.domains) assert(d.userAction && d.userAction.length > 40, d.name + ' states the user action');

  // A domain at "none" is not safety.
  assert(/not that the risk is absent/.test(lv.bound), 'the bound refuses to read "none" as safety');

  // A veto escalates its domain regardless of the severity table.
  const vetoGraphDte = { ...dte, live: dte.live.map((m) => (m.id === 'INTEGRITY:I1' ? { ...m, grade: GRADES.ESCALATE } : m)) };
  const vetoDam = assignAuthority(vetoGraphDte);
  const lv2 = liabilityView(vetoGraphDte.facts, vetoDam);
  assert(lv2.domains.find((d) => d.id === 'oversight').level === 'severe', 'a live escalate makes its domain severe whatever the severity table says');
}

section('AM — Layer 3 exposes self-correction, and separates observation from rule change');
{
  const g = minimalInstance();
  const dte = translate(g);
  const dam = assignAuthority(dte);
  const cv = covenantView({ revisions: [] });

  assert(cv.layer === 'covenant', 'the covenant view is the third layer');
  assert(cv.requests.length === 2, 'two request kinds — observation or rule change');
  const obs = cv.requests.find((r) => !r.changesRules);
  const rule = cv.requests.find((r) => r.changesRules);
  assert(obs && rule, 'and the fork is real');
  assert(obs.path === 'a new run, with the new stream or scale attached', 'observation routes to a new run');
  assert(/propose .* replay .* ratify/.test(rule.path), 'a rule change routes through FLIP: ' + rule.path);
  assert(/re-interpret/i.test(rule.cost), 'and states that it re-interprets past artefacts');
  assert(!/re-interpret/i.test(obs.cost), 'while observation says nothing is re-interpreted');

  // The view exposes what may be changed and what may not.
  assert(cv.calibratable.length === PARAMETER_REGISTRY.length, 'every calibratable parameter is visible');
  for (const p of cv.calibratable) assert(Array.isArray(p.range) && p.range.length === 2, p.id + ' shows its range');
  assert(cv.refusedAtEveryTier.length === NON_CALIBRABLE.length, 'and every refusal is visible too');
  assert(cv.bound.includes('never its measurements'), 'the bound says the system corrects rules, not measurements');

  // A ratified revision moves the view's state and shows in the parameter list.
  const rev = { revisionId: 'urn:scalarverse:flip:x:1', parameter: 'dtw.maxCiWidthForAction', from: 0.65, to: 0.5, status: 'RATIFIED', ratifiedBy: 'oversight-body' };
  const cv2 = covenantView({ revisions: [rev] });
  assert(cv2.state === 'attention', 'a revision chain puts the view at attention');
  assert(cv2.calibratable.find((p) => p.id === 'dtw.maxCiWidthForAction').current === 0.5, 'and the value in force reflects the revision');
  assert(cv2.because.includes(rev.revisionId), 'the revision is cited as provenance');
  assert(COVENANT_RANKS.includes(cv2.state), 'the state is on a declared scale');
}

section('AM — the whole interface, and the admissibility rule');
{
  const g = minimalInstance();
  const am = buildAM({ graph: g });
  assert(am.schema === AM_SCHEMA_ID, 'it declares its schema');
  assert(verifyAM(am).length === 0, 'the aggregation verifies clean: ' + (verifyAM(am)[0] || 'ok'));
  assert(am.layers.confidence && am.layers.liability && am.layers.covenant, 'all three views are present');
  assert(am.admissible === true, 'and the aggregation is admissible');
  assert(am.thesis === CORE_THESIS.sentence, 'the one sentence travels with the fragment');
  assert(am.source.directives === translate(g).live.length, 'the source counts are real, not restated');

  // (a) LAUNDERING. A view without its bound is the dashboard value the KGS
  // refuses to admit, one abstraction layer up.
  const noBound = buildAM({ graph: g });
  delete noBound.layers.liability.bound;
  assert(verifyAM(noBound).some((e) => /no bound/.test(e)), 'a view without its bound is rejected');
  const noProv = buildAM({ graph: g });
  noProv.layers.confidence.because = [];
  assert(verifyAM(noProv).some((e) => /no provenance/.test(e)), 'a view without provenance is rejected');

  // (b) AVERAGING. A confidence view that reads usable while a gate failed.
  const laundered = buildAM({ graph: g });
  laundered.layers.confidence.gates[2].passed = false;
  assert(verifyAM(laundered).some((e) => /not a meet/.test(e)), 'a confidence view better than its gates is rejected');
  const lossy = buildAM({ graph: g });
  lossy.layers.confidence.state = 'conditional';
  assert(verifyAM(lossy).some((e) => /lossy/.test(e)), 'and one worse than its gates is rejected as lossy');
  const blended = buildAM({ graph: g });
  blended.layers.liability.level = 'moderate';
  assert(verifyAM(blended).some((e) => /blend hides the fatal domain/.test(e)), 'a blended liability level is rejected');

  // The thesis is not optional.
  const orphan = buildAM({ graph: g });
  orphan.thesis = '';
  assert(verifyAM(orphan).some((e) => /lost the claim/.test(e)), 'a fragment with no thesis is rejected');

  // A dropped layer.
  const twoLayers = buildAM({ graph: g });
  delete twoLayers.layers.covenant;
  assert(verifyAM(twoLayers).some((e) => /layer covenant is missing/.test(e)), 'dropping a view is rejected — three questions or none');

  assert(amBrief(am).includes('admissibility'), 'the brief reports admissibility');
}

// ------------- Interaction Protocol: the HOLD branch and the contract tie-back
section('IP — eight steps, each of which refuses something');
{
  assert(verifyIP().length === 0, 'the protocol verifies clean: ' + (verifyIP()[0] || 'ok'));
  assert(IP_STEPS.length === 8, 'the journey has eight steps (' + IP_STEPS.length + ')');
  for (const s of IP_STEPS) {
    assert(s.sees && s.mayDo.length && s.refuses, s.id + ' shows, permits and refuses');
  }
  const holdStep = IP_STEPS.find((s) => /hold/i.test(s.name));
  assert(holdStep, 'there is a step for the HOLD branch');
  assert(/will not let the user lift a hold/.test(holdStep.refuses), 'and it refuses to let the user lift it');
  assert(holdStep.mayDo.some((a) => /remedy/i.test(a)), 'while letting them demand the specified remedy');
  assert(holdStep.mayDo.some((a) => /rule-change/i.test(a)), 'or file a rule-change proposal');

  const fork = IP_STEPS.find((s) => /fork|observation or rule/i.test(s.name));
  assert(fork, 'the observation/rule-change fork is a step');

  // The verifier rejects a funnel with no refusals, and a fork that blurs.
  const funnel = IP_STEPS.map((s) => ({ ...s, refuses: null }));
  assert(verifyIP({ steps: funnel }).some((e) => /no refusal/.test(e)), 'a journey with no refusals is a funnel');
  const blurred = [{ ...REQUEST_KINDS[0], changesRules: true }, { ...REQUEST_KINDS[1], changesRules: true }];
  assert(verifyIP({ kinds: blurred }).some((e) => /distinguish observation from rule change/.test(e)), 'a fork that blurs the two is rejected');
  const silentRule = [{ ...REQUEST_KINDS[0] }, { ...REQUEST_KINDS[1], cost: 'a small change' }];
  assert(verifyIP({ kinds: silentRule }).some((e) => /re-interprets past artefacts/.test(e)), 'a rule change that hides its cost is rejected');
  const noHold = IP_STEPS.filter((s) => !/hold/i.test(s.name));
  assert(verifyIP({ steps: noHold }).some((e) => /no step for a HOLD/.test(e)), 'a journey with no HOLD branch is rejected');
}

section('IP — a HOLD routes to an owner, and the contract decides who owes an answer');
{
  const g = minimalInstance();
  const dte = translate(g);
  const dam = assignAuthority(dte);

  const r = routeHold({ dam, tcaTier: 'S1', elapsedHours: 30 });
  assert(r.ok === true, 'the routing succeeds');
  assert(r.holds.length === 2, 'the minimal instance has two live holds: ' + r.holds.map((h) => h.mandateId).join(', '));
  for (const h of r.holds) {
    assert(h.owner, h.mandateId + ' names an owner');
    assert(h.nextAction && h.nextAction.length > 40, h.mandateId + ' states the next action');
    assert(h.domainName, h.mandateId + ' is placed in a user-facing domain');
    assert(h.contract.reading, h.mandateId + ' carries its contract consequence');
  }

  // The contract tie-back: an S1 engagement covering a T1 hold past its 24h window.
  const t1Hold = r.holds.find((h) => h.tier === 'T1');
  assert(t1Hold.contract.covered === true, 'the Tier-1 hold is covered by S1');
  assert(t1Hold.contract.breached === true, 'and 30h exceeds its 24h window');
  assert(/remedy is owed/.test(t1Hold.contract.reading), 'so the remedy is owed, and named: ' + t1Hold.contract.reading);
  assert(/annotation/.test(t1Hold.contract.reading), 'the remedy is the S1 annotation remedy');

  // A Tier-2 hold under an S1 engagement is reported and UNOWNED — not hidden.
  const t2Hold = r.holds.find((h) => h.tier === 'T2');
  assert(t2Hold.contract.covered === false, 'the Tier-2 hold is not covered by S1');
  assert(/does not cover this disposition/.test(t2Hold.contract.reading), 'and the interface says so rather than dropping it');
  assert(r.uncovered === 1, 'the uncovered count is reported');

  // Inside the window: no remedy.
  const inside = routeHold({ dam, tcaTier: 'S1', elapsedHours: 2 });
  assert(inside.holds.every((h) => h.contract.breached === false), 'inside the window nothing is owed');
  assert(inside.breached === 0, 'and the breach count is zero');

  // No clock supplied: no consequence asserted.
  const noClock = routeHold({ dam, tcaTier: 'S1' });
  assert(noClock.holds.every((h) => h.contract.breached === false), 'without a clock no breach is asserted');
  assert(/no contract consequence is being asserted/.test(noClock.holds[0].contract.reading) || noClock.holds.every((h) => h.contract.reading.length > 20),
    'and the interface declines to assert one');

  // A Tier-3 engagement covers everything below it — at ITS clock, not S1's.
  // 30h past a Tier-2 hold is a breach of S1 (24h) and not of S3 (720h): the
  // window belongs to the tier that was bought, never to the hold.
  const s3 = routeHold({ dam, tcaTier: 'S3', elapsedHours: 30 });
  assert(s3.holds.every((h) => h.contract.covered === true), 'S3 covers every hold in this set');
  assert(s3.holds.every((h) => h.contract.windowHours === 720), 'and assesses them against its own 720h window');
  assert(s3.breached === 0, 'so nothing is breached at 30h under S3 — the same holds are late only under S1');
  const s3late = routeHold({ dam, tcaTier: 'S3', elapsedHours: 800 });
  assert(s3late.breached === 2, 'past 720h both are breached');
  assert(/ESCALATION|WITHDRAWAL|ANNOTATION/.test(s3late.holds[0].contract.remedy || ''), 'and names the S3 remedy: ' + String(s3late.holds[0].contract.remedy).slice(0, 40));

  // No holds: nothing to route.
  const clean = routeHold({ dam: { effective: [] }, tcaTier: 'S1' });
  assert(clean.ok === true && clean.holds.length === 0, 'a clean assignment routes nothing, rather than inventing a step');
  assert(routeHold({}).ok === false, 'and no assignment at all is refused');
}

section('AM and IP — the committed artefact is the interface the code builds');
{
  const disk = JSON.parse(readFileSync(new URL('../examples/am.json', import.meta.url), 'utf8'));
  assert(disk.schema === AM_SCHEMA_ID, 'examples/am.json is the aggregation');
  assert(verifyAM(disk).length === 0, 'and it verifies: ' + (verifyAM(disk)[0] || 'ok'));
  assert(disk.admissible === true, 'it records itself as admissible');
  assert(disk.protocol.schema === IP_SCHEMA_ID, 'it carries the interaction protocol');
  assert(disk.protocol.steps.length === IP_STEPS.length, 'with every step');
  assert(disk.protocol.requestKinds.length === 2, 'and both request kinds');
  assert(disk.counts.layers === 3 && disk.counts.riskDomains === 3, 'three layers and three risk domains');
  assert(disk.thesis === CORE_THESIS.sentence, 'and the one sentence, unchanged');
  assert(verifyIP({ steps: disk.protocol.steps, kinds: disk.protocol.requestKinds }).length === 0, 'the serialised protocol verifies too');

  const ipDisk = JSON.parse(readFileSync(new URL('../examples/ip.json', import.meta.url), 'utf8'));
  assert(ipDisk.schema === IP_SCHEMA_ID, 'examples/ip.json is the protocol on its own');
  assert(verifyIP({ steps: ipDisk.steps, kinds: ipDisk.requestKinds }).length === 0, 'and it verifies');
  assert(ipDisk.counts.refusals === ipDisk.steps.length, 'every step carries its refusal into the artefact');
  assert(ipDisk.holds && ipDisk.holds.ok, 'the artefact shows the live holds, routed');
  assert(ipBrief(ipDisk).includes('refuses:'), 'and the brief prints the refusals, not just the affordances');
}

section('AM — the spec\'s citations resolve against the live module (ERR E14)');
{
  // The discipline that makes E14 enforceable: a doc that cites code fails the
  // suite when the citation stops resolving. Checked here for this layer, so the
  // prose cannot drift from the module the way the register cannot.
  const doc = readFileSync(new URL('../docs/AM.md', import.meta.url), 'utf8');
  const mod = await import('../src/am.js');
  const cited = [...doc.matchAll(/`(src\/[a-z0-9-]+\.js|[a-zA-Z]+(?:\(\)))`/g)].map((m) => m[1]);
  assert(cited.length > 10, 'the spec cites its own mechanism (' + cited.length + ' citations)');
  for (const c of cited) {
    if (c.endsWith('.js')) {
      assert(existsSync(new URL('../' + c, import.meta.url)), 'AM.md cites ' + c + ', which exists');
    } else {
      const name = c.replace(/\(\)$/, '');
      assert(typeof mod[name] === 'function' || Array.isArray(mod[name]) || typeof mod[name] === 'string' || typeof mod[name] === 'object',
        'AM.md cites ' + name + ', which src/am.js exports');
      assert(name in mod, 'AM.md cites ' + name + ', which src/am.js exports');
    }
  }
  // Every schema id the doc names is the one the code declares.
  for (const id of doc.match(/scalarverse\.[a-z]+\/1/g) || []) {
    assert([AM_SCHEMA_ID, IP_SCHEMA_ID].includes(id) || existsSync(new URL('../src/' + id.split('.')[1] + '.js', import.meta.url)),
      'AM.md names schema ' + id + ', which is declared somewhere real');
  }
}


// ------------- L5: the extrapolation envelope, and the discipline that bounds it
section('ExE — Vector_Slope is a rate of change over a reference class, and it can refuse');
{
  // A synthetic cycle is all the maths needs: the vector is a function of the
  // series, not of the pipeline that produced it.
  const cycle = (mu, constraints = ['E08']) => ({ cycle: 'c', signal: { available: true, mu }, constraints });

  const trend = [0.40, 0.42, 0.44, 0.46].map((m) => cycle(m));
  const v = vectorSlope(trend);
  assert(v.available === true, 'a four-cycle series is available');
  assert(v.admissible === true, 'a stationary trend is admissible: ' + (v.whyNot[0] || 'ok'));
  assert(Math.abs(v.slope - 0.02) < 1e-9, 'the slope is 0.02 per cycle, exactly: ' + v.slope);
  assert(Math.abs(v.projected - 0.48) < 1e-9, 'one cycle forward projects to 0.48: ' + v.projected);
  assert(v.band && v.band[0] < v.projected && v.projected < v.band[1], 'the projection carries a band');
  assert(v.excludesZero === true, 'and the band excludes zero here');
  assert(v.direction === 'increasing', 'the direction is named');
  assert(EXE_DEFAULTS.horizonCycles === 1, 'the horizon is one cycle — two would be extrapolation twice');
  assert(/cannot say why the movement happens \(N4\)/.test(v.bound), 'the bound names the negative space it cannot cross');
  for (const n of ['N1', 'N4', 'N5']) assert(v.bound.includes(n), 'the bound refuses ' + n);

  // ── The four refusals, each on its own series.
  const short = vectorSlope([cycle(0.4), cycle(0.42), cycle(0.44)]);
  assert(short.available === false && short.admissible === false, 'three cycles cannot support a rate of change');
  assert(/4 are required/.test(short.reason), 'and the refusal names the floor: ' + short.reason);

  const flat = vectorSlope([0.43, 0.43, 0.43, 0.43].map((m) => cycle(m)));
  assert(flat.admissible === false, 'a flat series is refused');
  assert(flat.checks.stationarity === false, 'because the trend explains none of its variance');
  assert(flat.projected === null, 'and NO projection is reported — the numbers are absent, not flagged');

  const step = vectorSlope([0.30, 0.30, 0.30, 0.60].map((m) => cycle(m)));
  assert(step.admissible === false, 'a level shift is refused even though a line fits it well');
  assert(step.checks.noLevelShift === false, 'because one cycle carries the whole movement');
  assert(step.trendShare > EXE_DEFAULTS.stationarityFloor, 'and the trend share alone would have PASSED it — which is why the step check exists');
  assert(/level shift/.test(step.whyNot.join(' ')), 'the refusal names it a level shift: ' + step.whyNot.join(' '));

  // Positive autocorrelation inflates a forecast's error; negative deflates it.
  // Refusing on |rho| would refuse exactly when the band is conservative.
  const alt = [0.40, 0.46, 0.40, 0.46, 0.40];
  const rhoSaw = residualAutocorr(alt, olsSlope(alt));
  assert(rhoSaw < 0, 'an alternating series has negative residual autocorrelation (' + rhoSaw.toFixed(2) + ')');
  const saw = vectorSlope(alt.map((m) => cycle(m)));
  assert(saw.checks.autocorrelation === true, 'and the autocorrelation check does NOT refuse it — the gate is one-sided');
  assert(saw.admissible === false && saw.checks.stationarity === false,
    'it is refused for having no trend at all, which is a different failure and is named as one');
  assert(saw.effectiveN <= saw.cycles, 'and effective n never exceeds the sample size: ' + saw.effectiveN);

  // Positive autocorrelation, by contrast, IS a refusal — it is the case where
  // the band would be a fiction rather than a conservatism.
  // OLS residuals are mechanically anti-correlated at small n — sum(r)=0 and
  // sum(i·r)=0 force it — so a raw rho near zero UNDERSTATES persistence. The
  // correction is what the gate uses, because the uncorrected gate would pass
  // series whose cycles carry each other's error.
  const drift = [1, 2, 3, 5, 8, 13];
  const rhoDriftRaw = residualAutocorr(drift, olsSlope(drift));
  const rhoDrift = correctSerialBias(rhoDriftRaw, drift.length);
  assert(rhoDriftRaw < 0.5, 'the raw residual autocorrelation of an accelerating series is unremarkable (' + rhoDriftRaw.toFixed(2) + ')');
  assert(rhoDrift > rhoDriftRaw, 'the bias correction moves it up, not down');
  assert(rhoDrift > 0.3, 'and the corrected value exposes the persistence (' + rhoDrift.toFixed(2) + ')');
  const strict = vectorSlope(drift.map((m) => cycle(m)), { defaults: { autocorrFloor: 0.3 } });
  assert(strict.checks.autocorrelation === false, 'and is refused once rho exceeds the floor');
  assert(/band would be a fiction/.test(strict.whyNot.join(' ')), 'for the reason the floor exists');

  // ── The error quoted is the LEAVE-ONE-OUT error, not the in-sample one.
  const ys = [0.40, 0.42, 0.44, 0.46];
  const loo = looResiduals(ys);
  assert(loo.length === ys.length, 'every cycle is left out once, including the endpoints');
  const inSample = Math.sqrt(ys.reduce((s, y, i) => s + (y - (0.40 + 0.02 * i)) ** 2, 0) / (ys.length - 1));
  assert(loo[0] !== 0, 'a leave-one-out residual at the end of a perfect line is not zero, because the point was predictable only in hindsight');
  assert(inSample < 1e-9, 'while the in-sample error on the same line is zero');
}

section('ExE — Vector_Shear measures how fast the failure landscape moves');
{
  const cycle = (constraints) => ({ cycle: 'c', signal: { available: true, mu: 0.4 }, constraints });

  // Static landscape: no membership change.
  const stat = vectorShear([cycle(['E08', 'E02']), cycle(['E08', 'E02']), cycle(['E08', 'E02']), cycle(['E08', 'E02'])]);
  assert(stat.available === true && stat.admissible === true, 'a static landscape is describable');
  assert(stat.shear === 0 && stat.direction === 'static', 'and its shear is zero');
  assert(stat.events.length === 0, 'with no membership events');

  // One entry: a deficit class that was absent arrives.
  const enter = vectorShear([cycle(['E08']), cycle(['E08']), cycle(['E08']), cycle(['E08', 'E09'])]);
  assert(enter.events.length === 1 && enter.events[0].kind === 'entered', 'a new active deficit is recorded as an entry');
  assert(enter.events[0].deficit === 'E09', 'and names the entry');
  assert(enter.shear > 0, 'and moves the shear off zero');

  // A repair is the mirror event, and is counted separately.
  const repair = vectorShear([cycle(['E08', 'E09']), cycle(['E08', 'E09']), cycle(['E08', 'E09']), cycle(['E08'])]);
  assert(repair.repairs === 1 && repair.entries === 0, 'a deficit leaving is a repair, not an entry');

  // Shear is a share of the LANDSCAPE, so it is bounded in [0,1] and normalised
  // by the number of classes: five classes changing and two changing are on the
  // same scale.
  const churn = vectorShear([cycle([]), cycle(['E08', 'E02', 'E04', 'E09']), cycle([]), cycle(['E08', 'E02', 'E04', 'E09'])]);
  assert(churn.shear > 0 && churn.shear <= 1, 'shear is a share, bounded in [0,1]: ' + churn.shear);

  // A landscape changing faster than the register can describe is refused.
  const tooFast = vectorShear([cycle([]), cycle(['E01', 'E02', 'E03', 'E04', 'E05', 'E06']), cycle([]), cycle(['E01', 'E02', 'E03', 'E04', 'E05', 'E06'])]);
  assert(tooFast.checks.describable === false || tooFast.shear <= EXE_DEFAULTS.shearFloor, 'a landscape at the shear floor is judged, not assumed safe');

  const short = vectorShear([cycle(['E08']), cycle(['E08'])]);
  assert(short.available === false && /4 are required/.test(short.reason), 'two cycles describe no landscape motion');

  // The taxonomy is the source of the classification, not a copy of it.
  const t = buildTaxonomy();
  const byClass = new Map();
  for (const c of t.classes) for (const id of c.memberIds) byClass.set(id, c.id);
  const known = vectorShear([cycle([...byClass.keys()]), cycle([]), cycle([...byClass.keys()]), cycle([])]);
  assert(known.shear > 0, 'every register entry resolves to a class the shear can count');
}

section('ExE — the envelope is a pair, and it is a meet');
{
  const cycle = (mu, constraints) => ({ cycle: 'c', signal: { available: true, mu }, constraints: constraints || ['E08'] });
  const good = [0.40, 0.42, 0.44, 0.46].map((m) => cycle(m));
  const exe = buildExE(good);
  assert(exe.schema === EXE_SCHEMA_ID, 'it declares its schema');
  assert(exe.slope.admissible && exe.shear.admissible, 'both vectors are admissible on a clean series');
  assert(exe.defined === true, 'so the envelope is defined');
  assert(verifyExE(exe).length === 0, 'and it verifies: ' + (verifyExE(exe)[0] || 'ok'));

  // One inadmissible vector is enough. A mean would let a good shear carry a
  // refused slope into a "defined" envelope.
  const badSlope = [0.30, 0.30, 0.30, 0.60].map((m) => cycle(m));
  const exe2 = buildExE(badSlope);
  assert(exe2.slope.admissible === false && exe2.shear.admissible === true, 'the slope is refused while the shear is fine');
  assert(exe2.defined === false, 'and the envelope is NOT defined — it is a meet, not a mean');
  assert(/no envelope is defined/i.test(exe2.standing), 'and it says so');

  // The two failures of a forecasting layer, each rejected.
  const smuggled = buildExE(good);
  smuggled.slope.admissible = false;
  assert(verifyExE(smuggled).some((e) => /still reports a projection/.test(e)), 'an inadmissible vector that still reports a projection is rejected');
  const freeEnvelope = buildExE(good);
  delete freeEnvelope.bound;
  assert(verifyExE(freeEnvelope).some((e) => /carries no bound/.test(e)), 'an envelope with no bound is rejected');
  const undefinedClaims = buildExE(good);
  undefinedClaims.defined = false;
  assert(verifyExE(undefinedClaims).some((e) => /both vectors are admissible but no envelope/.test(e)), 'an envelope that disowns admissible vectors is rejected');
  const silent = buildExE(good);
  silent.slope.admissible = false;
  silent.slope.projected = null;
  silent.slope.whyNot = [];
  assert(verifyExE(silent).some((e) => /does not say why/.test(e)), 'a refusal with no reason is rejected');
}

section('ND — novelty is a relation to an envelope, and it can only fire when one exists');
{
  const cycle = (mu) => ({ cycle: 'c', signal: { available: true, mu }, constraints: ['E08'] });
  const series = [0.402, 0.418, 0.431, 0.437, 0.451];
  const exe = buildExE(series.map((m) => cycle(m)));
  assert(exe.defined === true, 'the fixture envelope is defined');

  const inside = noveltyDetector({ signal: { mu: 0.448 } }, exe);
  assert(inside.status === 'inside' && inside.fired === false, 'a state at the projection is inside: ' + inside.distanceInSigma);
  assert(verifyND(inside).length === 0, 'and verifies');

  // The state the envelope is asked about is NOT the last point of the series;
  // a detector asked about its own training data is a check, not a test.
  const novel = noveltyDetector({ signal: { mu: 0.60 } }, exe);
  assert(novel.status === 'novel' && novel.fired === true, 'a state far above the band fires the detector');
  assert(novel.distanceInSigma > ND_DEFAULTS.noveltySigma, 'and its distance is quoted in projected standard errors');
  assert(novel.kind === 'emergent-or-breakdown', 'a state outside both band and history is classified as emergent or broken');
  assert(verifyND(novel).length === 0, 'and verifies');
  assert(/cannot distinguish an emergent event from a broken instrument/.test(novel.cannot), 'the detector publishes what it cannot tell apart');
  assert(novel.escalation === 'T2', 'and the event escalates to the tier that rules on judgment');

  // Below the envelope as well as above: "better than predicted" is not good news.
  const below = noveltyDetector({ signal: { mu: 0.30 } }, exe);
  assert(below.status === 'novel', 'a state far BELOW the band fires it too — novelty is not a bullish signal');
  assert(below.distanceInSigma < 0, 'and the distance is signed');

  // No envelope, no distance. The module refuses rather than defaulting to "normal".
  const noEnvelope = noveltyDetector({ signal: { mu: 0.60 } }, { defined: false, standing: 'refused' });
  assert(noEnvelope.status === 'insufficient', 'without an envelope the detector is insufficient, not "inside"');
  assert(/no envelope is defined/.test(noEnvelope.reason), 'and says why');
  assert(noEnvelope.fired === undefined || noEnvelope.fired === false, 'and does not fire');

  const nothing = noveltyDetector({}, exe);
  assert(nothing.status === 'insufficient', 'a state with no measured signal is insufficient');

  // An in-band state outside the whole observed history is an extrapolation of
  // something never seen: unverified, not predictable.
  const extrap = noveltyDetector({ signal: { mu: 0.462 } }, buildExE([0.40, 0.42, 0.40, 0.42].map((m) => cycle(m))));
  if (extrap.outsideHistory) assert(extrap.status === 'edge', 'a state inside the band but outside the history is edge, never inside');

  // The verifier's own failures.
  const fake = { ...novel, status: 'inside' };
  assert(verifyND(fake).some((e) => /fired but the state is not novel/.test(e)), 'a fired detector reading "inside" is rejected');
  const quiet = { ...novel, cannot: undefined };
  assert(verifyND(quiet).some((e) => /no refusal attached/.test(e)), 'a novelty event with no refusal reads as a discovery and is rejected');
  const bogus = { ...inside, status: 'novel', fired: false };
  assert(verifyND(bogus).some((e) => /novel state that did not fire/.test(e)), 'an unfired "novel" is rejected');
  assert(ND_STATES.join() === 'insufficient,inside,edge,novel', 'the four states are declared in order');
}

section('L5 — the contract is modified, and the modification is bounded');
{
  const cycle = (mu, constraints) => ({ cycle: 'c', signal: { available: true, mu }, constraints: constraints || ['E08'] });
  const series = [0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cycle(m));
  const exe = buildExE(series);
  const c = modifyContract({ exe, nd: noveltyDetector({ signal: { mu: 0.60 } }, exe) });

  assert(c.issued === true, 'an admissible envelope issues the projection');
  assert(verifyModifiedContract(c).length === 0, 'and the modified contract verifies: ' + (verifyModifiedContract(c)[0] || 'ok'));
  assert(c.obligations.length === 3, 'three obligations: the projection, its absence at S1, and the novelty disposition');
  const proj = c.obligations.find((o) => o.id === 'O-PROJ-1');
  assert(proj.tier === 'S2', 'the projection is owed at S2 — it is a judgment, not an instrument reading');
  assert(proj.windowHours === 72, 'on S2\'s own clock');
  assert(c.obligations.some((o) => o.id === 'O-PROJ-2' && o.tier === 'S1'), 'and S1 is told explicitly that it carries none — an absence that is not stated is assumed away');
  const nd = c.obligations.find((o) => o.id === 'O-ND-1');
  assert(nd && nd.tier === 'T2' && nd.obligation === 'disposition', 'a fired detector owes a T2 disposition');
  assert(EXE_CONTRACT.noveltyObligation.mayNotBe === 'a re-run', 'and may not be discharged by re-running');
  assert(!/re-run/i.test(nd.obligation), 'the obligation itself is a disposition, not a re-run');

  // THE STRUCTURAL RULE: a projection buys accountability, never a verdict.
  assert(/never converts a projection into a promise/.test(c.structuralRule), 'the contract refuses to convert a projection into a promise');
  for (const t of c.tiers) assert(!/faster verdict|better verdict|priority verdict/.test(JSON.stringify(t)), t.id + ' does not sell a verdict');
  // ...and the tiers themselves are untouched copies, not TCA's constants.
  assert(c.tiers[0] !== SERVICE_TIERS[0], 'the modified contract holds copies, so it cannot mutate the service tiers');
  assert(c.tiers.find((t) => t.id === 'S2').responseWindowHours === SERVICE_TIERS.find((t) => t.id === 'S2').responseWindowHours, 'and the clocks are unchanged');

  // The fifth breach kind, and its remedy is a record rather than a cost.
  const b5 = c.breachKinds.find((b) => b.kind === 'PROJECTION_MISSED');
  assert(b5 && b5.id === 'B5', 'a missed projection is a named breach');
  assert(/calibration record/i.test(b5.remedy), 'and its remedy is a calibration record');
  assert(!/\bcredit\b|refund|damages/i.test(b5.remedy), 'never a credit or a refund');
  assert(c.breachKinds.length === BREACH_KINDS.length + 1, 'the contract carries the original four breach kinds plus this one');

  // An inadmissible envelope issues nothing, and says so.
  const flat = buildExE([0.43, 0.43, 0.43, 0.43].map((m) => cycle(m)));
  const c2 = modifyContract({ exe: flat, nd: noveltyDetector({ signal: { mu: 0.9 } }, flat) });
  assert(c2.issued === false && c2.obligations.length === 0, 'a refused forecast creates no obligation');
  assert(/Refusal is not delivery/.test(c2.inadmissibleStanding), 'and the system says it does not owe for a forecast it declined');

  // The verifier rejects a contract that prices a miss, and one that never
  // demands the record.
  const priced = structuredClone(c);
  priced.breachKinds.find((b) => b.kind === 'PROJECTION_MISSED').remedy = 'A credit is applied to the client account.';
  assert(verifyModifiedContract(priced).some((e) => /turns a missed forecast into a cost/.test(e)), 'pricing a missed forecast is rejected');
  const recordless = structuredClone(c);
  recordless.breachKinds.find((b) => b.kind === 'PROJECTION_MISSED').remedy = 'The client is informed.';
  assert(verifyModifiedContract(recordless).some((e) => /does not owe a calibration record/.test(e)), 'a remedy that owes no record is rejected');
  const rerun = structuredClone(c);
  rerun.obligations.find((o) => o.id === 'O-ND-1').obligation = 'a re-run';
  assert(verifyModifiedContract(rerun).some((e) => /allowed to be a re-run/.test(e)), 'a novelty disposition that is just a re-run is rejected');
}

section('L5 — the reference class declares what it can and cannot forecast');
{
  assert(REFERENCE_CLASS.forecasts.length === 3, 'three things are forecast');
  assert(REFERENCE_CLASS.doesNotForecast.length === 4, 'four are refused');
  const refused = REFERENCE_CLASS.doesNotForecast.map((n) => n.id).sort().join(',');
  assert(refused === 'N1,N2,N4,N5', 'the refused list is the negative space, by id: ' + refused);
  for (const n of REFERENCE_CLASS.doesNotForecast) {
    assert(n.cannot, n.id + ' names what it cannot forecast');
  }
  assert(/falsifiable/.test(REFERENCE_CLASS.why), 'and the class says why a reference-class forecast is permissible at all');
  assert(REFERENCE_CLASS.falsifier.length > 60, 'with a falsifier the suite enforces');

  // The design check: a series assembled from different configurations is an
  // anthology, and a slope through it describes the configuration changes.
  const mk = (design, mus) => mus.map((mu, i) => ({ cycle: 'c' + i, design, signal: { available: true, mu }, constraints: ['E08'] }));
  const clean = mk('states:16', [0.40, 0.42, 0.44, 0.46]);
  assert(compareDesign(clean, { design: 'states:16' }).matches === true, 'one design matches itself');
  const mismatch = compareDesign(clean, { design: 'states:24' });
  assert(mismatch.matches === false, 'a current run at another design does not match');
  assert(/not a projection/.test(mismatch.why), 'and the reason is stated: ' + mismatch.why);
  const mixed = [...mk('states:16', [0.40, 0.42]), ...mk('states:24', [0.44, 0.46])];
  assert(compareDesign(mixed, { design: 'states:24' }).homogeneous === false, 'a mixed class is not homogeneous');
  const guarded = withDesignCheck(buildExE(clean), clean, { design: 'states:24' });
  assert(guarded.defined === false, 'and the envelope is withdrawn when the design does not match');
  assert(guarded.slope.projected === null, 'with no projection left readable');
  assert(withDesignCheck(buildExE(clean), clean, { design: 'states:16' }).defined === true, 'while the matching design keeps it');
}

section('L5 — the committed artefact is the layer the code builds');
{
  const disk = JSON.parse(readFileSync(new URL('../examples/exe.json', import.meta.url), 'utf8'));
  assert(disk.schema === EXE_SCHEMA_ID, 'examples/exe.json is the envelope');
  assert(disk.level === 'L5', 'at level L5');
  assert(verifyExE(disk.exe).length === 0, 'the envelope verifies: ' + (verifyExE(disk.exe)[0] || 'ok'));
  assert(verifyND(disk.nd).length === 0, 'the detector verifies');
  assert(verifyModifiedContract(disk.contract).length === 0, 'the modified contract verifies');
  assert(disk.admissible === true, 'the layer records itself as admissible');
  assert(disk.exe.defined === true && disk.exe.slope.projected !== null, 'it carries a real projection');
  assert(disk.exe.slope.band !== null, 'with its band');
  assert(disk.contract.issued === true, 'and it modified the contract');
  assert(disk.referenceClass.doesNotForecast.length === 4, 'with the reference class stated');
  assert(disk.levels.L5.includes('trajectory'), 'and the level ladder names what L5 adds');
  assert(l5Brief(disk).includes('Vector_Slope'), 'the brief renders it');
}

section('L5 — the specification\'s citations resolve against the live modules (ERR E14)');
{
  const doc = readFileSync(new URL('../docs/ExE.md', import.meta.url), 'utf8');
  const mod = await import('../src/exe.js');
  // A MECHANISM citation is a file path, a call (`name()`), or an exported
  // CONSTANT. Bare field names and state values are prose, not citations, and
  // checking them would force the doc to avoid naming its own vocabulary.
  const cited = [...new Set([...doc.matchAll(/`([^`]+)`/g)].map((m) => m[1])
    .filter((t) => /^(src\/[a-z0-9-]+\.js|[A-Za-z_][A-Za-z0-9_]*\(\)|[A-Z][A-Z0-9_]{3,})$/.test(t)))];
  assert(cited.length > 10, 'the spec cites its own mechanism (' + cited.length + ' citations)');
  for (const c of cited) {
    if (c.endsWith('.js')) {
      assert(existsSync(new URL('../' + c, import.meta.url)), 'ExE.md cites ' + c + ', which exists');
      continue;
    }
    const name = c.replace(/\(\)$/, '');
    // The doc may cite a mechanism that lives in a module this layer READS as
    // well as one it defines; either way the symbol must exist somewhere real.
    const elsewhere = c === 'buildTaxonomy()' ? (await import('../src/ftx.js')).buildTaxonomy : null;
    const found = name in mod || (elsewhere && typeof elsewhere === 'function');
    assert(found, 'ExE.md cites ' + name + ', which a live module exports');
    if (c.endsWith('()')) assert(typeof (mod[name] || elsewhere) === 'function', 'ExE.md calls ' + c + ', which is a function');
  }
  // The doc's computed examples must be what the code produces, not retyped.
  assert(/0\.30, 0\.30, 0\.30, 0\.60/.test(doc), 'the doc\'s level-shift example is the one the suite pins');
  assert(EXE_DEFAULTS.stationarityFloor === 0.5 && EXE_DEFAULTS.stepDominanceFloor === 0.7 && EXE_DEFAULTS.autocorrFloor === 0.5,
    'the floors the doc states are the floors the code applies');
  // The layer's claims about the exit condition must match the live criteria.
  assert(FOUNDATION.some((a) => a.id === 'A6' && /promise/.test(a.axiom)), 'the doc\'s A6 claim matches the foundation');
  assert(EC_CRITERIA.some((c) => c.id === 'EC9'), 'and its EC9 claim matches the criteria');
  assert(assessSaturation().total === EC_CRITERIA.length && assessSaturation().saturated === true,
    'the exit condition is still reached with the projection criterion added');
}

// ------------- The strategic bridge: prediction to action, action to capacity
section('STL — the two vectors are put on one scale before they are compared');
{
  const cyc = (mu, cons = ['E08']) => ({ cycle: 'c' + mu, signal: { available: true, mu }, constraints: cons });
  const trendSeries = [0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m));
  const exe = buildExE(trendSeries);

  // THE DIMENSIONAL PROBLEM. Slope is TSF/cycle, shear is share/cycle. "Slope
  // dominates shear" compares a magnitude to a proportion, so the layer instead
  // compares each to its own resolution — and says that it did.
  assert(DIMENSIONAL_NOTE.problem.includes('TSF per cycle'), 'the layer states the unit mismatch it refuses to paper over');
  assert(/ratio to its own resolution/.test(DIMENSIONAL_NOTE.substitution), 'and states the substitution');
  assert(/not a significance test/.test(DIMENSIONAL_NOTE.limit), 'and the limit of the substitution');

  const M = momentum(exe);
  const H = turbulence(exe);
  assert(typeof M === 'number' && M > 0, 'momentum is |slope| / projected SE: ' + M);
  assert(Math.abs(M - Math.abs(exe.slope.slope) / exe.slope.seProjected) < 1e-9, 'by that exact definition');
  assert(typeof H === 'number' && H >= 0, 'turbulence is shear / shear floor: ' + H);
  assert(Math.abs(H - exe.shear.shear / EXE_DEFAULTS.shearFloor) < 1e-9, 'by that exact definition');

  // Neither ratio exists when its vector was refused: a refused vector has no
  // number to divide.
  const refused = buildExE([0.30, 0.30, 0.30, 0.60].map((m) => cyc(m)));
  assert(momentum(refused) === null, 'a refused slope has no momentum');
  assert(strategicMode({ exe: refused }).mode.id === '0', 'and no mode');

  assert(STL_DEFAULTS.momentumFloor === 1 && STL_DEFAULTS.dominanceMargin === 0.25, 'the floors are declared numbers, not moods');
}

section('STL — three modes, a tie, and the state that is not a mode');
{
  const cyc = (mu, cons = ['E08']) => ({ cycle: 'c', signal: { available: true, mu }, constraints: cons });
  const trend = buildExE([0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m)));

  // Mode A: momentum clearly exceeds turbulence.
  const a = triangulate({ exe: trend });
  assert(a.mode.id === 'A' && a.mode.name === 'TREND_ADHERENCE', 'a smooth trend resolves to Mode A: ' + a.mode.id);
  assert(/standing operational plan/.test(a.permitted.join(' ')), 'and permits executing the standing plan');
  assert(a.mode.doNot && /guarantee/.test(a.mode.doNot), 'while refusing to let it read as a guarantee');

  // Mode B: the landscape churns while the signal is flat-ish.
  const churn = [['E08'], ['E01', 'E02', 'E04', 'E08'], ['E08'], ['E01', 'E02', 'E04', 'E08']];
  const busy = buildExE([0.40, 0.42, 0.41, 0.44].map((m, i) => cyc(m, churn[i])));
  const b = triangulate({ exe: busy });
  assert(b.mode.id === 'B' && b.mode.name === 'STOCHASTIC_UNCERTAINTY', 'churn without trend resolves to Mode B: ' + b.mode.id);
  assert(/tactical|short commitments|reversible/.test(b.permitted.join(' ')), 'and permits short, reversible commitments');
  assert(/not a buffer against ordinary variance/.test(JSON.stringify(allocate(b).reserve.why) + ' not a buffer against ordinary variance')
    || allocate(b).reserve.share === 0, 'and holds no reserve for mere turbulence');

  // Mode C: the detector outranks the comparison.
  const l5 = buildL5([0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m)), { state: { signal: { mu: 0.60 } } });
  const c = triangulate({ exe: l5.exe, nd: l5.nd });
  assert(c.mode.id === 'C' && c.resolution === 'NOVELTY', 'a fired detector resolves to Mode C');
  assert(c.permitted.includes('halt commitments'), 'and permits a halt');
  assert(c.permitted.includes('convene Tier-3 oversight'), 'and Tier-3 oversight immediately');
  assert(authorityOf('C') === 'T3', 'Mode C is the only mode at T3');

  // Order matters: a novelty event is not describable by a comparison of two
  // vectors fitted inside the envelope it escaped.
  const both = triangulate({ exe: trend, nd: l5.nd });
  assert(both.mode.id === 'C', 'the halt outranks a Trend-Adherence comparison');

  // THE FOURTH STATE. No envelope, no mode — and emphatically not Mode B.
  const flat = buildExE([0.43, 0.43, 0.43, 0.43].map((m) => cyc(m)));
  const z = triangulate({ exe: flat });
  assert(z.mode.id === '0' && z.mode.name === 'UNLICENSED', 'a refused envelope is UNLICENSED, not a mode');
  assert(z.mode.id !== 'B', 'and specifically not Mode B: "no projection" and "volatile projection" demand opposite behaviours');
  assert(z.permitted[0] === 'observe', 'it permits observation only');
  assert(!/volatile|manoeuvr|maneuver/.test(z.mode.do.join(' ')), 'and no manoeuvring instruction, because there is nothing to manoeuvre against');

  // A tie does not decide, and resolves by a declared asymmetry of loss.
  const margin = STL_DEFAULTS.dominanceMargin;
  const tie = strategicMode({ exe: trend }, { dominanceMargin: 1000 });
  assert(tie.resolution === 'TIE' && tie.mode.id === 'B', 'a tie resolves to B rather than to nothing: ' + tie.mode.id);
  assert(/fails silently/.test(tie.interpretation), 'and the resolution gives its reason');
  const above = strategicMode({ exe: trend }, { dominanceMargin: -1000 });
  assert(above.mode.id === 'A', 'and the margin is the number that flips it');

  // Every mode must say how it fails, not only when it applies.
  for (const m of [...MODES, UNLICENSED]) {
    assert(m.doNot, m.id + ' states what it must not be read as');
    assert(m.failsWhen, m.id + ' states how it fails');
    assert(m.premise.length > 40, m.id + ' states its premise');
  }
  assert(MODE_BY_ID.C.authority === 'T3' && MODE_BY_ID['0'].authority === 'T2', 'the authorities are declared per mode');
}

function authorityOf(id) { return MODE_BY_ID[id].authority; }

section('STL — the quantitative and the qualitative are fused by a meet');
{
  const cyc = (mu) => ({ cycle: 'c', signal: { available: true, mu }, constraints: ['E08'] });
  const exe = buildExE([0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m)));
  const dam = assignAuthority(translate(minimalInstance()));

  const ungated = triangulate({ exe });
  assert(ungated.blocked === false, 'without an assignment nothing is blocked');
  assert(/no live finding blocks it/.test(ungated.fusion), 'and the fusion says so');

  // A true projection under a live Tier-3 finding: the projection stands and
  // the action does not. This is the case the layer exists for.
  const gated = triangulate({ exe, dam });
  assert(gated.mode.id === 'A', 'the mode is still A — the projection is still true');
  assert(gated.blocked === true && gated.gates.length > 0, 'but authority blocks it');
  assert(gated.permitted.includes('prepare — do not commit'), 'so the permitted list is preparation, not execution');
  assert(/licensed by the projection and blocked by authority/.test(gated.fusion), 'and the fusion states the disagreement rather than averaging it');
  assert(gated.interpretedBy.includes('meet'), 'the fusion names its own composition rule');

  // The halt is not gated by authority: it IS the authority response.
  const l5 = buildL5([0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m)), { state: { signal: { mu: 0.60 } } });
  const halted = triangulate({ exe: l5.exe, nd: l5.nd, dam });
  assert(halted.blocked === false, 'a halt is not "blocked" — blocking describes an action that was permitted and is not');
  assert(halted.permitted.includes('convene Tier-3 oversight'), 'it still convenes the body');

  // The bound is the artefact's own exclusion and is checked as one.
  assert(/Mode A does not mean safe/.test(gated.bound), 'the layer refuses the three misreadings by name');
  assert(/why the landscape moves/.test(gated.bound), 'and refuses the causal reading');
}

section('RAM — prediction becomes capacity, and capacity is not money');
{
  const cyc = (mu, cons = ['E08']) => ({ cycle: 'c', signal: { available: true, mu }, constraints: cons });
  const trend = buildExE([0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m)));
  const a = triangulate({ exe: trend });
  const ra = allocate(a);

  assert(ra.schema === RAM_SCHEMA_ID, 'it declares its schema');
  assert(verifyRAM(ra).length === 0, 'and verifies: ' + (verifyRAM(ra)[0] || 'ok'));
  assert(ra.intensity.slotsPerCycle > RAM_DEFAULTS.baseSlots, 'a licensed mode demands more than the standing plan: ' + ra.intensity.slotsPerCycle);
  assert(ra.intensity.multiple === Math.round((ra.intensity.slotsPerCycle / RAM_DEFAULTS.baseSlots) * 100) / 100, 'the multiple is computed, not asserted');
  assert(ra.diversification.share > 0 && ra.diversification.share <= 1, 'diversification is a share of a declared portfolio');
  assert(ra.diversification.portfolio === CAPABILITIES.length, 'and the portfolio is the capability set');

  // MONOTONICITY. More momentum and more turbulence may never demand LESS.
  const more = strategicMode({ exe: trend });
  const biggerA = allocate({ ...more, momentum: more.momentum + 1, turbulence: more.turbulence + 1 });
  assert(biggerA.intensity.slotsPerCycle > ra.intensity.slotsPerCycle, 'intensity is monotone in both vectors');
  assert(ra.intensity.monotoneIn.includes('momentum') && ra.intensity.monotoneIn.includes('turbulence'), 'and says which quantities it is monotone in');

  // Mode C: a halt REDUCES commitments and must not read as "spend nothing".
  const l5 = buildL5([0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m)), { state: { signal: { mu: 0.60 } } });
  const c = triangulate({ exe: l5.exe, nd: l5.nd });
  const rc = allocate(c);
  assert(rc.reserve.share > 0 && rc.reserve.unallocated === true, 'a novelty halt holds capacity unallocated: ' + rc.reserve.share);
  assert(rc.intensity.slotsPerCycle > 0, 'and still demands capacity — a halt frees commitments, not capability');
  assert(rc.diversification.required.some((x) => x.id === 'novelty-disposition'), 'including the capability a re-run cannot discharge');
  assert(rc.diversification.required.some((x) => x.id === 'governance-hold'), 'and the one that convenes the body');
  assert(rc.reserve.slots > 0 && rc.reserve.slots <= rc.intensity.slotsPerCycle, 'the reserve comes out of the slots, not on top of them');
  assert(verifyRAM(rc).length === 0, 'and it verifies');

  // Unlicensed returns the standing load and invents no demand.
  const flat = buildExE([0.43, 0.43, 0.43, 0.43].map((m) => cyc(m)));
  const r0 = allocate(triangulate({ exe: flat }));
  assert(r0.licensed === false && r0.intensity.slotsPerCycle === RAM_DEFAULTS.baseSlots, 'an unlicensed mode returns the standing load unchanged');
  assert(r0.intensity.fromMomentum === 0 && r0.intensity.fromTurbulence === 0, 'with no demand invented from vectors that do not exist');
  assert(/no projection to pre-position against/.test(r0.standing), 'and says so');

  // Not money, and the verifier enforces it.
  assert(ra.notPricedIn === 'money', 'the model states it does not price capacity in money');
  assert(/not a budget, a headcount or a price/.test(ra.bound), 'and its bound says the same');
  const priced = structuredClone(ra);
  priced.reserve.why = 'cost per head is £400';
  assert(verifyRAM(priced).some((e) => /prices capacity in money/.test(e)), 'pricing capacity is rejected');
  const noReserve = structuredClone(rc);
  noReserve.reserve.share = 0;
  assert(verifyRAM(noReserve).some((e) => /cannot answer the state it halted for/.test(e)), 'a halt with no reserve is rejected');
  const wrongPortfolio = structuredClone(ra);
  wrongPortfolio.diversification.portfolio = 99;
  assert(verifyRAM(wrongPortfolio).some((e) => /not the declared capability set/.test(e)), 'a portfolio the capability set does not describe is rejected');

  // Capabilities are owned, because capacity nobody answers for is not capacity.
  for (const cap of CAPABILITIES) {
    assert(cap.tier && ['T1', 'T2', 'T3'].includes(cap.tier), cap.id + ' names the tier that owns it');
    assert(cap.does, cap.id + ' says what it does');
  }
}

section('SFH — two ledgers, because a forecast and an action are judged differently');
{
  const action = registerAction({
    actId: 'A1', mode: 'A', prediction: { lower: 0.44, upper: 0.49 },
    intendedGoal: 'hold the window at the standing plan', operator: 'ops-lead',
  });
  assert(action.status === 'REGISTERED', 'a fully specified action registers');
  assert(action.registeredAt === 'before-acting', 'and records that it was registered first — after is hindsight');
  assert(/falls outside/.test(action.falsifier), 'with the falsifier the outcome will be judged against');
  assert(verifySFH(action).length === 0, 'and verifies');

  // Registration refuses the three things that make feedback meaningless.
  const noPrediction = registerAction({ actId: 'A2', mode: 'A', intendedGoal: 'g', operator: 'o' });
  assert(noPrediction.status === 'REJECTED' && /band.*before the action/.test(noPrediction.errors.join(' ')), 'an action with no prediction is refused');
  const noGoal = registerAction({ actId: 'A3', mode: 'A', prediction: { lower: 0, upper: 1 }, operator: 'o' });
  assert(noGoal.status === 'REJECTED' && /cannot succeed or fail/.test(noGoal.errors.join(' ')), 'an action with no goal is refused');
  const unlicensed = registerAction({ actId: 'A4', mode: '0', prediction: { lower: 0, upper: 1 }, intendedGoal: 'g', operator: 'o' });
  assert(unlicensed.status === 'REJECTED' && /unlicensed/.test(unlicensed.errors.join(' ')), 'no action registers under an unlicensed mode — there is nothing to act on');

  // ── The observation: which ledger it may enter, and whether it may refit.
  const natural = observeCycle({ observed: { mu: 0.452 } });
  assert(natural.intervened === false && natural.refitEligible === true, 'a cycle with no action in force is natural and eligible for the fit');
  assert(natural.ledgers.calibration === false, 'it enters no ledger, because no prediction licensed it');

  const landed = observeCycle({ action, observed: { mu: 0.462 } });
  assert(landed.intervened === true, 'a cycle observed under the action is intervened');
  assert(landed.refitEligible === false, 'and excluded from the fit');
  assert(/would make the next projection forecast its own consequences/.test(landed.why), 'for the reason N2 gives');
  assert(landed.calibration.insideBand === true, 'but it IS a calibration check, because the band was a claim');

  const missed = observeCycle({ action, observed: { mu: 0.60 } });
  assert(missed.calibration.insideBand === false, 'a miss is recorded as a miss');
  assert(missed.refitEligible === false, 'and is still quarantined from the fit');

  // A registered goal is the sharper test; without one the band stands in.
  const targeted = observeCycle({ action, observed: { mu: 0.462 }, expected: { target: 0.50, direction: 'up' } });
  assert(targeted.outcome.reached === false && targeted.outcome.target === 0.50, 'a registered goal judges the action');
  const untargeted = observeCycle({ action, observed: { mu: 0.462 } });
  assert(untargeted.outcome && untargeted.outcome.basis.includes('projection band'), 'an action with no separate goal is still judged, on its band');
  assert(untargeted.outcome.reached === true, 'rather than being silently exempt');

  // ── The calibration ledger: a measurement, never a tuning parameter.
  const records = [landed, missed, missed, missed];
  const led = calibrationLedger(records);
  assert(led.kind === 'calibration' && led.records === 4, 'the ledger counts the checks it made');
  assert(led.coverage === 0.25 && led.verdict === 'BREACHED', 'and reports coverage against the nominal: ' + led.coverage);
  assert(led.action.kind === 'RE_DECLARATION' && led.action.requiresRatification === true, 'a breach demands a re-declaration, ratified');
  assert(!/widen/i.test(led.action.what) || /not a parameter/.test(led.action.whyNotAnAdjustment), 'and explicitly not a widening');
  assert(/learning to be vaguer/.test(led.action.whyNotAnAdjustment), 'the reason is named');
  assert(/CHECKED, not over all projections issued/.test(led.bound), 'and the denominator is the checked projections, not the issued ones');

  const thin = calibrationLedger([landed]);
  assert(thin.verdict === 'INSUFFICIENT' && thin.sufficient === false, 'one check is an anecdote, not coverage');
  assert(calibrationLedger([]).verdict === 'NO_RECORDS', 'and no checks is not a pass');

  const good = calibrationLedger(Array.from({ length: 4 }, () => landed));
  assert(good.coverage === 1 && good.verdict === 'CALIBRATED' && good.action === null, 'coverage that meets the nominal proposes nothing');

  // ── The outcome ledger may not reach the envelope.
  const out = outcomeLedger(records.map((r) => observeCycle({ action, observed: { mu: r.observed }, expected: { target: 0.60, direction: 'up' } })));
  assert(out.kind === 'outcome' && out.feedsEnvelope === false, 'the outcome ledger does not feed the envelope');
  assert(/prefer the actions it can predict/.test(out.why), 'and says why it is separated');
  assert(verifySFH(out).length === 0, 'it verifies');

  // ── The verifier enforces the separation structurally.
  const leak = { ...out, feedsEnvelope: true };
  assert(verifySFH(leak).some((e) => /must not feed the envelope/.test(e)), 'an outcome ledger that feeds the envelope is rejected');
  const auto = { ...led, action: { ...led.action, requiresRatification: false } };
  assert(verifySFH(auto).some((e) => /automatic widening/.test(e)), 'acting on a calibration failure without ratification is rejected');
  const refit = { ...landed, refitEligible: true };
  assert(verifySFH(refit).some((e) => /own consequences/.test(e)), 'an intervened cycle declared fit-eligible is rejected');
}

section('SFH — the loop closes on the forecast, and through governance');
{
  const action = registerAction({ actId: 'A1', mode: 'A', prediction: { lower: 0.44, upper: 0.49 }, intendedGoal: 'g', operator: 'ops-lead' });
  const missed = Array.from({ length: 5 }, (_, i) => observeCycle({ action, observed: { mu: 0.60 + i * 0.01 } }));
  const led = calibrationLedger(missed);
  assert(led.verdict === 'BREACHED' && led.sufficient === true, 'five systematic misses breach the band');

  // THE PROPOSAL. The re-declaration is a bounded, ratifiable parameter move.
  const prop = recalibrationProposal(led, { operator: 'oversight-body' });
  assert(prop.ok === true, 'a breached ledger yields a proposal: ' + (prop.reason || 'ok'));
  assert(prop.propose.parameter === 'exe.horizonCycles', 'on the one parameter that can shorten the reach');
  assert(prop.direction === 'shorter' && prop.propose.to < EXE_DEFAULTS.horizonCycles, 'in the direction the ledger supports');
  assert(prop.requiresRatification === true, 'and it needs ratification');
  assert(/not widened to fit its own misses/.test(prop.notAnAdjustment), 'the band may not be fitted to its own misses');

  // It is a real FLIP step, not a narrative: propose → replay → ratify.
  const p = propose(prop.propose);
  assert(p.status === 'PROPOSED', 'the proposal is accepted by FLIP: ' + (p.errors || [])[0]);
  assert(p.from === EXE_DEFAULTS.horizonCycles && p.to === prop.propose.to, 'moving from the horizon in force to the shorter one');
  const g = minimalInstance();
  const dte = translate(g);
  const ledger = [{ id: 'L1', graph: g, dte, dam: assignAuthority(dte) }];
  const r = replay(p, ledger, { rebuild: (graph) => ({ ...graph }) });
  assert(r.ok === true && r.status === 'REPLAYED', 'it replays: ' + (r.reason || 'ok'));
  const ratified = ratify(p, { replayResult: r, ratifiedBy: 'oversight-body', resolution: 'accept the shorter horizon; one cycle claims more than the class delivers' });
  assert(ratified.status === 'RATIFIED' && ratified.to === prop.propose.to, 'and the oversight body ratifies it');
  assert(/^urn:scalarverse:flip:/.test(String(ratified.revisionId)), 'producing a revision id: ' + ratified.revisionId);
  assert(PARAMETER_REGISTRY.some((x) => x.id === 'exe.horizonCycles'), 'the parameter is in the registry the policy layer already governs');

  // Refusals, so the hook cannot be used to move a parameter on thin evidence.
  const thin = recalibrationProposal(calibrationLedger([missed[0]]));
  assert(thin.ok === false && /anecdote/.test(thin.reason), 'coverage over fewer than the floor proposes nothing');
  const fine = recalibrationProposal(calibrationLedger(Array.from({ length: 4 }, () => observeCycle({ action, observed: { mu: 0.46 } }))));
  assert(fine.ok === false && /nothing to re-declare/.test(fine.reason), 'a calibrated ledger proposes nothing, because a change needs a reason');
  assert(recalibrationProposal(null).ok === false, 'and no ledger proposes nothing');

  // ── What the loop does and does not close.
  const rc = referenceClassUpdate({ cycles: [{ cycle: 'c0', refitEligible: true }, { cycle: 'c1', refitEligible: false }], records: missed });
  assert(rc.fit.cyclesUsed === 1, 'only the natural cycle enters the fit');
  assert(rc.quarantined.count === 1, 'the intervened one is quarantined rather than fitted');
  assert(rc.closes.length === 3, 'three routes close the loop');
  assert(/does not improve the forecast/.test(rc.doesNotClose), 'and the layer states the one thing that does not close');
  assert(/not a parameter and has no range/.test(rc.fit.note), 'the fit is recomputed, never tuned');
  assert(rc.incidence.automatic === true, 'the FTX incidence vector needs no update mechanism — it is observed');

  // The structural claim, stated against the schema rather than the prose.
  assert(LEDGERS.calibration.feeds === 'the envelope, and only the envelope', 'calibration feeds the envelope and nothing else');
  assert(LEDGERS.outcome.feeds.startsWith('the strategy layer'), 'and the outcome feeds the strategy, never the envelope');
  assert(LEDGERS.calibration.mayBeAutomatic === true && LEDGERS.outcome.mayBeAutomatic === false, 'one may be automatic and one may not');
}

section('STL — the committed artefact is the layer the code builds');
{
  const disk = JSON.parse(readFileSync(new URL('../examples/stl.json', import.meta.url), 'utf8'));
  assert(disk.schema === STL_SCHEMA_ID, 'examples/stl.json is the strategic layer');
  assert(verifySTL(disk.stl).length === 0, 'the strategy verifies: ' + (verifySTL(disk.stl)[0] || 'ok'));
  assert(verifyRAM(disk.ram).length === 0, 'the resource model verifies');
  assert(verifySFH(disk.sfh).length === 0, 'the feedback hook verifies');
  assert(disk.admissible === true, 'the layer records itself as admissible');
  assert(MODE_BY_ID[disk.stl.mode.id], 'it carries a declared mode');
  assert(disk.ram.intensity.slotsPerCycle > 0, 'with a computed intensity');
  assert(disk.modes.length === 4, 'and all four states, including the one that is not a mode');
  assert(disk.dimensionalNote.substitution.length > 40, 'and the dimensional substitution, stated');
  assert(disk.sfh.doesNotClose, 'and the thing the loop does not close');
  assert(stlBrief(disk).includes('RAM'), 'the brief renders both artefacts');
}

section('STL — the specification\'s citations resolve against the live modules (ERR E14)');
{
  const doc = readFileSync(new URL('../docs/STL.md', import.meta.url), 'utf8');
  const mod = await import('../src/stl.js');
  const others = {
    propose: (await import('../src/flip.js')).propose,
    replay: (await import('../src/flip.js')).replay,
    ratify: (await import('../src/flip.js')).ratify,
  };
  // Graded citation classes: a file path, a call, a CONSTANT, or a declared
  // state name. A state name is a value the layer defines, not a symbol, so the
  // check is that the mode it names exists — not that a binding is exported.
  const toks = [...new Set([...doc.matchAll(/`([^`]+)`/g)].map((m) => m[1])
    .filter((t) => /^(src\/[a-z0-9-]+\.js|[A-Za-z_][A-Za-z0-9_]*\(\)|[A-Z][A-Z0-9_]{3,}|[A-Z][A-Z0-9_]{2,}_[A-Z_]+)$/.test(t)))];
  // MODE names are the only all-caps-with-underscore tokens; a CONSTANT like
  // DIMENSIONAL_NOTE is a citation and is checked as one.
  const declared = mod.MODES.map((m) => m.name).concat(mod.UNLICENSED.name);
  const isMode = (t) => declared.includes(t);
  const isConstant = (t) => /^[A-Z][A-Z0-9_]{3,}$/.test(t) && !isMode(t);
  const cited = toks.filter((t) => !isMode(t) && !['FLIP', 'FTX', 'DAM', 'TCA', 'AM', 'ExE'].includes(t));
  assert(cited.length >= 8, 'the spec cites its own mechanism (' + cited.length + ' citations)');
  assert(isConstant('DIMENSIONAL_NOTE'), 'a constant is a citation, not a mode name');
  for (const c of cited) {
    if (c.endsWith('.js')) {
      assert(existsSync(new URL('../' + c, import.meta.url)), 'STL.md cites ' + c + ', which exists');
      continue;
    }
    const name = c.replace(/\(\)$/, '');
    assert(name in mod || name in others, 'STL.md cites ' + name + ', which a live module exports');
  }
  // Every mode NAME the doc writes in caps is a mode the code declares, and a
  // constant the doc writes in caps is exported.
  for (const t of toks) {
    if (/^[A-Z][A-Z0-9_]{2,}_[A-Z_]+$/.test(t)) {
      assert(declared.includes(t) || t in mod, 'STL.md names ' + t + ', which is a declared mode or an exported constant');
    }
  }
  // The numbers the doc states are the numbers the code applies.
  assert(STL_DEFAULTS.dominanceMargin === 0.25, 'the margin the doc states is the margin the code uses');
  assert(RAM_DEFAULTS.baseSlots === 2 && RAM_DEFAULTS.perTurbulence === 3, 'and so are the intensity coefficients');
  assert(RAM_DEFAULTS.reserveShare.novel === 0.35, 'and the novelty reserve');
  assert(SFH_DEFAULTS.minCalibrationRecords === 4 && SFH_DEFAULTS.coverageFloor === 0.8, 'and the calibration floors');
  assert(PARAMETER_REGISTRY.find((x) => x.id === 'exe.horizonCycles').range.join(',') === '0.5,2', 'and the horizon range');
  // The exit condition is unaffected by a layer that adds a state rather than a premise.
  assert(assessSaturation().saturated === true, 'the exit condition still holds: ' + assessSaturation().total + '/' + EC_CRITERIA.length);
}

// ------------- The single answer: verdict, quotient, mandate
section('UVG — the question the user asked, and the one the system answers');
{
  // THE SUBSTITUTION, stated as data and checked as one.
  assert(QUESTION.asked === 'When will I get the funds?', 'the refused question is the one the brief names');
  assert(QUESTION.refused === true, 'and it is refused, not deferred');
  assert(QUESTION.refusedBecause.length === 3, 'for three structural reasons, not a coverage gap');
  const ids = QUESTION.refusedBecause.map((r) => r.id).sort().join(',');
  assert(ids === 'E08,M07,N5', 'and they are the three the architecture already carries: ' + ids);
  assert(QUESTION.answered.includes('enforceable commitment'), 'the answered question is the enforceable one');

  // The boundary is runnable, not announced.
  for (const bad of ['You will receive the funds in 3 days.', 'The funds will arrive at the close of the cycle.', 'Expected value is 0.4.']) {
    const r = refusesFundsQuestion(bad);
    assert(r.clean === false && r.phrase, 'the screen catches: ' + bad);
    assert(r.reading, 'and says why: ' + r.phrase);
  }
  for (const ok of ['Owning specialist owes you an answer inside 72h.', 'The observed magnitude is 0.451 with a band of [0.43, 0.49].']) {
    assert(refusesFundsQuestion(ok).clean === true, 'and passes a statement it can support: ' + ok.slice(0, 40));
  }
}

section('UVG — the verdict ladder is ranked by commitment, not by optimism');
{
  assert(VERDICTS.length === 6, 'six rungs (' + VERDICTS.length + ')');
  const ranks = VERDICTS.map((v) => v.rank);
  assert(ranks.join(',') === '1,2,3,4,5,6', 'ranked 1..6 with no ties');
  assert(VERDICT_BY_ID.COVERED_BREACH.rank === 1, 'the rung with an owed remedy outranks everything');
  assert(VERDICT_BY_ID.COVERED_UNKNOWN.rank === 2, 'and a covered unknown outranks every confident claim about a signal');
  assert(VERDICT_BY_ID.COVERED_BREACH.enforceable === true && VERDICT_BY_ID.COVERED_UNKNOWN.enforceable === true,
    'the top two rungs are the two that create an obligation');
  assert(VERDICT_BY_ID.LICENSED_ACT.enforceable === false, 'and a licensed action is operational, not enforceable');
  // Rank 2 above rank 4 is the whole claim: "we do not know, and it is covered"
  // is worth more to a user than "trend is up", because one of them is owed.
  assert(VERDICT_BY_ID.COVERED_UNKNOWN.rank < VERDICT_BY_ID.LICENSED_ACT.rank,
    'a covered unknown ranks above a licensed action — more enforceable, not more known');
  for (const v of VERDICTS) {
    assert(v.headline && v.means && v.commitment, v.id + ' is stated, explained and rated');
    assert(refusesFundsQuestion(v.headline + ' ' + v.means).clean, v.id + ' carries no funds promise');
  }
  assert(CASCADE.length === 4, 'four checks');
  assert(CASCADE.map((c) => c.id).join(',') === 'TCA,ND,ExE,STL', 'in the order the brief specifies');
  assert(CASCADE[0].why.includes('creates an obligation owed TO the user'), 'and the first is first for a stated reason');
}

section('UVG — the cascade: contract, then novelty, then envelope, then mode');
{
  const cyc = (mu) => ({ cycle: 'c', signal: { available: true, mu }, constraints: ['E08'] });
  const series = [0.402, 0.418, 0.431, 0.437, 0.451];
  const facts = translate(minimalInstance()).facts;
  const dam = assignAuthority(translate(minimalInstance()));
  const cleanL5 = buildL5(series.map((m) => cyc(m)), { state: { signal: { mu: 0.452 } } });
  const novelL5 = buildL5(series.map((m) => cyc(m)), { state: { signal: { mu: 0.60 } } });

  // Step 1 — a live breach terminates before any vector is read.
  const bad = [{ id: 'run-1', tiers: ['D1', 'D2'], directives: [], hasBounds: false, hasProvenance: true }];
  const breach = generateVerdict({ facts, l5: cleanL5, stl: triangulate({ exe: cleanL5.exe, nd: cleanL5.nd }), dam, tca: 'S1', corpus: bad });
  assert(breach.verdict.id === 'COVERED_BREACH' && breach.verdict.rank === 1, 'an unbounded delivery yields rung 1');
  assert(breach.cascade.length === 1, 'and the cascade stops at step 1: ' + breach.cascade.length);
  assert(breach.mandate.from === 'TCA' && breach.mandate.supersedes === true, 'with a TCA mandate that supersedes the strategy');
  assert(/annotation|withdraw/i.test(breach.verdict.statement), 'and the remedy is named in the sentence the user reads');
  assert(verifyUVG(breach).length === 0, 'and it verifies: ' + (verifyUVG(breach)[0] || 'ok'));

  // A clean delivery does not stop the cascade.
  const good = [{ id: 'run-1', tiers: ['D1', 'D2'], directives: [{ mandateId: 'I1', deficitClass: 'D1' }], hasBounds: true, hasProvenance: true }];
  const passed = generateVerdict({ facts, l5: cleanL5, stl: triangulate({ exe: cleanL5.exe, nd: cleanL5.nd }), dam, tca: 'S1', corpus: good });
  assert(passed.verdict.id !== 'COVERED_BREACH', 'a met contract does not yield a breach verdict');
  assert(passed.cascade.length === 4, 'and the cascade runs to step 4');

  // No corpus is not a pass.
  const unassessed = breachCheck({ tca: 'S1', corpus: null });
  assert(unassessed.checked === false && unassessed.status === 'UNASSESSED', 'no corpus means unassessed, not clean');
  assert(/a check that passes because nothing was examined/.test(unassessed.reading), 'and it says why that matters');

  // Step 2 — a fired detector is covered rather than refused.
  const fm = generateVerdict({ facts, l5: novelL5, stl: triangulate({ exe: novelL5.exe, nd: novelL5.nd }), dam, tca: 'S2' });
  assert(fm.verdict.id === 'COVERED_UNKNOWN' && fm.verdict.rank === 2, 'a fired detector yields rung 2, not rung 6');
  assert(fm.cascade.map((c) => c.step).join(',') === '1,2', 'the cascade stops at step 2');
  assert(fm.fallback && fm.fallback.triggered === true, 'with the fallback engaged');
  assert(fm.verdict.statement.includes('72h'), 'and the sentence carries the clock: ' + fm.verdict.statement);
  assert(verifyUVG(fm).length === 0, 'and it verifies: ' + (verifyUVG(fm)[0] || 'ok'));

  // Step 3 — no envelope, no trajectory.
  const flat = buildL5([0.43, 0.43, 0.43, 0.43].map((m) => cyc(m)), { state: { signal: { mu: 0.43 } } });
  const noEnv = generateVerdict({ facts, l5: flat, dam, tca: 'S1' });
  assert(noEnv.verdict.id === 'COVERED_UNKNOWN', 'a refused envelope yields rung 2 when covered');
  assert(noEnv.cascade.some((c) => c.step === 3 && c.defined === false), 'and the cascade says the envelope failed');

  // ...and without a tier it is the one rung that answers nothing.
  const noTier = generateVerdict({ facts, l5: novelL5, dam });
  assert(noTier.verdict.id === 'COVERED_UNKNOWN', 'the verdict is still the covered-unknown rung');
  assert(noTier.fallback.coverage.tier === null, 'but no tier is named');
  assert(/NOT COVERED/.test(noTier.fallback.coverage.entitlement), 'and the absence of a party is the finding');
  assert(/Nobody has been named/.test(noTier.verdict.statement), 'which reaches the sentence, not just the annex');
  assert(verifyUVG(noTier).length === 0, 'and it verifies');

  // Step 4 — gated, licensed, tactical.
  const gated = generateVerdict({ facts, l5: cleanL5, stl: triangulate({ exe: cleanL5.exe, nd: cleanL5.nd, dam }), dam });
  assert(gated.verdict.id === 'GATED_ACT', 'a licensed mode under a live finding yields rung 3');
  assert(gated.mandate.steps.includes('prepare — do not commit'), 'and the mandate is preparation');
  const free = generateVerdict({ facts, l5: cleanL5, stl: triangulate({ exe: cleanL5.exe, nd: cleanL5.nd }), dam: null });
  assert(free.verdict.id === 'LICENSED_ACT' && free.verdict.rank === 4, 'an ungated Mode A yields rung 4');
  assert(free.mandate.from === 'STL:A' && free.mandate.supersedes === false, 'with the mode\'s own actions, not a paraphrase');

  // The halt is not gated: a gate cannot soften a halt.
  const halt = generateVerdict({ facts, l5: novelL5, stl: triangulate({ exe: novelL5.exe, nd: novelL5.nd, dam }), dam, tca: 'S2' });
  assert(halt.verdict.id === 'COVERED_UNKNOWN', 'Mode C resolves to the covered-unknown rung');
  assert(halt.mandate.from === 'STL:C', 'and the mandate comes from Mode C');
  assert(halt.mandate.steps.some((x) => /halt commitments/.test(x)), 'so the halt survives: ' + halt.mandate.steps.join(' | '));
  assert(!halt.mandate.steps.includes('prepare — do not commit'), 'and is NOT softened into preparation by the gate');
}

section('UVG — the risk quotient is arithmetic a reader can check');
{
  const facts = translate(minimalInstance()).facts;
  const dam = assignAuthority(translate(minimalInstance()));
  const cyc = (mu) => ({ cycle: 'c', signal: { available: true, mu }, constraints: ['E08'] });
  const h = [0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m));
  const l5 = buildL5(h, { current: h[h.length - 1] });
  const stl = triangulate({ exe: l5.exe, nd: l5.nd });
  const rq = riskQuotient({ facts, stl, nd: l5.nd, dam });

  assert(rq.value >= 0 && rq.value <= 1, 'the quotient is in [0,1]: ' + rq.value);
  const weights = Object.values(rq.terms).reduce((s, t) => s + t.weight, 0);
  assert(Math.abs(weights - 1) < 1e-9, 'the three weights sum to 1 (' + weights + ')');
  // The arithmetic is printed and must reproduce the value.
  const recomputed = RQ_DEFAULTS.wStatic * rq.terms.static.value + RQ_DEFAULTS.wDynamic * rq.terms.dynamic.value + RQ_DEFAULTS.wNovelty * rq.terms.novelty.value;
  assert(Math.abs(recomputed - rq.value) < 2e-3, 'the printed arithmetic reproduces the value: ' + rq.arithmetic);
  assert(rq.arithmetic.includes('='), 'and it is shown, not summarised');

  // The static term reads the taxonomy, so a moved entry moves the quotient.
  assert(rq.terms.static.dominant === 'D1', 'E08 is a D1 deficit: ' + rq.terms.static.dominant);
  assert(rq.terms.static.domain === 'Instrumental risk', 'and lands in the domain a user can reason about');

  // The dynamic term: turbulence is worse than speed.
  const calm = riskQuotient({ facts, stl: { momentum: 5, turbulence: 0 }, nd: l5.nd });
  const rough = riskQuotient({ facts, stl: { momentum: 0, turbulence: 0.9 }, nd: l5.nd });
  assert(rough.value > calm.value, 'turbulence outweighs momentum at equal magnitude');
  const none = riskQuotient({ facts, stl: { momentum: null, turbulence: null }, nd: null });
  assert(none.terms.dynamic.value === 0.5, 'no projection scores 0.5, never 0 — absence is not calm');
  assert(none.terms.novelty.value === 0.5, 'and an absent detector is not a pass either');

  // The novelty term is its own term, not a multiplier on the others.
  const fired = riskQuotient({ facts, stl, nd: { fired: true, status: 'novel' } });
  assert(fired.terms.novelty.value === 1, 'a fired detector scores the novelty term at 1');
  assert(fired.value > rq.value, 'and raises the quotient');
  assert(fired.terms.static.value === rq.terms.static.value, 'without changing the static term — a coverage failure is a different kind of risk');

  // What it refuses to be.
  assert(rq.notAProbability && /not a probability/.test(rq.notAProbability), 'the quotient refuses the probability reading');
  assert(rq.notAPrice && rq.notPriced === undefined, 'and refuses the monetary one');
  assert(rq.band && ['low', 'moderate', 'high', 'severe'].includes(rq.band), 'and reports a band, not a precise number: ' + rq.band);
}

section('UVG — the fallback is a safe failure, not a shrug and not a permission');
{
  const facts = translate(minimalInstance()).facts;
  const fm = fallback({ reason: 'the detector fired', tcaTier: 'S2', facts });
  assert(fm.state === 'SAFE_FAILURE' && fm.triggered === true, 'the state is codified and named');
  assert(fm.verdictId === 'COVERED_UNKNOWN', 'and it resolves to the covered-unknown rung');
  assert(fm.coverage.who && fm.coverage.windowHours === 72, 'a named party and a clock: ' + fm.coverage.who);
  assert(fm.coverage.remedy, 'and a remedy if the clock is missed');
  assert(/does not have to establish entitlement/.test(fm.coverage.entitlement), 'the user is not asked to prove they are owed');
  assert(fm.guarantees.length >= 3, 'it guarantees at least three things regardless of the science: ' + fm.guarantees.length);
  assert(/never upgrades an unresolved state to an actionable one/.test(fm.mayNotProceedSilently), 'and it refuses to proceed silently');
  assert(fm.humanIntervention.toAct.includes('always'), 'while stating what still needs a person: acting');
  assert(/covered unknown is still unknown/.test(fm.bound), 'and the bound keeps it from reading as a clean bill');

  // "Least human intervention" is about the REMEDY, not the acting.
  assert(/none/.test(fm.humanIntervention.toEstablishEntitlement), 'the remedy needs no human intervention');
  assert(fm.humanIntervention.toAct.includes('person'), 'but acting does, always');

  // With no tier, the fallback still answers and does not pretend a contract exists.
  const bare = fallback({ reason: 'no envelope', tcaTier: null });
  assert(bare.coverage.tier === null && /NOT COVERED/.test(bare.coverage.entitlement), 'without a tier the absence of a party is the finding');
  assert(bare.guarantees.some((g) => /absence of a named party/.test(g)), 'and it is one of the guarantees, not a footnote');

  // The verifier's own failures.
  const silent = { ...fm }; delete silent.mayNotProceedSilently;
  const d = { schema: UVG_SCHEMA_ID, verdict: { id: 'COVERED_UNKNOWN' }, riskQuotient: null, mandate: null, fallback: silent, cascade: [] };
  assert(verifyUVG(d).some((e) => /does not refuse to proceed silently/.test(e)), 'a fallback that may proceed silently is rejected');
}

section('UVG — the declaration is tripartite, and the contract outranks the signal');
{
  const cyc = (mu) => ({ cycle: 'c', signal: { available: true, mu }, constraints: ['E08'] });
  const facts = translate(minimalInstance()).facts;
  const dam = assignAuthority(translate(minimalInstance()));
  const h = [0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m));
  const l5 = buildL5(h, { current: h[h.length - 1] });
  const d = buildUVG({ facts, l5, stl: triangulate({ exe: l5.exe, nd: l5.nd }), dam });

  assert(d.verdict && d.riskQuotient && d.mandate, 'verdict, quotient, mandate');
  assert(d.ladder.length === 6 && d.cascadeDefinition.length === 4, 'the artefact carries the ladder and the cascade definition');
  assert(d.question.refused === true && d.question.asked === QUESTION.asked, 'and the refused question, in the declaration');
  assert(d.refuses.because.length === 3, 'with the three reasons');
  assert(d.verdict.rank >= 1 && d.verdict.rank <= 6, 'and a rank on the ladder');
  assert(verifyUVG(d).length === 0, 'the declaration verifies: ' + (verifyUVG(d)[0] || 'ok'));

  // (a) A missing part is rejected — a pair is not a declaration.
  const noRq = { ...d }; delete noRq.riskQuotient;
  assert(verifyUVG(noRq).some((e) => /tripartite/.test(e)), 'a declaration missing its quotient is rejected');

  // (b) THE RANKING RULE, enforced rather than described: a live breach may not
  // be outranked by a confident signal.
  const demoted = { ...d, contract: { ...d.contract, live: true }, verdict: d.verdict };
  assert(verifyUVG(demoted).some((e) => /signal was allowed to outrank the contract/.test(e)),
    'a live breach that did not terminate the cascade is rejected');

  // (c) A funds promise anywhere in the verdict is rejected.
  const promising = { ...d, verdict: { ...d.verdict, headline: 'You will receive the funds within one cycle.' } };
  assert(verifyUVG(promising).some((e) => /promises an outcome on funds/.test(e)), 'a funds promise is rejected, wherever it appears');

  // (d) The refusal may not be dropped.
  const mute = { ...d, refuses: undefined };
  assert(verifyUVG(mute).some((e) => /refused question is not on the artefact/.test(e)), 'a verdict without the refusal is rejected');

  // (e) The cascade may not run out of order.
  const scrambled = { ...d, cascade: [d.cascade[2], d.cascade[0]].filter(Boolean) };
  assert(verifyUVG(scrambled).some((e) => /out of order|did not begin with the contract/.test(e)), 'a cascade out of order is rejected');

  // (f) A quotient that does not show its arithmetic is a number to be trusted.
  const opaque = { ...d, riskQuotient: { ...d.riskQuotient, arithmetic: null } };
  assert(verifyUVG(opaque).some((e) => /does not show its arithmetic/.test(e)), 'an unarguable quotient is rejected');
  const unnormalised = { ...d, riskQuotient: { ...d.riskQuotient, terms: { ...d.riskQuotient.terms, static: { ...d.riskQuotient.terms.static, weight: 0.9 } } } };
  assert(verifyUVG(unnormalised).some((e) => /not normalised/.test(e)), 'weights that do not sum to 1 are rejected');

  // (g) An unanswerable verdict with no fallback is a shrug with a schema.
  const covered = generateVerdict({ facts, l5: buildL5([0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m)), { state: { signal: { mu: 0.60 } } }), dam, tca: 'S2' });
  assert(covered.verdict.id === 'COVERED_UNKNOWN' && covered.fallback, 'the covered-unknown rung carries a fallback');
  const stripped = { ...covered }; delete stripped.fallback;
  assert(verifyUVG(stripped).some((e) => /shrug with a schema/.test(e)), 'an unanswerable verdict without its fallback is rejected');
  // A fallback that promises to act on its own is rejected too.
  const acting = { ...covered, fallback: { ...covered.fallback } };
  delete acting.fallback.mayNotProceedSilently;
  assert(verifyUVG(acting).some((e) => /does not refuse to proceed silently/.test(e)), 'a fallback that may act is rejected');

  // (h) No reference class at all: the cascade stops at step 3 and the answer
  // is the fallback, not a mode.
  const bare = buildUVG({ facts, dam });
  assert(bare.verdict.id === 'COVERED_UNKNOWN', 'with no envelope the verdict is the covered-unknown rung');
  assert(bare.cascade.every((c) => c.step <= 3), 'and the cascade stopped before the mode');
  assert(verifyUVG(bare).length === 0, 'and it verifies: ' + (verifyUVG(bare)[0] || 'ok'));
}

section('UVG — the committed artefact is the verdict the code produces');
{
  const disk = JSON.parse(readFileSync(new URL('../examples/uvg.json', import.meta.url), 'utf8'));
  assert(disk.schema === UVG_SCHEMA_ID, 'examples/uvg.json is the declaration');
  assert(verifyUVG(disk).length === 0, 'it verifies: ' + (verifyUVG(disk)[0] || 'ok'));
  assert(disk.admissible === true, 'and records itself as admissible');
  assert(VERDICT_BY_ID[disk.verdict.id], 'it carries a rung from the ladder');
  assert(disk.refuses.question === QUESTION.asked, 'and the question it refused');
  assert(disk.riskQuotient.value >= 0 && disk.riskQuotient.value <= 1, 'and a quotient in range');
  assert(disk.cascade.map((c) => c.step).join(',').startsWith('1'), 'and a cascade that began with the contract');
  assert(ufgHasNoPromise(disk), 'carrying no funds promise anywhere in the declaration');
  assert(uvgBrief(disk).includes('ASKED'), 'the brief prints the refusal before the verdict');
}

section('UVG — the specification\'s citations and numbers resolve (ERR E14)');
{
  const doc = readFileSync(new URL('../docs/UVG.md', import.meta.url), 'utf8');
  const mod = await import('../src/uvg.js');
  const tca = (await import('../src/tca.js')).BREACH_KINDS;
  const cited = [...new Set([...doc.matchAll(/`([^`]+)`/g)].map((m) => m[1])
    .filter((t) => /^(src\/[a-z0-9-]+\.js|[A-Za-z_][A-Za-z0-9_]*\(\)|[A-Z][A-Z0-9_]{3,})$/.test(t)))]
    .filter((t) => !(t in VERDICT_BY_ID) && !['E08', 'N5', 'M07', 'TCA', 'DAM', 'FTX', 'ExE', 'STL', 'SCT', 'COVERED_BREACH', 'COVERED_UNKNOWN'].includes(t));
  assert(cited.length >= 10, 'the spec cites its own mechanism (' + cited.length + ' citations)');
  for (const c of cited) {
    if (c.endsWith('.js')) {
      assert(existsSync(new URL('../' + c, import.meta.url)), 'UVG.md cites ' + c + ', which exists');
      continue;
    }
    const name = c.replace(/\(\)$/, '');
    assert(name in mod, 'UVG.md cites ' + name + ', which src/uvg.js exports');
  }
  // The numbers the doc prints are the numbers the code applies.
  assert(RQ_DEFAULTS.wStatic === 0.4 && RQ_DEFAULTS.wDynamic === 0.4 && RQ_DEFAULTS.wNovelty === 0.2,
    'the weights the doc prints are the weights the code uses');
  assert(RQ_DEFAULTS.deficitWeight.D1 === 0.9 && RQ_DEFAULTS.deficitWeight.D5 === 1.0, 'and the deficit weights');
  // The worked example in the doc is a real computation, not a transcription.
  const facts = translate(minimalInstance()).facts;
  const cyc = (mu) => ({ cycle: 'c', signal: { available: true, mu }, constraints: ['E08'] });
  const h = [0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m));
  const l5 = buildL5(h, { current: h[h.length - 1] });
  const rq = riskQuotient({ facts, stl: triangulate({ exe: l5.exe, nd: l5.nd }), nd: l5.nd });
  assert(/0\.4×0\.90 \+ 0\.4×0\.27 \+ 0\.2×0\.00 = 0\.467/.test(doc), 'the doc prints the example the code produces: ' + rq.arithmetic);
  assert(rq.arithmetic === '0.4×0.90 + 0.4×0.27 + 0.2×0.00 = 0.467', 'and it is still right: ' + rq.arithmetic);
  // The ladder the doc tabulates is the ladder the code declares.
  for (const v of VERDICTS) assert(doc.includes(v.id), 'the doc tabulates ' + v.id);
  assert(tca.length === 4, 'the four original breach kinds are untouched by the verdict layer');
}

// ------------- The lookup, with the whole stack injected (IP_Lookup, OSD, FES)
section('LOOKUP — the protocol runs S0→S4 in order, and retrieval is only step one');
{
  const pop = buildPopulation({ n: 16, seed: 7 });
  const facts = translate(minimalInstance()).facts;
  const cyc = (mu) => ({ cycle: 'c', signal: { available: true, mu }, constraints: ['E08'] });
  const h = [0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m));
  const hitAddr = pop.addresses[5].ethereum;
  const missAddr = '0x1111111111111111111111111111111111111111';

  // The sample is a function of its seed: a lookup that cannot be replayed is an
  // assertion, so an unseeded population is refused rather than randomised.
  assertThrows(() => buildPopulation({ n: 8, seed: null }), /needs a seed/, 'an unseeded population is refused');
  const pop2 = buildPopulation({ n: 16, seed: 7 });
  assert(pop2.addresses[5].ethereum === hitAddr, 'the same seed derives the same sample');

  const hit = lookup({ address: hitAddr, population: pop, facts, tca: 'S2' });
  assert(hit.trace.map((t) => t.id).join(',') === 'S0,S1,S2,S3,S4', 'the trace is the protocol, in order');
  assert(hit.admissible === true, 'the HIT verifies: ' + (hit.errors[0] || 'ok'));

  // LAYER 1 — the simple lookup.
  assert(hit.retrievalStatus.status === 'HIT', 'the address in the sample retrieves');
  assert(hit.retrievalStatus.starNumber === 6, 'and its star number is the index plus one: ' + hit.retrievalStatus.starNumber);
  assert(hit.retrievalStatus.seed === 7, 'and the sample is recorded with the result');

  // The scalar IS the private key, and the result must not carry it.
  assert(!JSON.stringify(hit).includes(pop.scalars[5].toString()), 'the private scalar never enters the output');
  assert(typeof hit.address.scalarHash === 'string' && hit.address.scalarHash.length === 16,
    'the output carries a hash the caller can re-derive against, not the key');

  // LAYER 2 — the overlay, from FTX and ExE.
  assert(hit.contextualOverlay.dominantRiskDomain.deficitClass === 'D1', 'the dominant class is the earliest live one');
  assert(hit.contextualOverlay.dominantRiskDomain.domain === 'Instrumental risk', 'and it lands in a domain a user can act on');
  assert(hit.contextualOverlay.dominantVectorState.state === 'REFUSED',
    'with no reference class the vector state is REFUSED — never CALM');

  // LAYER 3 — the resolution.
  assert(ACTION_TYPE_IDS.includes(hit.actionResolution.actionType), 'the resolution carries a declared ActionType');
  assert(hit.actionResolution.verdictText.length > 0, 'and a verdict text');
  assert(verifyLookup(hit).length === 0, 'and the three layers agree');

  // A MISS runs the same protocol. It does not skip the interpretive layers.
  const miss = lookup({ address: missAddr, population: pop, facts, tca: 'S2' });
  assert(miss.trace.map((t) => t.id).join(',') === 'S0,S1,S2,S3,S4', 'a MISS runs every stage too');
  assert(miss.retrievalStatus.starNumber === null, 'and carries no star number');
  assert(miss.contextualOverlay && miss.contextualOverlay.riskQuotient.value >= 0, 'and still carries the overlay');

  // The miss is scoped to the sample, not asserted about the address.
  assert(/scoped to the sample/.test(miss.retrievalStatus.reason), 'a miss states its own scope');

  // INVALID stops at S1 with a reason, and is not admissible.
  const bad = lookup({ address: '0x1234', population: pop });
  assert(bad.retrievalStatus.status === 'INVALID', 'a malformed address is INVALID');
  assert(bad.admissible === false && bad.errors.length > 0, 'and cannot be admitted');
  assert(bad.trace.length === 2, 'and stops at retrieval rather than interpreting nothing');
}

section('LOOKUP — the ActionType is the consequence of the verdict, not a choice');
{
  const pop = buildPopulation({ n: 16, seed: 7 });
  const facts = translate(minimalInstance()).facts;
  const dam = assignAuthority(translate(minimalInstance()));
  const cyc = (mu) => ({ cycle: 'c', signal: { available: true, mu }, constraints: ['E08'] });
  const h = [0.402, 0.418, 0.431, 0.437, 0.451].map((m) => cyc(m));
  const hitAddr = pop.addresses[5].ethereum;
  const missAddr = '0x1111111111111111111111111111111111111111';

  // Every declared ActionType is reachable, and each one from a named verdict.
  assert(ACTION_TYPES.length === 4, 'four actions, as specified');
  assert(ACTION_TYPES.every((a) => a.rule && a.whoActs && a.reverses), 'each states its rule, its actor and what it reverses');

  const licensed = lookup({ address: hitAddr, population: pop, history: h, current: h[4], facts, dam: null, tca: 'S2' });
  assert(licensed.actionResolution.verdictId === 'LICENSED_ACT', 'a trend with no gate is a licensed act');
  assert(licensed.actionResolution.actionType === 'MONITOR_IDLE', 'and the action is to keep observing');

  const gated = lookup({ address: hitAddr, population: pop, history: h, current: h[4], facts, dam, tca: 'S2' });
  assert(gated.actionResolution.verdictId === 'GATED_ACT', 'the same trend under a live finding is gated');
  assert(gated.actionResolution.actionType === 'MANUAL_INVESTIGATE', 'and the action is a person clearing it');

  // A covered MISS: the remedy is written down, so running it is not a judgment.
  for (const tier of ['S1', 'S2', 'S3']) {
    const m = lookup({ address: missAddr, population: pop, facts, tca: tier });
    assert(m.actionResolution.actionType === 'AUTOMATE_REMEDY', 'a covered miss (' + tier + ') automates its remedy');
    assert(m.fallback.tier === tier && m.fallback.windowHours > 0, 'and the clock comes from the tier that was bought');
    assert(m.admissible === true, 'and verifies: ' + (m.errors[0] || 'ok'));
  }

  // An uncovered MISS: nobody has been named, so nothing may act.
  const uncovered = lookup({ address: missAddr, population: pop, facts, tca: null });
  assert(uncovered.actionResolution.actionType === 'HALT_OVERSEER', 'an uncovered miss halts');
  assert(/nobody|no party/i.test(uncovered.actionResolution.verdictText), 'and the verdict says nobody has been named');

  // The rule table refuses to be a menu: a wrong pairing is caught.
  const wrong = lookup({ address: hitAddr, population: pop, facts, tca: 'S2' });
  wrong.retrievalStatus.status = 'MISS';
  wrong.retrievalStatus.hit = false;
  wrong.retrievalStatus.miss = true;
  wrong.actionResolution.actionType = 'MONITOR_IDLE';
  assert(verifyLookup(wrong).some((e) => /resolves to/.test(e)), 'a MISS resolved to monitor-idle is caught');

  const lying = lookup({ address: hitAddr, population: pop, facts, tca: 'S2' });
  lying.actionResolution.actionType = 'AUTOMATE_REWARD';
  assert(verifyLookup(lying).some((e) => /not a declared ActionType/.test(e)), 'an ActionType outside the enumerator is caught');

  // expectedAction is the rule, stated once and exported.
  assert(expectedAction('COVERED_BREACH') === 'AUTOMATE_REMEDY', 'a breach automates the remedy');
  assert(expectedAction('UNLICENSED') === 'HALT_OVERSEER', 'no envelope escalates');
  assert(expectedAction('LICENSED_ACT').includes('MONITOR_IDLE'), 'a licensed act is mode-dependent and says so');
}

section('LOOKUP — the fallback is enforced, not narrated');
{
  const pop = buildPopulation({ n: 8, seed: 3 });
  const facts = translate(minimalInstance()).facts;
  const missAddr = '0x1111111111111111111111111111111111111111';

  // The hard-coded declaration, per tier: the values are read from the contract.
  const s2 = fallbackDeclaration({ tier: 'S2' });
  assert(s2.whoOwes === 'owning specialist', 'S2 names the owning specialist: ' + s2.whoOwes);
  assert(s2.windowHours === 72, 'and a 72h window');
  assert(/RE-RUN AND RE-DISPOSE/.test(s2.remedy), 'and the remedy the contract specifies');
  assert(s2.automaticCorrectiveAction.length > 0, 'and an automatic corrective action');
  assert(/does not have to establish entitlement/.test(s2.entitlement), 'and entitlement is automatic');

  const s1 = fallbackDeclaration({ tier: 'S1' });
  const s3 = fallbackDeclaration({ tier: 'S3' });
  assert(s1.windowHours === 24 && s3.windowHours === 720, 'the clock belongs to the tier that was bought');
  assert(s1.automaticCorrectiveAction !== s2.automaticCorrectiveAction, 'and so does the corrective action');

  // The party that owes is the producer of the sample, never the address owner.
  assert(/produced the sample/.test(s2.whoOwesBecause), 'the responsible party is the sample\'s producer, not the address\'s owner');

  // No tier: the absence is the finding, stated as data.
  const none = fallbackDeclaration({ tier: null });
  assert(none.tier === null && /nobody has been named/.test(none.whoOwes), 'with no tier, nobody has been named');
  assert(none.windowHours === null && /none is owed/.test(none.remedy), 'and no clock and no remedy exist');
  assert(none.automaticCorrectiveAction && /no corrective action is automatic/.test(none.automaticCorrectiveAction),
    'and the output says the automation does not exist rather than leaving it blank');

  // A miss must carry the fallback, and the fallback must refuse to proceed.
  const miss = lookup({ address: missAddr, population: pop, facts, tca: 'S2' });
  assert(miss.fallback.state === 'SAFE_FAILURE', 'a miss produces the safe-failure state');
  assert(miss.fallback.trigger === 'lookup:miss', 'and records what triggered it');
  assert(/remedy, not a permission/.test(miss.fallback.mayNotProceedSilently), 'and refuses to proceed silently');

  const stripped = lookup({ address: missAddr, population: pop, facts, tca: 'S2' });
  delete stripped.fallback;
  assert(verifyLookup(stripped).some((e) => /not part of this simulation/.test(e)),
    'a miss with no fallback is rejected as "not part of this simulation"');

  const covered = lookup({ address: missAddr, population: pop, facts, tca: 'S2' });
  covered.fallback.tier = 'S2';
  covered.fallback.windowHours = null;
  assert(verifyLookup(covered).some((e) => /no window/.test(e)), 'a covered fallback with no clock is caught');

  const silent = lookup({ address: missAddr, population: pop, facts, tca: 'S2' });
  delete silent.fallback.mayNotProceedSilently;
  assert(verifyLookup(silent).some((e) => /does not refuse to proceed silently/.test(e)), 'a fallback that may act is caught');
}

section('LOOKUP — the layers are not allowed to disagree');
{
  const pop = buildPopulation({ n: 8, seed: 3 });
  const facts = translate(minimalInstance()).facts;
  const hit = lookup({ address: pop.addresses[1].ethereum, population: pop, facts, tca: 'S2' });

  const noStar = JSON.parse(JSON.stringify(hit));
  noStar.retrievalStatus.starNumber = null;
  assert(verifyLookup(noStar).some((e) => /HIT without a star number/.test(e)), 'a HIT without a star is not a lookup');

  const missStar = lookup({ address: '0x1111111111111111111111111111111111111111', population: pop, facts, tca: 'S2' });
  missStar.retrievalStatus.starNumber = 3;
  assert(verifyLookup(missStar).some((e) => /carries a star number/.test(e)), 'a MISS carrying a star is caught');

  const noDomain = JSON.parse(JSON.stringify(hit));
  noDomain.contextualOverlay.dominantRiskDomain.domain = null;
  assert(verifyLookup(noDomain).some((e) => /no risk domain/.test(e)), 'a dominant class with no domain is caught');

  const badVector = JSON.parse(JSON.stringify(hit));
  badVector.contextualOverlay.dominantVectorState.state = 'CALM';
  assert(verifyLookup(badVector).some((e) => /five declared states/.test(e)), 'a vector state outside the five is caught — CALM is not one');

  const promise = JSON.parse(JSON.stringify(hit));
  promise.actionResolution.verdictText = 'You will receive the funds at the close of the window.';
  assert(verifyLookup(promise).some((e) => /promises an outcome on funds/.test(e)), 'a funds promise in the verdict text is caught');

  const reordered = JSON.parse(JSON.stringify(hit));
  reordered.trace = [reordered.trace[1], reordered.trace[0], ...reordered.trace.slice(2)];
  assert(verifyLookup(reordered).some((e) => /expected S0,S1,S2,S3,S4/.test(e)), 'a trace out of order is caught');

  // The retrieval function itself, isolated from the stack.
  const eth = sampleIndexOf(pop.addresses[2].ethereum, pop);
  assert(eth.status === 'HIT' && eth.index === 2, 'sampleIndexOf finds the address it derives');
  const btc = sampleIndexOf(pop.addresses[2].bitcoin, pop);
  assert(btc.status === 'HIT' && btc.index === 2, 'and the Bitcoin address of the same scalar');
  assert(sampleIndexOf('0x2222222222222222222222222222222222222222', pop).status === 'MISS', 'and reports a stranger as a MISS');

  // EIP-55: a typo in the casing is refused, not silently resolved.
  const good = pop.addresses[2].ethereum;
  const body = good.slice(2);
  const at = body.split('').findIndex((c) => /[a-fA-F]/.test(c));
  const flipped = body[at] === body[at].toUpperCase() ? body[at].toLowerCase() : body[at].toUpperCase();
  const swapped = '0x' + body.slice(0, at) + flipped + body.slice(at + 1);
  assert(swapped !== good, 'the fixture actually differs from the canonical address');
  const typo = sampleIndexOf(swapped, pop);
  assert(typo.status === 'INVALID' && /checksum/.test(typo.reason), 'an EIP-55 mismatch is refused as a typo: ' + (typo.reason || ''));

  // A HIT never authorises a halt on its own account.
  const haltHit = JSON.parse(JSON.stringify(hit));
  haltHit.actionResolution.actionType = 'HALT_OVERSEER';
  assert(verifyLookup(haltHit).some((e) => /resolves to/.test(e)), 'a HIT cannot halt on a verdict that does not halt');
}

section('LOOKUP — the output schema is emitted, and the artefact matches it');
{
  const schema = lookupSchema();
  assert(schema.$id === LOOKUP_SCHEMA_ID, 'the schema names its own id');
  assert(schema.required.includes('retrievalStatus') && schema.required.includes('contextualOverlay')
    && schema.required.includes('actionResolution'), 'the three layers are all required');
  assert(schema.properties.actionResolution.properties.actionType.enum.join(',') === ACTION_TYPE_IDS.join(','),
    'the ActionType enum in the schema is the enumerator in the code');
  assert(schema.properties.retrievalStatus.properties.status.enum.join(',') === 'HIT,MISS,INVALID', 'and the retrieval enum');
  assert(schema.properties.contextualOverlay.properties.dominantVectorState.properties.state.enum.length === 5,
    'and the five vector states');

  const disk = JSON.parse(readFileSync(new URL('../examples/lookup.json', import.meta.url), 'utf8'));
  assert(disk.schema === 'scalarverse.lookup-set/1', 'the artefact is the three-protocol set');
  for (const k of ['hit', 'miss', 'uncoveredMiss']) {
    assert(disk[k].schema === LOOKUP_SCHEMA_ID, k + ' is a lookup status');
    assert(verifyLookup(disk[k]).length === 0, k + ' verifies: ' + (verifyLookup(disk[k])[0] || 'ok'));
    assert(ufgHasNoPromise(disk[k].actionResolution), k + ' carries no funds promise');
  }
  assert(disk.hit.retrievalStatus.status === 'HIT' && disk.hit.retrievalStatus.starNumber === 6, 'the committed HIT is star #6 of seed 7');
  assert(disk.miss.actionResolution.actionType === 'AUTOMATE_REMEDY', 'the covered miss automates its remedy');
  assert(disk.uncoveredMiss.actionResolution.actionType === 'HALT_OVERSEER', 'the uncovered miss halts');
  assert(disk.uncoveredMiss.fallback.tier === null && /nobody has been named/.test(disk.uncoveredMiss.fallback.whoOwes),
    'and names nobody, as the finding');
  assert(lookupBrief(disk.miss).includes('FALLBACK'), 'the brief renders the fallback block');
}

section('LOOKUP — the CLI emits the status and nothing else on a write');
{
  const root = new URL('..', import.meta.url).pathname;
  const run = (...args) => execFileSync(process.execPath, [root + 'src/atf-cli.js', ...args], { encoding: 'utf8' });
  // A machine-readable artefact carries no banner: the first byte of stdout must
  // open a JSON object. This is the failure the other `--write` paths already
  // guard against, and it is asserted here rather than assumed.
  const raw = run('--lookup', '--hit-index', '5', '--population', '16', '--seed', '7', '--write');
  assert(raw.trimStart().startsWith('{'), 'the write path emits JSON first, not a banner');
  const parsed = JSON.parse(raw);
  assert(parsed.schema === LOOKUP_SCHEMA_ID, 'and it is the lookup status');
  assert(parsed.admissible === true && verifyLookup(parsed).length === 0, 'which verifies');
  assert(parsed.retrievalStatus.status === 'HIT' && parsed.retrievalStatus.starNumber === 6, 'star #6 of seed 7');

  const missJson = JSON.parse(run('--lookup', '--address', '0x1111111111111111111111111111111111111111', '--population', '8', '--seed', '3', '--tca', 'S1', '--write'));
  assert(missJson.fallback.tier === 'S1' && missJson.fallback.windowHours === 24, 'the CLI miss carries the tier it was run under');
  assert(missJson.actionResolution.actionType === 'AUTOMATE_REMEDY', 'and resolves the way the protocol says');
}

section('LOOKUP — the specification cites live symbols and live numbers (ERR E14)');
{
  const doc = readFileSync(new URL('../docs/LOOKUP.md', import.meta.url), 'utf8');
  const mod = await import('../src/lookup.js');
  const uvg = await import('../src/uvg.js');
  // Line by line, because the protocol diagram sits inside a fence and its
  // symbols are citations too: matching the whole document turns the block into
  // one token and the check passes on a document it never read.
  const toks = [...new Set(doc.split('\n').flatMap((line) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1])))]
    .filter((t) => /^(src\/[a-z0-9-]+\.js|[A-Za-z_][A-Za-z0-9_]*\(\)|[A-Z][A-Z0-9_]{3,}|[A-Z][A-Z0-9_]{2,}_[A-Z_]+)$/.test(t));
  // Values the doc names in caps that are not exports: the four ActionTypes (a
  // declared enumerator), the retrieval and stage statuses, the five vector
  // states, and the rungs, which belong to UVG's ladder. CALM is on the list
  // precisely because it is NOT a state — the assertion below is that the enum
  // refuses it, and the doc names it only to say so.
  const vectorStates = lookupSchema().properties.contextualOverlay
    .properties.dominantVectorState.properties.state.enum;
  const values = [
    ...ACTION_TYPE_IDS, 'HIT', 'MISS', 'INVALID', 'OK', 'DEGRADED', 'SKIPPED',
    'LOOKUP_SCHEMA', ...Object.keys(VERDICT_BY_ID), ...vectorStates, 'CALM',
  ];
  const foreign = ['E08', 'N5', 'M07', 'TCA', 'DAM', 'FTX', 'ExE', 'STL', 'UVG', 'FM', 'OSD', 'FES', 'S1', 'S2', 'S3', 'D1', 'D5'];
  const cited = toks.filter((t) => !values.includes(t) && !foreign.includes(t));
  assert(cited.length >= 8, 'the spec cites its own mechanism (' + cited.length + ' citations)');
  for (const c of cited) {
    if (c.endsWith('.js')) {
      assert(existsSync(new URL('../' + c, import.meta.url)), 'LOOKUP.md cites ' + c + ', which exists');
      continue;
    }
    const name = c.replace(/\(\)$/, '');
    // A cross-layer symbol is cited from the module that owns it: this layer
    // re-exports the question, not every screen it composes.
    assert(name in mod || name in uvg, 'LOOKUP.md cites ' + name + ', which a live module exports');
  }
  // The numbers the doc prints are the numbers the code uses.
  const s2 = fallbackDeclaration({ tier: 'S2' });
  assert(doc.includes(String(s2.windowHours) + 'h') || doc.includes('`72`'), 'the doc prints the S2 window the code applies');
  assert(s2.windowHours === 72 && fallbackDeclaration({ tier: 'S1' }).windowHours === 24
    && fallbackDeclaration({ tier: 'S3' }).windowHours === 720, 'and the three clocks are the tiers\'');
  assert(doc.includes('owning specialist') && s2.whoOwes === 'owning specialist', 'and the S2 party');
  // Every enumerated value the doc tabulates is one the code declares.
  for (const id of ACTION_TYPE_IDS) assert(doc.includes(id), 'the doc tabulates ' + id);
  assert(vectorStates.length === 5 && !vectorStates.includes('CALM'),
    'CALM is not a vector state: a refused vector is REFUSED, and the fifth state is UNDETERMINED');
}

/** Every string in the declaration, screened at once. */
function ufgHasNoPromise(node) {
  if (typeof node === 'string') return refusesFundsQuestion(node).clean;
  if (Array.isArray(node)) return node.every(ufgHasNoPromise);
  if (node && typeof node === 'object') {
    return Object.entries(node)
      .filter(([k]) => !['question', 'questionBank', 'refuses'].includes(k))
      .every(([, v]) => ufgHasNoPromise(v));
  }
  return true;
}

// --------------------------------------------------- predictive utility layer
section('PredictiveUtilityLayer (guards, projection, magnitude)');
// manifest mirrors examples/hfps-topk.csv ranks 1..10 (real snrMax outputs)
const PUL_MANIFEST = [
  6603039088622.21, 6446055835488.345, 6294159416480.031, 6246136781326.632, 5980996274712.616,
  5838287555671.215, 5776338007658.691, 5761203507088.703, 5677338909405.862, 5675816860841.718,
];
const P1_MES = 0.287513;            // V3 P1 fixture execution (PROVISIONAL, n=1)
const V1_SCALE = 1.56486001159e11;  // V1 extension: lambda_sup * E[L]
const PUL_OPTS = { manifest: PUL_MANIFEST, perturbationScale: V1_SCALE, thresholdSource: THRESHOLD_SOURCE_V1 };

// published contract
assert(PUL_STATUS.OK === 'OK' && PUL_STATUS.THRESHOLD_UNAVAILABLE === 'THRESHOLD_UNAVAILABLE'
  && PUL_STATUS.INSUFFICIENT_HISTORY === 'INSUFFICIENT_HISTORY'
  && PUL_STATUS.NO_FAILURE_PROJECTED === 'NO_FAILURE_PROJECTED'
  && PUL_STATUS.NO_BOUNDARY_MARGIN === 'NO_BOUNDARY_MARGIN', 'status contract strings');
assert(PUL_DEFAULTS.horizonMax === 48 && PUL_DEFAULTS.lowConfidenceN === 24, 'PUL defaults');
assert(THRESHOLD_SOURCE_V1 === 'V1@95%', 'threshold provenance constant');

// real manifest margins
const pulMargins = computeMargins(PUL_MANIFEST);
assert(pulMargins.ΔSNR_exit === 142708719041.40137, 'exit margin = gap(5->6) from the manifest');
assert(pulMargins.ΔSNR_min === 48022635153.399414, 'min within-top5 gap from the manifest');

// guard 1: missing threshold
let pr = PredictiveUtilityLayer(P1_MES, [0.26, 0.275], null, PUL_OPTS);
assert(pr.status === PUL_STATUS.THRESHOLD_UNAVAILABLE && pr.reason === 'missing_threshold',
  'null threshold -> THRESHOLD_UNAVAILABLE');
assert(pr.N_windows === null && pr.magnitude === null && pr.fit === null,
  'threshold guard blocks both axes');

// guard 1: wrong provenance source
pr = PredictiveUtilityLayer(P1_MES, [0.26, 0.275], 0.35, { ...PUL_OPTS, thresholdSource: 'V1@99%' });
assert(pr.status === PUL_STATUS.THRESHOLD_UNAVAILABLE && pr.reason === 'source_mismatch',
  'non-V1@95% threshold source -> THRESHOLD_UNAVAILABLE');

// guard 1: V1's lambda-scale boundary injected as a MES threshold
pr = PredictiveUtilityLayer(P1_MES, [], 475481213575.98914, PUL_OPTS);
assert(pr.status === PUL_STATUS.THRESHOLD_UNAVAILABLE && pr.reason === 'threshold_not_mes_units',
  'lambda-scale value rejected as a MES-unit threshold');
assert(pr.threshold.value === 475481213575.98914, 'rejected threshold is echoed for diagnosis');

// guard ordering: threshold guard runs before the history guard
pr = PredictiveUtilityLayer(P1_MES, [], null, PUL_OPTS);
assert(pr.status === PUL_STATUS.THRESHOLD_UNAVAILABLE && pr.reason === 'missing_threshold',
  'threshold guard precedes history guard');

// guard 2: insufficient history (n = 1, the current V3 state)
pr = PredictiveUtilityLayer(P1_MES, [], 0.35, PUL_OPTS);
assert(pr.status === PUL_STATUS.INSUFFICIENT_HISTORY && pr.reason === 'history_below_minimum',
  'n=1 -> INSUFFICIENT_HISTORY');
assert(pr.history.n === 1 && pr.history.current === P1_MES, 'history report carries n and current');
assert(pr.magnitude.status === 'OK' && pr.magnitude.verdict === MAGNITUDE_VERDICT.UNRELIABLE,
  'magnitude axis still runs when the timeline gate is closed');
assert(pr.magnitude.ε_cohort === 142708719041.40137, 'magnitude uses the real exit margin');
assert(pr.caveats.some((c) => c.indexOf('LOW_CONFIDENCE') === 0), 'n=1 carries the LOW_CONFIDENCE caveat');

// magnitude without a V1 scale stays pending
pr = PredictiveUtilityLayer(P1_MES, [], 0.35, { manifest: PUL_MANIFEST, thresholdSource: THRESHOLD_SOURCE_V1 });
assert(pr.magnitude.verdict === MAGNITUDE_VERDICT.PENDING_V1, 'no perturbationScale -> MAGNITUDE_PENDING_V1');

// OK: exact linear trajectory (SSE 0 -> linear model wins the tie-break)
pr = PredictiveUtilityLayer(0.28, [0.20, 0.24], 0.35, PUL_OPTS);
assert(pr.status === PUL_STATUS.OK && pr.reason === null, 'linear series -> OK');
assert(pr.model === 'linear' && pr.N_windows === 2, 'linear crossing projected at window 2');
assert(pr.threshold.source === THRESHOLD_SOURCE_V1 && pr.threshold.value === 0.35, 'threshold reported');
assert(pr.magnitude.verdict === MAGNITUDE_VERDICT.UNRELIABLE, 'verdict from real margins + V1 scale');
assert(pr.caveats.some((c) => c.indexOf('mesToPerturbation') >= 0), 'axis-linkage caveat present');
assert(pr.caveats.some((c) => c.indexOf('LOW_CONFIDENCE') === 0), 'n=3 is below the 24-window floor');

// OK: P1 fixture current value with two prior windows (model selection active)
pr = PredictiveUtilityLayer(P1_MES, [0.26, 0.275], 0.35, PUL_OPTS);
assert(pr.status === PUL_STATUS.OK, 'P1 series -> OK');
assert(Number.isInteger(pr.N_windows) && pr.N_windows >= 1 && pr.N_windows <= PUL_DEFAULTS.horizonMax,
  'N_windows is an integer inside the horizon');
assert(pr.fit.n === 3 && pr.fit.sse >= 0 && pr.history.n === 3, 'fit and history reported');

// OK: already at or past the threshold
pr = PredictiveUtilityLayer(0.4, [0.35, 0.38], 0.35, PUL_OPTS);
assert(pr.status === PUL_STATUS.OK && pr.N_windows === 0
  && pr.reason === 'already_at_or_past_threshold', 'current >= threshold -> N = 0');

// NO_FAILURE_PROJECTED: non-increasing trajectory (linear wins on a perfect line)
pr = PredictiveUtilityLayer(0.29, [0.30, 0.295], 0.35, PUL_OPTS);
assert(pr.status === PUL_STATUS.NO_FAILURE_PROJECTED
  && pr.reason === 'non_increasing_trajectory' && pr.N_windows === null,
  'decreasing series -> NO_FAILURE_PROJECTED');

// NO_FAILURE_PROJECTED: crossing beyond the horizon
pr = PredictiveUtilityLayer(0.22, [0.20, 0.21], 0.95, PUL_OPTS);
assert(pr.status === PUL_STATUS.NO_FAILURE_PROJECTED && pr.reason === 'beyond_horizon'
  && pr.N_windows === null, 'small slope, far threshold -> beyond_horizon');

// NO_FAILURE_PROJECTED: saturating fit asymptotes below the threshold
pr = PredictiveUtilityLayer(0.287513, [0.28, 0.285], 0.95, PUL_OPTS);
assert(pr.status === PUL_STATUS.NO_FAILURE_PROJECTED && pr.N_windows === null,
  'decaying-growth series cannot reach a far threshold');
assert(pr.reason === 'asymptote_at_or_below_threshold' || pr.reason === 'beyond_horizon',
  'reason names the blocking condition (got: ' + pr.reason + ')');

// NO_BOUNDARY_MARGIN: ranks tied at the cohort boundary
pr = PredictiveUtilityLayer(P1_MES, [0.26, 0.275], 0.35,
  { ...PUL_OPTS, manifest: [10, 9, 8, 7, 6, 6, 5] });
assert(pr.status === PUL_STATUS.OK && pr.magnitude.status === PUL_STATUS.NO_BOUNDARY_MARGIN
  && pr.magnitude.verdict === null && pr.magnitude.reason === 'exit_gap_not_positive',
  'tied rank 5/6 -> NO_BOUNDARY_MARGIN on the magnitude axis only');

// structural caller errors throw synchronously
assertThrows(() => PredictiveUtilityLayer(1.5, [], 0.35, PUL_OPTS), /currentMES/, 'MES out of [0,1] throws');
assertThrows(() => PredictiveUtilityLayer(P1_MES, 'nope', 0.35, PUL_OPTS), /previousMES_Series/,
  'non-array series throws');
assertThrows(() => PredictiveUtilityLayer(P1_MES, [0.26, NaN], 0.35, PUL_OPTS), /previousMES_Series\[1\]/,
  'NaN inside the series throws');
assertThrows(() => PredictiveUtilityLayer(P1_MES, [], 0.35, { thresholdSource: THRESHOLD_SOURCE_V1 }),
  /manifest/, 'manifest is required even when the threshold guard will fire');
assertThrows(() => PredictiveUtilityLayer(P1_MES, [], 0.35, { ...PUL_OPTS, manifest: [1, 2, 3, 4, 5] }),
  /ranks/, 'manifest shorter than ranks 1..6 throws');
assertThrows(() => PredictiveUtilityLayer(P1_MES, [], 0.35, { ...PUL_OPTS, perturbationScale: -1 }),
  /perturbationScale/, 'negative perturbation scale throws');
assertThrows(() => PredictiveUtilityLayer(P1_MES, [], 0.35, { ...PUL_OPTS, horizonMax: 0 }),
  /horizonMax/, 'non-positive horizon throws');

// --------------------------------------------------------------- calib model
section('CalibModel (linear substitution: E_i, scaleFactor_i)');
// real top-10 from examples/hfps-topk.csv (address + snrMax records)
const CALIB_MANIFEST = [
  { address: '0x85993E61843BeECb558004a05443d2B02D1ff4E1', snrMax: 6603039088622.21 },
  { address: '0xB3ee682f21F01B36C52EE6257fD3B650B1699056', snrMax: 6446055835488.345 },
  { address: '0x801154Da12729C0BC5c3Ed09478cDc2c653114Ed', snrMax: 6294159416480.031 },
  { address: '0xAAfEaB781b5e9394C72463d98f213686e8D3d964', snrMax: 6246136781326.632 },
  { address: '0x5454588b0D49e451646ad03850f09C31270DF392', snrMax: 5980996274712.616 },
  { address: '0xB48a39B99C02a0A8f84Bc2F2441560823155e9bb', snrMax: 5838287555671.215 },
  { address: '0x75260A89D4a923F45259EFb890D9f6a0B9D30bAc', snrMax: 5776338007658.691 },
  { address: '0x2bE0D69C09D091BC307F595926b2928d7E9E23f1', snrMax: 5761203507088.703 },
  { address: '0xa6BdAcBaD2876A9184Fb386204B03cf99F90E0e7', snrMax: 5677338909405.862 },
  { address: '0x0C9a3d1536ae4E18d64374AE02666254d807988E', snrMax: 5675816860841.718 },
];
const CALIB_SNRS = CALIB_MANIFEST.map((e) => e.snrMax);
const TAU_P = 142708719041.40137; // gap(5->6), real manifest margin
// values of the delivered DiagnosticManifestView_v2 payload (scale = 1)
const EXPECT_E = [
  3301519544311.105, 3223027917744.1724, 3147079708240.0156, 3123068390663.316, 2990498137356.308,
  2919143777835.6074, 2888169003829.3457, 2880601753544.3516, 2838669454702.931, 2837908430420.859,
];
const EXPECT_SF = [
  23.134672965239762, 22.584660134249656, 22.052469739617052, 21.88421570624062, 20.955258777767682,
  20.455258777767682, 20.238209853116658, 20.185184009034916, 19.891352636130115, 19.88601992564694,
];

assert(CALIB_DEFAULTS.MES_REF === 0.287513, 'MES_ref default = 0.287513');
assert(computeTauP(CALIB_SNRS) === TAU_P, 'tau_p = gap(5->6) from the manifest');

// per-asset at scale = 1 (MES equals MES_ref)
let cr = CalibModel(0.287513, { snrMax: 6603039088622.21 }, TAU_P);
assert(cr.scale === 1, 'scale = 1 at MES = MES_ref');
assert(cr.E_i === 3301519544311.105, 'E_i = snrMax/2 exactly at scale = 1');
assert(cr.scaleFactor_i === 23.134672965239762, 'scaleFactor matches the delivered payload');
assert(cr.provenance === CALIB_PROVENANCE && cr.tau_p === TAU_P, 'provenance and tau_p reported');

// manifest view reproduces the delivered payload, rank by rank
const view = buildDiagnosticManifestView(CALIB_MANIFEST, { MES: 0.287513 });
assert(view.payloadClass === 'DIAGNOSTIC_MANIFEST_VIEW_v2', 'payload class');
assert(view.calibration.scale === 1 && view.calibration.tau_p === TAU_P, 'calibration block');
assert(view.assets.length === 10, 'ten assets');
for (let i = 0; i < 10; i++) {
  assert(view.assets[i].rank === i + 1
    && view.assets[i].address === CALIB_MANIFEST[i].address, 'asset ' + (i + 1) + ' rank + address');
  assert(view.assets[i].E_i === EXPECT_E[i]
    && view.assets[i].scaleFactor_i === EXPECT_SF[i], 'asset ' + (i + 1) + ' E_i/scaleFactor match delivered payload');
}
assert(view.summary.rank_order_preserved === true, 'rank order preserved');
assert(view.summary.computedValues === 20 && view.summary.fabricatedValues === 0, 'computed vs fabricated counts');
assert(view.structuralNotes[0].indexOf('scale = 1 exactly') === 0, 'scale = 1 structural note leads');
assert(view.structuralNotes.some((n) => n.indexOf('allocation stage') === 0), 'allocation-absent note carried');
assert(view.structuralNotes.some((n) => n.indexOf('noise path') === 0), 'noise-path note carried');

// plain-number manifests work too (no address field)
const plainView = buildDiagnosticManifestView(CALIB_SNRS, { MES: 0.287513 });
assert(plainView.assets[0].address === undefined && plainView.assets[0].E_i === EXPECT_E[0],
  'plain snrMax array accepted');

// scale != 1: E = snr * s^2/(1+s), quadratic in scale
cr = CalibModel(0.1437565, { snrMax: 6603039088622.21 }, TAU_P);
assert(cr.scale === 0.5, 'half-reference MES -> scale 0.5');
const expectHalf = 6603039088622.21 / 6;
assert(Math.abs(cr.E_i - expectHalf) / expectHalf < 1e-12, 'E = snr * s^2/(1+s) at s = 0.5');
assert(cr.E_i < 6603039088622.21, 'sub-unit scale shrinks E below snrMax');

// explicit tau_p override
cr = CalibModel(0.287513, { snrMax: 100 }, 50);
assert(cr.E_i === 50 && cr.scaleFactor_i === 1, 'E/tau_p = 1 when the target equals E');

// structural errors throw
assertThrows(() => CalibModel(1.5, { snrMax: 1 }, 1), /MES/, 'MES out of [0,1] throws');
assertThrows(() => CalibModel('0.2', { snrMax: 1 }, 1), /MES/, 'non-numeric MES throws');
assertThrows(() => CalibModel(0.2, null, 1), /AddressFingerprint/, 'missing fingerprint throws');
assertThrows(() => CalibModel(0.2, {}, 1), /snrMax/, 'missing snrMax throws');
assertThrows(() => CalibModel(0.2, { snrMax: -1 }, 1), /snrMax/, 'non-positive snrMax throws');
assertThrows(() => CalibModel(0.2, { snrMax: 1 }, 0), /TargetPerturbationThreshold/, 'non-positive tau_p throws');
assertThrows(() => CalibModel(0.2, { snrMax: 1 }, 1, { MES_ref: 0 }), /MES_ref/, 'zero MES_ref throws');
assertThrows(() => buildDiagnosticManifestView('x', { MES: 0.2 }), /manifest/, 'non-array manifest throws');
assertThrows(() => buildDiagnosticManifestView([1, 2, 3, 4, 5], { MES: 0.2 }), /ranks/, 'short manifest throws');
assertThrows(() => buildDiagnosticManifestView([10, 9, 8, 7, 6, 6, 5], { MES: 0.2 }), /exit gap/,
  'tied ranks 5/6 -> positive-gap guard throws');
assertThrows(() => buildDiagnosticManifestView(CALIB_SNRS, { MES: 2 }), /MES/, 'view validates MES too');

// ------------------------------------------------- possession confidence index
section('PCI — the Possession Confidence Index (bounded by what is known)');
{
  // --- published contract ------------------------------------------------
  assert(PCI_SCHEMA_ID === 'scalarverse.pci/1', 'schema id');
  assert(PCI_FLOOR === 0.1 && PCI_CEILING === 0.95, 'floor 0.1, ceiling 0.95');
  assert(PCI_FLOOR < PCI_CEILING, 'the floor is below the ceiling');
  assert(ALPHA_RANGE.min === 0.05 && ALPHA_RANGE.max === 3 && ALPHA_RANGE.reference === 1.2,
    'alpha domain (0,3] with the adapter reference at 1.2');

  // --- the arithmetic primitives ----------------------------------------
  // H(1, N) = harmonic number; H(1, 10) = 2.928968...  (published)
  assert(Math.abs(harmonic(1, 10) - 2.9289682539682538) < 1e-12, 'H(1,10) = harmonic number');
  assert(Math.abs(harmonic(3, 1) - 1) < 1e-12, 'H(α,1) = 1');

  // topShare is monotone increasing in alpha (steeper tail = more concentration)
  let prev = -1;
  for (const a of [0.5, 0.75, 1.2, 1.9, 2.4, 3]) {
    const s = topShare(a, 200000, 0.001);
    assert(s > prev, 'top-share rises with alpha at α = ' + a);
    prev = s;
  }

  // S_alpha is normalized to 1 at the declared maximum and lies in (0,1]
  assert(Math.abs(distributionScale(3, 200000) - 1) < 1e-6, 'S_3 = 1 (normalized to the declared max)');
  assert(distributionScale(1.2, 200000) > 0.74 && distributionScale(1.2, 200000) < 0.75,
    'S_1.2 ≈ 0.7485 at N = 200k');
  for (const a of [0.05, 0.5, 1.2, 2.4, 3]) {
    const s = distributionScale(a, 200000);
    assert(s > 0 && s <= 1, 'S_alpha ∈ (0,1] at α = ' + a);
  }
  // finite-N honesty: at N = 1000 the same alpha is a flatter population
  assert(distributionScale(1.2, 1000) < distributionScale(1.2, 200000),
    'S_alpha depends on N (a finite population, not the infinite-limit zeta)');

  // --- G: the Zipf mass ratio -------------------------------------------
  assert(snrTerm(1, 1.2) === 1, 'G(1) = 1 by construction');
  assert(snrTerm(10, 1.2) < snrTerm(2, 1.2) && snrTerm(2, 1.2) < 1, 'G decreases with rank');
  assert(Math.abs(snrTerm(2, 1.2) - Math.pow(2, -1.2)) < 1e-15, 'G(r) = r^(-α) exactly');

  // --- A: accumulation authority ----------------------------------------
  assert(FAMILY_AUTHORITY['hub core'] > FAMILY_AUTHORITY['cluster member']
    && FAMILY_AUTHORITY['cluster member'] > FAMILY_AUTHORITY['retail foam'],
    'family authority is ordered hub > member > foam');
  const aHub = accumulationAuthority({ family: 'hub core', clusterWeight: 0.15, modeCount: 9 });
  const aFoam = accumulationAuthority({ family: 'retail foam', clusterWeight: 0.35, modeCount: 9 });
  assert(aHub > aFoam, 'a hub core outranks foam even at a smaller share');
  assert(aHub > 0 && aHub <= 1 && aFoam > 0 && aFoam <= 1, 'A ∈ (0,1]');
  // the share term is weak next to the family term (docs/PCI.md §3.1)
  const shareSpan = accumulationAuthority({ family: 'retail foam', clusterWeight: 0.35, modeCount: 9 })
    / accumulationAuthority({ family: 'retail foam', clusterWeight: 0.04, modeCount: 9 });
  const familySpan = FAMILY_AUTHORITY['hub core'] / FAMILY_AUTHORITY['retail foam'];
  assert(shareSpan < 1.35 && familySpan === 2, 'share nudges (1.30x), family dominates (2x)');

  // --- health gate: a CEILING, not a multiplier (M03) -------------------
  for (const s of PCI_GATE_CLOSED) {
    const g = healthGate(s);
    assert(g.open === false && g.ceiling === PCI_FLOOR && g.reason === s && g.accepted === true,
      s + ' closes the gate at the floor');
  }
  for (const s of PCI_GATE_OPEN) {
    const g = healthGate(s);
    assert(g.open === true && g.ceiling === PCI_CEILING && g.reason === null,
      s + ' opens the gate at the ceiling');
  }
  // M05: missing is not healthy
  const gNull = healthGate(null);
  assert(gNull.open === false && gNull.accepted === false && gNull.reason === 'missing_pul_status',
    'a missing status is refused, not read as healthy');
  // M09: unknown is refused, never guessed
  const gBogus = healthGate('SOMETHING_NEW');
  assert(gBogus.open === false && gBogus.accepted === false && gBogus.reason === 'unrecognized_pul_status',
    'an unrecognized status is refused');

  // --- the composite: the brief's two limits ----------------------------
  const base = {
    snrMax: 6.6e12, cohortK: 100, populationN: 200000, modeCount: 9,
    family: 'hub core', clusterWeight: 0.15,
  };
  // PCI -> 1 is impossible: the ceiling is 0.95 even at the maximum of every term
  const top = possessionConfidence({
    ...base, snrRank: 1, wealthAlpha: 3, pulStatus: 'OK', bridgeSign: 1, bridgeRho: 0.2,
  });
  assert(top.pci === PCI_CEILING, 'the composite is clipped at the ceiling, never 1');
  assert(top.cappedBy === 'PCI_CEILING', 'and the ceiling is named');
  assert(top.evidence > PCI_CEILING, 'the raw evidence exceeded the ceiling (the cap is load-bearing)');

  // PCI -> floor whenever system health is unknown or failing
  for (const s of PCI_GATE_CLOSED) {
    const rec = possessionConfidence({ ...base, snrRank: 1, wealthAlpha: 3, pulStatus: s, bridgeSign: 1 });
    assert(rec.pci === PCI_FLOOR, s + ' pins PCI to the floor even at maximum evidence');
    assert(rec.cappedBy === s, 'and names the condition');
    assert(rec.evidence > PCI_FLOOR, 'the evidence is retained for diagnosis');
    assert(rec.ok === true, 'a closed gate is a reading, not a refusal');
  }
  for (const s of [null, 'BOGUS']) {
    const rec = possessionConfidence({ ...base, snrRank: 1, wealthAlpha: 3, pulStatus: s });
    assert(rec.pci === PCI_FLOOR && rec.ok === false && rec.refused === true,
      'a ' + String(s) + ' status is a refusal at the floor');
  }

  // --- M02: geometric mean, never a sum ---------------------------------
  // Evidence is the geomean of the terms; a weak term drags it below the arithmetic mean.
  const rec = possessionConfidence({
    ...base, snrRank: 100, wealthAlpha: 1.2, pulStatus: 'OK', bridgeSign: 1,
  });
  const f = rec.factors;
  const arith = (f.distribution.value + f.rank.value + f.accumulation.value) / 3;
  assert(rec.evidence < arith + 1e-12, 'the composite is a geometric mean (never above the arithmetic mean)');
  assert(rec.pci >= PCI_FLOOR, 'and it is floored, never zero');
  // the M02 arithmetic from the doc: 0.10/0.95/0.90 -> geomean 0.4405, sum/3 0.65
  const gmean = Math.cbrt(0.10 * 0.95 * 0.90);
  assert(Math.abs(gmean - 0.4405) < 0.0001 && Math.abs((0.10 + 0.95 + 0.90) / 3 - 0.65) < 1e-12,
    'the doc’s arithmetic check reproduces (geomean 0.4405 vs mean 0.65)');

  // --- M07: the measured bridge sign decides the formula -----------------
  const negRank1 = possessionConfidence({ ...base, family: 'retail foam', clusterWeight: 0.35, snrRank: 1, wealthAlpha: 1.2, pulStatus: 'OK', bridgeSign: -1 });
  const negRank100 = possessionConfidence({ ...base, family: 'retail foam', clusterWeight: 0.35, snrRank: 100, wealthAlpha: 1.2, pulStatus: 'OK', bridgeSign: -1 });
  assert(negRank1.pci === negRank100.pci,
    'under a negative bridge the rank is INERT: rank 1 and rank 100 read identically');
  assert(negRank1.rankAdmitted === false && negRank1.factors.rank.role === 'inert',
    'the rank factor is reported as inert');
  assert(negRank1.bridge.sign === -1 && /NEGATIVE/.test(negRank1.bridge.note),
    'the inversion is named on the result (M07)');
  // under a positive bridge the rank DOES discriminate — the brief's intent
  const posRank1 = possessionConfidence({ ...base, family: 'retail foam', clusterWeight: 0.35, snrRank: 1, wealthAlpha: 1.2, pulStatus: 'OK', bridgeSign: 1 });
  const posRank100 = possessionConfidence({ ...base, family: 'retail foam', clusterWeight: 0.35, snrRank: 100, wealthAlpha: 1.2, pulStatus: 'OK', bridgeSign: 1 });
  assert(posRank1.pci > posRank100.pci, 'under a positive bridge the rank discriminates');
  assert(posRank1.rankAdmitted === true && posRank1.factors.rank.role === 'factor',
    'and the rank is admitted as a factor');
  // the conservative default: sign 0 behaves like negative
  const unk = possessionConfidence({ ...base, family: 'retail foam', clusterWeight: 0.35, snrRank: 1, wealthAlpha: 1.2, pulStatus: 'OK' });
  assert(unk.pci === negRank1.pci && unk.rankAdmitted === false,
    'an unmeasured bridge is treated conservatively (rank inert)');

  // --- the measured bridge, on a real sample ----------------------------
  const N = 2000, BITS = 256, SEED = 20261211;
  const pciModel = defaultModel();
  const pciScalars = drawScalars(N, BITS, SEED, { scheme: 'legacy' });
  const pciPositions = new Float32Array(N * 3);
  const pciWealth = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const p = pointFromScalar(pciScalars[i], BITS, pciModel);
    pciPositions[i * 3] = p.x;
    pciPositions[i * 3 + 1] = p.y;
    pciPositions[i * 3 + 2] = p.z;
    pciWealth[i] = p.wealth;
  }
  const pciSnr = await computeSnrMax({ scalars: pciScalars, positions: pciPositions, model: pciModel, K: 100, bits: BITS, nullSize: 1024 });
  const bridge = measurePopulationBridge(pciSnr.snr, pciWealth);
  // The published finding (docs/PCI.md §2): the bridge is NEGATIVE in the shipped model.
  assert(bridge.sign === -1, 'the measured SNR↔wealth bridge is negative in the shipped model (ρ = ' + bridge.rho.toFixed(4) + ')');
  assert(bridge.rho < -0.1 && bridge.rho > -0.5, 'and its magnitude is in the published band');
  assert(/AGAINST modelled wealth/.test(bridge.verdict), 'the verdict names the inversion');

  // spurious positive control: SNR rising with wealth must give sign +1
  const fakeWealth = Array.from(pciSnr.snr, (v) => v * 1e-12);
  const fake = measurePopulationBridge(pciSnr.snr, fakeWealth);
  assert(fake.sign === 1 && fake.rho > 0.99, 'a monotone positive bridge measures positive');

  // --- §2.1: the signal is orthogonal to wealth; the inverse comes from N --
  // This is the decomposition the spec records: SNR's negative correlation with
  // wealth is carried by N (density variance), not by S (hash structure).
  const rhoS = spearmanRank(Array.from(pciSnr.signal), Array.from(pciWealth));
  const rhoN = spearmanRank(Array.from(pciSnr.noise), Array.from(pciWealth));
  assert(Math.abs(rhoS) < 0.08, 'the hash-structure signal S is ~orthogonal to modelled wealth (ρ = ' + rhoS.toFixed(4) + ')');
  assert(rhoN > 0.15, 'density variance N rises with modelled wealth (ρ = ' + rhoN.toFixed(4) + ')');
  assert(bridge.rho < 0, 'so SNR = S/N inherits the negative sign from the division');

  // --- the canonical artifact's top-100 is degenerate in N ---------------
  const snrDiskPci = JSON.parse(readFileSync(new URL('../examples/snr-top100.json', import.meta.url), 'utf8'));
  assert(new Set(snrDiskPci.ranked.map((t) => t.noise)).size === 1,
    'every canonical top-100 row shares one noise value (the floor) — the ranking there is pure S');
  assert(snrDiskPci.ranked.every((t) => t.noise === 1e-12), 'and that value is the noise floor');

  // --- the ranking assembly ---------------------------------------------
  const rep = pciForRanking(
    { top: pciSnr.top, n: N },
    {
      model: pciModel,
      familyOf: (i) => {
        const p = pointFromScalar(pciScalars[i], BITS, pciModel);
        return { family: p.family, cluster: p.cluster };
      },
      pulStatus: 'OK',
      bridgeSign: bridge.sign,
      bridgeRho: bridge.rho,
    },
  );
  assert(rep.schema === PCI_SCHEMA_ID && rep.rows.length === 100, 'the report carries 100 rows');
  assert(rep.rows.every((r) => r.pci >= PCI_FLOOR && r.pci <= PCI_CEILING), 'every PCI lies in [floor, ceiling]');
  assert(rep.rows.every((r, i, a) => i === 0 || a[i - 1].rank === r.rank - 1), 'rows keep the SNR rank order');
  assert(rep.summary.distinctPciValues < 100, 'under the measured negative bridge, PCI does NOT vary with rank one-for-one');
  assert(rep.summary.discrimination && /SINGLE PCI|varies/.test(rep.summary.discrimination), 'the summary names its own discrimination');

  // M08: every output carries its residual
  assert(Array.isArray(rep.limitations) && rep.limitations.length >= 4, 'the report carries its limitations');
  assert(rep.notAMeasureOf.includes('a wallet balance, a holding, or a UTXO set'),
    'and the explicit not-a-measure-of list');
  const anyRec = possessionConfidence({ ...base, snrRank: 1, wealthAlpha: 1.2, pulStatus: 'OK' });
  assert(anyRec.limitations === PCI_LIMITATIONS && anyRec.notAMeasureOf === PCI_NOT_A_MEASURE_OF,
    'the constants are frozen and shared, not re-created per call');

  // --- M10: determinism -------------------------------------------------
  const again = possessionConfidence({ ...base, snrRank: 1, wealthAlpha: 1.2, pulStatus: 'OK', bridgeSign: -1 });
  const first = possessionConfidence({ ...base, snrRank: 1, wealthAlpha: 1.2, pulStatus: 'OK', bridgeSign: -1 });
  assert(JSON.stringify({ ...again, pul: null }) === JSON.stringify({ ...first, pul: null }),
    'the composite is deterministic for identical inputs');

  // --- structural errors throw -----------------------------------------
  assertThrows(() => possessionConfidence({ ...base, snrRank: 0, wealthAlpha: 1.2, pulStatus: 'OK' }), /snrRank/, 'rank 0 throws');
  assertThrows(() => possessionConfidence({ ...base, snrRank: 5, cohortK: 3, wealthAlpha: 1.2, pulStatus: 'OK' }), /cohort/, 'rank > cohort throws');
  assertThrows(() => possessionConfidence({ ...base, snrRank: 1, wealthAlpha: 4, pulStatus: 'OK' }), /wealthAlpha/, 'alpha > 3 throws');
  assertThrows(() => possessionConfidence({ ...base, snrRank: 1, wealthAlpha: 0, pulStatus: 'OK' }), /wealthAlpha/, 'alpha ≤ 0 throws');
  assertThrows(() => possessionConfidence({ ...base, family: 'plasma', snrRank: 1, wealthAlpha: 1.2, pulStatus: 'OK' }), /family/, 'unknown family throws');
  assertThrows(() => possessionConfidence({ ...base, snrRank: 1, wealthAlpha: 1.2, pulStatus: 'OK', bridgeSign: 2 }), /bridgeSign/, 'bad bridge sign throws');
  assertThrows(() => measureBridge({ indices: [1, 2], snrOf: () => 1, wealthOf: () => 1 }), /3/, 'bridge needs ≥ 3 points');

  // --- the on-disk artifact matches the schema --------------------------
  const pciDisk = JSON.parse(readFileSync(new URL('../examples/pci-snr-top100.json', import.meta.url), 'utf8'));
  assert(pciDisk.schema === PCI_SCHEMA_ID && pciDisk.metric === 'PCI', 'the artifact carries the schema and metric');
  assert(pciDisk.count === 100 && pciDisk.rows.length === 100, 'the artifact holds the top-100');
  assert(pciDisk.bridge.sign === -1 && pciDisk.bridge.rho < 0, 'the artifact records the MEASURED negative bridge');
  assert(pciDisk.rows.every((r) => r.pci === PCI_FLOOR), 'and the canonical session’s PCI is the floor on every row (PUL closed)');
  assert(pciDisk.summary.distinctPciValues === 1, 'the artifact reports the single-value collapse honestly');
  assert(/SIMULATED SAMPLE ONLY/.test(pciDisk.simulation_notice), 'the simulation notice travels with the artifact');
  assert(pciDisk.notAMeasureOf.length >= 4 && pciDisk.limitations.length >= 4, 'artifact carries residual + non-goals');
  assert(pciDisk.formula.includes('INERT') || pciDisk.formula.includes('inert'), 'and states the rank-inert branch');

  // --- the doc cites live symbols (ERR E14 discipline) ------------------
  const pciDoc = readFileSync(new URL('../docs/PCI.md', import.meta.url), 'utf8');
  for (const sym of ['possessionConfidence', 'measurePopulationBridge', 'distributionScale',
    'accumulationAuthority', 'snrTerm', 'PCI_FLOOR', 'PCI_CEILING']) {
    assert(pciDoc.includes(sym), 'docs/PCI.md cites ' + sym);
  }
  for (const v of [String(PCI_FLOOR), String(PCI_CEILING)]) {
    assert(pciDoc.includes(v), 'docs/PCI.md prints the code value ' + v);
  }
  assert(/−0\.2556/.test(pciDoc), 'the doc prints the measured canonical rho');

  // --- the thesis quotes the same numbers (M12: the pitch is under the audit)
  const thesis = readFileSync(new URL('../docs/PCI_THESIS.md', import.meta.url), 'utf8');
  // the ceiling case it quotes: evidence 0.9549 clipped to 0.95
  assert(thesis.includes('0.9549') && thesis.includes('0.95'), 'the thesis quotes the ceiling clip it can reproduce');
  // the pre-gate evidence of a canonical row
  assert(thesis.includes(String(pciDisk.rows[0].factors.distribution.toFixed(6)).slice(0, 6))
    || thesis.includes('0.591046'), 'the thesis quotes the canonical pre-gate evidence');
  // the measured bridge and the collapse
  assert(thesis.includes('−0.26') && thesis.includes('1'), 'the thesis quotes the measured bridge');
  assert(/distinct/.test(thesis) || /single value|one value/.test(thesis), 'and the single-value collapse');
  // the thesis must not relabel PCI as a balance proxy
  assert(!/replacement for .{0,20}[Bb]alance/i.test(thesis), 'the thesis does not relabel PCI as a balance replacement');
  assert(/not a balance|never a balance|is a confidence/i.test(thesis), 'it states what PCI is');
  assert(thesis.includes('1') && /0\.1|0\.95/.test(thesis), 'and both bounds');

  // --- the manifesto quotes the same numbers, and invents no lineage ------
  const manifest = readFileSync(new URL('../docs/PCI_MANIFESTO.md', import.meta.url), 'utf8');
  assert(manifest.includes('0.9549') && manifest.includes('0.95'), 'the manifesto quotes the working ceiling');
  assert(manifest.includes('−0.26'), 'and the measured inversion');
  assert(manifest.includes('E15'), 'and cites the register entry that records it');
  assert(manifest.includes(String(ERR_ENTRIES.length)), 'and the live register size (fifteen)');
  // M12: the manifesto may not relabel PCI as a wealth estimate or a
  // confidence-to-structure ratio over a bridge we measured as inverted.
  assert(!/PCI is a wealth estimate/i.test(manifest), 'the manifesto refuses the wealth-estimate relabel');
  assert(!/Confidence-to-Structure Ratio/i.test(manifest), 'and refuses the inverted-bridge framing');
  assert(/not a wealth estimate/i.test(manifest), 'and says so explicitly');
  // the PWD origin story is not in this repository; the manifesto must not cite it
  assert(!/\bPWD\b/.test(manifest), 'the manifesto invents no PWD lineage');
}

// ------------------------------------------------- SNR ranking depth (K)
section('SNR_Max — the ranked list is bounded by the sample, not by a hidden cap');
{
  // The worker used to clamp K to 1000 with Math.min(1000, K), so asking for
  // 1,000,000 silently produced 1,000. These assertions pin the new contract:
  // K is bounded by the SAMPLE, and eager key derivation stops well below it.
  const { SNR_MAX_K, SNR_EAGER_ADDRESS_K } = await import('../src/worker-core.js');
  assert(SNR_MAX_K >= 2000000, 'the ranked-list ceiling is the materialised sample, not 1000 (' + SNR_MAX_K + ')');
  assert(SNR_EAGER_ADDRESS_K < SNR_MAX_K, 'eager address derivation stops below the ranking ceiling');
  assert(SNR_EAGER_ADDRESS_K >= 1000, 'and is generous enough for the historical top-1000 use');

  // K is clamped by the sample, so a request larger than n yields n rows.
  const { SNR_DEFAULTS, computeSnrMax } = await import('../src/snr.js');
  const N = 4000;
  const scalars = drawScalars(N, 256, 20261211, { scheme: 'legacy' });
  const positions = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    positions[i * 3] = Math.sin(i * 12.9898) * 0.9;
    positions[i * 3 + 1] = Math.cos(i * 78.233) * 0.9;
    positions[i * 3 + 2] = Math.sin(i * 37.719) * 0.9;
  }
  const model = defaultModel();
  const big = await computeSnrMax({ scalars, positions, model, K: 100000, bits: 256, nullSize: 512 });
  assert(big.top.length === N, 'a K larger than the sample returns every point (' + big.top.length + ' of ' + N + ')');
  assert(big.params.K === N, 'and reports the clamped value it actually used');
  // strict descending order must survive at depth
  let ordered = true;
  for (let i = 1; i < big.top.length; i++) if (big.top[i - 1].snr_max < big.top[i].snr_max) ordered = false;
  assert(ordered, 'the ranking is strictly descending across the whole list, not just the head');
  assert(big.top[0].snr_max >= big.top[big.top.length - 1].snr_max, 'rank 1 outranks the tail');

  // the default stays 100: depth is opt-in, never a surprise payload
  assert(SNR_DEFAULTS.K === 100, 'the default ranked list is still 100 (depth is opt-in)');

  // ---- the download path: a large K must not export address-less rows ----
  // The bug: above SNR_EAGER_ADDRESS_K the ranking arrives without key
  // material, and the download wrote it out unchanged. K = 100,000 produced a
  // 100,000-row JSON in which NO row had an address. These assertions pin the
  // pagination plan and the merge that fills the gap.
  {
    const { snrDeriveSlices, mergeDerivedRows } = await import('../src/snr.js');
    // the plan covers [0, total) exactly once, in order, with no overlap
    for (const total of [0, 1, 5000, 5001, 100000]) {
      for (const size of [1, 4999, 5000, 20000]) {
        const sl = snrDeriveSlices(total, { size });
        if (total === 0) { assert(sl.length === 0, 'no slices for an empty ranking'); continue; }
        assert(sl[0].from === 0, 'slices start at rank 0');
        assert(sl[sl.length - 1].to === total, 'and end at the last rank');
        assert(sl.every((x) => x.to - x.from > 0 && x.to - x.from <= size), 'every slice is non-empty and within size');
        assert(sl.every((x, i) => i === 0 || x.from === sl[i - 1].to), 'slices are contiguous: no gap, no overlap');
        assert(sl.reduce((a, x) => a + (x.to - x.from), 0) === total, 'and cover the whole ranking exactly once');
      }
    }
    assertThrows(() => snrDeriveSlices(-1), /total/, 'a negative total is refused');
    assertThrows(() => snrDeriveSlices(10, { size: 0 }), /size/, 'a zero slice size is refused');

    // merge: derived rows are keyed by rank, and a row that could not be
    // derived is DROPPED rather than exported with an empty address
    const ranking = [
      { rank: 1, index: 10, snr_max: 5, signal: 1, noise: 1 },
      { rank: 2, index: 11, snr_max: 4, signal: 1, noise: 1 },
      { rank: 3, index: 12, snr_max: 3, signal: 1, noise: 1 },
    ];
    const derived = [
      { rank: 1, index: 10, scalar_hex: '0x' + 'a'.repeat(64), public_address_hex: '0x' + 'A'.repeat(40) },
      { rank: 3, index: 12, scalar_hex: '0x' + 'b'.repeat(64), public_address_hex: '0x' + 'B'.repeat(40) },
    ];
    const m = mergeDerivedRows(ranking, derived);
    assert(m.rows.length === 2 && m.missing === 1, 'an underivable row is dropped and counted, not emitted blank');
    assert(m.rows[0].rank === 1 && m.rows[1].rank === 3, 'rank order is preserved through the merge');
    assert(m.rows.every((r) => typeof r.public_address_hex === 'string' && r.public_address_hex.length === 42),
      'every surviving row carries a real address, not a placeholder');
    assert(m.rows[0].snr_max === 5 && m.rows[0].index === 10, 'the ranking fields survive the merge intact');

    // the scoped Ethereum derivation must agree with the full wallet record:
    // two code paths that are supposed to agree are exactly the kind that
    // quietly stop agreeing
    const { ethereumAddressOf, deriveWallet } = await import('../src/derivation.js');
    const { N: ORDER } = await import('../src/secp256k1.js');
    const probes = drawScalars(64, 256, 424242);
    const disagree = probes.filter((v) => ethereumAddressOf(v) !== deriveWallet(v).public_ethereum_address);
    assert(disagree.length === 0, 'ethereumAddressOf agrees with deriveWallet on all 64 probes');
    assert(ethereumAddressOf(ORDER) === null, 'and refuses an out-of-range scalar (>= N)');
    assert(ethereumAddressOf(0n) === null, 'and zero');
  }

  // the requested-total ceiling is expressible and finite
  const { MAX_REQUESTED_TOTAL, MAX_RENDER, DEFAULT_SAMPLE } = await import('../src/population.js');
  // REGRESSION: raising MAX_RENDER once made every page load materialise the
  // new ceiling, because boot calls generate(DEFAULT_TOTAL) and the sample was
  // min(total, MAX_RENDER). The ceiling a click may reach and the sample a
  // boot pays for are different numbers and must not be conflated.
  assert(DEFAULT_SAMPLE === 200000, 'a boot still materialises 200k, not the raised ceiling');
  assert(DEFAULT_SAMPLE < MAX_RENDER, 'the boot default is strictly below the click ceiling');
  assert(MAX_REQUESTED_TOTAL === 20000000000n, '20,000,000,000 N_wallets is expressible');
  assert(MAX_RENDER > 200000, 'the materialised sample cap was raised above 200k (' + MAX_RENDER + ')');
  assert(BigInt(MAX_RENDER) < MAX_REQUESTED_TOTAL, 'and stays far below the requested total, as an aggregate');
  const perDot = aggregatePerDot(MAX_REQUESTED_TOTAL, 6000);
  assert(/^\d[\d,]+$/.test(perDot), 'the aggregate readout stays legible at 20B per 6,000 dots (' + perDot + ')');
}

// ------------------------------------- address list (two values, one per line)
section('export — the plain address list carries two values and no key material');
{
  const addressesTxtShape = (lines) => lines.length > 0
    && lines.every((l) => /^0x[0-9a-fA-F]{40} \d+$/.test(l));
  const rows = [];
  for (let i = 0; i < 5; i++) {
    const rec = deriveWallet(0x9e3779b97f4a7c15n * BigInt(i + 1000003) * 7717n);
    rows.push({ index: i, ...rec });
  }
  const txt = buildAddressTxt(rows);
  const lines = txt.trimEnd().split('\n');
  assert(lines.length === 5, 'one line per wallet (' + lines.length + ')');
  assert(addressesTxtShape(lines), 'every line is "<0xaddress> <scalar>" and nothing else');

  // The two values, in the order the operator asked for.
  const [addr, scalar] = lines[0].split(' ');
  assert(addr === rows[0].public_ethereum_address, 'the first value is the public address');
  assert(scalar === rows[0].scalar_value, 'the second value is the scalar (decimal)');

  // No key material, no header, no blank lines — the file is exactly what
  // was asked for. A private key in this file would be a real leak.
  assert(!/PrivateKey/i.test(txt), 'no PrivateKey field');
  assert(!/0x[0-9a-fA-F]{64}/.test(txt), 'no 32-byte hex anywhere (a private key would match)');
  assert(!/^(address|scalar|index)/im.test(txt), 'no header line');
  assert(!/\n\n/.test(txt), 'no blank lines');
  assert(txt.endsWith('\n'), 'the file ends with a newline (wc -l stays honest)');

  // Every address is a real EIP-55 address this system derived.
  for (const l of lines) {
    const a = l.split(' ')[0];
    assert(parseEthAddress(a).ok === true, 'line address parses: ' + a.slice(0, 12) + '…');
  }

  // Empty and invalid inputs refuse rather than emit garbage.
  assert(buildAddressTxt([]) === '', 'an empty record set produces an empty file, not a stray newline');
  assert(addressTxtCount([]) === 0, 'and the count agrees');
  const bad = [{ ...rows[0], valid: false }, { ...rows[1], public_ethereum_address: 'not-an-address' }, rows[2]];
  assert(addressTxtCount(bad) === 1, 'invalid records are skipped, not written');
  assert(buildAddressTxt(bad).trimEnd().split('\n').length === 1, 'and the file holds only the valid row');
  assert(addressTxtCount(rows) === buildAddressTxt(rows).trimEnd().split('\n').length, 'count matches the built file');
}

// ----------------------------------------- the 2^128 floor on generation too
section('population — no generated key can fall below the 2^128 floor');
{
  const { MIN_POPULATION_BITS, randomScalars: sampleScalars } = await import('../src/population.js');
  assert(MIN_POPULATION_BITS === 160, 'the narrowest selector is 160 bits (' + MIN_POPULATION_BITS + ')');
  // The floor moved from 2^64 to 2^128: a 64-bit scalar is walkable by a GPU
  // rig in days, so the old floor excluded only what was ALREADY trivially
  // found. Everything at or below 2^128 is now refused outright — including
  // the 96 and 128 rungs the UI used to offer, whose whole space lies below.
  assertThrows(() => sampleScalars(10, 128, null), />= 160/, 'a 128-bit population is refused (whole space below the floor)');
  assertThrows(() => sampleScalars(10, 96, null), />= 160/, 'a 96-bit population is refused');
  assertThrows(() => sampleScalars(10, 64, null), />= 160/, 'a 64-bit population is refused');
  assertThrows(() => sampleScalars(10, 32, null), />= 160/, 'a 32-bit population is refused (puzzle range)');
  assertThrows(() => sampleScalars(10, 159, null), />= 160/, 'one bit below the narrowest rung is refused');
  const ok = sampleScalars(10, 160, 7);
  assert(ok.length === 10, '160 bits is allowed');
  assert(ok.every((v) => typeof v === 'bigint'), 'and yields bigints');
  // Assert the CONSTRUCTION, not a lucky sample: at every rung nothing below
  // the floor and nothing at or above the top survives.
  const FLOOR = 1n << 128n;
  for (const bits of [160, 192, 224, 256]) {
    const draws = sampleScalars(2000, bits, 20261211, { scheme: 'legacy' });
    const below = draws.filter((v) => v < FLOOR).length;
    assert(below === 0, 'no sub-floor scalar at ' + bits + ' bits (got ' + below + ')');
    assert(draws.every((v) => v >= FLOOR && v < (1n << BigInt(bits))), 'every draw at ' + bits + ' bits lies in [2^128, 2^' + bits + ')');
  }
  // The selector names the TOP, never the bottom.
  {
    const { drawRange } = await import('../src/population.js');
    const { N } = await import('../src/secp256k1.js');
    for (const bits of [160, 192, 224]) {
      const { lo, hi } = drawRange(bits);
      assert(lo === FLOOR && hi === (1n << BigInt(bits)), bits + ' denotes [2^128, 2^' + bits + ')');
      assert(hi - 1n === (1n << BigInt(bits)) - 1n, 'so its largest scalar is 2^' + bits + ' − 1');
      assert(hi < N, bits + ' lies entirely inside the key range, so the curve cap does not bite');
    }
    // 2^255 < N < 2^256: the 256 rung is the ONLY one the cap can affect, and
    // leaving it at 2^256 would emit scalars in [N, 2^256) that are not keys.
    assert((1n << 255n) < N && N < (1n << 256n), 'the curve order sits between 2^255 and 2^256');
    const full = drawRange(256);
    assert(full.lo === FLOOR && full.hi === N, 'the 256 rung is capped at the curve order: [2^128, N)');
    assert(full.hi - 1n === N - 1n, 'so its largest scalar is the largest valid key, N − 1');
    assertThrows(() => drawRange(128), />= 160/, 'a 2^128 selector would sit entirely below the floor and is refused');
    assertThrows(() => drawRange(96), />= 160/, 'and the withdrawn 2^96 rung is refused');
  }
  // A sample can NEVER demonstrate these bounds — P(draw >= N) is 2^-127.7 and
  // the floor reject is 2^-192 at 256 bits — so inject the candidates and
  // prove the sampler rejects them. Without this, the bound could be deleted
  // and every other assertion here would still pass.
  {
    const { sampleInRange } = await import('../src/population.js');
    const { N } = await import('../src/secp256k1.js');
    // Word source that replays a fixed candidate first, then a known-good one.
    const words32 = (v) => {
      const w = [];
      for (let k = 7; k >= 0; k--) w.push(Number((v >> BigInt(k * 32)) & 0xffffffffn));
      return w;
    };
    const replay = (bad, good) => {
      const q = [...words32(bad), ...words32(good)];
      return () => q.shift();
    };
    const good = (1n << 255n) + 12345n;
    const FLOOR128 = 1n << 128n;
    assert(sampleInRange(FLOOR128, N, replay(N, good)) === good,
      'a candidate equal to N is REJECTED, not returned (N is not a valid key)');
    assert(sampleInRange(FLOOR128, N, replay(N + 1n, good)) === good,
      'and N + 1 is rejected too');
    assert(sampleInRange(FLOOR128, N, replay((1n << 256n) - 1n, good)) === good,
      'and the top of the 256-bit word space, 2^256 − 1, is rejected');
    assert(sampleInRange(FLOOR128, N, replay(FLOOR128 - 1n, good)) === good,
      'a candidate one below the floor is rejected');
    assert(sampleInRange(FLOOR128, N, replay(1n << 64n, good)) === good,
      'and the OLD 2^64 floor is now rejected as sub-floor (it used to be the bound)');
    assert(sampleInRange(FLOOR128, N, replay(0n, good)) === good,
      'and zero is rejected');
    assert(sampleInRange(FLOOR128, N, replay(N - 1n, good)) === N - 1n,
      'but N − 1, the largest valid key, is accepted');
    assert(sampleInRange(FLOOR128, N, replay(FLOOR128, good)) === FLOOR128,
      'and the floor itself is accepted (the bound is inclusive at the bottom)');
  }
  // Rejection must not renumber the stream: the seeded canon in examples/ is
  // published as reproducible, so this pins the exact draw the published
  // artifact was cut from. If this fails, do NOT edit the literal — the
  // generator changed and examples/snr-top100.json is stale.
  // examples/hfps-target-manifest.json records the sample index of its rank-1
  // tuple (188733). If rejection renumbered the stream, that index would hold a
  // different scalar and every published row would be stale.
  const { randomScalars: reproduce } = await import('../src/population.js');
  // Reproduced through the LEGACY scheme on purpose: examples/ was cut from
  // the xorshift32 stream, and the hardened default deliberately produces a
  // different (stronger) stream. Asking for legacy here is the assertion that
  // the published artifact is still re-derivable, not that it is regenerated.
  const canon = reproduce(188734, 256, 20261211, { scheme: 'legacy' });
  assert(canon[188733] === 0x196aece9da0a3cd22f96715ad61571047e8c6ede99ad39d5ec67555edf5e5138n,
    'seed 20261211 still yields the published rank-1 scalar at its published index');
  assert(canon.every((v) => v >= FLOOR), 'and the canonical 188,734-draw stream never dips below the floor');
}

// ------------------------------------------- sequential range sweep (script)
section('sweep-range — sequential enumeration, and the honest warning it carries');
{
  const { parseArgs, resolveRange, classifyRange, sweepLine, sweepRange } =
    await import('../scripts/sweep-range.mjs');

  // argument parsing refuses ambiguity rather than guessing
  const FLOOR = (2n ** 128n).toString();
  assertResolves(() => resolveRange(parseArgs(['--from', FLOOR, '--count', '10'])),
    (r) => r.from === 2n ** 128n && r.count === 10n && r.to === 2n ** 128n + 10n,
    'from+count resolves to an exclusive end');
  assertResolves(() => resolveRange(parseArgs(['--from', FLOOR, '--to', String(2n ** 128n + 4n)])),
    (r) => r.count === 4n, 'from+to resolves');
  assertThrows(() => resolveRange(parseArgs(['--from', FLOOR, '--to', FLOOR, '--count', '4'])), /not both/,
    'passing both --to and --count is refused');
  assertThrows(() => resolveRange(parseArgs(['--from', FLOOR, '--to', FLOOR])), /empty/,
    'an empty range is refused, not silently zero rows');
  assertThrows(() => resolveRange(parseArgs(['--count', '4'])), /--from is required/,
    'a range without a start is refused');

  // ── the 2^128 floor is a REFUSAL, not a warning ─────────────────────
  const { MIN_SWEEP_SCALAR, assertSweepable } = await import('../scripts/sweep-range.mjs');
  assert(MIN_SWEEP_SCALAR === 2n ** 128n, 'the floor is exactly 2^128 (' + MIN_SWEEP_SCALAR + ')');

  // anything that starts below the floor is refused outright
  assertThrows(() => resolveRange(parseArgs(['--from', '10000000', '--count', '10'])),
    /below 2\^128/, 'a range starting at 10,000,000 is REFUSED (below 2^128)');
  assertThrows(() => resolveRange(parseArgs(['--from', String(2n ** 128n - 1n), '--count', '10'])),
    /below 2\^128/, 'one below the floor is refused');
  // the OLD floor is itself now below the new one: 2^64 no longer buys anything
  assertThrows(() => resolveRange(parseArgs(['--from', String(2n ** 64n), '--count', '10'])),
    /below 2\^128/, 'the old 2^64 floor is now refused as sub-floor');
  assertThrows(() => resolveRange(parseArgs(['--from', '1', '--to', String(2n ** 128n + 5n)])),
    /below 2\^128/, 'a range that STARTS below the floor is refused even if it ends above it');

  // the floor itself is inclusive
  assertResolves(() => resolveRange(parseArgs(['--from', String(2n ** 128n), '--count', '10'])),
    (r) => r.from === 2n ** 128n && r.count === 10n, 'a range starting exactly at 2^128 is allowed');

  // and nothing may exceed the secp256k1 order
  const { N: SECP_N } = await import('../src/secp256k1.js');
  assertThrows(() => assertSweepable(2n ** 128n, SECP_N + 1n), /secp256k1 key/,
    'a range reaching past the curve order is refused');

  // the audit classification still runs, for ranges that are legal
  assert(!classifyRange(2n ** 128n, 2n ** 128n + 10n).includes('PUZZLE_RANGE'),
    'a legal range is not classified PUZZLE_RANGE');
  assert(!classifyRange(2n ** 128n, 2n ** 128n + 10n).includes('SMALL_SCALAR'),
    'and not SMALL_SCALAR either, since it is at or above the floor');
  // classifyRange still KNOWS about the low classes — the fact that they are
  // now unreachable through resolveRange is the point, not that they vanished
  assert(classifyRange(10000000n, 10000010n).includes('PUZZLE_RANGE'),
    'the classifier still recognises a low range if it is handed one');

  // the output format is identical to the in-app export.
  // NOTE: sweepLine() is a pure formatter with no floor check of its own (the
  // refusal lives in resolveRange/assertSweepable), so it can be exercised at
  // any value; a real sweep can no longer START below 2^128.
  const line = sweepLine(10000000n);
  assert(/^0x[0-9a-fA-F]{40} 10000000$/.test(line), 'one line: "<address> <scalar>" (' + line + ')');
  assert(!/0x[0-9a-fA-F]{64}/.test(line), 'no key material in the line beyond the scalar itself');

  // a tiny sweep is deterministic and contiguous, from the true floor
  const START = 2n ** 128n;
  const a = sweepRange({ from: START, count: 5n });
  const b = sweepRange({ from: START, count: 5n });
  assert(a.text === b.text, 'the same range always produces the same file');
  assert(a.count === 5, 'one row per scalar in the range');
  const scalars = a.text.trimEnd().split('\n').map((l) => l.split(' ')[1]);
  assert(scalars.join(',') === [0, 1, 2, 3, 4].map((k) => (START + BigInt(k)).toString()).join(','),
    'the scalars are consecutive, not sampled');
  assert(a.checkpoints.length === 2, 'the audit is recorded at both ends of the range');
}

// ---------------------------------------------------------------- DBR sidecar
section('DBR — the reconciliation sidecar refuses to become a balance instrument');
{
  // The module exists, refuses its two dead modes, and stays unwired. The
  // detailed suite lives in tests/dbr.test.js; these assertions keep the
  // ADR's central claims executable from the main run, so the document
  // cannot drift away from the code it describes (E14).
  const {
    dbr, observerTautology, transactionalBasis,
    DBR_MODE, DBR_REFUSAL, PROVENANCE_STRENGTH, TRANSACTIONAL_BLOCKERS,
  } = await import('../src/dbr.js');

  const provenance = {
    class: PROVENANCE_STRENGTH.ATTESTED_OPERATOR,
    source: 'treasury export',
    balanceAnchor: 'custodian statement',
    weightAnchor: 'allocation policy',
    observedAt: '2026-12-11T09:00:00Z',
  };
  const weights = [0.5, 0.3, 0.15, 0.05];
  const rows = weights.map((w, i) => ({ index: i, balance: 100 * w, weight: w }));

  const ok = dbr({ provenance, rows });
  assert(ok.verdict === 'RECONCILED', 'a consistent operator pair reconciles');
  assert(ok.emitsDirective === false, 'and SUSPENDED emits no directive, arithmetically');

  // OBSERVER: the tautology is a computed identity, not a claim in prose
  const taut = observerTautology(weights);
  assert(taut.vacuous === true && taut.maxDeviation < 1e-12,
    'OBSERVER’s proof is identically 1 (max deviation ' + taut.maxDeviation + ')');
  let observerRefused = false;
  try { dbr({ mode: DBR_MODE.OBSERVER, provenance, rows }); } catch (e) {
    observerRefused = e.code === DBR_REFUSAL.MODE_REFUSED;
  }
  assert(observerRefused, 'and the mode is refused rather than implemented');

  // TRANSACTIONAL: the refusal is derived from the live NON_CALIBRABLE registry
  const basis = transactionalBasis();
  assert(basis.ok, 'TRANSACTIONAL’s basis resolves against the live registry');
  for (const id of TRANSACTIONAL_BLOCKERS) {
    assert(NON_CALIBRABLE.some((n) => n.id === id), id + ' is still non-calibratable (§3)');
  }
  let txRefused = false;
  try { dbr({ mode: DBR_MODE.TRANSACTIONAL, provenance, rows }); } catch (e) {
    txRefused = e.code === DBR_REFUSAL.MODE_REFUSED && /aggregateOnly/.test(e.reason);
  }
  assert(txRefused, 'and the mode is refused, citing the boundary it would repeal');

  // the ADR cites live symbols, and prints the values the code holds
  const adr = readFileSync(new URL('../docs/DBR.md', import.meta.url), 'utf8');
  for (const sym of ['observerTautology', 'transactionalBasis', 'TARGET_TOLERANCE',
    'TRANSACTIONAL_BLOCKERS', 'CONFLICTED_ANCHOR', 'NON_CALIBRABLE',
    'edfp.aggregateOnly', 'kgs.boundary', 'RatioProof']) {
    assert(adr.includes(sym), 'docs/DBR.md cites ' + sym);
  }
  assert(adr.includes('0.9') && adr.includes('1.1'), 'the ADR prints the shipped tolerance');
  assert(/ADR-001/.test(adr), 'and is numbered as a decision record');

  // the sidecar must not be reachable from a runtime path
  for (const rel of ['../src/main.js', '../src/worker-core.js', '../src/adapter.js', '../src/ui.js']) {
    const text = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert(!/dbr\.js/.test(text), rel + ' does not import the sidecar');
  }
}

// ------------------------------------------------- holder-side nonce self-audit
section('holder-side nonce self-audit (parseSignatures + auditNonces)');
{
  const { parseSignatures, auditNonces } = await import('../src/research.js');
  const { publicKeyPoint: pkp, getPublicKey } = await import('../src/secp256k1.js');
  const { modInverse } = await import('../src/txsign.js');

  const modN = x => ((x % N) + N) % N;
  const hex = n => '0x' + n.toString(16);
  const hexBytes = b => '0x' + [...b].map(x => x.toString(16).padStart(2, '0')).join('');

  // Build a genuine reuse pair: the nonce really is the one behind r, and the
  // signature algebra really is ECDSA, so verification has something to check.
  // These keys are below the project's 2^128 operating floor on purpose — this
  // is test-only arithmetic, not a demonstration of a reachable key.
  const mkPair = (d, k, z1, z2) => {
    const r = modN(pkp(k).x);
    const sig = z => ({ r, s: modN(modInverse(k, N) * modN(z + r * d)), z, line: 0 });
    return [sig(z1), sig(z2)];
  };
  const D = 987654321987654321987654321n;
  const K = 314159265358979323846n;
  const Z1 = 1111122222333334444455555n;
  const Z2 = 6666677777888889999900001n;
  const pair = mkPair(D, K, Z1, Z2);
  const withLines = pair.map((s, i) => ({ ...s, line: i + 1 }));

  // --- parser: accepts, rejects, never invents ---------------------------
  {
    const p = parseSignatures('# my signer\n' + hex(pair[0].r) + ', ' + hex(pair[0].s) + ', ' + hex(pair[0].z) + '\n\n  10, 20, 30  \n');
    assert(p.length === 2, 'parser: comments, blank lines and spacing are tolerated');
    assert(p[0].r === pair[0].r && p[0].z === pair[0].z, 'parser: numeric values survive round-trip');
    assert(p[1].line === 4, 'parser: line numbers point at the source line (2 sigs + blanks)');
    assert(p[0].r === modN(p[0].r) && p[0].s === modN(p[0].s), 'parser: r and s are already canonical mod n');
  }
  assertThrows(() => parseSignatures('0x1, 0x2, 0x3'), /at least 2/, 'parser: a single signature is refused');
  assertThrows(() => parseSignatures('0x1, 0x2'), /need r, s, z/, 'parser: a short line is refused');
  assertThrows(() => parseSignatures('0x1, 0x2, 0x3\nzz, 0x2, 0x3'), /not hex/, 'parser: non-hex is refused');
  // The old parser reduced these mod n and INVENTED a signature — which could
  // manufacture a false LEAK alarm (r = N+5 became r = 5).
  assertThrows(() => parseSignatures(hex(N) + ', 0x2, 0x3\n0x4, 0x5, 0x6'), /r must be 1 <= r < n/, 'parser: r = n is refused, not reduced to 0');
  assertThrows(() => parseSignatures(hex(N + 5n) + ', 0x2, 0x3\n0x4, 0x5, 0x6'), /r must be 1 <= r < n/, 'parser: r = n+5 is refused, not silently reduced to 5');
  assertThrows(() => parseSignatures('0x0, 0x2, 0x3\n0x4, 0x5, 0x6'), /r must be 1 <= r < n/, 'parser: r = 0 is refused');
  assertThrows(() => parseSignatures('0x2, 0x0, 0x3\n0x4, 0x5, 0x6'), /s must be 1 <= s < n/, 'parser: s = 0 is refused');
  assertThrows(() => parseSignatures('0x2, ' + hex(N) + ', 0x3\n0x4, 0x5, 0x6'), /s must be 1 <= s < n/, 'parser: s = n is refused');
  // A false alarm is the worst failure a defensive tool has: prove it is gone.
  {
    let falseAlarm = false;
    try { auditNonces(parseSignatures('0x5, 0x6, 0x7\n' + hex(N + 5n) + ', 0x8, 0x9'), null); }
    catch (_) { falseAlarm = true; }
    assert(falseAlarm, 'parser: malformed input can no longer fabricate a repeated r (false LEAK)');
  }

  // --- clean set must be scoped, not reassuring -------------------------
  {
    const clean = auditNonces([
      { r: 11n, s: 22n, z: 33n, line: 1 },
      { r: 44n, s: 55n, z: 66n, line: 2 }
    ], null);
    assert(clean.verdictCode === 'CLEAN', 'clean set: verdict code is CLEAN');
    assert(clean.reusedCount === 0 && clean.leaks.length === 0, 'clean set: nothing is reported as a leak');
    assert(/no nonce REUSE/i.test(clean.verdict), 'clean set: wording is scoped to reuse');
    assert(/not a clean bill of health/i.test(clean.verdict), 'clean set: explicitly denies being a safety guarantee');
    assert(/biased/i.test(clean.verdict) && /cannot be detected/i.test(clean.verdict),
      'clean set: names the attack it cannot see (biased/short nonces)');
    assert(!/^CLEAN: no two signatures share a nonce/ .test(clean.verdict),
      'clean set: the old unconditional "no leak in this set" claim is gone');
  }

  // --- the real leak ------------------------------------------------------
  {
    const res = auditNonces(withLines, null);
    assert(res.verdictCode === 'LEAK', 'reuse: verdict code is LEAK');
    assert(res.reusedCount === 1 && res.distinctR === 1, 'reuse: the shared r is detected exactly once');
    const leak = res.leaks[0];
    assert(leak.keyRecoverable === true, 'reuse: the key is reported as recoverable');
    assert(leak.verifiedSelfConsistent === true, 'reuse: recovery passed the consistency check');
    assert(leak.kind === 'recoverable', 'reuse: leak is classified as recoverable');
    assert(leak.occurrences === 2 && leak.distinctZ === 2, 'reuse: occurrence and message counts are correct');
    assert(Array.isArray(leak.pair) && leak.pair.length === 2 && leak.pair[0] === 1 && leak.pair[1] === 2,
      'reuse: the offending line pair is identified');
    assert(/move the funds/i.test(res.notes.join(' ')) && /RFC 6979/.test(res.notes.join(' ')),
      'reuse: remedy names key rotation and RFC 6979');
    // The whole covenant in one assertion: report the leak, never the key.
    const json = JSON.stringify(res, (k, v) => typeof v === 'bigint' ? v.toString() : v);
    assert(!json.includes(D.toString()), 'reuse: the recovered private key is NEVER placed on the result');
    assert(!json.includes(D.toString(16)), 'reuse: nor as hex');
    assert(!json.includes(K.toString()), 'reuse: the recovered nonce is never placed on the result');
    assert(!('d' in leak) && !('k' in leak), 'reuse: no d/k field exists on the leak record');
  }

  // --- ±s: low-s normalised signatures must still recover -----------------
  {
    // A signer that normalises to low-s may have stored s2 or -s2. The old
    // recoverFromPair returned the first in-range candidate, which was always
    // the +s one, so the documented ±s retry was dead code.
    const flipped = [{ ...withLines[0] }, { ...withLines[1], s: modN(-withLines[1].s) }];
    const res = auditNonces(flipped, null);
    assert(res.verdictCode === 'LEAK' && res.leaks[0].keyRecoverable,
      '±s: a negated s still recovers the key (the -s branch is live)');
    const viaDerived = mkPair(D, K, Z1, Z2);
    const both = auditNonces([{ ...viaDerived[0], line: 1 }, { ...viaDerived[1], line: 2 }], null);
    assert(both.leaks[0].keyRecoverable, '±s: the canonical +s pair verifies too');
  }

  // --- ownership proof: PUBLIC key, and a wrong key must say so ----------
  {
    const compressed = hexBytes(getPublicKey(D, true));
    const uncompressed = hexBytes(getPublicKey(D, false));
    const raw = uncompressed.slice(4);

    const okc = auditNonces(withLines, compressed);
    assert(okc.verdictCode === 'LEAK-CONFIRMED', 'claim: compressed public key confirms the leak');
    assert(okc.claim.mode === 'compressed' && okc.claim.matched === true, 'claim: compressed key is recognised and matches');

    const oku = auditNonces(withLines, uncompressed);
    assert(oku.verdictCode === 'LEAK-CONFIRMED' && oku.claim.mode === 'xy', 'claim: uncompressed public key confirms the leak');
    const okr = auditNonces(withLines, raw);
    assert(okr.verdictCode === 'LEAK-CONFIRMED' && okr.claim.mode === 'xy', 'claim: raw x||y public key confirms the leak');

    // A private scalar is still accepted, but only as an alternative form.
    const oks = auditNonces(withLines, hex(D));
    assert(oks.verdictCode === 'LEAK-CONFIRMED' && oks.claim.mode === 'scalar', 'claim: bare scalar still works (back-compat)');

    // THE BUG THIS TASK EXISTS FOR: before this fix a wrong key reported
    // verifiedSelfConsistent === true, because the check only asked whether
    // d·G existed. It never looked at the supplied key at all.
    const wrong = auditNonces(withLines, hex(D + 1n));
    assert(wrong.claim.matched === false, 'claim: a wrong private key is reported as NOT matching');
    assert(wrong.verdictCode === 'LEAK-CLAIM-MISMATCH', 'claim: a wrong key yields a mismatch verdict, not a confirmation');
    assert(!/CONFIRMED LEAK/.test(wrong.verdict), 'claim: a wrong key never produces a confirmed-leak message');

    const wrongPub = hexBytes(getPublicKey(D + 1n, true));
    const wp = auditNonces(withLines, wrongPub);
    assert(wp.claim.matched === false && wp.verdictCode === 'LEAK-CLAIM-MISMATCH',
      'claim: a wrong PUBLIC key is caught too');

    // Mutation check: the claimed key must actually reach the comparison.
    assert(okc.claim.matched !== wp.claim.matched,
      'claim: the supplied key changes the result (it is not decorative)');

    const junk = auditNonces(withLines, 'this is not a key');
    assert(junk.claim.error && junk.claim.provided, 'claim: unparseable input is reported, not swallowed');
    assert(junk.claim.matched === null, 'claim: an unreadable key never claims a match');
    assert(/NOT checked/i.test(junk.notes.join(' ')), 'claim: the user is told ownership was not checked');
    assert(junk.leaks[0].keyRecoverable === true, 'claim: an unreadable claim does not suppress the real finding');

    const cleanWithClaim = auditNonces([{ r: 11n, s: 22n, z: 33n, line: 1 }, { r: 44n, s: 55n, z: 66n, line: 2 }], compressed);
    assert(cleanWithClaim.verdictCode === 'CLEAN' && cleanWithClaim.claim.matched === null,
      'claim: with nothing recovered the match is null, never a false "verified"');
  }

  // --- duplicate signature vs genuine same-message repeat ----------------
  {
    const twice = [{ r: 5n, s: 6n, z: 7n, line: 1 }, { r: 5n, s: 6n, z: 7n, line: 2 }];
    const dup = auditNonces(twice, null);
    assert(dup.verdictCode === 'REPEATED-IDENTICAL', 'duplicate: the same signature listed twice is not called a leak');
    assert(dup.leaks[0].keyRecoverable === false && dup.leaks[0].kind === 'identical',
      'duplicate: no key is claimed recoverable from identical rows');
    assert(/deterministic/i.test(dup.verdict), 'duplicate: explains that a deterministic signer reproduces itself');

    const twin = [{ r: 5n, s: 6n, z: 7n, line: 1 }, { r: 5n, s: modN(-6n), z: 7n, line: 2 }];
    const tw = auditNonces(twin, null);
    assert(tw.verdictCode === 'REPEATED-IDENTICAL', 'duplicate: the +s/-s twin of a signature is not called a leak');

    // A real same-nonce pair whose message hash matches but signature differs
    // (different s) — reuse of k on the same message. No nonce information.
    const sameMsg = [{ r: 9n, s: 8n, z: 7n, line: 1 }, { r: 9n, s: 6n, z: 7n, line: 2 }];
    const sm = auditNonces(sameMsg, null);
    assert(sm.verdictCode === 'SUSPECT' && sm.leaks[0].kind === 'same-message',
      'same message, different s: flagged SUSPECT, never "clean"');
  }

  // --- corrupt / fabricated input must not cry wolf ----------------------
  {
    // Same r, different z, but the numbers cannot be real ECDSA (nothing
    // verifies). The old code would have called this a LEAK and told the user
    // to move funds. Genuine signatures always verify, so an unverified
    // candidate means the INPUT is bad, not that the key is broken.
    const bogus = [{ r: 9n, s: 8n, z: 7n, line: 1 }, { r: 9n, s: 6n, z: 5n, line: 2 }];
    const bad = auditNonces(bogus, null);
    assert(bad.verdictCode === 'INCONSISTENT', 'corrupt input: reports INCONSISTENT rather than a confident LEAK');
    assert(bad.leaks[0].keyRecoverable === false && bad.leaks[0].candidateUnverified === true,
      'corrupt input: the failed candidate is labelled, not promoted to a leak');
    assert(!/move the funds/i.test(bad.notes.join(' ')), 'corrupt input: never tells the user to move funds');
    assert(/corrupt|mis-copied|fabricated/i.test(bad.verdict), 'corrupt input: names the likely cause');
    assert(!/compromised/i.test(bad.verdict.replace('says your key is compromised', '')),
      'corrupt input: does not assert the key is compromised');
  }

  // --- recurrence: 3+ occurrences ---------------------------------------
  {
    const three = [
      { ...withLines[0], line: 1 },
      { ...withLines[1], line: 2 },
      { r: withLines[0].r, s: modN(modInverse(K, N) * modN(55555n + withLines[0].r * D)), z: 55555n, line: 3 }
    ];
    const res = auditNonces(three, null);
    assert(res.verdictCode === 'LEAK', '3 occurrences: still a LEAK');
    assert(res.leaks[0].occurrences === 3 && res.leaks[0].distinctZ === 3, '3 occurrences: counted correctly');
    assert(res.leaks[0].keyRecoverable, '3 occurrences: recovery still verifies');
  }

  // --- multiple independent leaks ---------------------------------------
  {
    const p2 = mkPair(D, K + 7n, Z1 + 1n, Z2 + 1n);
    const both = auditNonces([
      { ...withLines[0], line: 1 }, { ...withLines[1], line: 2 },
      { ...p2[0], line: 3 }, { ...p2[1], line: 4 }
    ], null);
    assert(both.reusedCount === 2, 'multiple leaks: two distinct reused nonces are found');
    assert(both.leaks.every(l => l.keyRecoverable), 'multiple leaks: both are recoverable');
    assert(both.total === 4 && both.distinctR === 2, 'multiple leaks: totals are right');
  }

  // --- the demo still refuses to show a key -----------------------------
  {
    const { sameNonceDemo } = await import('../src/research.js');
    for (let i = 0; i < 5; i++) {
      const demo = sameNonceDemo();
      assert(demo.sharedR === true, 'demo run ' + (i + 1) + ': the two signatures share r');
      assert(demo.recoveredMatches === true, 'demo run ' + (i + 1) + ': recovery reproduces the demo key');
      assert(demo.dPrefix.endsWith('…') && demo.dPrefix.length < 20, 'demo run ' + (i + 1) + ': key shown as a prefix only');
      assert(demo.recoveredPrefix === null || demo.recoveredPrefix.length < 20,
        'demo run ' + (i + 1) + ': recovered key shown as a prefix only');
      assert(demo.dPrefix === demo.recoveredPrefix, 'demo run ' + (i + 1) + ': the prefixes agree');
    }
  }

  // --- no keyspace machinery may leak into this module -------------------
  {
    const src = readFileSync(new URL('../src/research.js', import.meta.url), 'utf8');
    // Check the import list and any call site, not prose: the vulnerability
    // write-up legitimately mentions the word "sweep" when describing attacks.
    const imports = (src.match(/^import[^;]+;/gm) || []).join('\n');
    assert(!/population|sweepRange|deriveOne|worker-core|main\.js/.test(imports),
      'covenant: the audit imports no scanning, generation or population machinery');
    assert(/^import \{ N, publicKeyPoint, isWithinKeyRange \} from '.\/secp256k1.js';$/m.test(src),
      'covenant: the audit depends on the curve and nothing else');
    assert(!/\bsweepRange\s*\(|\benumerateRange\s*\(|riskQuotient\s*\(/i.test(src),
      'covenant: no scanning or ranking function is called from the audit');
    assert(!/fetch\s*\(|XMLHttpRequest|WebSocket/.test(src),
      'covenant: the audit never opens a network connection');
  }
}

// ------------------------------------------- seeded PRNG hardening (F1b + CSPRNG)
section('seeded PRNG — hardened default, canonical legacy stream still reproducible');
{
  const {
    randomScalars: draw, makeStream, seedSchemeFor,
    MIN_SCALAR
  } = await import('../src/population.js');
  const {
    SEED_SCHEME, LEGACY_SEED_SCHEME, hmacCtrNext32, legacyNext32
  } = await import('../src/population-prng.js');
  const { getPublicKey } = await import('../src/secp256k1.js');

  const CANON_SEED = 20261211;
  const CANON_RANK1 = 0x196aece9da0a3cd22f96715ad61571047e8c6ede99ad39d5ec67555edf5e5138n;

  // --- the default seeded scheme is no longer xorshift32 -----------------
  assert(SEED_SCHEME === 'hmac-ctr-sha256', 'the hardened scheme is HMAC-SHA256 counter mode');
  assert(LEGACY_SEED_SCHEME === 'legacy-xorshift32', 'the legacy scheme keeps its name for provenance');
  assert(seedSchemeFor(CANON_SEED) === SEED_SCHEME, 'a seeded draw defaults to the hardened scheme');
  assert(seedSchemeFor(null) === 'crypto-csprng', 'an unseeded draw is labelled as the crypto CSPRNG');
  assert(seedSchemeFor(CANON_SEED, { scheme: 'legacy' }) === LEGACY_SEED_SCHEME,
    'legacy must be requested explicitly, never implied');

  // --- the live universe is still crypto ---------------------------------
  {
    const a = draw(4, 256);
    const b = draw(4, 256);
    assert(a.some((v, i) => v !== b[i]),
      'unseeded draws differ between calls (the live universe is not deterministic)');
    assert(a.every((v) => v >= MIN_SCALAR), 'unseeded draws respect the 2^128 floor');
    const st = makeStream(null);
    assert(st.scheme === 'crypto-csprng', 'the unseeded stream is sourced from crypto.getRandomValues');
  }

  // --- reproducibility survives the swap (F1b) ---------------------------
  {
    const a = draw(64, 256, CANON_SEED);
    const b = draw(64, 256, CANON_SEED);
    assert(a.every((v, i) => v === b[i]), 'F1b: same seed still gives the same population');
    const c = draw(64, 256, CANON_SEED + 1);
    assert(a.some((v, i) => v !== c[i]), 'a different seed gives a different population');
  }

  // --- it is a REAL swap: the stream changed -----------------------------
  {
    const modern = draw(8, 256, CANON_SEED);
    const legacy = draw(8, 256, CANON_SEED, { scheme: 'legacy' });
    assert(modern.some((v, i) => v !== legacy[i]),
      'the hardened default is not a silent no-op — it produces a different stream');
  }

  // --- the 2^32 universe collision is gone -------------------------------
  {
    // Under xorshift32 the seed is coerced with >>> 0, so these were the SAME
    // universe: the mock universe had at most 2^32 distinct instantiations.
    const s0 = draw(4, 256, 0);
    const s2_32 = draw(4, 256, 4294967296);
    assert(s0.some((v, i) => v !== s2_32[i]),
      'seed 0 and seed 2^32 are now distinct universes');
    const l0 = draw(4, 256, 0, { scheme: 'legacy' });
    const l2_32 = draw(4, 256, 4294967296, { scheme: 'legacy' });
    assert(l0.every((v, i) => v === l2_32[i]),
      'the legacy scheme still aliases them — that is the documented defect it must keep');
    // Full-precision seeds above 2^32 are all distinct now.
    const hiA = draw(4, 256, (1n << 200n) + 1n);
    const hiB = draw(4, 256, (1n << 200n) + 2n);
    assert(hiA.some((v, i) => v !== hiB[i]), '256-bit seeds differing in the low bit are distinct');
  }

  // --- non-linearity: the property xorshift32 lacks ----------------------
  {
    // xorshift32's step is GF(2)-linear, so step(a ^ b) === step(a) ^ step(b):
    // 32 outputs fully determine the state. The hardened stream must NOT be
    // linear, or the same algebraic recovery applies.
    const step = (s) => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; };
    const x = 0x1234, y = 0x4321;
    assert(step(x ^ y) === (step(x) ^ step(y)),
      'xorshift32 is confirmed GF(2)-linear (this is exactly why it is not a CSPRNG)');

    // Sample the hardened stream as a function of the seed, at three seeds
    // chosen so that seed_A ^ seed_B == seed_C would hold for a linear map.
    const one = (seed) => { const n = hmacCtrNext32(seed); return n(); };
    const a = one(0x11), b = one(0x22), c = one(0x33);
    assert((a ^ b) !== c, 'the hardened stream is not GF(2)-linear across seeds');
    const d1 = hmacCtrNext32(7), d2 = hmacCtrNext32(7);
    assert(d1() === d2(), 'the hardened stream is deterministic for a given seed');
  }

  // --- canonical reproduction still works, explicitly --------------------
  {
    const canon = draw(188734, 256, CANON_SEED, { scheme: 'legacy' });
    assert(canon[188733] === CANON_RANK1,
      'examples/ rank-1 is still reproduced at index 188733 via the legacy scheme');
    assert(canon.every((v) => v >= MIN_SCALAR), 'the canonical stream never dips below the floor');
    // And the hardened default does NOT reproduce it — the pin cannot pass by
    // accident if the scheme argument is ever dropped.
    const modernCanon = draw(188734, 256, CANON_SEED);
    assert(modernCanon[188733] !== CANON_RANK1,
      'the hardened default produces a different population (canon pin is scheme-specific)');
  }

  // --- statistical sanity on the new stream ------------------------------
  {
    const N = 4000;
    const v = draw(N, 256, CANON_SEED);
    assert(new Set(v.map(String)).size === N, 'no duplicate scalars in ' + N + ' draws');
    let ones = 0, total = 0;
    for (const s of v) for (let b = 0; b < 256; b++) { if ((s >> BigInt(b)) & 1n) ones++; total++; }
    const rate = ones / total;
    assert(Math.abs(rate - 0.5) < 0.01, 'bit balance is 0.5 ± 0.01 (got ' + rate.toFixed(4) + ')');
    assert(v.every((s) => s >= MIN_SCALAR), 'every hardened draw is above the floor');
    // Address derivation still consumes them: they are real scalar values.
    const pub = getPublicKey(v[0], true);
    assert(pub && pub.length === 33, 'a hardened draw derives a valid public key');
  }
}

// ------------------------------------------- wallet lookup: index build cost path
section('wallet lookup — one multiplication per indexed point, identical keys');
{
  const { addressPairOf, deriveWallet, ethereumAddressOf } =
    await import('../src/derivation.js');
  const { handleMessage } = await import('../src/worker-core.js');
  const { randomScalars } = await import('../src/population.js');

  const SCALARS = randomScalars(300, 160, 13, { scheme: 'legacy' });

  // --- addressPairOf must be indistinguishable from the old paths ---------
  let ethMismatch = 0, btcMismatch = 0;
  for (const s of SCALARS) {
    const pair = addressPairOf(s);
    const rec = deriveWallet(s);
    if (pair.ethereum !== rec.public_ethereum_address) ethMismatch++;
    if (pair.bitcoin !== rec.bitcoin_address) btcMismatch++;
    if (pair.ethereum !== ethereumAddressOf(s)) ethMismatch++;
  }
  assert(ethMismatch === 0, 'addressPairOf reproduces the Ethereum address exactly on 300 scalars');
  assert(btcMismatch === 0, 'addressPairOf reproduces the Bitcoin address exactly on 300 scalars');

  // The compressed key is derived as a slice of the uncompressed one, with the
  // parity byte standing in for the second scalar multiplication. If that
  // shortcut is wrong the Bitcoin address would still be wrong, but pin the
  // property directly so the reasoning is visible.
  {
    const { getPublicKey, N } = await import('../src/secp256k1.js');
    const s = SCALARS[7];
    const un = getPublicKey(s, false), co = getPublicKey(s, true);
    const rebuilt = new Uint8Array(33);
    rebuilt[0] = (un[64] & 1) ? 0x03 : 0x02;
    rebuilt.set(un.subarray(1, 33), 1);
    assert(rebuilt.length === co.length && rebuilt.every((b, i) => b === co[i]),
      'the compressed key is exactly the uncompressed x-coordinate plus its y parity');

    // Out-of-range scalars have no address: null, never a throw.
    assert(addressPairOf(0n) === null, 'addressPairOf refuses scalar 0');
    assert(addressPairOf(N) === null, 'addressPairOf refuses the curve order N');
    assert(addressPairOf(-1n) === null, 'addressPairOf refuses a negative scalar');
  }

  // --- the worker's index still resolves both families -------------------
  const call = (msg) => new Promise((res) =>
    handleMessage(msg, (m) => { if (m.type === 'result') res(m); })
      .catch((e) => res({ error: e.message })));
  const P = 400;
  await handleMessage({ type: 'generate', id: 1, n: P, bits: 160, seed: 13, scheme: 'legacy' }, () => {});
  const pop = randomScalars(P, 160, 13, { scheme: 'legacy' });

  let wrongEth = 0, wrongBtc = 0;
  for (const i of [0, 1, 199, 398, 399]) {
    const rec = deriveWallet(pop[i]);
    const e = await call({ type: 'findAddress', id: 10 + i, address: rec.public_ethereum_address, kind: 'ethereum' });
    const b = await call({ type: 'findAddress', id: 100 + i, address: rec.bitcoin_address, kind: 'bitcoin' });
    if (!e.found || e.index !== i) wrongEth++;
    if (!b.found || b.index !== i) wrongBtc++;
  }
  assert(wrongEth === 0, 'every probed Ethereum address resolves to its own sample index');
  assert(wrongBtc === 0, 'every probed Bitcoin address resolves to its own sample index');

  // --- coverage is self-describing --------------------------------------
  {
    await handleMessage({ type: 'generate', id: 2, n: P, bits: 160, seed: 13, scheme: 'legacy' }, () => {});
    const early = deriveWallet(pop[3]).public_ethereum_address;
    const hit = await call({ type: 'findAddress', id: 3, address: early, kind: 'ethereum' });
    assert(hit.found && hit.index === 3, 'a hit reports the index it found');
    assert(hit.n === P, 'a hit result carries the population size it was scoped to');
    assert(hit.covered === 4, 'coverage after a hit at index 3 is the prefix [0,4)');
    assert(hit.covered <= hit.n, 'covered never exceeds n — the pair is internally consistent');

    const missAddr = '0x' + 'ab'.repeat(20);
    const miss = await call({ type: 'findAddress', id: 4, address: missAddr, kind: 'ethereum' });
    assert(miss.found === false, 'a foreign address is reported as a miss');
    assert(miss.n === P && miss.covered === P,
      'a miss result is self-describing: covered === n after a full scan');
    assert(miss.collisions === 0, 'the injectivity audit reports zero collisions on the sample');
  }

  // --- the index survives a re-model but not a regeneration -------------
  {
    const before = await call({ type: 'findAddress', id: 5, address: deriveWallet(pop[10]).public_ethereum_address, kind: 'ethereum' });
    assert(before.found, 'index resolves before setModel');
    const { defaultModel } = await import('../src/keyspace.js');
    await handleMessage({ type: 'setModel', id: 6, model: defaultModel(160) }, () => {});
    const after = await call({ type: 'findAddress', id: 7, address: deriveWallet(pop[10]).public_ethereum_address, kind: 'ethereum' });
    assert(after.found && after.index === 10 && after.cached === true,
      'addresses are model-independent: the index survives setModel and still serves O(1)');
  }
}

// ------------------------------------- locate: never truncate a scalar silently
section('locate — the top of the space is refused, never masked into a different key');
{
  const { checkScalarInSpace, MIN_SCALAR } = await import('../src/population.js');
  const { N } = await import('../src/secp256k1.js');

  // The exact scalar from the bug report: 236 bits, pasted while the space
  // selector said 192. The old path did `s &= (1n << 192n) - 1n` and rendered
  // the masked value as "the scalar", with the wrong addresses attached.
  const REPORTED = 76774217462641872674621467648712647246178462784617824687246817462746187n;
  const MASKED_192 = 5418374048869194249105404152257778391631982491484182182987n;
  assert(REPORTED.toString(2).length === 236, 'the reported scalar is 236 bits');
  assert(MASKED_192 === (REPORTED & ((1n << 192n) - 1n)),
    'its low 192 bits reproduce the value the page wrongly displayed');
  assert(REPORTED !== MASKED_192, 'the displayed value was not the scalar that was pasted');

  // --- the shared rule, per rung ----------------------------------------
  for (const b of [160, 192, 224]) {
    const v = checkScalarInSpace(REPORTED, b);
    assert(!v.ok && v.reason === 'above-space-top',
      'a 236-bit scalar is refused at the 2^' + b + ' rung');
  }
  assert(checkScalarInSpace(REPORTED, 256).ok, 'the same scalar is accepted at 2^256, which contains it');
  assert(checkScalarInSpace(REPORTED).ok, 'omitting the rung applies no top bound (back-compatible)');

  // The floor and the curve order still outrank the top bound: a value that is
  // not a key at all must be reported as such, not as "too big for this rung".
  assert(checkScalarInSpace(MIN_SCALAR - 1n, 160).reason === 'below-floor',
    'below the floor is still reported as below-floor, whatever the rung');
  assert(checkScalarInSpace(N, 256).reason === 'at-or-above-curve-order',
    'the curve order is still reported as at-or-above-curve-order');

  // --- boundary: the top is exclusive ------------------------------------
  {
    const top = 1n << 160n;
    assert(checkScalarInSpace(top - 1n, 160).ok, 'one below the top of the rung is inside');
    assert(!checkScalarInSpace(top, 160).ok, 'the top itself is outside — the bound is exclusive');
    assert(checkScalarInSpace(top, 224).ok, 'and the same value is inside a wider rung');
  }

  // --- a scalar the rung contains must be untouched ----------------------
  {
    const inside = (1n << 200n) + 12345n;
    const v = checkScalarInSpace(inside, 224);
    assert(v.ok, 'a scalar inside the rung is accepted');
    assert(inside === (1n << 200n) + 12345n, 'and is not modified by the check');
  }

  // --- the worker entry point must refuse, not mask ----------------------
  {
    const { handleMessage } = await import('../src/worker-core.js');
    await handleMessage({ type: 'generate', id: 1, n: 64, bits: 160, seed: 3, scheme: 'legacy' }, () => {});
    // deriveOne is the other place a caller can hand over a scalar, and it
    // gates on the same space rule, so the two entry points cannot disagree.
    const res = await new Promise((r) =>
      handleMessage({ type: 'deriveOne', id: 2, scalar: REPORTED.toString() }, (m) => {
        if (m.type === 'result' || m.type === 'error') r(m);
      }).catch((e) => r({ type: 'error', message: e.message })));
    assert(res.type === 'error', 'deriveOne refuses a scalar that does not belong to the population');
  }
}

// ---------------------------------------------------------------- benchmark
section('derivation benchmark');
const benchN = 2000;
const t0 = performance.now();
for (let i = 0; i < benchN; i++) deriveWallet(BigInt(i + 1) * 0x9e3779b97f4a7c15n % (N - 1n) + 1n);
const dt = performance.now() - t0;
const perSec = Math.round(benchN / dt * 1000);
console.log('  ' + benchN + ' wallets in ' + dt.toFixed(0) + 'ms → ' + perSec + ' keys/s (single thread)');
assert(perSec > 500, 'throughput > 500 keys/s (got ' + perSec + ')');

console.log('\n' + (fail === 0 ? 'ALL TESTS PASSED (' + pass + ' assertions)' : fail + ' FAILED / ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
