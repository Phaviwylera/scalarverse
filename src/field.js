/**
 * Scalarverse — the environment.
 * A structured cosmic field derived from the keyspace density model:
 *  - nebula  : spectral background whose glow concentrates where the
 *              wallet mixture model is dense (exchange hubs, clusters)
 *  - foam    : quantum-foam micro-particles filling the hypervolume
 *  - lattice : faint spherical cage whose line luminance follows the
 *              same density function
 */
import * as THREE from 'three';
import { nebulaVertex, nebulaFragment } from './shaders.js';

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

export function buildNebula(model) {
  const geo = new THREE.SphereGeometry(30, 48, 32);
  const clusters = [];
  for (const c of model.clusters) {
    clusters.push(new THREE.Vector4(c.center[0], c.center[1], c.center[2], c.weight * 2.6));
  }
  while (clusters.length < 8) clusters.push(new THREE.Vector4(0, 0, 0, 0));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uClusters: { value: clusters },
    },
    vertexShader: nebulaVertex,
    fragmentShader: nebulaFragment,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1;
  return mesh;
}

export function buildFoam() {
  const n = 14000;
  const positions = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    // uniform in a ball (not a cube) — matches the spherical manifold
    const r = Math.cbrt(Math.random()) * 1.7;
    const cosPhi = Math.random() * 2 - 1;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const theta = Math.random() * 2 * Math.PI;
    positions[i * 3] = r * sinPhi * Math.cos(theta);
    positions[i * 3 + 1] = r * sinPhi * Math.sin(theta);
    positions[i * 3 + 2] = r * cosPhi;
    const t = 0.35 + Math.random() * 0.4;
    colors[i * 3] = 0.45 * t;
    colors[i * 3 + 1] = 0.62 * t;
    colors[i * 3 + 2] = 0.95 * t;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.011,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.30,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

/**
 * Spherical cage: latitude rings plus great-circle "meridians" through the
 * poles, line luminance following the same density field. Replaces the old
 * cubic 8×8×8 lattice so the boundary of the manifold reads as a sphere.
 */
export function buildLattice(model) {
  const R = 1.02;
  const LAT_RINGS = 6;   // internal latitude rings (poles carry no ring)
  const MERIDIANS = 12;  // great circles through the poles
  const SEG = 48;        // segments per circle
  const pos = [];
  const col = [];
  const colorAt = (x, y, z) => {
    const d = densityAt(x, y, z, model);
    const warm = Math.min(1, d * 1.1);
    return [0.10 + 0.30 * warm, 0.22 + 0.14 * warm, 0.38 + 0.10 * warm];
  };
  const pointAt = (theta, phi) => [
    R * Math.sin(theta) * Math.cos(phi),
    R * Math.cos(theta),
    R * Math.sin(theta) * Math.sin(phi),
  ];
  const edge = (a, b) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    col.push(...colorAt(...a), ...colorAt(...b));
  };
  // latitude rings at polar angles theta ∈ (0, π)
  for (let li = 1; li <= LAT_RINGS; li++) {
    const theta = Math.PI * li / (LAT_RINGS + 1);
    for (let j = 0; j < SEG; j++) {
      edge(pointAt(theta, 2 * Math.PI * j / SEG), pointAt(theta, 2 * Math.PI * (j + 1) / SEG));
    }
  }
  // meridians: great circles through both poles
  for (let mi = 0; mi < MERIDIANS; mi++) {
    const phi = Math.PI * mi / MERIDIANS;
    for (let j = 0; j < SEG; j++) {
      edge(pointAt(2 * Math.PI * j / SEG, phi), pointAt(2 * Math.PI * (j + 1) / SEG, phi));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.LineSegments(geo, mat);
}
