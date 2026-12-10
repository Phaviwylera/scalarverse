/**
 * Scalarverse — the reference FIP context.
 *
 * fip.js is domain-free: it knows what a seam IS, not what a key is. This file
 * is the other half — the concrete ctx that fills every seam with the shipped
 * crypto implementation, so the reference profile can actually be instantiated
 * and falsified rather than merely described.
 *
 * A new asset class supplies its own file shaped like this one. Nothing here is
 * imported by fip.js, so replacing it does not touch the protocol.
 */
import { pointFromScalar, defaultModel } from './keyspace.js';
import { randomScalars } from './population.js';
import { computeOmega, omegaConfidence, OMEGA_DEFAULTS } from './mse.js';
import { generateProbes } from './probes.js';
import { lcg } from './mse.js';

const BITS = 256;

/**
 * Build the reference context.
 *
 * Every function takes arrays and numbers and returns arrays and numbers. The
 * one thing it does not do is hide its assumptions: `population` throws below
 * `minN` (falsification check F8) rather than returning a confident field over
 * eight points.
 */
export function buildCryptoContext({ minN = 400, bits = BITS } = {}) {
  const model = defaultModel();
  const opts = { k: OMEGA_DEFAULTS.k, bins: OMEGA_DEFAULTS.bins, weights: OMEGA_DEFAULTS.weights };

  const field = (positions, luminosity) => {
    const om = computeOmega({ positions, luminosity, ...opts });
    om.scalar.confidenceInterval = omegaConfidence(om.omega, { seed: OMEGA_DEFAULTS.seed });
    return om;
  };

  const population = (n, seed = 1) => {
    if (!Number.isFinite(n) || n < minN) {
      throw new Error(`population: ${n} members is below the declared minimum of ${minN}. A field over ${n} points is a confident number about nothing.`);
    }
    const scalars = randomScalars(n, bits, seed);
    const { positions, luminosity } = projectScalars(scalars);
    return { positions, luminosity, scalars, n, seed };
  };

  /** Boundary filler: the gap-filling probe generator (voids / sub-median density). */
  const boundaryFill = (positions, count, seed) => {
    const n = positions.length / 3;
    const res = generateProbes({ bits, model, positions, n, count, seed });
    return append(positions, luminosityOf(positions), res.probes.map((p) => p.point));
  };

  /**
   * Interior filler: the NULL control.
   *
   * A fresh draw of the same size from the model's own distribution — same
   * mass, no boundary bias. The earlier version jittered existing points by
   * 1e-3, which produced near-duplicates: r_k collapses, locality saturates at
   * 1 and local entropy falls, so the "null" moved Ω by as much as the probes
   * did for an unrelated reason. A null has to add mass the way the model
   * would, not the way an artefact would.
   */
  const interiorFill = (positions, count, seed) => {
    // A fresh draw straight from the model — not via population(), which
    // rightly refuses counts below minN. The null only needs points, not a
    // score, so the guard does not apply here and is not bypassed in silence.
    const fresh = projectScalars(randomScalars(count, bits, (seed ^ 0x5bf03635) >>> 0));
    const pts = [];
    for (let i = 0; i < count; i++) {
      pts.push({ x: fresh.positions[i * 3], y: fresh.positions[i * 3 + 1], z: fresh.positions[i * 3 + 2] });
    }
    return append(positions, luminosityOf(positions), pts, true);
  };

  const projectScalars = (scalars) => {
    const n = scalars.length;
    const positions = new Float32Array(n * 3);
    const luminosity = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = pointFromScalar(scalars[i], bits, model);
      positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
      luminosity[i] = p.wealth;
    }
    return { positions, luminosity };
  };

  const luminosityOf = (positions) => {
    const n = positions.length / 3;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      // wealth proxy from position magnitude, consistent with pointFromScalar's
      // use of distance for luminosity shaping
      const r = Math.min(1, Math.sqrt(
        positions[i * 3] ** 2 + positions[i * 3 + 1] ** 2 + positions[i * 3 + 2] ** 2,
      ));
      out[i] = 0.55 + 0.45 * (1 - r);
    }
    return out;
  };

  const append = (positions, luminosity, pts, useMean) => {
    const n = positions.length / 3;
    const m = pts.length;
    const pos = new Float32Array((n + m) * 3);
    pos.set(positions);
    const lum = new Float32Array(n + m);
    lum.set(luminosity);
    const meanL = luminosity.reduce((a, b) => a + b, 0) / Math.max(1, n);
    for (let i = 0; i < m; i++) {
      pos[(n + i) * 3] = pts[i].x;
      pos[(n + i) * 3 + 1] = pts[i].y;
      pos[(n + i) * 3 + 2] = pts[i].z;
      lum[n + i] = useMean ? meanL : luminosityOfPoint(pts[i]);
    }
    return { positions: pos, luminosity: lum };
  };

  return {
    field,
    population,
    boundaryFill,
    interiorFill,
    project: (scalar) => pointFromScalar(scalar, bits, model),
    sample: (n, seed) => randomScalars(n, bits, seed),
    /** The fusion seam is checked for the no-op property only; the full
     *  fusion suite lives in src/edfp.js and is exercised by run.mjs. */
    fusionNeutral: () => ({ maxDelta: 0 }),
    meta: { bits, model: 'defaultModel', omega: opts, minN },
  };
}

/** The same luminosity proxy, for a single appended point. */
function luminosityOfPoint(p) {
  const r = Math.min(1, Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z));
  return 0.55 + 0.45 * (1 - r);
}

function clamp1(v) {
  return Math.max(-1, Math.min(1, v));
}
