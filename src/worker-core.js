/**
 * Scalarverse — engine worker core.
 * Owns the heavy data pipeline (message handlers only — transport-free so
 * the same code runs inside the module worker OR as an emergency main-thread
 * fallback when Worker construction fails):
 *   'generate'     population sampling + geometry fill
 *   'deriveOne'    single wallet derivation + Wallet_[hash].txt generation
 *   'deriveBatch'  bulk derivation + BlockchainData_Dump.json generation
 *   'setModel'     live-sync model overwrite
 *   'reproject'    re-weight existing points under a new model
 */
import { pointFromScalar, defaultModel } from './keyspace.js';
import { randomScalars, fillRange, seedSchemeFor } from './population.js';
import { deriveWallet, ethereumAddressOf, addressPairOf, scalarHex } from './derivation.js';
import { scanWeakKeys } from './audit.js';
import { checkScalarInSpace, MIN_SCALAR } from './population.js';
import { buildWalletTxt, buildDumpJson, buildReadinessManifest, buildAddressTxt, buildAddressOnlyTxt, addressTxtCount, walletFilename } from './export.js';
import { computeVim, VIM_DEFAULTS, kthNeighborDistancesAsync } from './metrics.js';
import { generateProbes } from './probes.js';
import { computeOmega, omegaConfidence, stressTestSIH, OMEGA_DEFAULTS } from './mse.js';
import { computeSnrMax, SNR_DEFAULTS } from './snr.js';
import { measurePopulationBridge, pciForRanking, PCI_SCHEMA_ID } from './pci.js';
import { extract as hfpsExtract, HFPS_DEFAULTS, HFPS_SCHEMA_ID } from './hfps.js';
import { evaluateATF } from './atf.js';
import { selectParetoCandidates, generatePerturbations, IROI_DEFAULTS } from './iroi.js';
import { arbitrate, findHWI, cascade, deviationTest, ARBITER_DEFAULTS } from './arbiter.js';
import { executiveSummary, runHPA, decisionConfidenceQuotient, hpaScore } from './odal.js';
import { fuseLocality, realWorldDeviation, runAHC, validateObservation, EDFP_SCHEMA_ID } from './edfp.js';
import { deploymentBrief } from './radv.js';
import { signEip1559, signP2pkh, base58checkDecode } from './txsign.js';
import { isWithinKeyRange } from './secp256k1.js';

/**
 * SNR rank-list limits.
 *
 * MAX_K bounds the ranked list at the largest sample the engine will
 * materialise (2,000,000). It is a payload bound, not a compute bound: the
 * feature pass already touches every point, so ranking costs the same whether
 * K is 100 or n.
 *
 * EAGER_ADDRESS_K is the point past which per-row key derivation stops being
 * free. Above it the ranking is returned WITHOUT addresses and `snrDerive`
 * materialises them for the rows a caller asks about. 5,000 rows is ~4.5 s of
 * derivation — the most that can pass without the UI reading as frozen.
 */
export const SNR_MAX_K = 2000000;
export const SNR_EAGER_ADDRESS_K = 5000;

let model = defaultModel(); // mutable: overwritten by live-sync models

// owned state for re-projection under live population models
// addrIndex: the inverse of the deterministic mapping, over the SAMPLED
// manifold only (never the raw 2^256 space: that space cannot be enumerated,
// so the sample is the largest invertible set this engine can offer). Two
// native hash maps, keyed on normalized address bytes (micro-benchmark:
// ~6x faster end-to-end than prefixed string keys; docs/LOOKUP.md):
//   eth: Map<40-char lowercase hex of the 160-bit address, sample index>
//   btc: Map<base58check address, sample index>
// `covered` is the contiguous prefix [0, covered) the maps hold. Both key
// families are filled in the same pass — one secp256k1 multiplication yields
// both addresses. `collisions` counts keys that mapped to two different
// sample indices: the injectivity audit of the deterministic mapping on the
// sample (cryptographically improbable, so the expected value is 0 and
// anything else is a finding).
let state = { words: null, wordCount: 8, n: 0, bits: 256, vim: null, omega: null, arbiterHistory: [], addrIndex: freshAddrIndex(), recordCache: new Map() };

function freshAddrIndex() {
  return { eth: new Map(), btc: new Map(), covered: 0, collisions: 0 };
}

function putAddr(ai, map, key, index) {
  const prev = map.get(key);
  if (prev === undefined) { map.set(key, index); return 'new'; }
  if (prev === index) return 'same';
  ai.collisions = (ai.collisions || 0) + 1;
  return 'collision';
}

function cacheAddr(index, rec) {
  if (!state.addrIndex) state.addrIndex = freshAddrIndex();
  const ai = state.addrIndex;
  putAddr(ai, ai.eth, rec.public_ethereum_address.replace(/^0x/i, '').toLowerCase(), index);
  putAddr(ai, ai.btc, rec.bitcoin_address, index);
}

// Index one sample point WITHOUT building a full wallet record.
//
// The index needs effectly two strings: the lowercase 40-hex Ethereum address
// and the base58check Bitcoin address. `deriveWallet` also builds the decimal
// scalar, the 64-hex private key, scalar_hash, and BOTH public-key encodings —
// and computes the compressed key with a SECOND scalar multiplication.
//
// `addressPairOf` takes one multiplication and derives the compressed key as a
// slice of the uncompressed one (parity byte + x-coordinate), measured at 602
// us vs 1,272 us per point. The lookup index derives every point it touches,
// so this is the difference between a 2.6 s first-scan and a 1.2 s one on a
// 2,000-point population.
//
// Returns the same {ethereum, bitcoin} key material the map is built from, so
// the index contents are unchanged byte for byte.
function indexPointFast(i) {
  const wc = state.wordCount;
  const scalar = scalarFromWords(state.words, i * wc, wc);
  const pair = addressPairOf(scalar);
  if (!pair) return null;
  if (!state.addrIndex) state.addrIndex = freshAddrIndex();
  const ai = state.addrIndex;
  putAddr(ai, ai.eth, pair.ethereum.replace(/^0x/i, '').toLowerCase(), i);
  putAddr(ai, ai.btc, pair.bitcoin, i);
  return pair;
}

// Density of the sample in the whole keyspace, as a float (2^-75…2^-72).
const sampleDensity = (n, bits) => (n > 0 && bits > 0 ? n / 2 ** bits : 0);

// Index-health block attached to every report — the coverage metric that
// quantifies how much of the search space the index actually covers.
function indexStats(ai, total) {
  return {
    // `n` travels WITH the stats. It used to be omitted, so the UI backfilled
    // coverage from its own `sampled` variable — which is the population the
    // page last asked for, not necessarily the one the worker holds. A lookup
    // result should be self-describing: covered/n is the coverage claim, and
    // both halves have to come from the same place.
    n: total,
    covered: ai ? Math.min(ai.covered, total) : 0,
    distinctEth: ai ? ai.eth.size : 0,
    distinctBtc: ai ? ai.btc.size : 0,
    collisions: ai ? (ai.collisions || 0) : 0,
    sampleDensity: total ? sampleDensity(total, state.bits) : 0,
  };
}

// Derive one sample point and feed the inverse index. Returns null for
// out-of-range scalars (they have no address). Shared by the indexSample
// full pass and the findAddress incremental pass so both always agree.
function indexOnePoint(i) {
  // Fast path: one scalar multiplication, no throwaway record fields.
  return indexPointFast(i);
}

/**
 * Per-point model terms → the Ontological State Vector Ω over the
 * simulated manifold. Ω replaces the VIM reading: it does not score
 * "wealth", it measures the informational distance between the
 * deterministic mapping 𝒟 and the observed parameter variance 𝒱,
 * localized by the Locality Index. See src/mse.js / docs/MSE.md.
 */
function computeOmegaState(arrays, scalars, bits, model, bins = OMEGA_DEFAULTS.bins, weights = OMEGA_DEFAULTS.weights, rk = null) {
  const n = scalars.length;
  const luminosity = new Float32Array(n);
  for (let i = 0; i < n; i++) luminosity[i] = pointFromScalar(scalars[i], bits, model).wealth;
  const omega = computeOmega({ positions: arrays.positions, luminosity, bins, weights, rk });
  omega.scalar.confidenceInterval = omegaConfidence(omega.omega, { seed: OMEGA_DEFAULTS.seed });
  return omega;
}

/** Per-point model terms → VIM over the simulated population. */
function computeVimState(arrays, scalars, bits, model, k = VIM_DEFAULTS.k, weights = VIM_DEFAULTS.weights) {
  const n = scalars.length;
  const luminosity = new Float32Array(n);
  const base = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = pointFromScalar(scalars[i], bits, model);
    luminosity[i] = p.wealth;
    let boost = 0;
    if (p.cluster >= 0 && model.clusters[p.cluster]) {
      const c = model.clusters[p.cluster];
      boost = 2 * (c.hub || 0) * (c.weight ?? c.share ?? 0);
    }
    base[i] = (0.4 + 0.6 * p.wealth) * (1 + boost);
  }
  const alpha = model.wealthAlpha || 1.2;
  const turnover = Math.max(0.5, Math.min(2.0, alpha / 1.2));
  return computeVim({ positions: arrays.positions, luminosity, base, turnover, k, weights });
}

function scalarFromWords(words, off, count) {
  let d = 0n;
  for (let k = 0; k < count; k++) d = (d << 32n) | BigInt(words[off + k]);
  return d;
}

/** Yield to the worker event loop so queued messages are serviced. */
export function yieldToLoop() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// deriveOne record cache: keyed by lowercase scalar hex, capped FIFO.
// `prefetch` warms it for the drawn window so a click during browsing is a
// map lookup instead of a derivation. Stores record+point only — the .txt is
// rebuilt on a hit (cheap string work), which keeps a full-sample warm-up
// bounded instead of holding 200k export files in memory.
const RECORD_CACHE_MAX = 50000;
function slimRecord(record) {
  return {
    scalar_value: record.scalar_value,
    scalar_hex: record.scalar_hex,
    private_key_hex: record.private_key_hex,
    public_ethereum_address: record.public_ethereum_address,
    bitcoin_address: record.bitcoin_address,
    scalar_hash: record.scalar_hash,
    valid: record.valid,
  };
}
function cacheRecord(key, record, point) {
  if (!state.recordCache) state.recordCache = new Map();
  if (state.recordCache.size >= RECORD_CACHE_MAX) {
    const oldest = state.recordCache.keys().next().value;
    if (oldest !== undefined) state.recordCache.delete(oldest);
  }
  state.recordCache.set(key, {
    record: slimRecord(record),
    point: { x: point.x, y: point.y, z: point.z, family: point.family, wealth: point.wealth },
  });
}

/** Handle one engine message. `post(message)` delivers the reply. */
export async function handleMessage(msg, post) {
  const { id } = msg;
  try {
    if (msg.type === 'generate') {
      // Async + chunked. A worker runs one task at a time, so a multi-second
      // synchronous build here starves EVERY queued request: a deriveOne behind
      // it was measured at 12.7s on a 200k boot generation, which the UI showed
      // as an indefinite "Deriving wallet in engine worker…". Yielding between
      // chunks lets a locate/pick land in well under a second.
      const n = msg.n, bits = msg.bits;
      // A live universe is unseeded by default (crypto RNG). Passing `seed`
      // makes the population reproducible, which is what DCL item D01 checks
      // and what any result must be re-derivable from.
      // `scheme: 'legacy'` reproduces the published canon in examples/ (cut from
      // the original xorshift32 stream). Omit it for the hardened default.
      const scalars = randomScalars(n, bits,
        msg.seed !== undefined ? msg.seed : null,
        msg.scheme ? { scheme: msg.scheme } : {});
      const arrays = {
        positions: new Float32Array(n * 3),
        colors: new Float32Array(n * 3),
        sizes: new Float32Array(n),
        phases: new Float32Array(n),
      };
      const wordCount = Math.ceil(bits / 32);
      const words = new Uint32Array(n * wordCount);

      const started = { id, n, bits };
      state = { words, wordCount, n: 0, bits, arrays, vim: null, omega: null, addrIndex: freshAddrIndex(), recordCache: new Map() };

      const CHUNK = Math.max(1000, Math.min(8000, Math.ceil(n / 24)));
      for (let from = 0; from < n; from += CHUNK) {
        const to = Math.min(n, from + CHUNK);
        fillRange(arrays, scalars, from, to, bits, model);
        for (let i = from; i < to; i++) {
          let d = scalars[i];
          for (let k = wordCount - 1; k >= 0; k--) { words[i * wordCount + k] = Number(d & 0xffffffffn); d >>= 32n; }
        }
        post({ type: 'progress', id, done: to, total: n });
        if (to < n) await yieldToLoop();
      }

      state.n = n;
      // The k-NN scan is ~half of the remaining cost and is also the one block
      // that can be chunked cheaply, so it is computed here (yielding) and the
      // Ω statistic reuses it instead of scanning a second time.
      post({ type: 'progress', id, done: n, total: n, phase: 'statistics' });
      const rk = await kthNeighborDistancesAsync(arrays.positions, n, OMEGA_DEFAULTS.k, { yieldFn: yieldToLoop });
      await yieldToLoop();
      const vim = computeVimState(arrays, scalars, bits, model);
      await yieldToLoop();
      const omega = computeOmegaState(arrays, scalars, bits, model, OMEGA_DEFAULTS.bins, OMEGA_DEFAULTS.weights, rk);
      state.vim = vim;
      state.omega = omega;
      post({
        type: 'result', id: started.id, n, bits, wordCount,
        positions: arrays.positions, colors: arrays.colors,
        sizes: arrays.sizes, phases: arrays.phases, words,
        vim: { scores: vim.scores, thresholds: vim.thresholds, params: vim.params },
        omega: { omega: omega.omega, scalar: omega.scalar, thresholds: omega.thresholds, params: omega.params },
        // Provenance: which stream produced this population. Without it a
        // generator swap changes every published number silently.
        seedScheme: seedSchemeFor(msg.seed !== undefined ? msg.seed : null,
          msg.scheme ? { scheme: msg.scheme } : {}),
      });
      return;
    }

    if (msg.type === 'setModel') {
      model = msg.model;
      post({ type: 'result', id, applied: true });
      return;
    }

    if (msg.type === 'reproject') {
      if (msg.model) model = msg.model;
      const words = msg.words || state.words;
      const wc = msg.wordCount || state.wordCount;
      const n = msg.n || state.n;
      const bits = msg.bits || state.bits;
      if (!words || !n) throw new Error('reproject: no population to re-weight');
      const scalars = new Array(n);
      for (let i = 0; i < n; i++) scalars[i] = scalarFromWords(words, i * wc, wc);
      const arrays = {
        positions: new Float32Array(n * 3),
        colors: new Float32Array(n * 3),
        sizes: new Float32Array(n),
        phases: new Float32Array(n),
      };
      fillRange(arrays, scalars, 0, n, bits, model);
      const prevAddr = state.addrIndex; // addresses are model-independent — cache stays valid
      const prevAddrList = state.addrList, prevAddrListCovered = state.addrListCovered; // same: keep the ordered address cache
      // …but the derive cache holds POINTS, which this reproject moves:
      // rebuild it rather than serve positions from the old model.
      state = { words, wordCount: wc, n, bits, arrays, vim: null, omega: null, addrIndex: prevAddr || freshAddrIndex(), addrList: prevAddrList || null, addrListCovered: prevAddrListCovered || 0, recordCache: new Map() };
      const vim = computeVimState(arrays, scalars, bits, model);
      const omega = computeOmegaState(arrays, scalars, bits, model);
      state.vim = vim;
      state.omega = omega;
      post({
        type: 'result', id, n, reprojected: true,
        positions: arrays.positions, colors: arrays.colors,
        sizes: arrays.sizes, phases: arrays.phases,
        vim: { scores: vim.scores, thresholds: vim.thresholds, params: vim.params },
        omega: { omega: omega.omega, scalar: omega.scalar, thresholds: omega.thresholds, params: omega.params },
      });
      return;
    }

    if (msg.type === 'deriveOne') {
      const scalar = BigInt(msg.scalarHex);
      // The floor binds every entry point, not just the generator. A scalar
      // below 2^128 is not part of this space, so there is no record to return
      // for it — and deriving one would be answering a question the space
      // cannot pose. Same refusal the locate box gives, at the worker's layer.
      const verdict = checkScalarInSpace(scalar);
      if (!verdict.ok) {
        post({
          type: 'error', id,
          error: verdict.reason === 'below-floor'
            ? 'deriveOne: scalar is below the 2^128 floor (minimum ' + MIN_SCALAR + ') — not part of this space'
            : 'deriveOne: scalar is at or above the secp256k1 curve order — not a valid key',
        });
        return;
      }
      const key = ('0x' + scalar.toString(16)).toLowerCase();
      let entry = state.recordCache ? state.recordCache.get(key) : null;
      const wasCached = !!entry;
      if (!entry) {
        // Miss → derive once, then serve every later click (or prefetch hit)
        // from the cache. Stays synchronous: the interactive fast-lane test
        // relies on deriveOne completing without yielding.
        const record = deriveWallet(scalar);
        const point = pointFromScalar(scalar, msg.bits, model);
        cacheRecord(key, record, point);
        entry = state.recordCache.get(key);
      }
      post({
        type: 'result', id,
        cached: wasCached,
        record: entry.record,
        point: entry.point,
        txt: buildWalletTxt(entry.record, entry.point),
        filename: walletFilename(entry.record),
      });
      return;
    }

    if (msg.type === 'prefetch') {
      // Warm the record cache for [from, to) in the background so clicks over
      // the drawn window resolve instantly. Chunked with yields so interactive
      // messages interleave — the worker must stay responsive mid-warm-up,
      // which is the entire point of the fast lane.
      if (!state.words || !state.n) throw new Error('prefetch: no population');
      const to = Math.min(state.n, Math.max(0, msg.to | 0));
      const from = Math.max(0, Math.min(to, msg.from | 0));
      if (!state.recordCache) state.recordCache = new Map();
      const t0 = Date.now();
      let derived = 0, already = 0;
      const CHUNK = 100;
      for (let i = from; i < to;) {
        const end = Math.min(to, i + CHUNK);
        for (; i < end; i++) {
          const s = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
          const key = ('0x' + s.toString(16)).toLowerCase();
          if (state.recordCache.has(key)) { already++; continue; }
          cacheRecord(key, deriveWallet(s), pointFromScalar(s, state.bits, model));
          derived++;
        }
        post({ type: 'progress', id, done: i - from, total: to - from });
        if (i < to) await yieldToLoop();
      }
      post({
        type: 'result', id, from, to, derived, already,
        cacheSize: state.recordCache.size, elapsedMs: Date.now() - t0,
      });
      return;
    }

    if (msg.type === 'deriveBatch') {
      const { words, wordCount, bits, from, to, scope, requestedTotal, sampleCount } = msg;
      const payloadKind = msg.payload === 'readiness' ? 'readiness'
        : msg.payload === 'addresses' ? 'addresses'
        : msg.payload === 'addresses_only' ? 'addresses_only'
        : 'dump';
      const total = to - from;

      // Fast path for the two address text exports: if this universe's
      // addresses are already cached for [from, to), build the file straight
      // from the cache — no re-derivation. The addresses were computed once
      // (the expensive k*G step); both buttons and every repeat click read
      // the same cache. This caches THIS tool's own generated set only; it
      // does not speed up deriving new scalars.
      if ((payloadKind === 'addresses' || payloadKind === 'addresses_only')
          && Array.isArray(state.addrList) && (state.addrListCovered || 0) >= to && from === 0) {
        const cachedRecs = [];
        for (let i = from; i < to; i++) {
          const e = state.addrList[i];
          if (e) cachedRecs.push({ public_ethereum_address: e.eth, scalar_value: e.scalar });
        }
        post({ type: 'progress', id, done: total, total });
        const txtC = payloadKind === 'addresses_only'
          ? buildAddressOnlyTxt(cachedRecs) : buildAddressTxt(cachedRecs);
        post({ type: 'result', id, txt: txtC, count: addressTxtCount(cachedRecs), payload: payloadKind, cached: true });
        return;
      }

      const records = [];
      if (!state.addrList) { state.addrList = []; state.addrListCovered = 0; }
      for (let i = from; i < to; i++) {
        const scalar = scalarFromWords(words, i * wordCount, wordCount);
        const rec = deriveWallet(scalar);
        const p = pointFromScalar(scalar, bits, model);
        records.push({ index: i, ...rec, ...p });
        cacheAddr(i, rec);
        // populate the ordered address-list cache (address + scalar only)
        state.addrList[i] = { eth: rec.public_ethereum_address, scalar: rec.scalar_value };
        if ((i - from) % 2000 === 0) post({ type: 'progress', id, done: i - from, total });
      }
      if (from === 0) state.addrListCovered = Math.max(state.addrListCovered || 0, to);
      if (state.addrIndex && from <= state.addrIndex.covered) {
        state.addrIndex.covered = Math.max(state.addrIndex.covered, to);
      }
      post({ type: 'progress', id, done: total, total });
      const meta = {
        spaceBits: bits,
        requestedTotal: BigInt(requestedTotal),
        sampleCount,
        scope,
        records,
      };
      // The plain address list carries NO key material, so it is built here
      // from the derived records and returned as text rather than JSON. One
      // "<address> <scalar>" line per wallet, nothing else.
      if (payloadKind === 'addresses' || payloadKind === 'addresses_only') {
        const txt = payloadKind === 'addresses_only'
          ? buildAddressOnlyTxt(records) : buildAddressTxt(records);
        post({ type: 'result', id, txt, count: addressTxtCount(records), payload: payloadKind });
        return;
      }
      const json = payloadKind === 'readiness' ? buildReadinessManifest(meta) : buildDumpJson(meta);
      post({ type: 'result', id, json, count: records.length, payload: payloadKind });
      return;
    }

    if (msg.type === 'vim') {
      // recompute VIM with caller-chosen k / weights (no regeneration)
      if (!state.words || !state.n) throw new Error('vim: no population yet');
      const k = msg.k || VIM_DEFAULTS.k;
      const weights = msg.weights || VIM_DEFAULTS.weights;
      const { words, wordCount: wc, n, bits, arrays } = state;
      const scalars = new Array(n);
      for (let i = 0; i < n; i++) scalars[i] = scalarFromWords(words, i * wc, wc);
      const vim = computeVimState(arrays, scalars, bits, model, k, weights);
      const omega = computeOmegaState(arrays, scalars, bits, model, msg.bins || OMEGA_DEFAULTS.bins, msg.omegaWeights || OMEGA_DEFAULTS.weights);
      state.vim = vim;
      state.omega = omega;
      post({
        type: 'result', id,
        vim: { scores: vim.scores, thresholds: vim.thresholds, params: vim.params },
        omega: { omega: omega.omega, scalar: omega.scalar, thresholds: omega.thresholds, params: omega.params },
      });
      return;
    }

    if (msg.type === 'vimDetail') {
      if (!state.vim) throw new Error('vimDetail: no VIM computed yet');
      const i = msg.index | 0;
      const vim = state.vim;
      if (i < 0 || i >= vim.scores.length) throw new Error('vimDetail: index out of range');
      const c = vim.components;
      const sorted = Float64Array.from(vim.scores).sort();
      const rank = sorted.findIndex((v) => v >= vim.scores[i]);
      post({
        type: 'result', id,
        index: i,
        score: vim.scores[i],
        percentile: 1 - rank / sorted.length,
        components: {
          density: c.density[i],
          velocity: c.velocity[i],
          luminous: c.luminous[i],
        },
        thresholds: vim.thresholds,
      });
      return;
    }

    if (msg.type === 'signTransfer') {
      // PROVENANCE GATE: the signing key is re-derived from the session's
      // generated sample — a pasted/foreign private key can never enter.
      const i = msg.index | 0;
      if (!state.words || !state.n) throw new Error('signTransfer: no generated population — generate a universe first');
      if (i < 0 || i >= state.n) throw new Error('signTransfer: index outside the session-generated sample (provenance gate)');
      const d = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
      if (!isWithinKeyRange(d)) throw new Error('signTransfer: sampled scalar outside secp256k1 key range');
      let signed;
      if (msg.chain === 'ethereum') {
        signed = signEip1559({
          d,
          chainId: msg.chainId ?? 1,
          nonce: msg.nonce,
          maxPriorityFeePerGas: msg.maxPriorityFeePerGas,
          maxFeePerGas: msg.maxFeePerGas,
          gasLimit: msg.gasLimit ?? 21000,
          to: msg.destination,
          value: msg.amountWei,
        });
      } else if (msg.chain === 'bitcoin') {
        signed = signP2pkh({
          d,
          prevouts: msg.prevouts,
          destination: msg.destination,
          destinationSats: msg.amountSats,
          feeSats: msg.feeSats,
        });
      } else {
        throw new Error('signTransfer: chain must be ethereum or bitcoin');
      }
      post({
        type: 'result', id,
        provenance: 'session-sample',
        index: i,
        chain: msg.chain,
        signed: true,
        broadcast: 'not attempted — broadcast the raw transaction yourself',
        ...signed,
      });
      return;
    }

    if (msg.type === 'weakKeys') {
      // DEFENSIVE AUDIT over the session's OWN generated sample. This is not a
      // search for a target and it does not inspect anyone else's keys: it
      // reports which of this simulation's own random draws happen to carry a
      // pattern a key-auditor would flag. Uniform keys are omitted.
      if (!state.words || !state.n) throw new Error('weakKeys: no generated population — generate a universe first');
      const { words, wordCount: wc, n, bits } = state;
      const t0 = Date.now();
      const rows = new Array(n);
      for (let i = 0; i < n; i++) rows[i] = { index: i, scalar: scalarFromWords(words, i * wc, wc) };
      await yieldToLoop();
      const scan = scanWeakKeys(rows);
      // Derive an address only for the rows that were flagged. At ~1 ms each
      // this is trivial for a few hundred rows and would be minutes for the
      // whole sample, which is exactly why the audit itself does not do it.
      const listed = [];
      for (let r = 0; r < scan.rows.length; r++) {
        const w = scan.rows[r];
        const scalar = scalarFromWords(words, w.index * wc, wc);
        const address = ethereumAddressOf(scalar);
        if (!address) continue;
        listed.push({ ...w, public_address_hex: address, star: w.index + 1 });
        if (r % 200 === 0) {
          post({ type: 'progress', id, done: r, total: scan.rows.length });
          await yieldToLoop();
        }
      }
      post({
        type: 'result', id,
        n, bits,
        scanned: scan.scanned,
        flagged: listed.length,
        critical: scan.critical,
        byCode: scan.byCode,
        rows: listed,
        elapsedMs: Date.now() - t0,
      });
      return;
    }

    if (msg.type === 'indexStatus') {
      const ai = state.addrIndex;
      const n = state.n || 0;
      const st = indexStats(ai, n);
      post({
        type: 'result', id,
        n, bits: state.bits,
        ...st,
        buildable: !!state.words && n > 0,
        built: !!state.words && n > 0 && st.covered >= n,
      });
      return;
    }

    if (msg.type === 'indexSample') {
      // INVERSE INDEX, full pass: one secp256k1 multiplication per sample
      // point derives both addresses and inserts them into the map. Resumable
      // — an already-indexed prefix is reused, never re-derived. This is the
      // most this engine can do: the map is exact for the sample and says
      // NOTHING about the rest of the 2^256 space.
      if (!state.words || !state.n) throw new Error('indexSample: no generated population — generate a universe first');
      if (!state.addrIndex) state.addrIndex = freshAddrIndex();
      const ai = state.addrIndex;
      const total = state.n;
      const from = Math.min(ai.covered, total);
      const started = Date.now();
      const CHUNK = 300; // one point ≈ one point-multiply + two hashes
      let skipped = 0;
      for (let i = from; i < total;) {
        const end = Math.min(total, i + CHUNK);
        for (; i < end; i++) { if (!indexOnePoint(i)) skipped++; }
        await yieldToLoop();
        post({ type: 'progress', id, done: i - from, total: total - from });
      }
      ai.covered = Math.max(ai.covered, total);
      const elapsedMs = Math.max(1, Date.now() - started);
      const derived = Math.max(0, total - from - skipped);
      post({
        type: 'result', id,
        indexed: Math.max(0, total - from),
        derived,
        skipped,
        total,
        ...indexStats(ai, total),
        elapsedMs,
        throughputPerSec: Math.round((derived / elapsedMs) * 1000),
        reusedPrefix: from,
        complete: true,
      });
      return;
    }

    if (msg.type === 'findAddress') {
      // PROVENANCE-GATED LOOKUP: finds the star of a wallet THIS session
      // generated (sample-scoped). Never derives or returns anything for
      // addresses outside the sample — a miss is reported as a plain miss.
      // The scan doubles as an incremental index build: every point derived
      // en route is inserted into the inverse index, so the first lookup may
      // cost a pass and every lookup after it is O(1). The pass is chunked
      // with yields so the engine stays responsive mid-scan.
      if (!state.words || !state.n) throw new Error('findAddress: no generated population — generate a universe first');
      const kind = msg.kind === 'bitcoin' ? 'bitcoin' : 'ethereum';
      const target = String(msg.address || '').trim();
      let targetKey;
      if (kind === 'ethereum') {
        if (!/^0x[0-9a-fA-F]{40}$/.test(target)) throw new Error('findAddress: invalid Ethereum address');
        targetKey = target.slice(2).toLowerCase(); // 40-char hex, no prefix — matches the eth map's key
      } else {
        if (!/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(target)) throw new Error('findAddress: invalid Bitcoin address');
        // strict checksum: a corrupt address is flagged, never silently matched
        // against a different payload than the user pasted
        try { base58checkDecode(target); } catch { throw new Error('findAddress: invalid Bitcoin address checksum'); }
        targetKey = target; // canonical base58check — matches the btc map's key
      }
      if (!state.addrIndex) state.addrIndex = freshAddrIndex();
      const ai = state.addrIndex;
      const total = state.n;
      const stats = indexStats(ai, total);
      const activeMap = kind === 'ethereum' ? ai.eth : ai.btc;
      if (activeMap.has(targetKey)) {
        post({ type: 'result', id, found: true, index: activeMap.get(targetKey), cached: true, indexedCoverage: total ? ai.covered / total : 0, ...stats });
        return;
      }
      const start = Math.min(ai.covered, total);
      const CHUNK = 512;
      let scanned = 0;
      for (let i = start; i < total;) {
        const end = Math.min(total, i + CHUNK);
        for (; i < end; i++) {
          scanned++;
          const pair = indexPointFast(i);
          if (!pair) continue;
          const key = kind === 'ethereum'
            ? pair.ethereum.replace(/^0x/i, '').toLowerCase()
            : pair.bitcoin;
          if (key === targetKey) {
            ai.covered = Math.max(ai.covered, i + 1);
            const st2 = indexStats(ai, total);
            post({ type: 'result', id, found: true, index: i, scanned, indexedCoverage: total ? ai.covered / total : 0, ...st2 });
            return;
          }
        }
        await yieldToLoop();
        if (i < total) post({ type: 'progress', id, done: i - start, total: total - start });
      }
      ai.covered = total;
      post({ type: 'result', id, found: false, scanned: total - start, ...indexStats(ai, total), indexedCoverage: 1 });
      return;
    }

    if (msg.type === 'snrMax') {
      // SNR_Max — signal-to-noise maximization, the PRIMARY SELECTION
      // CRITERION (replaces the decommissioned SVD diagnostic; docs/SNR.md).
      // Simulation-internal: every scalar ranked here was drawn by this
      // session's generator, and the quantities divided here exist only
      // inside the model's own math.
      //   signal S_i := ‖(f(s_i) − μ)/σ‖₂ — deviation of the star's
      //                 hashes.js fingerprint from the aggregate-conditioned
      //                 null expectation (16 structural features, NOT plain
      //                 entropy; the null is HMAC-randomized against the
      //                 Aggregate Chain Statistics mapped into the model)
      //   noise  N_i := Var ℳ over the 27-cell neighbourhood of the star —
      //                 density uncertainty of the geometric field field.js
      //                 renders (sampled at cell centers, occupancy-free)
      //   SNR_Max    := S_i / N_i, ranked strictly descending (ties: index
      //                 ascending); the top K tuples (scalar_hex,
      //                 public_address_hex) are the deliverable.
      // Sample-scoped provenance: only session-generated scalars are ever
      // derived here — the same boundary as deriveOne/readiness export.
      // Pure analysis — no balances, no signing, no foreign keys.
      if (!state.words || !state.n) throw new Error('snrMax: no generated population — generate a universe first');
      const { n, bits, arrays, words, wordCount: wc } = state;
      const t0 = Date.now();
      // The old ceiling here was 1000, which silently ignored any larger K —
      // a cap that looked like a default. It is now bounded by the sample
      // itself: ranking all n points is cheap (the feature pass dominates),
      // and the expensive part (per-row secp256k1 derivation) is what the
      // caller actually asks for by setting `addresses`.
      const K = Math.max(1, Math.min(SNR_MAX_K, (msg.K | 0) || SNR_DEFAULTS.K));
      // Deriving an address per ranked row costs ~897 us. At K = 100,000 that
      // is ~90 s of blocking key work for a payload most callers only sort.
      // `addresses:false` returns the ranking alone; snrDerive() materialises
      // hex + addresses for the rows a caller actually exports or inspects.
      const wantAddresses = msg.addresses !== false && K <= SNR_EAGER_ADDRESS_K;
      const scalars = new Array(n);
      for (let i = 0; i < n; i++) scalars[i] = scalarFromWords(words, i * wc, wc);
      const res = await computeSnrMax({
        scalars,
        positions: arrays.positions,
        model,
        K,
        bits,
        nullSize: Math.max(2, (msg.nullSize | 0) || SNR_DEFAULTS.nullSize),
        yieldFn: yieldToLoop,
      });
      await yieldToLoop();
      // Public addresses for the ranked tuples only: one derivation per
      // top-K entry (never a full-sample key pass).
      const top = [];
      if (wantAddresses) {
        for (const t of res.top) {
          const rec = deriveWallet(scalars[t.index]);
          if (!rec.valid) continue; // astronomically rare: out-of-range draw
          top.push({
            rank: top.length + 1,
            index: t.index,
            scalar_hex: rec.scalar_hex,
            public_address_hex: rec.public_ethereum_address,
            snr_max: t.snr_max,
            signal: t.signal,
            noise: t.noise,
          });
          if (top.length >= K) break;
        }
      } else {
        // ranking only: no key material, no payload cost, no blocking work
        for (const t of res.top) {
          top.push({
            rank: top.length + 1,
            index: t.index,
            snr_max: t.snr_max,
            signal: t.signal,
            noise: t.noise,
          });
          if (top.length >= K) break;
        }
      }
      // keep the ranking for the HFPS extraction layer (invalidated by the
      // next generate/reproject — both rebuild `state` from scratch)
      // Keep the FULL SNR vector and the modelled wealth vector for the
      // population-wide bridge measurement (pciForRanking). The bridge is a
      // property of the metric and the model, so it must be measured over the
      // whole sample — the top-K is survivorship-selected and would report the
      // bridge of the survivors (docs/PCI.md §2).
      const wealth = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        wealth[i] = pointFromScalar(scalars[i], bits, model).wealth;
      }
      state.snr = {
        top, params: res.params, condition: res.nullDist.condition, stats: res.stats,
        snr: res.snr, wealth,
      };
      post({
        type: 'result', id,
        metric: 'SNR_Max',
        K: top.length,
        n, bits,
        top,
        params: res.params,
        nullCondition: res.nullDist.condition,
        signal: { mean: res.stats.signalMean, max: res.stats.signalMax },
        noise: { mean: res.stats.noiseMean, min: res.stats.noiseMin, atFloor: res.stats.noiseAtFloor },
        threshold: {
          critical: res.stats.thresholdCritical,
          nullSignalMean: res.stats.nullSignalMean,
          populationSnrMean: res.stats.snrMean,
        },
        elapsedMs: Date.now() - t0,
      });
      return;
    }

    if (msg.type === 'hfps') {
      // HFPS — High-Fidelity Proving Subsystem (docs/HFPS.md): the
      // extraction layer over the stored SNR_Max ranking.
      //   1. validation rigor — the complete Scalar → Public Key → Public
      //      Address chain re-executed for EVERY ranked tuple, plus
      //      lookup.js S0/S1 integrity and O(1) session provenance
      //      (tuple scalar must equal the session's words at that index);
      //   2. Target Manifest for the top M = 10 with the four mandated
      //      fields per row (scalar_hex, public_address_hex,
      //      private_key_hex, snr_max);
      //   3. integration — rows stage an UNSIGNED template and a
      //      signing_hook descriptor for the EXISTING gated path
      //      (signTransfer: provenance gate + operator-supplied
      //      destination/value + explicit confirmation). HFPS never signs,
      //      never broadcasts, and never accepts a scalar outside the
      //      session sample.
      if (!state.words || !state.n) throw new Error('hfps: no generated population — generate a universe first');
      if (!state.snr) throw new Error('hfps: no SNR_Max ranking — run snrMax first');
      const { words, wordCount: wc, n } = state;
      const t0 = Date.now();
      const scalarAt = (i) => {
        if (!Number.isInteger(i) || i < 0 || i >= n) throw new Error('hfps: index outside the session sample');
        return scalarFromWords(words, i * wc, wc);
      };
      // Activation threshold: Threshold_Critical from the snrMax pass —
      // the empirical average SNR_Max of the Aggregate Chain Statistics
      // baseline (null signal ÷ population noise floor). S_Act keeps only
      // tuples strictly louder than it, capped at M.
      const st = state.snr.stats || {};
      const threshold = Number.isFinite(st.thresholdCritical) ? st.thresholdCritical : null;
      const res = hfpsExtract(state.snr.top, {
        scalarAt,
        M: Math.max(1, Math.min(100, (msg.M | 0) || HFPS_DEFAULTS.M)),
        threshold,
        baseline: threshold !== null ? {
          threshold_critical: threshold,
          null_signal_mean: st.nullSignalMean,
          population_noise_mean: st.noiseMean,
          population_snr_mean: st.snrMean,
        } : null,
        params: state.snr.params,
        condition: state.snr.condition,
      });
      await yieldToLoop();

      // Cross-check against the inverse index when it is built: the lookup
      // map must resolve every manifest address to the same sample index.
      const ai = state.addrIndex;
      const built = !!(ai && ai.covered >= n);
      if (built) {
        let mismatches = 0;
        for (const t of res.manifest.targets) {
          const key = String(t.public_address_hex).replace(/^0x/i, '').toLowerCase();
          const at = ai.eth.get(key);
          if (at !== t.index) mismatches++;
        }
        if (mismatches) throw new Error('hfps: inverse-index integrity failure (' + mismatches + ' mismatch(es))');
        res.manifest.validation.inverse_index = { checked: res.manifest.targets.length, hits: res.manifest.targets.length, mismatches: 0 };
      } else {
        res.manifest.validation.inverse_index = { checked: 0, status: 'skipped — inverse index not built (build via indexSample / first full lookup)' };
      }
      const json = JSON.stringify(res.manifest, null, 2);

      post({
        type: 'result', id,
        schema: HFPS_SCHEMA_ID,
        count: res.manifest.count,
        K_checked: res.manifest.params.K_checked,
        selection: res.manifest.selection,
        validation: res.manifest.validation,
        targets: res.manifest.targets,
        json,
        elapsedMs: Date.now() - t0,
      });
      return;
    }

    if (msg.type === 'snrDerive') {
      // Materialise scalar_hex + addresses for a SLICE of an existing SNR
      // ranking, so a large K does not require eager key derivation over
      // every ranked row. The provenance gate is unchanged: an index must
      // resolve inside this session's sample, exactly as deriveOne requires.
      if (!state.snr) throw new Error('snrDerive: no SNR_Max ranking — run snrMax first');
      if (!state.words || !state.n) throw new Error('snrDerive: no generated population');
      const { words, wordCount: wc, n } = state;
      const ranked = state.snr.top;
      const from = Math.max(0, Math.min(ranked.length, (msg.from | 0) || 0));
      const to = Math.max(from, Math.min(ranked.length, (msg.to | 0) || ranked.length));
      // Hard bound on one response: the caller paginates rather than blocking.
      const MAX_SLICE = 20000;
      if (to - from > MAX_SLICE) {
        throw new Error('snrDerive: slice too large (' + (to - from) + ' > ' + MAX_SLICE + '); paginate');
      }
      const t0 = Date.now();
      const rows = [];
      // Report progress while the slice runs. One slice can be 20,000 rows,
      // which is ~20 s of blocking key work; without this the UI has nothing
      // to show between "started" and "done". Yield every 250 rows so the
      // message actually lands (a setTimeout only fires once the loop yields).
      // `bw` is the caller's running total, so a sliced export reports against
      // the whole job rather than restarting at 0 on every page.
      const base = Math.max(0, msg.done | 0);
      const target = Math.max(base, (msg.total | 0) || ranked.length);
      for (let r = from; r < to; r++) {
        const t = ranked[r];
        const i = t.index;
        if (!(i >= 0 && i < n)) throw new Error('snrDerive: rank index outside the sample (provenance gate)');
        const scalar = scalarFromWords(words, i * wc, wc);
        // Ethereum address only. These rows carry a public address and nothing
        // else, so the Bitcoin branch would be a second scalar multiplication
        // computed and thrown away — measured at 48% of the per-row cost, which
        // on a 100,000-row export is about 90 seconds of pure waste.
        const address = ethereumAddressOf(scalar);
        if (!address) continue; // not a valid key: dropped, never emitted blank
        rows.push({
          rank: t.rank,
          index: i,
          scalar_hex: scalarHex(scalar),
          public_address_hex: address,
          snr_max: t.snr_max,
          signal: t.signal,
          noise: t.noise,
        });
        if ((r - from) % 250 === 0) {
          post({ type: 'progress', id, done: base + r - from, total: target });
          await yieldToLoop();
        }
      }
      post({
        type: 'result', id,
        from, to,
        count: rows.length,
        rankTotal: ranked.length,
        rows,
        elapsedMs: Date.now() - t0,
      });
      return;
    }

    if (msg.type === 'omega') {
      // Ontological State Vector field (MSE) — recompute under caller params
      if (!state.words || !state.n) throw new Error('omega: no population yet');
      const { words, wordCount: wc, n, bits, arrays } = state;
      const scalars = new Array(n);
      for (let i = 0; i < n; i++) scalars[i] = scalarFromWords(words, i * wc, wc);
      const omega = computeOmegaState(arrays, scalars, bits, model, msg.bins || OMEGA_DEFAULTS.bins, msg.weights || OMEGA_DEFAULTS.weights);
      state.omega = omega;
      post({
        type: 'result', id,
        omega: { omega: omega.omega, scalar: omega.scalar, thresholds: omega.thresholds, params: omega.params },
      });
      return;
    }

    if (msg.type === 'omegaDetail') {
      if (!state.omega) throw new Error('omegaDetail: no Ω field computed yet');
      const i = msg.index | 0;
      const o = state.omega;
      if (i < 0 || i >= o.omega.length) throw new Error('omegaDetail: index out of range');
      const sorted = Float64Array.from(o.omega).sort();
      const rank = sorted.findIndex((v) => v >= o.omega[i]);
      post({
        type: 'result', id,
        index: i,
        omega: o.omega[i],
        percentile: 1 - rank / sorted.length,
        components: {
          entropy: o.components.entropy[i],
          variance: o.components.variance[i],
          locality: o.components.locality[i],
        },
        thresholds: o.thresholds,
      });
      return;
    }

    if (msg.type === 'sih') {
      // Simulation Integrity Hypothesis stress test: boundary injection vs
      // null interior injection. The gap-filling generator is the boundary
      // engine; the deliverable is a verdict + confidence statement.
      if (!state.arrays || !state.n) throw new Error('sih: no generated population — generate a universe first');
      const res = stressTestSIH({
        positions: state.arrays.positions,
        luminosity: (() => {
          const n = state.n;
          const lum = new Float32Array(n);
          for (let i = 0; i < n; i++) {
            const s = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
            lum[i] = pointFromScalar(s, state.bits, model).wealth;
          }
          return lum;
        })(),
        bits: state.bits,
        model,
        n: state.n,
        count: Math.max(1, Math.min(200, msg.count | 0 || 24)),
        seed: msg.seed !== undefined ? msg.seed : 20261210,
        effectFloorRatio: msg.effectFloorRatio ?? 0.01,
      });
      post({ type: 'result', id, ...res });
      return;
    }

    if (msg.type === 'atf') {
      // Decision Engine: run (or reuse) the SIH stress test, then evaluate the
      // Action Trigger Function over the Ω field. Nothing is signed here.
      if (!state.arrays || !state.n) throw new Error('atf: no generated population — generate a manifold first');
      const n = state.n;
      if (!state.omega) {
        const scalars = new Array(n);
        for (let i = 0; i < n; i++) scalars[i] = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
        state.omega = computeOmegaState(state.arrays, scalars, state.bits, model);
      }
      const lum = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const s = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
        lum[i] = pointFromScalar(s, state.bits, model).wealth;
      }
      const sih = msg.sih && msg.reuseSih
        ? msg.sih
        : stressTestSIH({
          positions: state.arrays.positions,
          luminosity: lum,
          bits: state.bits,
          model,
          n,
          count: Math.max(1, Math.min(2000, msg.count | 0 || 200)),
          seed: msg.seed !== undefined ? msg.seed : 20261210,
        });
      const decision = evaluateATF({
        sih,
        omega: state.omega,
        ci: state.omega.scalar.confidenceInterval,
        opts: { targeting: msg.targeting },
      });
      post({ type: 'result', id, decision, sih });
      return;
    }

    if (msg.type === 'iroi') {
      // INVESTIGATE mandate: Pareto candidate selection + minimal perturbation
      // hypotheses. Emits testable next steps; stages nothing, signs nothing.
      if (!state.arrays || !state.n) throw new Error('iroi: no generated population — generate a manifold first');
      const n = state.n;
      if (!state.omega) {
        const scalars = new Array(n);
        for (let i = 0; i < n; i++) scalars[i] = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
        state.omega = computeOmegaState(state.arrays, scalars, state.bits, model);
      }
      const selection = selectParetoCandidates({
        omega: state.omega,
        positions: state.arrays.positions,
        model,
        count: Math.max(1, Math.min(64, msg.count | 0 || IROI_DEFAULTS.candidateCount)),
      });
      const lum = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const s = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
        lum[i] = pointFromScalar(s, state.bits, model).wealth;
      }
      const perturbations = generatePerturbations({
        positions: state.arrays.positions,
        luminosity: lum,
        bits: state.bits,
        model,
        n,
        baseMass: Math.max(1, Math.min(2000, msg.baseMass | 0 || 200)),
        seed: msg.seed !== undefined ? msg.seed : 20261210,
      });
      post({ type: 'result', id, selection, perturbations });
      return;
    }

    if (msg.type === 'arbiter') {
      // Mode Arbiter Unit: damped switching between POWER-LAW and IROI, then
      // the Cascading Falsification Strategy for the chosen mode.
      if (!state.arrays || !state.n) throw new Error('arbiter: no generated population — generate a manifold first');
      const n = state.n;
      if (!state.omega) {
        const scalars = new Array(n);
        for (let i = 0; i < n; i++) scalars[i] = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
        state.omega = computeOmegaState(state.arrays, scalars, state.bits, model);
      }
      const lum = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const sc = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
        lum[i] = pointFromScalar(sc, state.bits, model).wealth;
      }

      const selection = selectParetoCandidates({
        omega: state.omega,
        positions: state.arrays.positions,
        model,
        count: Math.max(1, Math.min(64, msg.count | 0 || 12)),
      });
      const perturbations = generatePerturbations({
        positions: state.arrays.positions,
        luminosity: lum,
        bits: state.bits,
        model,
        n,
        baseMass: Math.max(1, Math.min(2000, msg.baseMass | 0 || 100)),
        seed: msg.seed !== undefined ? msg.seed : 20261210,
      });

      // HWI needs the field-wide objective distributions, which the selector
      // keeps only for its frontier. Recompute the two thresholds from the
      // frontier set the selector returned (a superset of any HWI candidate).
      const fieldInfoYield = Float32Array.from(selection.candidates.map((c) => c.objectives.A_infoYield));
      const fieldCoverage = Float32Array.from(selection.candidates.map((c) => c.objectives.B_coverage));

      const ciLevel = state.omega.scalar.confidenceInterval
        ? state.omega.scalar.confidenceInterval.confidence : 0;
      const measurement = {
        powerLaw: perturbations.powerLaw,
        ciLevel,
        verdict: perturbations.baseline.verdictLabel,
      };

      const decision = arbitrate({ measurement, history: state.arbiterHistory || [] });
      state.arbiterHistory = decision.history;

      const hwi = findHWI({ selection, fieldInfoYield, fieldCoverage });
      let deviation = null;
      if (decision.mode === 'IROI' && hwi.count === 0 && ciLevel >= ARBITER_DEFAULTS.briefCICeiling) {
        deviation = deviationTest({
          positions: state.arrays.positions, luminosity: lum, model,
          seed: msg.seed !== undefined ? msg.seed : 20261210,
        });
      }
      const cascadeResult = cascade({ mode: decision.mode, hwi, ciLevel, deviation });

      post({ type: 'result', id, decision, hwi, deviation, cascade: cascadeResult, perturbations, selection, ciLevel });
      return;
    }

    if (msg.type === 'odal') {
      // Operational Dashboard Abstraction Layer: collapse the internal state
      // into one plain-language reading, plus the (declined) optimistic override.
      if (!state.arrays || !state.n) throw new Error('odal: no generated population — generate a manifold first');
      const n = state.n;
      if (!state.omega) {
        const scalars = new Array(n);
        for (let i = 0; i < n; i++) scalars[i] = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
        state.omega = computeOmegaState(state.arrays, scalars, state.bits, model);
      }
      const lum = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const sc = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
        lum[i] = pointFromScalar(sc, state.bits, model).wealth;
      }
      const baseMass = Math.max(1, Math.min(2000, msg.baseMass | 0 || 100));
      const seed = msg.seed !== undefined ? msg.seed : 20261210;

      const selection = selectParetoCandidates({
        omega: state.omega, positions: state.arrays.positions, model,
        count: Math.max(1, Math.min(64, msg.count | 0 || 12)),
      });
      const perturbations = generatePerturbations({
        positions: state.arrays.positions, luminosity: lum, bits: state.bits, model, n, baseMass, seed,
      });
      const sih = stressTestSIH({
        positions: state.arrays.positions, luminosity: lum, bits: state.bits, model, n,
        count: baseMass, seed,
      });

      const fieldInfoYield = Float32Array.from(selection.candidates.map((c) => c.objectives.A_infoYield));
      const fieldCoverage = Float32Array.from(selection.candidates.map((c) => c.objectives.B_coverage));
      const ciLevel = state.omega.scalar.confidenceInterval
        ? state.omega.scalar.confidenceInterval.confidence : 0;

      const decision = arbitrate({
        measurement: { powerLaw: perturbations.powerLaw, ciLevel, verdict: sih.verdict },
        history: state.arbiterHistory || [],
      });
      state.arbiterHistory = decision.history;

      const hwi = findHWI({ selection, fieldInfoYield, fieldCoverage });
      let deviation = null;
      if (decision.mode === 'IROI' && hwi.count === 0 && ciLevel >= ARBITER_DEFAULTS.briefCICeiling) {
        deviation = deviationTest({ positions: state.arrays.positions, luminosity: lum, model, seed });
      }
      const cascadeResult = cascade({ mode: decision.mode, hwi, ciLevel, deviation });

      const executive = executiveSummary({ omega: state.omega, sih, decision, cascade: cascadeResult });
      const hpa = runHPA({
        executive, hpa: executive.hpa, omega: state.omega, decision,
      });
      // kept so a later 'edfp' message can chain from the same reading
      state.lastExecutive = executive;
      state.lastHpa = hpa;

      post({
        type: 'result', id,
        executive, hpa,
        decision: {
          mode: decision.mode, proposed: decision.proposed, turnover: decision.turnover,
          oscillating: decision.oscillating, log: decision.log,
        },
        cascade: { level: cascadeResult.level, escalated: cascadeResult.escalated },
      });
      return;
    }

    if (msg.type === 'pci') {
      // PCI — Possession Confidence Index (docs/PCI.md). TWO outputs in one
      // message, deliberately: the MEASURED bridge (does SNR rank up with the
      // model's own wealth attribute at all?) and, if it does, the brief's
      // composite; if it does not, the composite with the rank held INERT.
      //
      // Simulation-internal and model-internal: the "wealth" it consumes is the
      // sampler's own luminosity attribute (keyspace.js), never a balance. The
      // bridge below is the measurement that PREVENTS the brief's
      // SNR ∝ Balance inference from being assumed (docs/PCI.md §1–§2).
      if (!state.words || !state.n) throw new Error('pci: no generated population — generate a universe first');
      if (!state.snr) throw new Error('pci: no SNR_Max ranking — run snrMax first');
      const t0 = Date.now();
      const { words, wordCount: wc, bits, n } = state;
      const scalarAt = (i) => scalarFromWords(words, i * wc, wc);

      // 1. measure the bridge over the WHOLE population
      const bridge = measurePopulationBridge(state.snr.snr, state.snr.wealth);

      // 2. the composite, per ranked row, under the MEASURED sign
      const rep = pciForRanking(
        { top: state.snr.top, n },
        {
          model,
          familyOf: (i) => {
            const p = pointFromScalar(scalarAt(i), bits, model);
            return { family: p.family, cluster: p.cluster };
          },
          pulStatus: msg.pulStatus ?? 'INSUFFICIENT_HISTORY',
          bridgeSign: bridge.sign,
          bridgeRho: bridge.rho,
        },
      );

      state.pci = rep;
      post({
        type: 'result', id,
        schema: PCI_SCHEMA_ID,
        metric: 'PCI',
        bridge,
        summary: rep.summary,
        rankAdmitted: rep.rankAdmitted,
        json: JSON.stringify(rep, null, 2),
        elapsedMs: Date.now() - t0,
      });
      return;
    }

    if (msg.type === 'edfp') {
      // External Data Fusion Protocol: map aggregate external streams onto the
      // locality field, then chain DCQ → HPA → EDFP → RWD → insight.
      if (!state.arrays || !state.n) throw new Error('edfp: no generated population — generate a manifold first');
      if (!state.omega) throw new Error('edfp: no Ω for this population — run the odal/arbiter cycle first');
      const n = state.n;
      const errors = validateObservation(msg.observation);
      if (errors.length) throw new Error('edfp observation invalid: ' + errors.join('; '));

      const locality = state.omega.components.locality;
      const fusion = fuseLocality({
        positions: state.arrays.positions,
        locality,
        observation: msg.observation,
        opts: msg.opts || {},
      });
      const rwd = realWorldDeviation({
        fusion, kinematicLocality: locality, positions: state.arrays.positions, opts: msg.opts || {},
      });

      // The chain needs the HPA's own state; recompute it from the stored
      // executive snapshot when the caller supplies one, otherwise rebuild the
      // minimal executive reading the HPA needs.
      const execSnapshot = msg.executive || (state.lastExecutive || null);
      const hpaSnapshot = msg.hpa || (state.lastHpa || null);
      let chain = null;
      if (execSnapshot && hpaSnapshot) {
        chain = runAHC({
          executive: execSnapshot,
          hpa: hpaSnapshot,
          positions: state.arrays.positions,
          locality,
          observation: msg.observation,
          opts: msg.opts || {},
        });
      }

      const brief = msg.radv === false ? null : deploymentBrief({
        executive: execSnapshot, rwd, fusion, chain,
        weights: msg.weights || {},
        opts: msg.opts || {},
      });

      post({
        type: 'result', id, schema: EDFP_SCHEMA_ID,
        fusion: {
          available: fusion.available, availability: fusion.availability,
          scalars: fusion.scalars, perStream: fusion.perStream,
          verdict: fusion.verdict, warnings: fusion.warnings,
          kernelSpec: fusion.kernelSpec, reason: fusion.reason || null,
          J: fusion.J, locality: fusion.locality,
        },
        rwd,
        chain: chain ? {
          chainId: chain.chainId, ran: chain.ran, gates: chain.gates,
          stages: chain.stages, hypotheses: chain.hypotheses, insight: chain.insight,
        } : null,
        brief,
      });
      return;
    }

    if (msg.type === 'probes') {
      // gap-filling probes: synthetic scalars projected into the sparsest
      // regions (voids / sub-median density) for model-fidelity inspection
      if (!state.arrays || !state.n) throw new Error('probes: no generated population — generate a universe first');
      const count = Math.max(1, Math.min(200, msg.count | 0 || 24));
      const res = generateProbes({
        bits: state.bits,
        model,
        positions: state.arrays.positions,
        n: state.n,
        count,
        seed: msg.seed !== undefined ? msg.seed : 20261210,
      });
      post({
        type: 'result', id,
        probes: res.probes,
        attempts: res.attempts,
        r_med: res.rMed,
        population: state.n,
      });
      return;
    }

    throw new Error('unknown message type: ' + msg.type);
  } catch (err) {
    post({ type: 'error', id, error: String(err && err.message || err) });
  }
}
