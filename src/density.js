/**
 * Scalarverse — the analytic population-density field ℳ(x, y, z).
 *
 * Pure module (no three.js, no DOM) shared by the renderer
 * (field.js: nebula/foam/cage luminance) and the engine worker
 * (worker-core.js: the SVD diagnostic's field-stress gradient).
 *
 * ℳ is the same weighted Gaussian-hub/void mixture the sampler draws from —
 * it is the *model's own* field, not a measurement of anything real.
 */

/** Analytic density of the modeled wallet population at a point. */
export function densityAt(x, y, z, model) {
  let d = 0.055;
  for (const c of model.clusters) {
    const dx = x - c.center[0], dy = y - c.center[1], dz = z - c.center[2];
    const s2 = 2 * c.sigma * c.sigma;
    d += c.weight * 1.9 * Math.exp(-(dx * dx + dy * dy + dz * dz) / s2);
  }
  for (const v of model.voids) {
    const dx = x - v.center[0], dy = y - v.center[1], dz = z - v.center[2];
    const q = (dx * dx + dy * dy + dz * dz) / (v.radius * v.radius);
    d *= 1 - 0.8 * Math.exp(-q * 2.2);
  }
  return d;
}

/**
 * |∇ℳ| at a point, by central differences on the analytic field.
 * This is the "field stress" magnitude used by the SVD diagnostic:
 * the local pressure the population model exerts across space — i.e.
 * where the deterministic structure of the model is changing fastest.
 * Units and scale are arbitrary; only relative ranking is meaningful.
 */
export function densityGradientMagnitude(x, y, z, model, h = 1e-3) {
  const gx = (densityAt(x + h, y, z, model) - densityAt(x - h, y, z, model)) / (2 * h);
  const gy = (densityAt(x, y + h, z, model) - densityAt(x, y - h, z, model)) / (2 * h);
  const gz = (densityAt(x, y, z + h, model) - densityAt(x, y, z - h, model)) / (2 * h);
  return Math.hypot(gx, gy, gz);
}
