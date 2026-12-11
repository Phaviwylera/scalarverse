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
import { randomScalars, fillRange } from './population.js';
import { deriveWallet } from './derivation.js';
import { buildWalletTxt, buildDumpJson, buildReadinessManifest, walletFilename } from './export.js';
import { computeVim, VIM_DEFAULTS, kthNeighborDistancesAsync, median } from './metrics.js';
import { generateProbes } from './probes.js';
import { computeOmega, omegaConfidence, stressTestSIH, OMEGA_DEFAULTS, buildGrid } from './mse.js';
import { densityAt, densityGradientMagnitude } from './density.js';
import { evaluateATF } from './atf.js';
import { selectParetoCandidates, generatePerturbations, IROI_DEFAULTS } from './iroi.js';
import { arbitrate, findHWI, cascade, deviationTest, ARBITER_DEFAULTS } from './arbiter.js';
import { executiveSummary, runHPA, decisionConfidenceQuotient, hpaScore } from './odal.js';
import { fuseLocality, realWorldDeviation, runAHC, validateObservation, EDFP_SCHEMA_ID } from './edfp.js';
import { deploymentBrief } from './radv.js';
import { signEip1559, signP2pkh, base58checkDecode } from './txsign.js';
import { isWithinKeyRange } from './secp256k1.js';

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
let state = { words: null, wordCount: 8, n: 0, bits: 256, vim: null, omega: null, arbiterHistory: [], addrIndex: freshAddrIndex() };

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

// Density of the sample in the whole keyspace, as a float (2^-75…2^-72).
const sampleDensity = (n, bits) => (n > 0 && bits > 0 ? n / 2 ** bits : 0);

// Index-health block attached to every report — the coverage metric that
// quantifies how much of the search space the index actually covers.
function indexStats(ai, total) {
  return {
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
  const wc = state.wordCount;
  const scalar = scalarFromWords(state.words, i * wc, wc);
  if (!isWithinKeyRange(scalar)) return null;
  const rec = deriveWallet(scalar);
  cacheAddr(i, rec);
  return rec;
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
      const scalars = randomScalars(n, bits, msg.seed !== undefined ? msg.seed : null);
      const arrays = {
        positions: new Float32Array(n * 3),
        colors: new Float32Array(n * 3),
        sizes: new Float32Array(n),
        phases: new Float32Array(n),
      };
      const wordCount = Math.ceil(bits / 32);
      const words = new Uint32Array(n * wordCount);

      const started = { id, n, bits };
      state = { words, wordCount, n: 0, bits, arrays, vim: null, omega: null, addrIndex: freshAddrIndex() };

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
      state = { words, wordCount: wc, n, bits, arrays, vim: null, omega: null, addrIndex: prevAddr || freshAddrIndex() };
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
      const record = deriveWallet(scalar);
      const point = pointFromScalar(scalar, msg.bits, model);
      const txt = buildWalletTxt(record, point);
      post({
        type: 'result', id,
        record: {
          scalar_value: record.scalar_value,
          scalar_hex: record.scalar_hex,
          private_key_hex: record.private_key_hex,
          public_ethereum_address: record.public_ethereum_address,
          bitcoin_address: record.bitcoin_address,
          scalar_hash: record.scalar_hash,
          valid: record.valid,
        },
        point: { x: point.x, y: point.y, z: point.z, family: point.family, wealth: point.wealth },
        txt,
        filename: walletFilename(record),
      });
      return;
    }

    if (msg.type === 'deriveBatch') {
      const { words, wordCount, bits, from, to, scope, requestedTotal, sampleCount } = msg;
      const payloadKind = msg.payload === 'readiness' ? 'readiness' : 'dump';
      const records = [];
      const total = to - from;
      for (let i = from; i < to; i++) {
        const scalar = scalarFromWords(words, i * wordCount, wordCount);
        const rec = deriveWallet(scalar);
        const p = pointFromScalar(scalar, bits, model);
        records.push({ index: i, ...rec, ...p });
        cacheAddr(i, rec);
        if ((i - from) % 2000 === 0) post({ type: 'progress', id, done: i - from, total });
      }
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
          const rec = indexOnePoint(i);
          if (!rec) continue;
          const key = kind === 'ethereum'
            ? rec.public_ethereum_address.replace(/^0x/i, '').toLowerCase()
            : rec.bitcoin_address;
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

    if (msg.type === 'svd') {
      // SVD — informational-pressure diagnostic (simulation-internal). NOT a
      // vulnerability assessment of anything real: every sampled scalar is an
      // equally-random 256-bit key, and the quantities correlated here exist
      // only inside the model's own math.
      //   field stress       := |∇ℳ| at the star — central differences on the
      //                         analytic population density the nebula, foam
      //                         and cage visualize (quantum foam is decorative
      //                         and carries no per-star data, so it cannot be
      //                         the stress term; the analytic field can)
      //   entropy deviation  := per-point Ω entropy − median(Ω entropy)
      //   local coupling r_i := Pearson correlation of the two over the star's
      //                         27-cell Ω-grid neighbourhood (cells with fewer
      //                         than MIN_NEIGHBOURS stars get r := 0)
      // The argmax r_i is the "structural friction" point the panel locates.
      // Pure analysis — no key material, no balance, no signing.
      if (!state.words || !state.n) throw new Error('svd: no generated population — generate a universe first');
      if (!state.omega) throw new Error('svd: Ω field not computed yet — generate first');
      const { n, arrays } = state;
      const t0 = Date.now();
      const pos = arrays.positions;
      const MIN_NEIGHBOURS = 12;
      const BINS = 16;

      const stress = new Float32Array(n);
      const density = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        stress[i] = densityGradientMagnitude(x, y, z, model);
        density[i] = densityAt(x, y, z, model);
        if ((i & 16383) === 16383) await yieldToLoop();
      }
      const medEntropy = median(state.omega.components.entropy);
      const dev = new Float32Array(n);
      for (let i = 0; i < n; i++) dev[i] = state.omega.components.entropy[i] - medEntropy;

      const grid = buildGrid(pos, n, BINS);
      const { B, cellOf } = grid;
      const cells = B * B * B;
      const cnt = new Float64Array(cells);
      const sx = new Float64Array(cells), sy = new Float64Array(cells);
      const sxx = new Float64Array(cells), syy = new Float64Array(cells), sxy = new Float64Array(cells);
      const cellIdx = new Uint32Array(n);
      for (let i = 0; i < n; i++) {
        const c = cellOf(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        cellIdx[i] = c;
        const xs = stress[i], ys = dev[i];
        cnt[c]++; sx[c] += xs; sy[c] += ys; sxx[c] += xs * xs; syy[c] += ys * ys; sxy[c] += xs * ys;
      }
      const rField = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const c = cellIdx[i];
        const iz = c % B;
        const iy = ((c - iz) / B) % B;
        const ix = Math.floor((c - iz - iy * B) / (B * B));
        let N = 0, Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0;
        for (let dx = -1; dx <= 1; dx++) {
          const jx = ix + dx;
          if (jx < 0 || jx >= B) continue;
          for (let dy = -1; dy <= 1; dy++) {
            const jy = iy + dy;
            if (jy < 0 || jy >= B) continue;
            for (let dz = -1; dz <= 1; dz++) {
              const jz = iz + dz;
              if (jz < 0 || jz >= B) continue;
              const cc = (jx * B + jy) * B + jz;
              const m = cnt[cc];
              if (m === 0) continue;
              N += m; Sx += sx[cc]; Sy += sy[cc]; Sxx += sxx[cc]; Syy += syy[cc]; Sxy += sxy[cc];
            }
          }
        }
        if (N < MIN_NEIGHBOURS) { rField[i] = 0; continue; }
        const vx = N * Sxx - Sx * Sx;
        const vy = N * Syy - Sy * Sy;
        const cov = N * Sxy - Sx * Sy;
        rField[i] = (vx > 0 && vy > 0) ? Math.max(-1, Math.min(1, cov / Math.sqrt(vx * vy))) : 0;
        if ((i & 32767) === 32767) await yieldToLoop();
      }
      let bestI = 0, bestR = -Infinity, bestAbsI = 0, bestAbsR = 0;
      const top = [];
      for (let i = 0; i < n; i++) {
        const r = rField[i];
        if (r > bestR) { bestR = r; bestI = i; }
        const a = Math.abs(r);
        if (a > bestAbsR) { bestAbsR = a; bestAbsI = i; }
        if (top.length < 5) {
          top.push({ index: i, correlation: r });
          top.sort((a, b) => b.correlation - a.correlation);
        } else if (r > top[4].correlation) {
          top[4] = { index: i, correlation: r };
          top.sort((a, b) => b.correlation - a.correlation);
        }
      }
      post({
        type: 'result', id,
        index: bestI,
        correlation: bestR,
        maxAbsIndex: bestAbsI,
        maxAbsCorrelation: bestAbsR,
        stress: stress[bestI],
        entropyDeviation: dev[bestI],
        entropy: state.omega.components.entropy[bestI],
        density: density[bestI],
        neighbourhoodMin: MIN_NEIGHBOURS,
        gridBins: B,
        medianEntropy: medEntropy,
        top,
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
