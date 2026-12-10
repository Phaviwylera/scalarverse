/**
 * Scalarverse — Vector Imbalance Metric (VIM) and anomaly statistics.
 *
 * PURE MATH over the SIMULATED star population. Nothing here queries a
 * network, a wallet, or a balance: every input is either (a) geometry the
 * engine itself generated or (b) aggregate model terms already present in
 * the population model (mock or live-synced). See docs/METRICS.md.
 *
 * Components per point i (each in (0, 1], higher = more anomalous):
 *
 *   D  Scalar Proximity Density
 *      r_k(i) = distance to the k-th nearest neighbour in the XYZ projection
 *      r_med  = median of r_k over the population
 *      D_i    = r_med / (r_med + r_k(i))          (local competition proxy)
 *
 *   V  Flow Ingress/Egress Velocity  (aggregate-conditioned model term)
 *      v_raw_i = T · base_i · (1 + 0.5 · D_i)
 *        base_i  — per-point modeled activity (passed in; wealth- and
 *                  cluster-weighted by the caller from the population model)
 *        T       — aggregate turnover gain T(α) = clamp(α/1.2, 0.5, 2.0),
 *                  α = model.wealthAlpha (live aggregate Zipf α, default 1.2)
 *      V_i = percentileRank(v_raw)
 *
 *   Λ  Luminosity Differential
 *      e_raw_i = (0.55 + 0.45 · D_i) · (0.6 + 0.4 · L_i) · T
 *      Λ_i     = percentileRank( |L_i − percentileRank(e_raw)| )
 *        L_i     — intrinsic luminosity (the model's static wealth attribute)
 *
 * Score — weighted geometric mean:
 *
 *   VIM_i = ( D_i^{w_D} · V_i^{w_V} · Λ_i^{w_Λ} )^{1/(w_D + w_V + w_Λ)}
 */

export const VIM_DEFAULTS = {
  k: 12,
  weights: { density: 1, velocity: 1, luminous: 1 },
};

const EPS = 1e-9;

/** Build the shared uniform-grid context used by the kNN drivers below. */
function kthNeighborContext(positions, n) {

  // bounding box
  let loX = Infinity, loY = Infinity, loZ = Infinity;
  let hiX = -Infinity, hiY = -Infinity, hiZ = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (x < loX) loX = x; if (x > hiX) hiX = x;
    if (y < loY) loY = y; if (y > hiY) hiY = y;
    if (z < loZ) loZ = z; if (z > hiZ) hiZ = z;
  }
  const spanX = Math.max(hiX - loX, 1e-6), spanY = Math.max(hiY - loY, 1e-6), spanZ = Math.max(hiZ - loZ, 1e-6);

  // ~4 points per cell on average
  const perAxis = Math.max(4, Math.min(160, Math.ceil(Math.cbrt(n / 4))));
  const cellX = spanX / perAxis, cellY = spanY / perAxis, cellZ = spanZ / perAxis;
  const grid = new Map();
  const cellOf = (i) => {
    const ix = Math.min(perAxis - 1, Math.floor((positions[i * 3] - loX) / cellX));
    const iy = Math.min(perAxis - 1, Math.floor((positions[i * 3 + 1] - loY) / cellY));
    const iz = Math.min(perAxis - 1, Math.floor((positions[i * 3 + 2] - loZ) / cellZ));
    return (ix * perAxis + iy) * perAxis + iz;
  };
  for (let i = 0; i < n; i++) {
    const key = cellOf(i);
    let bucket = grid.get(key);
    if (!bucket) { bucket = []; grid.set(key, bucket); }
    bucket.push(i);
  }

  return { perAxis, cellOf, grid };
}

/** Per-point kNN scan body, shared by the sync and async drivers. */
function kthNeighborScan(i, positions, out, perAxis, cellOf, grid, kk, cand) {
  {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const key = cellOf(i);
    const iz = key % perAxis;
    const iy = ((key - iz) / perAxis) % perAxis;
    const ix = Math.floor((key - iz - iy * perAxis) / (perAxis * perAxis));
    cand.length = 0;
    let ring = 0;
    // expand rings until we hold at least kk neighbours or exhaust the grid
    while (cand.length <= kk && ring <= perAxis) {
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          for (let dz = -ring; dz <= ring; dz++) {
            // only the shell of the cube: max-norm distance == ring
            if (ring > 0 && Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== ring) continue;
            const jx = ix + dx, jy = iy + dy, jz = iz + dz;
            if (jx < 0 || jy < 0 || jz < 0 || jx >= perAxis || jy >= perAxis || jz >= perAxis) continue;
            const bucket = grid.get((jx * perAxis + jy) * perAxis + jz);
            if (!bucket) continue;
            for (let b = 0; b < bucket.length; b++) {
              const j = bucket[b];
              if (j === i) continue;
              const ddx = x - positions[j * 3], ddy = y - positions[j * 3 + 1], ddz = z - positions[j * 3 + 2];
              cand.push(ddx * ddx + ddy * ddy + ddz * ddz);
            }
          }
        }
      }
      ring++;
    }
    if (cand.length === 0) { out[i] = 0; return; }
    cand.sort((a, b) => a - b);
    out[i] = Math.sqrt(cand[Math.min(kk, cand.length) - 1]);
  }
}

/** Distance to the k-th nearest neighbour (excluding self), uniform grid. */
export function kthNeighborDistances(positions, n, k) {
  const out = new Float32Array(n);
  if (n <= 1 || k <= 0) return out;
  const kk = Math.min(k, n - 1);
  const { perAxis, cellOf, grid } = kthNeighborContext(positions, n);
  const cand = [];
  for (let i = 0; i < n; i++) kthNeighborScan(i, positions, out, perAxis, cellOf, grid, kk, cand);
  return out;
}

/**
 * Async driver: same scan, chunked, with a yield between chunks so a worker
 * can service queued messages. Returns the identical Float32Array.
 */
export async function kthNeighborDistancesAsync(positions, n, k, { chunkPoints = 15000, yieldFn } = {}) {
  const out = new Float32Array(n);
  if (n <= 1 || k <= 0) return out;
  const yieldTo = yieldFn || (() => new Promise((r) => setTimeout(r, 0)));
  const kk = Math.min(k, n - 1);
  const { perAxis, cellOf, grid } = kthNeighborContext(positions, n);
  const cand = [];
  for (let from = 0; from < n; from += chunkPoints) {
    const to = Math.min(n, from + chunkPoints);
    for (let i = from; i < to; i++) kthNeighborScan(i, positions, out, perAxis, cellOf, grid, kk, cand);
    if (to < n) await yieldTo();
  }
  return out;
}

export function median(values) {
  const n = values.length;
  if (n === 0) return 0;
  const s = Float64Array.from(values).sort();
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** Deterministic percentile rank in (0, 1]: (rank+1)/n, ties broken by index. */
export function percentileRank(values) {
  const n = values.length;
  const idx = Array.from({ length: n }, (_, i) => i);
  idx.sort((a, b) => (values[a] - values[b]) || (a - b));
  const out = new Float32Array(n);
  for (let r = 0; r < n; r++) out[idx[r]] = (r + 1) / n;
  return out;
}

/** p-quantile (p in [0,1]) of a copy-sorted Float array. */
export function quantile(values, p) {
  if (values.length === 0) return 0;
  const s = Float64Array.from(values).sort();
  const pos = Math.max(0, Math.min(s.length - 1, Math.floor(p * (s.length - 1))));
  return s[pos];
}

export function weightedGeometricMean(d, v, l, wD = 1, wV = 1, wL = 1) {
  const W = wD + wV + wL;
  const a = Math.max(d, EPS), b = Math.max(v, EPS), c = Math.max(l, EPS);
  return Math.pow(Math.pow(a, wD) * Math.pow(b, wV) * Math.pow(c, wL), 1 / W);
}

/**
 * Full VIM computation over a population.
 *   positions  — Float32Array(n*3)   XYZ projection
 *   luminosity — Float32Array(n)     intrinsic L_i in [0,1] (model wealth)
 *   base       — Float32Array(n)     per-point modeled activity base_i > 0
 *   turnover   — number              aggregate turnover gain T(α)
 *   k, weights — see VIM_DEFAULTS
 */
export function computeVim({ positions, luminosity, base, turnover = 1, k = VIM_DEFAULTS.k, weights = VIM_DEFAULTS.weights }) {
  const n = luminosity.length;
  const wD = weights.density ?? 1, wV = weights.velocity ?? 1, wL = weights.luminous ?? 1;

  const rk = kthNeighborDistances(positions, n, k);
  const rMed = median(rk);

  const density = new Float32Array(n);
  for (let i = 0; i < n; i++) density[i] = rMed / (rMed + rk[i] + EPS);

  const vRaw = new Float32Array(n);
  for (let i = 0; i < n; i++) vRaw[i] = turnover * base[i] * (1 + 0.5 * density[i]);
  const velocity = percentileRank(vRaw);

  const eRankRaw = new Float32Array(n);
  for (let i = 0; i < n; i++) eRankRaw[i] = (0.55 + 0.45 * density[i]) * (0.6 + 0.4 * luminosity[i]) * turnover;
  const engagement = percentileRank(eRankRaw);
  const diff = new Float32Array(n);
  for (let i = 0; i < n; i++) diff[i] = Math.abs(luminosity[i] - engagement[i]);
  const luminous = percentileRank(diff);

  const scores = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    scores[i] = weightedGeometricMean(density[i], velocity[i], luminous[i], wD, wV, wL);
  }

  const thresholds = {
    p99: quantile(scores, 0.99),
    p999: quantile(scores, 0.999),
    p9999: quantile(scores, 0.9999),
  };
  return {
    scores,
    components: { density, velocity, luminous },
    thresholds,
    params: { k, weights: { density: wD, velocity: wV, luminous: wL }, turnover, rMed },
  };
}
