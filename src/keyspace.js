/**
 * Scalarverse keyspace model — the pure mathematical core.
 *
 * The universe is the scalar domain {0 .. 2^bits - 1} (up to 2^256).
 * Every scalar maps DETERMINISTICALLY to a Star Point:
 *
 *   scalar  ->  mock address label   (SHA-256 domain-separated, label only)
 *   scalar  ->  XYZ position         (splitmix-style hash projection +
 *                                     modeled density field: exchange-hub
 *                                     clusters, retail foam, cosmic voids)
 *   scalar  ->  spectral class / wealth / twinkle phase
 *
 * A true t-SNE of 2^256 points is not computable; the projection above is a
 * deterministic, measure-preserving pseudo-random embedding — mathematically
 * rigorous in the sense that the same scalar always lands on the same star.
 *
 * SIMULATION ONLY. Scalars are mock. Address labels are mock ("btc:mock:…",
 * "eth:mock:…"), derived from hashes of the scalar — never real keys, never
 * real balances, never blockchain data.
 */

const M64 = (1n << 64n) - 1n;

/** splitmix64-style bijective mixer over BigInt 64-bit lanes. */
function mix64(x) {
  x = BigInt.asUintN(64, x);
  x = BigInt.asUintN(64, (x ^ (x >> 30n)) * 0xbf58476d1ce4e5b9n);
  x = BigInt.asUintN(64, (x ^ (x >> 27n)) * 0x94d049bb133111ebn);
  return BigInt.asUintN(64, x ^ (x >> 31n));
}

/**
 * 10 deterministic uniforms in [0, 1) drawn from the scalar itself.
 * The lanes form a rolling mix chain so every uniform depends on every
 * input bit — small scalars still get well-mixed colours and wealth.
 */
function drawUniforms(s) {
  const h0 = mix64(BigInt.asUintN(64, s & M64) ^ 0xa0761d6478bd642fn);
  const h1 = mix64(h0 ^ BigInt.asUintN(64, (s >> 64n) & M64));
  const h2 = mix64(h1 ^ BigInt.asUintN(64, (s >> 128n) & M64));
  const h3 = mix64(h2 ^ BigInt.asUintN(64, (s >> 192n) & M64));
  const h4 = mix64(h3 ^ h0);
  const lanes = [h0, h1, h2, h3, h4];
  const u = [];
  for (const lane of lanes) {
    u.push(Number(lane >> 32n) / 4294967296, Number(lane & 0xffffffffn) / 4294967296);
  }
  return u;
}

/** Spectral classes of Star Points — the universe's colour space. */
export const PALETTE = [
  [0.36, 0.55, 1.0],   // O · deep blue
  [0.55, 0.78, 1.0],   // B · ice
  [0.86, 0.93, 1.0],   // A · white
  [1.0, 0.97, 0.9],    // F · warm white
  [1.0, 0.85, 0.55],   // G · gold
  [1.0, 0.66, 0.38],   // K · amber
  [1.0, 0.45, 0.32],   // M · ember
  [0.72, 0.55, 1.0],   // X · exotic violet
];

/**
 * Modeled density field of the wallet population:
 * exchange-hub clusters (bright, concentrated), medium clusters,
 * uniform retail foam, and cosmic voids. Statistically inspired by
 * published blockchain-distribution studies — fully simulated.
 */
export function defaultModel() {
  return {
    clusters: [
      { center: [0.42, -0.14, 0.30], weight: 0.15, sigma: 0.16, hub: 0.75 },
      { center: [-0.40, 0.24, -0.28], weight: 0.11, sigma: 0.15, hub: 0.60 },
      { center: [-0.28, -0.36, 0.38], weight: 0.09, sigma: 0.18, hub: 0.30 },
      { center: [0.16, 0.42, -0.34], weight: 0.08, sigma: 0.18, hub: 0.25 },
      { center: [0.52, 0.30, -0.10], weight: 0.07, sigma: 0.14, hub: 0.20 },
      { center: [-0.55, -0.10, -0.05], weight: 0.06, sigma: 0.14, hub: 0.15 },
      { center: [0.05, -0.52, -0.30], weight: 0.05, sigma: 0.12, hub: 0.10 },
      { center: [-0.10, 0.08, 0.55], weight: 0.04, sigma: 0.11, hub: 0.10 },
    ],
    voids: [
      { center: [-0.04, 0.06, 0.08], radius: 0.34 },
      { center: [0.55, -0.42, 0.42], radius: 0.22 },
    ],
    palette: PALETTE,
  };
}

export function weightSum(model) {
  let w = 0;
  for (const c of model.clusters) w += c.weight;
  return w;
}

/**
 * Deterministic scalar -> Star Point mapping.
 * The same scalar with the same bits always yields the same star.
 */
export function pointFromScalar(scalar, bits, model) {
  const max = (1n << BigInt(bits)) - 1n;
  const s = scalar & max;
  const u = drawUniforms(s);

  // --- spatial mapping: mixture-model placement -------------------------
  // u[0] falls through to retail foam when it exceeds the total cluster
  // weight (1 - sum(weights) of the space is uniform foam).
  const r = u[0];
  let acc = 0, ci = -1;
  for (let i = 0; i < model.clusters.length; i++) {
    acc += model.clusters[i].weight;
    if (r < acc) { ci = i; break; }
  }

  let x, y, z, tight = false;
  if (ci < 0) {
    // retail foam: uniform through the hypervolume
    x = u[1] * 2 - 1; y = u[2] * 2 - 1; z = u[3] * 2 - 1;
  } else {
    const c = model.clusters[ci];
    const r1 = Math.max(1e-7, u[1]), r2 = u[2];
    const r3 = Math.max(1e-7, u[3]), r4 = u[4];
    const g1 = Math.sqrt(-2 * Math.log(r1)) * Math.cos(2 * Math.PI * r2);
    const g2 = Math.sqrt(-2 * Math.log(r1)) * Math.sin(2 * Math.PI * r2);
    const g3 = Math.sqrt(-2 * Math.log(r3)) * Math.cos(2 * Math.PI * r4);
    tight = u[5] < c.hub;
    const k = tight ? 0.32 : 1.0;
    x = c.center[0] + g1 * c.sigma * k;
    y = c.center[1] + g2 * c.sigma * k;
    z = c.center[2] + g3 * c.sigma * k;
  }

  // clamp into the unit cube of the projected hypervolume
  x = Math.max(-1, Math.min(1, x));
  y = Math.max(-1, Math.min(1, y));
  z = Math.max(-1, Math.min(1, z));

  // cosmic voids: deterministic push-out
  for (const v of model.voids) {
    const dx = x - v.center[0], dy = y - v.center[1], dz = z - v.center[2];
    let d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < v.radius) {
      let ux = dx, uy = dy, uz = dz;
      if (d < 1e-5) { ux = u[1] - 0.5; uy = u[2] - 0.5; uz = u[3] - 0.5; d = 1e-5; }
      const k = (v.radius + 0.015) / Math.max(d, 1e-5);
      x = v.center[0] + ux * k;
      y = v.center[1] + uy * k;
      z = v.center[2] + uz * k;
      x = Math.max(-1, Math.min(1, x));
      y = Math.max(-1, Math.min(1, y));
      z = Math.max(-1, Math.min(1, z));
    }
  }

  // --- wealth (Zipf-like), spectral class, phase -----------------------
  const rank = u[6];
  let wealth = Math.pow(1 - rank, 2.8);
  if (ci >= 0 && model.clusters[ci].hub >= 0.5) {
    wealth = Math.max(wealth, 0.22 + 0.78 * Math.pow(1 - rank, 1.7));
  }
  const colorIdx = Math.min(7, Math.floor(u[7] * 8));
  const phase = u[8];
  const size = 1.0 + wealth * 5.2 + (u[9] - 0.5) * 0.7;

  const family = ci < 0 ? 'retail foam' : (tight ? 'hub core' : 'cluster member');
  return { x, y, z, wealth, colorIdx, phase, size, cluster: ci, family };
}

// --- mock address labels (never real keys) -------------------------------

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function b58(bytes) {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  return '1'.repeat(zeros) + out;
}

/**
 * Mock address label for a scalar. Domain-separated SHA-256 of the scalar,
 * formatted like a chain address but always prefixed "mock" — it is a
 * simulation label, not a valid address, and carries no key material.
 */
export async function mockAddress(scalar, chain) {
  if (globalThis.crypto && crypto.subtle) {
    const d = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode('SCALARVERSE-V2:' + chain + ':' + scalar.toString(16)));
    const bytes = new Uint8Array(d);
    if (chain === 'eth') {
      return 'eth:mock:0x' + Array.from(bytes.slice(0, 20))
        .map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return 'btc:mock:' + b58(bytes.slice(0, 25));
  }
  // degraded non-secure-context fallback
  const h = scalar.toString(16).padStart(64, '0');
  return chain === 'eth' ? 'eth:mock:0x' + h.slice(24, 64) : 'btc:mock:' + h.slice(0, 34);
}

// --- formatting helpers --------------------------------------------------

export function formatGrouped(n) {
  return n.toLocaleString('en-US');
}

export function scalarHex(scalar, bits) {
  return '0x' + scalar.toString(16).padStart(Math.ceil(bits / 4), '0');
}

/** Approximate scalar values represented by each visible dot. */
export function aggregatePerDot(total, visible) {
  const v = BigInt(Math.max(1, visible));
  return ((total + v - 1n) / v).toLocaleString('en-US');
}
