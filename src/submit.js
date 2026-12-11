/**
 * Scalarverse — external submission packet (marshalling only).
 *
 * SubmitTarget(manifestRow) wraps the four mandated HFPS tuple elements —
 * (Scalar_hex, Address_hex, PrivateKey_hex, SNR_Max) — into the canonical
 * JSON object an external consumer ingests (ScannerAgentPayload):
 *
 *   { id: <UUID v4>, key: <private_key_hex>, target: <public_address_hex>,
 *     confidence: <snr_max> }
 *
 * Input accepts either spelling of the row: the manifest's own snake_case
 * fields (scalar_hex, public_address_hex, private_key_hex, snr_max — what
 * examples/hfps-target-manifest.json targets[] carry) or the camelCase
 * aliases (scalarHex, addressHex, privateKeyHex, snrMax). Fields are
 * normalized on entry; the payload always uses the canonical four names.
 *
 * The function performs exactly two steps:
 *   1) basic validation of the key/address pair consistency — the scalar
 *      alias must agree with the key, the scalar must sit inside the
 *      secp256k1 range, and the address must re-derive from the private
 *      key (a mismatched pair is refused, never shipped);
 *   2) output of the structure, JSON-serializable as returned.
 *
 * BOUNDARY. This module is a pure transformation and nothing else. It
 * performs NO SNR_Max calculation, NO internal system checks (thresholds,
 * selection sets, gates), NO network I/O, NO signing, and NO balance
 * queries. Any transmission of the returned packet is an act of the
 * caller, outside this system. Rows fed in are this simulation's own
 * staged HFPS manifest rows (docs/HFPS.md) — the manifest's simulation
 * notice applies to them and travels with the data, not with this code.
 *
 * ProcessTargetSet(manifestArray, processingStrategy, options) is the
 * higher-order orchestrator over SubmitTarget — how fast it runs and how
 * robustly it fails, never what the rows mean. Three strategies:
 *
 *   StreamMode   — two feed shapes. (a) No stream given: lazy async
 *                  generator yielding each ScannerAgentPayload the moment
 *                  it is built (stream.Readable.from-ready); bad rows skip
 *                  without halting; returns { status, yielded, failed,
 *                  failures, elapsedMs }. (b) options.stream given (a
 *                  duck-typed { push } feed): payloads are pushed as built,
 *                  failures pushed as { error: 'SubmissionFailure', reason,
 *                  original_row, … }, and the feed itself is returned.
 *   BatchMode    — chunked (B ∈ [10, 100], default 50) with an event-loop
 *                  tick between chunks; one aggregate { status, payloads,
 *                  failures, chunkSize, chunks, total, elapsedMs }.
 *   AdaptiveMode — initial chunked pass, then the injected
 *                  getLiveAggregatorMetrics() reading (ΔAgg, calculated by
 *                  the seam against the manifest baseline). When ΔAgg > τ
 *                  (default 5%), the injected reRankManifest(rows, reading)
 *                  re-ranks the whole array against the new baseline and
 *                  the top set is re-run through the batch pass — the
 *                  envelope's `payloads` BECOMES the re-submitted set.
 *
 * status is 'OK', or 'SUCCESS_EMPTY_SET' for an empty manifestArray (an
 * empty set short-circuits before the aggregator is ever called).
 *
 * I/O seams are injected, never implemented here: options.getLiveAggregatorMetrics
 * and options.reRankManifest are caller-supplied functions; this module
 * opens no sockets, performs no SNR math, and signs nothing. Failures are
 * typed SubmitTargetError with stable codes: E_INPUT, E_RANGE, E_PAIR,
 * E_STRATEGY, E_ADAPTIVE, E_AGGREGATOR, E_RESCORE. Per-row data errors
 * never abort a pass — they become failure records.
 *
 * @typedef {object} HFPSManifestRow
 * @property {string} scalarHex - The scalar identifier (from HFPS analysis); snake_case alias: scalar_hex.
 * @property {string} addressHex - The derived public address (EIP-55 format); snake_case alias: public_address_hex.
 * @property {string} privateKeyHex - The derived private key (hex); snake_case alias: private_key_hex.
 * @property {number} snrMax - The row's SNR_Max score; snake_case alias: snr_max.
 *
 * @typedef {object} ScannerAgentPayload
 * @property {string} id - Universally unique identifier for the target submission (UUID v4, fresh per call).
 * @property {string} key - The private key hex of the row.
 * @property {string} target - The public address hex of the row.
 * @property {number} confidence - The row's SNR_Max score, passed through verbatim.
 */
import { deriveWallet } from './derivation.js';

/** The packet's field set, in canonical order. Nothing else is emitted. */
export const SUBMIT_PACKET_FIELDS = Object.freeze(['id', 'key', 'target', 'confidence']);

/** Typed failure: `code` is stable (E_INPUT / E_RANGE / E_PAIR) for callers. */
export class SubmitTargetError extends Error {
  constructor(code, detail) {
    super('SubmitTarget [' + code + ']' + (detail ? ': ' + detail : ''));
    this.name = 'SubmitTargetError';
    this.code = code;
  }
}

const HEX = /^0x[0-9a-fA-F]+$/;

/** Row field lookup: manifest snake_case first, camelCase alias second. */
const field = (row, snake, camel) => (row[snake] !== undefined ? row[snake] : row[camel]);

/**
 * @param {HFPSManifestRow} manifestRow - the data tuple generated by the HFPS module
 *   (snake_case manifest spelling or camelCase typedef spelling).
 * @returns {ScannerAgentPayload} the canonical structure, JSON-serializable as returned.
 * @throws {SubmitTargetError} E_INPUT (malformed row), E_RANGE (scalar outside
 *         [1, n-1]), E_PAIR (key/address inconsistent).
 */
export function SubmitTarget(manifestRow) {
  const row = manifestRow;
  if (row === null || typeof row !== 'object') {
    throw new SubmitTargetError('E_INPUT', 'manifest_row must be an object');
  }
  const scalar_hex = field(row, 'scalar_hex', 'scalarHex');
  const public_address_hex = field(row, 'public_address_hex', 'addressHex');
  const private_key_hex = field(row, 'private_key_hex', 'privateKeyHex');
  const snr_max = field(row, 'snr_max', 'snrMax');
  for (const [name, v] of [
    ['scalar_hex', scalar_hex],
    ['public_address_hex', public_address_hex],
    ['private_key_hex', private_key_hex],
  ]) {
    if (typeof v !== 'string' || !HEX.test(v)) {
      throw new SubmitTargetError('E_INPUT', name + ' must be a 0x-prefixed hex string');
    }
  }
  if (typeof snr_max !== 'number' || !Number.isFinite(snr_max)) {
    throw new SubmitTargetError('E_INPUT', 'snr_max must be a finite number');
  }

  // --- 1) key/address pair consistency --------------------------------------
  let scalar;
  try {
    scalar = BigInt(private_key_hex);
  } catch {
    throw new SubmitTargetError('E_INPUT', 'private_key_hex is not a parseable integer');
  }
  const rec = deriveWallet(scalar);
  if (!rec.valid) {
    throw new SubmitTargetError('E_RANGE', 'scalar outside secp256k1 key range [1, n-1]');
  }
  if (BigInt(rec.scalar_hex) !== BigInt(scalar_hex)) {
    throw new SubmitTargetError('E_PAIR', 'scalar_hex does not agree with private_key_hex');
  }
  if (rec.public_ethereum_address.toLowerCase() !== public_address_hex.toLowerCase()) {
    throw new SubmitTargetError('E_PAIR', 'address does not re-derive from the private key');
  }

  // --- 2) the canonical packet ----------------------------------------------
  // Field values echo the row verbatim (validation proved them consistent);
  // id is a fresh UUID v4 per submission — opaque, unique, and carrying no
  // material derived from the scalar. No other fields, no metadata.
  return {
    id: globalThis.crypto.randomUUID(),
    key: private_key_hex,
    target: public_address_hex,
    confidence: snr_max,
  };
}

// --- ProcessTargetSet: the orchestrator over SubmitTarget -------------------

export const PROCESS_STRATEGIES = Object.freeze(['StreamMode', 'BatchMode', 'AdaptiveMode']);
export const PROCESS_DEFAULTS = Object.freeze({ chunkSize: 50, driftThreshold: 0.05 });

/** Hand one event loop turn back between chunks so large sets never block. */
const yieldTick = () => new Promise((resolve) => { setTimeout(resolve, 0); });

/** Row identity for ranking comparisons: the scalar, normalized. */
const idOf = (row) => String(row.scalar_hex !== undefined ? row.scalar_hex : row.scalarHex).toLowerCase();

/** The canonical failure record — pushed to feeds, collected, notified. */
function buildFailure(err, index, phase, row) {
  return {
    error: 'SubmissionFailure',
    reason: String((err && err.message) || err),
    code: (err && err.code) || 'E_UNKNOWN',
    original_row: row,
    index,
    phase,
  };
}

function makeRecorder(onError, failures, rows) {
  return (err, index, phase) => {
    const failure = buildFailure(err, index, phase, rows[index]);
    failures.push(failure);
    if (typeof onError === 'function') onError(failure);
    return failure;
  };
}

function assertChunkSize(chunkSize) {
  if (!Number.isInteger(chunkSize) || chunkSize < 10 || chunkSize > 100) {
    throw new SubmitTargetError('E_INPUT', 'chunkSize must be an integer in [10, 100], got ' + chunkSize);
  }
}

const statusOf = (rows) => (rows.length === 0 ? 'SUCCESS_EMPTY_SET' : 'OK');

/**
 * StreamMode, feed-shape (a): lazy generator — nothing is derived until
 * the consumer asks; successes only, failures in the returned summary.
 */
async function* streamGenerator(rows, { onError }) {
  const t0 = Date.now();
  const failures = [];
  const note = makeRecorder(onError, failures, rows);
  let yielded = 0;
  for (let i = 0; i < rows.length; i++) {
    try {
      yield SubmitTarget(rows[i]);   // one payload, the moment it exists
      yielded++;
    } catch (err) {
      note(err, i, 'initial');       // a bad row skips; the stream survives
    }
  }
  return { strategy: 'StreamMode', status: statusOf(rows), yielded, failed: failures.length, failures, elapsedMs: Date.now() - t0 };
}

/**
 * StreamMode, feed-shape (b): a caller-supplied stream interface. Payloads
 * push as built; failures push as SubmissionFailure records — the feed
 * itself comes back (RETURN STREAM_FEED).
 */
function streamIntoFeed(rows, { onError, stream }) {
  const failures = [];
  const note = makeRecorder(onError, failures, rows);
  for (let i = 0; i < rows.length; i++) {
    try {
      stream.push(SubmitTarget(rows[i]));
    } catch (err) {
      stream.push(note(err, i, 'initial'));
    }
  }
  return stream;
}

/** The shared chunked pass — BatchMode's loop and AdaptiveMode's re-run. */
async function batchPass(rows, { chunkSize, onError }, failures, phase = 'initial') {
  const note = makeRecorder(onError, failures, rows);
  const payloads = [];
  for (let i = 0; i < rows.length; i++) {
    try {
      payloads.push(SubmitTarget(rows[i]));
    } catch (err) {
      note(err, i, phase);
    }
    if ((i + 1) % chunkSize === 0 && i + 1 < rows.length) await yieldTick();
  }
  return payloads;
}

async function batchMode(rows, { chunkSize, onError }) {
  const t0 = Date.now();
  const failures = [];
  const payloads = await batchPass(rows, { chunkSize, onError }, failures);
  return {
    strategy: 'BatchMode',
    status: statusOf(rows),
    payloads,
    failures,
    chunkSize,
    chunks: Math.ceil(rows.length / chunkSize),
    total: rows.length,
    elapsedMs: Date.now() - t0,
  };
}

/**
 * AdaptiveMode — initial pass, drift check, conditional re-rank + re-run.
 * On ΔAgg > τ the re-ranked top set is re-submitted and the envelope's
 * `payloads` becomes that set (RETURN finalPayloads); below τ the initial
 * findings stand. An empty set returns SUCCESS_EMPTY_SET before the
 * aggregator is ever consulted.
 */
async function adaptiveMode(rows, { chunkSize, driftThreshold, topCount, getLiveAggregatorMetrics, reRankManifest, onError }) {
  const t0 = Date.now();
  const failures = [];
  const initial = await batchPass(rows, { chunkSize, onError }, failures);

  if (rows.length === 0) {
    return {
      strategy: 'AdaptiveMode',
      status: 'SUCCESS_EMPTY_SET',
      payloads: [],
      failures,
      drift: null,                 // never evaluated — nothing to drift against
      chunkSize,
      chunks: 0,
      topCount: 0,
      elapsedMs: Date.now() - t0,
    };
  }

  // The live_aggregator seam: injected, awaited, validated — never fetched here.
  let reading;
  try {
    reading = await getLiveAggregatorMetrics();
  } catch (err) {
    throw new SubmitTargetError('E_AGGREGATOR', 'getLiveAggregatorMetrics failed: ' + String((err && err.message) || err));
  }
  if (!reading || typeof reading.deltaAgg !== 'number' || !Number.isFinite(reading.deltaAgg) || reading.deltaAgg < 0) {
    throw new SubmitTargetError('E_AGGREGATOR', 'reading must carry a finite deltaAgg >= 0');
  }

  const drift = {
    deltaAgg: reading.deltaAgg,
    threshold: driftThreshold,
    exceeded: reading.deltaAgg > driftThreshold,
    orderChanged: false,
    resubmitted: false,
  };
  let payloads = initial;

  if (drift.exceeded) {
    // Re-rank the ENTIRE array against the new baseline: reRankManifest is
    // the injected SNR/baseline math — this module performs none of it.
    const ranked = reRankManifest(rows, reading);
    if (!Array.isArray(ranked)) {
      throw new SubmitTargetError('E_RESCORE', 'reRankManifest must return an array');
    }
    if (ranked.length !== rows.length) {
      throw new SubmitTargetError('E_RESCORE', 'reRankManifest must return every row (' + rows.length + ' expected, got ' + ranked.length + ')');
    }
    const sameSet = (() => {
      const a = rows.map(idOf).sort();
      const b = ranked.map(idOf).sort();
      return a.length === b.length && a.every((v, i) => v === b[i]);
    })();
    if (!sameSet) {
      throw new SubmitTargetError('E_RESCORE', 'reRankManifest must return the same rows, re-ranked');
    }

    const top = Math.min(topCount, rows.length);
    drift.orderChanged = ranked.slice(0, top).map(idOf).some((id, k) => id !== idOf(rows[k]));

    // Re-run the execution with the new, statistically weighted set: the
    // top of the re-ranked array goes back through the batch pass, and the
    // envelope's payloads becomes the result of that run.
    payloads = await batchPass(ranked.slice(0, top), { chunkSize, onError }, failures, 'refresh');
    drift.resubmitted = payloads.length > 0;
  }

  return {
    strategy: 'AdaptiveMode',
    status: 'OK',
    payloads,
    failures,
    drift,
    chunkSize,
    chunks: Math.ceil(rows.length / chunkSize),
    topCount: Math.min(topCount, rows.length),
    elapsedMs: Date.now() - t0,
  };
}

/**
 * Process the manifest array under the named strategy.
 *
 * @param {HFPSManifestRow[]} manifestArray - ranked rows (input order = the
 *   original ranking; either field spelling).
 * @param {'StreamMode'|'BatchMode'|'AdaptiveMode'} processingStrategy
 * @param {object} [options] - chunkSize (10..100, default 50; Batch/Adaptive),
 *   driftThreshold (τ, default 0.05), topCount (Adaptive, default = all rows),
 *   getLiveAggregatorMetrics + reRankManifest (required for AdaptiveMode —
 *   the injected I/O and re-ranking seams), stream (StreamMode: a duck-typed
 *   { push } feed to drive instead of the generator), onError (failure
 *   callback, all modes).
 * @returns {AsyncGenerator<ScannerAgentPayload, object>} StreamMode without a
 *   feed; the feed itself with one; a Promise of the mode's aggregate for
 *   BatchMode / AdaptiveMode.
 * @throws {SubmitTargetError} synchronously on configuration errors
 *   (E_INPUT / E_STRATEGY / E_ADAPTIVE); per-row data errors never throw —
 *   they are recorded as failures and the pass continues.
 */
export function ProcessTargetSet(manifestArray, processingStrategy, options = {}) {
  if (!Array.isArray(manifestArray)) {
    throw new SubmitTargetError('E_INPUT', 'manifestArray must be an array');
  }
  if (!PROCESS_STRATEGIES.includes(processingStrategy)) {
    throw new SubmitTargetError('E_STRATEGY', 'unknown strategy ' + processingStrategy + ' (expected ' + PROCESS_STRATEGIES.join(' | ') + ')');
  }
  const {
    chunkSize = PROCESS_DEFAULTS.chunkSize,
    driftThreshold = PROCESS_DEFAULTS.driftThreshold,
    topCount = Math.max(1, manifestArray.length),   // an empty set still needs a valid default
    getLiveAggregatorMetrics,
    reRankManifest,
    stream,
    onError,
  } = options;
  if (onError !== undefined && typeof onError !== 'function') {
    throw new SubmitTargetError('E_INPUT', 'onError must be a function');
  }
  if (stream !== undefined && stream !== null && typeof stream.push !== 'function') {
    throw new SubmitTargetError('E_INPUT', 'options.stream must expose a push(payload) function');
  }

  switch (processingStrategy) {
    case 'StreamMode':
      if (stream !== undefined && stream !== null) return streamIntoFeed(manifestArray, { onError, stream });
      return streamGenerator(manifestArray, { onError });

    case 'BatchMode':
      assertChunkSize(chunkSize);
      return batchMode(manifestArray, { chunkSize, onError });

    case 'AdaptiveMode': {
      assertChunkSize(chunkSize);
      if (typeof driftThreshold !== 'number' || !Number.isFinite(driftThreshold) || driftThreshold < 0) {
        throw new SubmitTargetError('E_INPUT', 'driftThreshold must be a finite number >= 0');
      }
      if (!Number.isInteger(topCount) || topCount < 1) {
        throw new SubmitTargetError('E_INPUT', 'topCount must be a positive integer');
      }
      // AdaptiveMode declares its dependencies up front: a missing seam is a
      // configuration error now, never a surprise halfway through live data.
      if (typeof getLiveAggregatorMetrics !== 'function' || typeof reRankManifest !== 'function') {
        throw new SubmitTargetError('E_ADAPTIVE', 'AdaptiveMode requires options.getLiveAggregatorMetrics and options.reRankManifest functions');
      }
      return adaptiveMode(manifestArray, { chunkSize, driftThreshold, topCount, getLiveAggregatorMetrics, reRankManifest, onError });
    }

    default:
      throw new SubmitTargetError('E_STRATEGY', 'unreachable strategy');
  }
}
