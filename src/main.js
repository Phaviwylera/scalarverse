/**
 * Scalarverse — main orchestration.
 * WebGL engine over the keyspace model. Heavy data work (population
 * generation, wallet derivation, export-file building) runs in
 * src/worker.js so camera fly-to / selection latency stays low.
 */
import * as THREE from 'three';
import { pointFromScalar, formatGrouped, defaultModel } from './keyspace.js';
import { MAX_RENDER } from './population.js';
import { downloadFile } from './export.js';
import { OrbitControls } from './controls.js';
import { initUI } from './ui.js';
import { starVertex, starFragment } from './shaders.js';
import { createSyncListener, loadEndpointConfig, saveEndpointConfig, SYNC_STATES } from './sync/listener.js';
import { EthRpcCollector, BtcRpcCollector } from './sync/collectors.js';
import { handleMessage } from './worker-core.js';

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
let model = defaultModel(); // mutable: live sync overwrites the population model

// --- environment ---------------------------------------------------------
import { buildNebula, buildFoam, buildLattice } from './field.js';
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

const markerGeo = new THREE.BufferGeometry();
markerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
markerGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array([1, 1, 1]), 3));
markerGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array([2.6]), 1));
markerGeo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array([0]), 1));
const marker = new THREE.Points(markerGeo, starMat);
marker.visible = false;
scene.add(marker);

// --- engine worker plumbing ----------------------------------------------
let worker = null;
let workerMode = 'worker'; // 'worker' | 'local' (fallback when Worker fails)
let msgId = 0;
const pending = new Map();

function deliver(m) {
  const p = pending.get(m.id);
  if (!p) return;
  if (m.type === 'progress') {
    if (p.onProgress) p.onProgress(m.done, m.total);
    return;
  }
  pending.delete(m.id);
  if (m.type === 'error') p.reject(new Error(m.error));
  else p.resolve(m);
}

function runLocal(msg) {
  handleMessage(msg, (reply) => setTimeout(() => deliver(reply), 0));
}

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker('./src/worker.js', { type: 'module' });
  worker.onmessage = (e) => deliver(e.data);
  worker.onerror = (err) => {
    for (const [, p] of pending) p.reject(new Error('worker error: ' + (err.message || 'unknown')));
    pending.clear();
    workerMode = 'local';
    worker = null;
    ui.toast('Engine worker failed — using main-thread fallback');
  };
  return worker;
}

function callWorker(msg, onProgress) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject, onProgress });
    // envelope: the id MUST travel with the message so the reply can be routed
    const envelope = { ...msg, id };
    if (workerMode === 'local') {
      runLocal(envelope);
      return;
    }
    try {
      ensureWorker().postMessage(envelope);
    } catch (err) {
      // Worker construction/transport unavailable → run on the main thread
      workerMode = 'local';
      worker = null;
      ui.toast('Engine worker unavailable — using main-thread fallback');
      runLocal(envelope);
    }
  });
}

// --- state ---------------------------------------------------------------
const DEFAULT_TOTAL = 250000000n;
let bits = 256;
let requestedTotal = DEFAULT_TOTAL;
let scalarWords = null;
let wordCount = 8;
let sampled = 0;
let visible = 0;
let pendingWallet = null; // {txt, filename} generated on selection

function scalarAt(i) {
  let d = 0n;
  const off = i * wordCount;
  for (let k = 0; k < wordCount; k++) d = (d << 32n) | BigInt(scalarWords[off + k]);
  return d;
}

function setDetail() {
  geo.setDrawRange(0, visible);
  ui.setStats({ total: requestedTotal, sampled, visible, bits });
}

function refine(dir) {
  if (dir < 0) visible = Math.min(sampled, Math.max(visible + 1, visible * 2));
  else visible = Math.max(Math.min(sampled, 256), Math.floor(visible / 2));
  setDetail();
}

// --- generation (worker) -------------------------------------------------
async function generate(total) {
  requestedTotal = total;
  const n = Number(total > BigInt(MAX_RENDER) ? BigInt(MAX_RENDER) : total);
  sampled = n;
  visible = Math.min(n, 6000);
  const t0 = performance.now();
  const res = await callWorker({ type: 'generate', n, bits });
  scalarWords = res.words;
  wordCount = res.wordCount;
  geo.setAttribute('position', new THREE.BufferAttribute(res.positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(res.colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(res.sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(res.phases, 1));
  geo.computeBoundingSphere();
  marker.visible = false;
  pendingWallet = null;
  ui.clearStar();
  setDetail();
  const ms = performance.now() - t0;
  ui.toast('Universe generated · ' + formatGrouped(total) + ' mock wallets · ' + ms.toFixed(0) + 'ms (worker)');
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

async function describeStar(title, scalar) {
  ui.showStarLoading(title);
  const t0 = performance.now();
  const res = await callWorker({ type: 'deriveOne', scalarHex: '0x' + scalar.toString(16), bits });
  pendingWallet = { txt: res.txt, filename: res.filename };
  placeMarker(res.point.x, res.point.y, res.point.z);
  ui.showStar({ title, record: res.record, point: res.point, downloadName: res.filename });
  ui.setLatency(performance.now() - t0);
}

function selectIndex(i) {
  if (i < 0 || i >= sampled) return;
  describeStar('Star #' + formatGrouped(BigInt(i + 1)), scalarAt(i));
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
  controls.flyTo(new THREE.Vector3(p.x, p.y, p.z), 1.15);
  describeStar('Located scalar', s);
  ui.toast('Scalar located in the keyspace');
}

// --- bulk export (worker) ------------------------------------------------
async function exportAll(scope, onProgress) {
  const from = 0;
  const to = scope === 'visible' ? visible : sampled;
  if (to <= from) { ui.toast('Generate a universe first'); return; }
  const t0 = performance.now();
  const res = await callWorker({
    type: 'deriveBatch',
    words: scalarWords, wordCount, bits, from, to, scope,
    requestedTotal: requestedTotal.toString(10),
    sampleCount: sampled,
  }, onProgress);
  downloadFile('BlockchainData_Dump.json', res.json, 'application/json');
  const ms = performance.now() - t0;
  ui.toast('Exported ' + formatGrouped(BigInt(res.count)) + ' wallets · ' + (ms / 1000).toFixed(1) + 's (worker)');
}

// --- live population sync (mock → live) ----------------------------------
let syncListener = null;

function buildCollector(chain, endpoint) {
  return chain === 'bitcoin'
    ? BtcRpcCollector({ url: endpoint })
    : EthRpcCollector({ url: endpoint });
}

/** The overwrite step: observed statistics replace the Zipf/clustering
 *  model and the EXISTING sampled points are re-weighted in the worker. */
function applyLiveModel(newModel, meta) {
  model = newModel;
  callWorker({ type: 'reproject', model: newModel }).then((res) => {
    geo.setAttribute('position', new THREE.BufferAttribute(res.positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(res.colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(res.sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(res.phases, 1));
    geo.computeBoundingSphere();
    const source = meta && meta.payload ? meta.payload.source : 'live data';
    ui.toast('Population overwritten from ' + source);
  }).catch((err) => {
    console.error(err);
    ui.toast('Reprojection failed: ' + (err && err.message || err));
  });
}

function syncNow(auto = false) {
  const chain = ui.getSyncChain();
  const endpoint = ui.getSyncEndpoint().trim();
  if (!endpoint) { ui.toast('Enter an RPC endpoint URL for ' + chain); return; }
  saveEndpointConfig(chain, endpoint);
  if (syncListener) syncListener.stop();
  syncListener = createSyncListener({
    collector: buildCollector(chain, endpoint),
    chain,
    apply: applyLiveModel,
    onStatus: (s) => ui.setSyncStatus(s),
    intervalMs: 300000,
    minIntervalMs: 60000,
  });
  syncListener.syncNow();
  if (auto) syncListener.start();
}

function syncAutoToggle() {
  const chain = ui.getSyncChain();
  const endpoint = ui.getSyncEndpoint().trim();
  if (syncListener && syncListener.getState().auto) {
    syncListener.stop();
    return false;
  }
  syncNow(true);
  return Boolean(endpoint);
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
  onDownloadWallet: () => {
    if (!pendingWallet) { ui.toast('Select a star first'); return; }
    downloadFile(pendingWallet.filename, pendingWallet.txt, 'text/plain');
    ui.toast('Downloaded ' + pendingWallet.filename);
  },
  onExportAll: exportAll,
  onSyncNow: () => syncNow(false),
  onSyncAutoToggle: syncAutoToggle,
  onSyncChain: (chain) => {
    ui.setSyncEndpoint(loadEndpointConfig(chain));
    ui.setSyncChainHint(chain);
  },
  onSyncEndpointChange: (url) => saveEndpointConfig(ui.getSyncChain(), url),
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

// surface unhandled errors instead of failing silently
window.addEventListener('error', (e) => ui.toast('Engine error: ' + (e.message || 'unknown')));
window.addEventListener('unhandledrejection', (e) => {
  ui.toast('Engine error: ' + ((e.reason && e.reason.message) || e.reason || 'unknown'));
});

setDetail();
ui.initSync('ethereum', loadEndpointConfig('ethereum'));
generate(DEFAULT_TOTAL).catch((err) => {
  console.error(err);
  ui.toast('Initial generation failed');
});
