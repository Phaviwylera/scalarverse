/**
 * Scalarverse — main orchestration.
 * WebGL engine over the keyspace model: nebula field, quantum foam,
 * curve lattice, Star Points (mock wallets), star inspector, and the
 * deterministic "locate any scalar" digital-twin feature.
 */
import * as THREE from 'three';
import {
  defaultModel, pointFromScalar, mockAddress,
  formatGrouped, scalarHex,
} from './keyspace.js';
import { randomScalars, fillRange, MAX_RENDER } from './population.js';
import { buildNebula, buildFoam, buildLattice } from './field.js';
import { OrbitControls } from './controls.js';
import { initUI } from './ui.js';
import { starVertex, starFragment } from './shaders.js';

const canvas = document.getElementById('universe');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (err) {
  document.body.innerHTML = '<p style="padding:2em;color:#eef6ff">WebGL is unavailable in this browser — Scalarverse needs GPU rendering.</p>';
  throw err;
}
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 1, 0.01, 120);

const model = defaultModel();

// --- environment ---------------------------------------------------------
const nebula = buildNebula(model);
const foam = buildFoam();
const lattice = buildLattice(model);
scene.add(nebula, foam, lattice);

// --- star points ---------------------------------------------------------
const starUniforms = {
  uTime: { value: 0 },
  uScale: { value: 800 },
  uTwinkle: { value: 1 },
};
const starMat = new THREE.ShaderMaterial({
  uniforms: starUniforms,
  vertexShader: starVertex,
  fragmentShader: starFragment,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});

const geo = new THREE.BufferGeometry();
const stars = new THREE.Points(geo, starMat);
scene.add(stars);

// single-point marker for the located/selected star
const markerGeo = new THREE.BufferGeometry();
markerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
markerGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array([1, 1, 1]), 3));
markerGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array([2.6]), 1));
markerGeo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array([0]), 1));
const marker = new THREE.Points(markerGeo, starMat);
marker.visible = false;
scene.add(marker);

// --- state ---------------------------------------------------------------
const DEFAULT_TOTAL = 250000000n;
let bits = 256;
let requestedTotal = DEFAULT_TOTAL;
let scalars = [];
let sampled = 0;
let visible = 0;

function setDetail() {
  geo.setDrawRange(0, visible);
  ui.setStats({ total: requestedTotal, sampled, visible, bits });
}

function refine(dir) {
  if (dir < 0) visible = Math.min(sampled, Math.max(visible + 1, visible * 2));
  else visible = Math.max(Math.min(sampled, 256), Math.floor(visible / 2));
  setDetail();
}

// --- generation ----------------------------------------------------------
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

async function generate(total) {
  requestedTotal = total;
  const n = Number(total > BigInt(MAX_RENDER) ? BigInt(MAX_RENDER) : total);
  sampled = n;
  visible = Math.min(n, 6000);
  scalars = randomScalars(n, bits);
  const arrays = {
    positions: new Float32Array(n * 3),
    colors: new Float32Array(n * 3),
    sizes: new Float32Array(n),
    phases: new Float32Array(n),
  };
  for (let base = 0; base < n; base += 20000) {
    fillRange(arrays, scalars, base, Math.min(base + 20000, n), bits, model);
    await nextFrame();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(arrays.positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(arrays.colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(arrays.sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(arrays.phases, 1));
  geo.computeBoundingSphere();
  marker.visible = false;
  ui.clearStar();
  setDetail();
  ui.toast('Universe generated · ' + formatGrouped(total) + ' mock wallets');
}

// --- selection & the digital twin ----------------------------------------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function placeMarker(x, y, z) {
  const pos = markerGeo.getAttribute('position');
  pos.setXYZ(0, x, y, z);
  pos.needsUpdate = true;
  marker.visible = true;
}

async function describeStar(title, scalar, p) {
  ui.showStarLoading(title);
  const btc = await mockAddress(scalar, 'btc');
  const eth = await mockAddress(scalar, 'eth');
  ui.showStar({
    title,
    scalarDec: formatGrouped(scalar),
    scalarHex: scalarHex(scalar, bits),
    btc, eth,
    x: p.x.toFixed(4), y: p.y.toFixed(4), z: p.z.toFixed(4),
    family: p.family,
    wealthPct: (p.wealth * 100).toFixed(1),
  });
}

function selectIndex(i) {
  if (i < 0 || i >= sampled) return;
  const scalar = scalars[i];
  const p = pointFromScalar(scalar, bits, model);
  placeMarker(p.x, p.y, p.z);
  describeStar('Star #' + formatGrouped(BigInt(i + 1)), scalar, p);
}

function pickAt(cx, cy) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  raycaster.params.Points.threshold = 0.012 + controls.distance * 0.006;
  const hits = raycaster.intersectObject(stars);
  for (const h of hits) {
    if (h.index !== undefined && h.index < visible) {
      selectIndex(h.index);
      return;
    }
  }
}

function locateScalar(s) {
  const max = (1n << BigInt(bits)) - 1n;
  if (s > max) {
    ui.toast('Scalar exceeds 2^' + bits + ' — clamped to the space');
    s &= max;
  }
  const p = pointFromScalar(s, bits, model);
  placeMarker(p.x, p.y, p.z);
  controls.flyTo(new THREE.Vector3(p.x, p.y, p.z), 1.15);
  describeStar('Located scalar', s, p);
  ui.toast('Scalar located in the keyspace');
}

// --- camera / UI wiring --------------------------------------------------
const controls = new OrbitControls(camera, canvas, {
  onZoom: (factor) => refine(factor < 1 ? -1 : 1),
  onClick: pickAt,
});

const ui = initUI({
  onGenerate: (total) => generate(total),
  onPick: () => {
    if (visible > 0) selectIndex(Math.floor(Math.random() * visible));
    else ui.toast('Generate a universe first');
  },
  onFind: locateScalar,
  onZoomButton: (f) => {
    controls.zoomBy(f);
    refine(f < 1 ? -1 : 1);
  },
  onReset: () => {
    controls.reset();
    visible = Math.min(sampled, 6000);
    setDetail();
  },
  onRotateToggle: () => {
    controls.autoRotate = !controls.autoRotate;
    return controls.autoRotate;
  },
  onSpaceBits: (b) => { bits = b; },
  onToggle: (name, on) => {
    if (name === 'nebula') nebula.visible = on;
    else if (name === 'foam') foam.visible = on;
    else if (name === 'lattice') lattice.visible = on;
    else if (name === 'twinkle') starUniforms.uTwinkle.value = on ? 1 : 0;
  },
});

// --- loop / resize -------------------------------------------------------
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  starUniforms.uScale.value = Math.min(innerWidth * dpr, innerHeight * dpr) * 0.0022;
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function animate(t) {
  const dt = Math.min((t - last) / 1000, 0.05);
  last = t;
  controls.update(dt);
  starUniforms.uTime.value = t / 1000;
  nebula.material.uniforms.uTime.value = t / 1000;
  nebula.position.copy(camera.position);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

setDetail();
generate(DEFAULT_TOTAL).catch((err) => {
  console.error(err);
  ui.toast('Initial generation failed');
});
