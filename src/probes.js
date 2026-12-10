/**
 * Scalarverse — gap-filling probe generator (model fidelity tooling).
 *
 * Generates SYNTHETIC probe scalars whose deterministic hash projections
 * land in the statistically lowest-density regions of the visualized space
 * (model voids and sub-median-density neighborhoods), so the twin's
 * behavior can be inspected where the population is sparsest.
 *
 * Fidelity tooling only: probes are not wallets and carry no relationship
 * to any real key. The probe stream is deterministic (seeded LCG) so an
 * experiment is reproducible.
 *
 * Acceptance rule for candidate scalar s with projection point p(s):
 *
 *   accept  ⇔  r_near(p(s)) ≥ τ   OR   p(s) within 0.15 of a modeled void
 *
 *   r_near(y) = min distance from y to the existing population
 *   τ         = 90th percentile of the population's nearest-neighbour
 *               distances (the "lowest density" band)
 *
 * Void INTERIORS are unreachable by construction (the projection pushes
 * points out of voids), so void proximity is reported as 'void-shell-i'
 * labels; the operative sparsity condition is r_near ≥ τ.
 */
import { pointFromScalar } from './keyspace.js';
import { kthNeighborDistances, median, quantile } from './metrics.js';

/** Deterministic uniform scalar stream in [0, 2^bits) — LCG (Numerical Recipes). */
export function makeScalarStream(seed, bits) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const next32 = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
  const wordsNeeded = Math.ceil(bits / 32);
  const mask = (1n << BigInt(bits)) - 1n;
  return () => {
    let d = 0n;
    for (let i = 0; i < wordsNeeded; i++) d = (d << 32n) | BigInt(next32());
    return d & mask;
  };
}

/** Distance from (x,y,z) to the nearest population point (subsampled). */
export function nearestDistance(x, y, z, positions, stride = 1) {
  let best = Infinity;
  for (let i = 0; i < positions.length; i += 3 * stride) {
    const dx = x - positions[i], dy = y - positions[i + 1], dz = z - positions[i + 2];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/** q-quantile of the population's nearest-neighbour distances (subsample estimate). */
export function populationSpacing(positions, n, sampleLimit = 3000, q = 0.5) {
  const stride = Math.max(1, Math.ceil(n / sampleLimit));
  const pts = [];
  for (let i = 0; i < n; i += stride) {
    pts.push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
  }
  const sub = new Float32Array(pts);
  const count = sub.length / 3;
  const r1 = kthNeighborDistances(sub, count, 1);
  if (q <= 0.5) return median(r1);
  return quantile(r1, q);
}

/**
 * Generate gap-filling probes.
 *   positions — Float32Array(n*3) of the population
 *   rMed      — sparsity threshold; defaults to the 90th percentile of the
 *               population's nearest-neighbour distances (the "lowest density"
 *               band). NOTE: the projection's void push-out makes void
 *               INTERIORS unreachable by construction — probes are labeled
 *               'void-shell-i' when they land within 0.15 of a void instead.
 * Returns { probes: [{ scalar_hex, target, r_near, point }], attempts, rMed }.
 */
export function generateProbes({ bits, model, positions, n, count = 24, seed = 20261210, rMed = null, maxAttemptsFactor = 2000 }) {
  const total = n || (positions.length / 3);
  const spacing = rMed === null ? populationSpacing(positions, total, 3000, 0.9) : rMed;
  const stride = Math.max(1, Math.ceil(total / 20000)); // proximity estimate subsample
  const voids = (model && model.voids) || [];
  const stream = makeScalarStream(seed, bits);
  const probes = [];
  let attempts = 0;
  const maxAttempts = count * maxAttemptsFactor;

  while (probes.length < count && attempts < maxAttempts) {
    attempts++;
    const s = stream();
    const p = pointFromScalar(s, bits, model);
    let voidLabel = null;
    for (let i = 0; i < voids.length; i++) {
      const v = voids[i];
      const dx = p.x - v.center[0], dy = p.y - v.center[1], dz = p.z - v.center[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < v.radius) { voidLabel = 'void-' + i; break; }
      if (d < v.radius + 0.15) { voidLabel = 'void-shell-' + i; }
    }
    const rNear = nearestDistance(p.x, p.y, p.z, positions, stride);
    if (voidLabel || rNear >= spacing) {
      probes.push({
        scalar_hex: '0x' + s.toString(16).padStart(Math.ceil(bits / 4), '0'),
        target: voidLabel || 'low-density',
        r_near: Number(rNear.toFixed(6)),
        point: { x: p.x, y: p.y, z: p.z },
      });
    }
  }
  return { probes, attempts, rMed: spacing };
}
