/**
 * Scalarverse — observation → aggregate-stats/1 normalization.
 *
 * Pure functions mapping raw OBSERVATIONS (untrusted) onto the adapter
 * contract `scalarverse.aggregate-stats/1` — the "overwrite" step of the
 * mock Zipf/clustering model with observed chain statistics.
 *
 * Every empirical proxy is calibrated through the exported CALIBRATION
 * object and documented in docs/LIVE_SYNC.md §5 (mapping table).
 */
import { AGGREGATE_SCHEMA_ID } from '../adapter.js';

export const CALIBRATION = {
  /** Windowed unique addresses → 30-day active-wallet proxy:
   *  (86400*30 / windowSeconds) × CHURN (repeat-use factor, documented). */
  CHURN: 3,
  /** Transaction-flow share → model stock share (flow reveals only the
   *  moving edge of a cluster; this amplification is the documented
   *  calibration constant, tuned so Σshare stays in a realistic band). */
  FLOW_TO_STOCK: 3.2,
  MAX_HUB_SHARE: 0.45,
  MAX_TOTAL_CLUSTER_SHARE: 0.6,
  MIN_HUB_SHARE_FLOOR: 0.02,
  /** Sender-dispersion → Zipf alpha bounds. */
  ALPHA_MIN: 0.75,
  ALPHA_MAX: 2.4,
  /** BTC: mempool depth relative to UTXO count → activity cluster share. */
  BTC_MEMPOOL_SHARE_CAP: 0.4,
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function scalarHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}

/** Stable fingerprint of the *empirical content* (excludes generated_at). */
export function payloadFingerprint(payload) {
  return scalarHash(JSON.stringify(payload.chains || {}));
}

function ensureObservation(obs, kind) {
  if (!obs || obs.kind !== kind) {
    throw new SyncErrorLite('SCHEMA_MISMATCH', 'expected observation kind ' + kind);
  }
}
class SyncErrorLite extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/**
 * Ethereum observation → aggregate payload.
 *   active_wallets        ← unique addresses in window, extrapolated (×CHURN)
 *   clusters[].share      ← hub tx-flow share × FLOW_TO_STOCK (capped)
 *   clusters[].concentration ← relative hit depth in the window
 *   wealth.zipf_alpha     ← sender dispersion (unique/tx ratio)
 *   voids                 ← prior defaults (flow cannot observe stock voids)
 */
export function normalizeEth(obs, { prior, now = () => new Date().toISOString() } = {}) {
  ensureObservation(obs, 'eth-observation');
  const txCount = Math.max(1, obs.txCount | 0);
  const unique = Math.max(0, obs.uniqueAddresses | 0);
  const dispersion = clamp(unique / txCount, 0, 1);

  // active-wallet proxy
  const perWindow = Math.max(1, obs.windowSeconds || 288);
  const extrapolation = (86400 * 30 / perWindow) * CALIBRATION.CHURN;
  const activeWallets = Math.max(1, Math.round(unique * extrapolation));

  // clusters from hub flow shares
  const hits = Object.entries(obs.hubHits || {}).filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1]);
  const maxHits = hits.length ? hits[0][1] : 1;
  let clusters = hits.map(([label, count]) => ({
    label,
    share: clamp((count / txCount) * CALIBRATION.FLOW_TO_STOCK, CALIBRATION.MIN_HUB_SHARE_FLOOR, CALIBRATION.MAX_HUB_SHARE),
    concentration: clamp(0.35 + 0.65 * (count / maxHits), 0, 1),
  }));
  const totalShare = clusters.reduce((a, c) => a + c.share, 0);
  if (totalShare > CALIBRATION.MAX_TOTAL_CLUSTER_SHARE) {
    const k = CALIBRATION.MAX_TOTAL_CLUSTER_SHARE / totalShare;
    clusters = clusters.map((c) => ({ ...c, share: c.share * k }));
  }

  const alpha = clamp(CALIBRATION.ALPHA_MIN + (CALIBRATION.ALPHA_MAX - CALIBRATION.ALPHA_MIN) * (1 - dispersion), CALIBRATION.ALPHA_MIN, CALIBRATION.ALPHA_MAX);
  const voids = prior && prior.voids ? prior.voids : [
    { label: 'observed-low-activity', radius: 0.3 },
  ];

  return {
    schema: AGGREGATE_SCHEMA_ID,
    generated_at: now(),
    source: obs.source,
    window: 'sampled-' + (obs.windowBlocks || 0) + '-blocks',
    chains: {
      ethereum: {
        active_wallets: activeWallets,
        wealth: { zipf_alpha: Number(alpha.toFixed(3)), gini: Number(clamp(1 - dispersion + 0.3, 0, 1).toFixed(3)) },
        clusters,
        voids,
        entropy: {
          uniformity_deviation: Number(Math.abs(dispersion - 0.5).toFixed(3)),
          observed: {
            tx_count: txCount,
            unique_addresses: unique,
            contract_creations: obs.contractCreations | 0,
            gas_utilization: Number((obs.gasUtilization || 0).toFixed(4)),
            avg_base_fee_wei: obs.avgBaseFeeWei | 0,
            head_block: obs.headBlock | 0,
          },
        },
      },
    },
  };
}

/**
 * Bitcoin observation → aggregate payload.
 *   active_wallets  ← UTXO count (documented proxy for held outputs)
 *   clusters[0]     ← 'mempool-active' share from mempool depth, concentration from fee pressure
 *   wealth.alpha    ← fee-pressure proxy (BTC wealth stock is not observable
 *                     from raw RPC — prior retained, documented)
 */
export function normalizeBtc(obs, { prior, now = () => new Date().toISOString() } = {}) {
  ensureObservation(obs, 'btc-observation');
  const utxo = obs.utxoCount || 100000000;
  const mempoolTx = Math.max(0, obs.mempoolTx | 0);
  const fee = Math.max(0, obs.feeRateSatvb | 0);

  const share = clamp(mempoolTx / Math.max(1, utxo / 500), 0.05, CALIBRATION.BTC_MEMPOOL_SHARE_CAP);
  const alpha = clamp(1.1 + fee / 400, 1.0, 2.0);

  return {
    schema: AGGREGATE_SCHEMA_ID,
    generated_at: now(),
    source: obs.source,
    window: 'chain-state',
    chains: {
      bitcoin: {
        active_wallets: utxo,
        wealth: {
          zipf_alpha: Number(alpha.toFixed(3)),
          gini: prior && prior.gini !== undefined ? prior.gini : 0.92,
        },
        clusters: [
          { label: 'mempool-active', share: Number(share.toFixed(3)), concentration: clamp(0.3 + fee / 250, 0.1, 1) },
        ],
        voids: prior && prior.voids ? prior.voids : [{ label: 'observed-low-activity', radius: 0.3 }],
        entropy: {
          uniformity_deviation: Number(clamp(fee / 500, 0, 1).toFixed(3)),
          observed: {
            height: obs.height | 0,
            utxo_count: utxo,
            utxo_total_btc: obs.utxoTotalBtc,
            mempool_tx: mempoolTx,
            mempool_bytes: obs.mempoolBytes | 0,
            fee_rate_satvb: fee,
          },
        },
      },
    },
  };
}

export { SyncErrorLite as SyncError };
