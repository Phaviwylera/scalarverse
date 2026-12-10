/**
 * Scalarverse — engine worker.
 * Owns the heavy data pipeline off the main thread:
 *   'generate'     200k-point population sampling + geometry fill
 *   'deriveOne'    single wallet derivation + Wallet_[hash].txt generation
 *   'deriveBatch'  bulk derivation + BlockchainData_Dump.json generation
 * The render loop and camera controls never block on any of this.
 */
import { pointFromScalar, defaultModel } from './keyspace.js';
import { randomScalars, fillRange } from './population.js';
import { deriveWallet } from './derivation.js';
import { buildWalletTxt, buildDumpJson, walletFilename } from './export.js';

let model = defaultModel(); // mutable: overwritten by live-sync models

// worker-owned state for re-projection under live population models
let state = { words: null, wordCount: 8, n: 0, bits: 256 };

function scalarFromWords(words, off, count) {
  let d = 0n;
  for (let k = 0; k < count; k++) d = (d << 32n) | BigInt(words[off + k]);
  return d;
}

self.onmessage = (e) => {
  const msg = e.data;
  const { id } = msg;
  try {
    if (msg.type === 'generate') {
      const n = msg.n, bits = msg.bits;
      const scalars = randomScalars(n, bits);
      const arrays = {
        positions: new Float32Array(n * 3),
        colors: new Float32Array(n * 3),
        sizes: new Float32Array(n),
        phases: new Float32Array(n),
      };
      fillRange(arrays, scalars, 0, n, bits, model);
      const wordCount = Math.ceil(bits / 32);
      const words = new Uint32Array(n * wordCount);
      for (let i = 0; i < n; i++) {
        let d = scalars[i];
        for (let k = wordCount - 1; k >= 0; k--) { words[i * wordCount + k] = Number(d & 0xffffffffn); d >>= 32n; }
      }
      self.postMessage({
        type: 'result', id, n, bits, wordCount,
        positions: arrays.positions, colors: arrays.colors,
        sizes: arrays.sizes, phases: arrays.phases, words,
      });
      state = { words, wordCount, n, bits };
      return;
    }

    if (msg.type === 'setModel') {
      // live-sync: overwrite the population model (validated upstream)
      model = msg.model;
      self.postMessage({ type: 'result', id, applied: true });
      return;
    }

    if (msg.type === 'reproject') {
      // live-sync: dynamically re-weight the EXISTING sample points under
      // the new model — same scalars, observed clustering/wealth shaping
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
      state = { words, wordCount: wc, n, bits };
      self.postMessage({
        type: 'result', id, n, reprojected: true,
        positions: arrays.positions, colors: arrays.colors,
        sizes: arrays.sizes, phases: arrays.phases,
      });
      return;
    }

    if (msg.type === 'deriveOne') {
      const scalar = BigInt(msg.scalarHex);
      const record = deriveWallet(scalar);
      const point = pointFromScalar(scalar, msg.bits, model);
      const txt = buildWalletTxt(record, point);
      self.postMessage({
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
      const records = [];
      const total = to - from;
      for (let i = from; i < to; i++) {
        const scalar = scalarFromWords(words, (i) * wordCount, wordCount);
        const rec = deriveWallet(scalar);
        const p = pointFromScalar(scalar, bits, model);
        records.push({ index: i, ...rec, ...p });
        if ((i - from) % 2000 === 0) {
          self.postMessage({ type: 'progress', id, done: i - from, total });
        }
      }
      self.postMessage({ type: 'progress', id, done: total, total });
      const json = buildDumpJson({
        spaceBits: bits,
        requestedTotal: BigInt(requestedTotal),
        sampleCount,
        scope,
        records,
      });
      self.postMessage({ type: 'result', id, json, count: records.length });
      return;
    }

    throw new Error('unknown message type: ' + msg.type);
  } catch (err) {
    self.postMessage({ type: 'error', id, error: String(err && err.message || err) });
  }
};
