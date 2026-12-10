/**
 * Scalarverse — synchronization listener.
 *
 * The runtime heart of the mock → live population transition. Owns the
 * data synchronization process:
 *
 *   schedule → collect (RPC) → normalize → validate → applyAggregates
 *            → reproject population → UI status
 *
 * Properties (normative, see docs/LIVE_SYNC.md):
 *   - bounded cadence with exponential backoff on failure (30s → 5min)
 *   - dedupe: unchanged empirical content is not re-applied
 *   - fallback policy: any failure keeps the current model, reports status
 *   - the listener never blocks the render loop (async I/O only; heavy
 *     re-projection is delegated to the engine worker by the caller)
 */
import { applyAggregates, validateAggregatePayload, toErrorContract } from '../adapter.js';
import { normalizeEth, normalizeBtc, payloadFingerprint, SyncError } from './normalize.js';

export const SYNC_STATES = {
  IDLE: 'idle',
  SYNCING: 'syncing',
  LIVE: 'live',
  FALLBACK: 'fallback',
};

const BACKOFF_BASE_MS = 30000;
const BACKOFF_CAP_MS = 300000;

/**
 * createSyncListener({ collector, chain, apply, onStatus, intervalMs, minIntervalMs })
 *   collector  : { observe() → observation }  (collectors.js)
 *   chain      : 'ethereum' | 'bitcoin'
 *   apply      : (model, meta) => void         — receives the OVERWRITTEN model
 *   onStatus   : ({ state, detail, payload?, error? }) => void
 */
export function createSyncListener({
  collector,
  chain = 'ethereum',
  apply,
  onStatus = () => {},
  intervalMs = 300000,
  minIntervalMs = 60000,
  now = () => Date.now(),
} = {}) {
  if (!collector || typeof collector.observe !== 'function') throw new Error('collector required');
  if (typeof apply !== 'function') throw new Error('apply callback required');

  let timer = null;
  let running = false;
  let failures = 0;
  let lastFingerprint = null;
  let lastAppliedAt = 0;
  let lastError = null;
  let syncCount = 0;

  const status = (state, detail, extra = {}) => onStatus({ state, detail, ...extra });

  async function syncOnce() {
    if (running) return { skipped: 'in-flight' };
    const t = now();
    if (lastAppliedAt && t - lastAppliedAt < minIntervalMs && lastFingerprint) {
      return { skipped: 'cooldown' };
    }
    running = true;
    status(SYNC_STATES.SYNCING, 'querying ' + (collector.kind || 'endpoint'));
    try {
      const observation = await collector.observe();
      const normalizer = chain === 'bitcoin' ? normalizeBtc : normalizeEth;
      const payload = normalizer(observation);

      // defense in depth: untrusted network data must satisfy the schema
      const errors = validateAggregatePayload(payload);
      if (errors.length) {
        const err = new SyncError('SCHEMA_MISMATCH', errors.join('; '));
        throw err;
      }

      const fp = payloadFingerprint(payload);
      lastAppliedAt = now();
      if (fp === lastFingerprint) {
        status(SYNC_STATES.LIVE, 'no change since last sync', { payload, skipped: true });
        running = false;
        return { skipped: 'duplicate' };
      }
      lastFingerprint = fp;
      const model = applyAggregates({}, payload, chain);
      syncCount++;
      failures = 0;
      lastError = null;
      apply(model, { payload, chain, syncCount, fingerprint: fp });
      status(SYNC_STATES.LIVE, 'population overwritten from ' + payload.source, { payload });
      return { payload, model };
    } catch (err) {
      failures++;
      const code = err instanceof SyncError ? err.code : 'UPSTREAM_UNAVAILABLE';
      lastError = toErrorContract(code, String(err && err.message || err), backoffDelay() / 1000);
      status(SYNC_STATES.FALLBACK, 'kept current model · ' + lastError.error.message, { error: lastError });
      return { error: lastError };
    } finally {
      running = false;
    }
  }

  function backoffDelay() {
    return Math.min(BACKOFF_BASE_MS * Math.pow(2, Math.min(failures, 4)), BACKOFF_CAP_MS);
  }

  function schedule() {
    clearTimeout(timer);
    const delay = failures > 0 ? backoffDelay() : intervalMs;
    timer = setTimeout(async () => {
      await syncOnce();
      if (timer !== null) schedule();
    }, delay);
    if (timer && timer.unref) timer.unref();
  }

  return {
    start() {
      if (timer !== null) return;
      status(SYNC_STATES.IDLE, 'auto sync on · cadence ' + Math.round(intervalMs / 1000) + 's');
      schedule();
    },
    stop() {
      clearTimeout(timer);
      timer = null;
      status(SYNC_STATES.IDLE, 'auto sync off');
    },
    syncNow: syncOnce,
    getState: () => ({
      running, failures, syncCount, lastFingerprint, lastAppliedAt, lastError,
      auto: timer !== null,
    }),
  };
}

// ------------------------------------------------------- endpoint config
// The endpoint URL (which may embed the user's own provider key) is kept
// in the browser's localStorage ONLY — never committed, never sent anywhere
// but the endpoint itself. See docs/LIVE_SYNC.md §6.

const configKey = (chain) => 'scalarverse.sync.endpoint.' + chain;

export function loadEndpointConfig(chain) {
  try { return globalThis.localStorage ? localStorage.getItem(configKey(chain)) || '' : ''; }
  catch (_) { return ''; }
}

export function saveEndpointConfig(chain, url) {
  try {
    if (globalThis.localStorage) localStorage.setItem(configKey(chain), String(url || ''));
    return true;
  } catch (_) { return false; }
}

export { normalizeEth, normalizeBtc, payloadFingerprint };
