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
import { computeVim, VIM_DEFAULTS, kthNeighborDistancesAsync } from './metrics.js';
import { generateProbes } from './probes.js';
import { computeOmega, omegaConfidence, stressTestSIH, OMEGA_DEFAULTS } from './mse.js';
import { evaluateATF } from './atf.js';
import { selectParetoCandidates, generatePerturbations, IROI_DEFAULTS } from './iroi.js';
import { arbitrate, findHWI, cascade, deviationTest, ARBITER_DEFAULTS } from './arbiter.js';
import { executiveSummary, runHPA, decisionConfidenceQuotient, hpaScore } from './odal.js';
import { fuseLocality, realWorldDeviation, runAHC, validateObservation, EDFP_SCHEMA_ID } from './edfp.js';
import { deploymentBrief } from './radv.js';
import { signEip1559, signP2pkh, base58checkDecode } from './txsign.js';
import { isWithinKeyRange, publicKeyPoint, getPublicKey } from './secp256k1.js';
import {
  sha256, keccak_256, ripemd160, toHex, fromHex, concatBytes, scalarToBytes32,
} from './hashes.js';

let model = defaultModel(); // mutable: overwritten by live-sync models

// owned state for re-projection under live population models
// addrIndex: address → sample index map, populated for free by deriveBatch
// exports; covered = contiguous prefix [0, covered) that the map holds.
let state = { words: null, wordCount: 8, n: 0, bits: 256, vim: null, omega: null, arbiterHistory: [], addrIndex: { map: new Map(), covered: 0 } };

function cacheAddr(index, rec) {
  if (!state.addrIndex) state.addrIndex = { map: new Map(), covered: 0 };
  state.addrIndex.map.set('ethereum:' + rec.public_ethereum_address.toLowerCase(), index);
  state.addrIndex.map.set('bitcoin:' + rec.bitcoin_address, index);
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
      state = { words, wordCount, n: 0, bits, arrays, vim: null, omega: null, addrIndex: { map: new Map(), covered: 0 } };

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
      state = { words, wordCount: wc, n, bits, arrays, vim: null, omega: null, addrIndex: prevAddr || { map: new Map(), covered: 0 } };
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

    if (msg.type === 'findAddress') {
      // PROVENANCE-GATED LOOKUP: finds the star of a wallet THIS session
      // generated (sample-scoped). Never derives or returns anything for
      // addresses outside the sample — a miss is reported as a plain miss.
      if (!state.words || !state.n) throw new Error('findAddress: no generated population — generate a universe first');
      const kind = msg.kind === 'bitcoin' ? 'bitcoin' : 'ethereum';
      const target = String(msg.address || '').trim();
      let targetBytes;
      let cacheKey;
      if (kind === 'ethereum') {
        if (!/^0x[0-9a-fA-F]{40}$/.test(target)) throw new Error('findAddress: invalid Ethereum address');
        targetBytes = fromHex(target);
        cacheKey = 'ethereum:' + target.toLowerCase();
      } else {
        if (!/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(target)) throw new Error('findAddress: invalid Bitcoin address');
        targetBytes = base58checkDecode(target).slice(1);
        cacheKey = 'bitcoin:' + target;
      }
      const total = state.n;
      const cache = state.addrIndex || { map: new Map(), covered: 0 };
      if (cache.map.has(cacheKey)) {
        post({ type: 'result', id, found: true, index: cache.map.get(cacheKey), cached: true });
        return;
      }
      const start = Math.min(cache.covered, total);
      for (let i = start; i < total; i++) {
        if (i > start && (i & 1023) === 0) post({ type: 'progress', id, done: i - start, total: total - start });
        const scalar = scalarFromWords(state.words, i * state.wordCount, state.wordCount);
        if (!isWithinKeyRange(scalar)) continue;
        const pubPoint = publicKeyPoint(scalar);
        if (kind === 'ethereum') {
          const h = keccak_256(concatBytes(scalarToBytes32(pubPoint.x), scalarToBytes32(pubPoint.y)));
          if (toHex(h.slice(12)) === toHex(targetBytes)) {
            post({ type: 'result', id, found: true, index: i });
            return;
          }
        } else {
          const h160 = ripemd160(sha256(getPublicKey(scalar, true)));
          if (toHex(h160) === toHex(targetBytes)) {
            post({ type: 'result', id, found: true, index: i });
            return;
          }
        }
      }
      post({ type: 'result', id, found: false, scanned: total - start, covered: start });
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
