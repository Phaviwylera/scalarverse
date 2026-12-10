/**
 * Scalarverse — Real Aggregate-Stats Adapter (Action Set 2).
 *
 * Formal interface for ingesting REAL aggregated chain statistics and
 * mapping them onto the mock population model — WITHOUT importing any
 * per-wallet data and WITHOUT chain integration.
 *
 * The normative contract lives in docs/AGGREGATE_STATS_ADAPTER.md.
 * This module implements: payload validation, model mapping, error
 * contract, and a fallback that keeps the simulation running when no
 * adapter endpoint is configured or reachable.
 */
import { defaultModel, weightSum } from './keyspace.js';

export const AGGREGATE_SCHEMA_ID = 'scalarverse.aggregate-stats/1';

export const ERROR_CODES = {
  SCHEMA_MISMATCH: 422,
  UPSTREAM_UNAVAILABLE: 503,
  STALE_DATA: 409,
  UNAUTHORIZED: 401,
};

/** Error contract: { error: { code, message, retry_after_s? } } (see spec). */
export function toErrorContract(code, message, retryAfterS) {
  const err = { code, message };
  if (retryAfterS !== undefined) err.retry_after_s = retryAfterS;
  return { error: err };
}

/** Validate an aggregate payload against schema v1. Returns error list. */
export function validateAggregatePayload(payload) {
  const errors = [];
  if (!payload || typeof payload !== 'object') return ['payload not an object'];
  if (payload.schema !== AGGREGATE_SCHEMA_ID) errors.push('schema: expected ' + AGGREGATE_SCHEMA_ID);
  if (typeof payload.generated_at !== 'string') errors.push('generated_at: string required');
  if (!payload.chains || typeof payload.chains !== 'object') errors.push('chains: object required');
  return errors;
}

/**
 * Map a validated payload's chain statistics onto the population model.
 * Mapping rules (normative — see spec table):
 *   cluster.share        → clusters[].weight  (foam = 1 - Σshare)
 *   cluster.concentration→ clusters[].hub     (and sigma = 0.22 - 0.14·c)
 *   void.radius          → voids[].radius
 *   wealth.zipf_alpha    → model.wealthAlpha  (consumed by luminosity shaping)
 */
export function applyAggregates(model, payload, chain) {
  const errors = validateAggregatePayload(payload);
  if (errors.length) {
    const e = new Error('aggregate payload invalid: ' + errors.join('; '));
    e.contract = toErrorContract('SCHEMA_MISMATCH', e.message);
    throw e;
  }
  const stats = payload.chains[chain];
  if (!stats) {
    const e = new Error('no statistics for chain "' + chain + '"');
    e.contract = toErrorContract('SCHEMA_MISMATCH', e.message);
    throw e;
  }
  const base = defaultModel();
  const out = {
    clusters: [],
    voids: [],
    palette: model.palette || base.palette,
    wealthAlpha: (stats.wealth && stats.wealth.zipf_alpha) || 1.2,
  };
  const shares = (stats.clusters || []).map((c) => c.share);
  const total = shares.reduce((a, b) => a + b, 0);
  if (total > 1 + 1e-9) {
    const e = new Error('cluster shares exceed 1.0');
    e.contract = toErrorContract('SCHEMA_MISMATCH', e.message);
    throw e;
  }
  (stats.clusters || []).forEach((c, i) => {
    const anchor = base.clusters[i % base.clusters.length];
    const conc = Math.min(1, Math.max(0, c.concentration ?? 0.3));
    out.clusters.push({
      center: anchor.center,
      weight: c.share,
      sigma: 0.22 - 0.14 * conc,
      hub: conc,
      label: c.label,
    });
  });
  (stats.voids || []).forEach((v, i) => {
    const anchor = base.voids[i % base.voids.length];
    out.voids.push({
      center: v.center || anchor.center,
      radius: v.radius ?? anchor.radius,
      label: v.label,
    });
  });
  return out;
}

/**
 * Full adapter load cycle with fallback policy:
 * any failure → keep the mock model and report source:'fallback'.
 */
export async function resolveAggregateModel({ endpoint, chain = 'ethereum', model } = {}) {
  const fallback = {
    model: model || defaultModel(),
    payload: makeFallbackPayload(chain),
    source: 'fallback',
    error: toErrorContract('UPSTREAM_UNAVAILABLE', 'no adapter endpoint configured'),
  };
  if (!endpoint) return fallback;
  try {
    const res = await fetch(endpoint, {
      headers: { Accept: 'application/json', 'X-Scalarverse-Schema': '1' },
    });
    if (!res.ok) {
      const code = Object.entries(ERROR_CODES).find(([, v]) => v === res.status)?.[0] || 'UPSTREAM_UNAVAILABLE';
      return { ...fallback, error: toErrorContract(code, 'adapter HTTP ' + res.status) };
    }
    const payload = await res.json();
    return {
      model: applyAggregates(model || defaultModel(), payload, chain),
      payload,
      source: 'adapter',
      error: null,
    };
  } catch (err) {
    return { ...fallback, error: toErrorContract('UPSTREAM_UNAVAILABLE', String(err && err.message || err)) };
  }
}

/** A valid schema-v1 payload describing the built-in mock model. */
export function makeFallbackPayload(chain = 'ethereum') {
  const m = defaultModel();
  return {
    schema: AGGREGATE_SCHEMA_ID,
    generated_at: new Date().toISOString(),
    source: 'scalarverse-mock-model',
    chains: {
      [chain]: {
        active_wallets: 250000000,
        wealth: { zipf_alpha: 1.2, gini: 0.95 },
        clusters: m.clusters.map((c, i) => ({
          label: 'mock-cluster-' + i,
          share: c.weight,
          concentration: c.hub,
        })),
        voids: m.voids.map((v, i) => ({ label: 'mock-void-' + i, radius: v.radius })),
      },
    },
  };
}

export { weightSum };
