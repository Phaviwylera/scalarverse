/**
 * Scalarverse — main orchestration.
 * WebGL engine over the keyspace model. Heavy data work (population
 * generation, wallet derivation, export-file building) runs in
 * src/worker.js so camera fly-to / selection latency stays low.
 */
import * as THREE from 'three';
import { pointFromScalar, formatGrouped, defaultModel } from './keyspace.js';
import { MAX_RENDER, DEFAULT_SAMPLE, checkScalarInSpace } from './population.js';
import { downloadFile, buildWeakKeyTxt, buildWeakKeyReport, chooseSaveFolder, hasSaveFolder, saveFolderName } from './export.js';
import { OrbitControls } from './controls.js';
import { screenBasis, keyToDirection, stepFrom, neighbourWindow } from './navigate.js';
import { initUI } from './ui.js';
import { buildSnrDocument, snrDeriveSlices, mergeDerivedRows } from './snr.js';
import { starVertex, starFragment } from './shaders.js';
import { createSyncListener, loadEndpointConfig, saveEndpointConfig, SYNC_STATES } from './sync/listener.js';
import { EthRpcCollector, BtcRpcCollector } from './sync/collectors.js';
import { handleMessage } from './worker-core.js';
import { auditScalar, derivePhraseKeys, scorePhrase } from './audit.js';
import { buildProofStructure } from './proof.js';
import { revealRange, locateDistance, locateSummary } from './locate.js';
import { fallbackDeclaration, resolveAction } from './lookup.js';
import { parseEthAddress } from './derivation.js';
import { ATF_STATES, assertTransition, commitSequence } from './atf.js';

let canvas = document.getElementById('universe');
let canvasFallback = null;
let fallbackDpr = 1;
let fallbackWidth = innerWidth;
let fallbackHeight = innerHeight;

// --- boot watchdog --------------------------------------------------------
// Installed before any engine work so a failure anywhere during boot paints a
// visible, dismissible error instead of a silent page whose buttons are dead.
// The inline classic script in index.html covers failures that prevent this
// module from evaluating at all (blocked ES modules, file:// protocol, no
// WebGL2); this handler covers everything thrown while it evaluates and runs.
const bootError = (err) => {
  const msg = String((err && err.message) || err || 'unknown error');
  if (typeof window !== 'undefined' && window.__scalarverseBootError) {
    window.__scalarverseBootError('boot', msg);
  } else {
    console.error('Scalarverse boot error:', err);
  }
};
window.addEventListener('error', (e) => bootError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => bootError(e.reason));

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (err) {
  // Keep the app usable when a browser or remote preview has WebGL disabled.
  // Three.js cannot draw without WebGL, so use a lightweight CPU-projected
  // canvas view while leaving generation, selection and worker features live.
  let ctx = canvas.getContext('2d');
  if (!ctx) {
    const replacement = document.createElement('canvas');
    replacement.id = canvas.id;
    replacement.className = canvas.className;
    replacement.setAttribute('aria-label', canvas.getAttribute('aria-label') || 'Interactive 3D mock scalar universe');
    canvas.replaceWith(replacement);
    canvas = replacement;
    ctx = canvas.getContext('2d');
  }
  if (!ctx) {
    const notice = document.createElement('p');
    notice.style.cssText = 'position:fixed;z-index:5;top:70px;left:26px;padding:10px 14px;color:#eef6ff;background:#102542;border:1px solid #65dfff66;border-radius:10px';
    notice.textContent = 'Canvas rendering is unavailable in this browser. Enable graphics acceleration and reload to view the scalar space.';
    document.body.appendChild(notice);
    bootError(err);
    throw err;
  }
  canvasFallback = ctx;
  renderer = {
    setClearColor() {},
    setPixelRatio(ratio) { fallbackDpr = ratio; },
    setSize(width, height) {
      fallbackWidth = width;
      fallbackHeight = height;
      canvas.width = Math.max(1, Math.round(width * fallbackDpr));
      canvas.height = Math.max(1, Math.round(height * fallbackDpr));
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
    },
    render(_scene, camera) { drawCanvasFallback(ctx, camera); },
  };
  console.warn('Scalarverse: WebGL unavailable; using the interactive CPU 3D fallback.', err);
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

const fallbackWorldPoint = new THREE.Vector3();
const fallbackViewPoint = new THREE.Vector3();
function drawCanvasFallback(ctx, camera) {
  ctx.setTransform(fallbackDpr, 0, 0, fallbackDpr, 0, 0);
  ctx.clearRect(0, 0, fallbackWidth, fallbackHeight);
  camera.updateMatrixWorld();

  const positions = geo.getAttribute('position');
  const colors = geo.getAttribute('aColor');
  const sizes = geo.getAttribute('aSize');
  const phases = geo.getAttribute('aPhase');
  if (positions && colors && sizes) {
    const available = Math.min(positions.count, geo.drawRange.count);
    const stride = Math.max(1, Math.ceil(available / 20000));
    const pointScale = Math.min(fallbackWidth, fallbackHeight) * 0.0022;
    for (let i = 0; i < available; i += stride) {
      fallbackWorldPoint.fromBufferAttribute(positions, i);
      fallbackViewPoint.copy(fallbackWorldPoint).applyMatrix4(camera.matrixWorldInverse);
      const depth = -fallbackViewPoint.z;
      if (depth <= camera.near || depth >= camera.far) continue;
      fallbackWorldPoint.project(camera);
      if (fallbackWorldPoint.z < -1 || fallbackWorldPoint.z > 1) continue;

      const x = (fallbackWorldPoint.x * 0.5 + 0.5) * fallbackWidth;
      const y = (-fallbackWorldPoint.y * 0.5 + 0.5) * fallbackHeight;
      const phase = phases ? phases.array[i] * Math.PI * 2 : i * 0.00017;
      const twinkle = 1 - starUniforms.uTwinkle.value * 0.22 * (0.5 + 0.5 * Math.sin(performance.now() * 0.0019 + phase));
      const radius = Math.max(0.65, Math.min(4.5, sizes.array[i] * pointScale * twinkle / depth * 0.5));
      const r = Math.round(Math.max(0, Math.min(1, colors.array[i * 3])) * 255);
      const g = Math.round(Math.max(0, Math.min(1, colors.array[i * 3 + 1])) * 255);
      const b = Math.round(Math.max(0, Math.min(1, colors.array[i * 3 + 2])) * 255);
      ctx.globalAlpha = Math.max(0.25, Math.min(1, twinkle * (1 - depth / camera.far)));
      ctx.fillStyle = `rgb(${r} ${g} ${b})`;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (marker.visible) {
    const markerPosition = markerGeo.getAttribute('position');
    fallbackWorldPoint.fromBufferAttribute(markerPosition, 0);
    fallbackViewPoint.copy(fallbackWorldPoint).applyMatrix4(camera.matrixWorldInverse);
    const depth = -fallbackViewPoint.z;
    if (depth > camera.near && depth < camera.far) {
      fallbackWorldPoint.project(camera);
      const x = (fallbackWorldPoint.x * 0.5 + 0.5) * fallbackWidth;
      const y = (-fallbackWorldPoint.y * 0.5 + 0.5) * fallbackHeight;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, 7 / depth), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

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
  if (m.type === 'result') setTimeout(pumpWorker, 0);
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

// The engine worker processes messages one at a time. Bulk work (generation)
// therefore blocks interaction unless we order the queue ourselves: interactive
// requests (locate / pick / inspect) are dispatched ahead of a pending bulk job.
const INTERACTIVE = new Set(['deriveOne', 'vimDetail', 'omegaDetail']);
let bulkBusy = false;

const workerQueue = [];

function pumpWorker() {
  if (workerMode !== 'worker' || workerQueue.length === 0) return;
  // interactive first, then FIFO
  let pick = workerQueue.findIndex((q) => INTERACTIVE.has(q.msg.type));
  if (pick < 0) pick = 0;
  const job = workerQueue.splice(pick, 1)[0];
  job.send();
}

function callWorker(msg, onProgress) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject, onProgress });
    // envelope: the id MUST travel with the message so the reply can be routed
    const envelope = { ...msg, id };
    const send = () => {
      if (workerMode === 'local') { runLocal(envelope); return; }
      try {
        ensureWorker().postMessage(envelope);
      } catch (err) {
        // Worker construction/transport unavailable → run on the main thread
        workerMode = 'local';
        worker = null;
        ui.toast('Engine worker unavailable — using main-thread fallback');
        workerQueue.length = 0;
        runLocal(envelope);
      }
    };
    if (workerMode === 'local') { send(); return; }
    workerQueue.push({ msg: envelope, send });
    pumpWorker();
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
let lastWeakScan = null;   // last weakKeys result, kept for the two download buttons
let pendingIndex = null;  // sample index of the selected star (provenance for signing)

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
  // Zoom IN → draw the whole generated sample at once: every point becomes
  // visible and clickable immediately (the old doubling needed six wheel
  // ticks to reveal a 200k population, and points outside the draw window
  // could not be picked at all). Zoom OUT → halve the window for fill-rate,
  // floor 256.
  if (dir < 0) visible = sampled;
  else visible = Math.max(Math.min(sampled, 256), Math.floor(visible / 2));
  setDetail();
  schedulePrefetch();
}

// --- derive prefetch ------------------------------------------------------
// The worker caches derived wallet records; this warms that cache for the
// drawn window in the background so clicks resolve from a map lookup instead
// of waiting on a fresh derivation. Chunked (20k per message) and debounced —
// one zoom gesture triggers one warm-up pass, and the interactive fast-lane
// (deriveOne/vimDetail/omegaDetail) keeps priority in the worker queue.
let prefetchedTo = 0;      // contiguous prefix of [0, visible) already warmed
let prefetchInflight = false;
let prefetchTimer = 0;
let popToken = 0;          // bumped whenever the population is replaced

function schedulePrefetch() {
  if (!scalarWords || prefetchedTo >= visible) return;
  clearTimeout(prefetchTimer);
  prefetchTimer = setTimeout(runPrefetch, 250);
}

async function runPrefetch() {
  if (prefetchInflight || !scalarWords || prefetchedTo >= visible) return;
  prefetchInflight = true;
  const token = popToken;
  try {
    while (prefetchedTo < visible && scalarWords && token === popToken) {
      const to = Math.min(visible, prefetchedTo + 20000);
      const res = await callWorker({ type: 'prefetch', from: prefetchedTo, to });
      if (token !== popToken) return;   // population replaced mid-warm-up
      prefetchedTo = Math.max(prefetchedTo, res.to);
    }
  } catch (_) { /* background warm-up — never surfaces to the user */ }
  finally { prefetchInflight = false; }
}

// --- Ontological State Vector field Ω (MSE) ------------------------------
// Ω is the system's derived Ontological State Vector: the informational
// distance between the deterministic mapping 𝒟 and the observed parameter
// variance 𝒱, localized by the Locality Index over the manifold 𝓜.
let omegaCache = null;         // { omega, scalar, thresholds, params }
let sihCache = null;           // last SIH stress-test result

// --- Decision Engine state -----------------------------------------------
// The ATF machine is advanced here, on the main thread, one legal edge at a
// time. A staged mandate is the ONLY thing that can re-enable signing for a
// point that the user did not pick by hand — and it still needs the click.
let atfState = 'THEORY';
let atfDecision = null;

function advanceAtf(to) {
  assertTransition(atfState, to);
  atfState = to;
  return atfState;
}

// --- Ω field overlay: recolors the manifold by the Ontological State
// Vector percentile, so the informational entropy density gradient is
// visible as a field rather than read as a number. -----------------------

let vimCache = null;           // { scores, thresholds, params } from the engine
let origColors = null, origSizes = null;
let vimOverlayOn = false;

function cachePopulation(res) {
  origColors = res.colors;
  origSizes = res.sizes;
  if (res.vim) vimCache = res.vim;
  if (res.omega) {
    omegaCache = res.omega;
    // the overlay rides the Ω field: scores = Ω, thresholds = Ω quantiles
    vimCache = { scores: res.omega.omega, thresholds: { p99: res.omega.thresholds.p99, p999: res.omega.thresholds.p90, p9999: res.omega.thresholds.p99 }, params: res.omega.params };
    ui.showOmega(res.omega.scalar, res.omega.params);
  }
  if (vimOverlayOn) applyVimOverlay(true);
}

function vimHeat(t) {
  const stops = [[0.16, 0.28, 0.52], [0.42, 0.70, 1.0], [1.0, 0.92, 0.62], [1.0, 0.52, 0.28], [1.0, 0.26, 0.20]];
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  return [
    stops[i][0] + (stops[i + 1][0] - stops[i][0]) * f,
    stops[i][1] + (stops[i + 1][1] - stops[i][1]) * f,
    stops[i][2] + (stops[i + 1][2] - stops[i][2]) * f,
  ];
}

function applyVimOverlay(on) {
  if (!on) {
    if (origColors) geo.setAttribute('aColor', new THREE.BufferAttribute(origColors, 3));
    if (origSizes) geo.setAttribute('aSize', new THREE.BufferAttribute(origSizes, 1));
    return true;
  }
  if (!vimCache || !origColors) return false;
  const scores = vimCache.scores;
  const n = scores.length;
  const sorted = Float64Array.from(scores).sort();
  const colors = new Float32Array(n * 3);
  const sizes = new Float32Array(n);
  const gate = vimCache.thresholds.p999;
  for (let i = 0; i < n; i++) {
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < scores[i]) lo = mid + 1; else hi = mid; }
    const [r, g, b] = vimHeat(lo / sorted.length);
    colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
    sizes[i] = scores[i] >= gate ? Math.min(14, origSizes[i] * 2.2 + 2) : origSizes[i] * 0.9;
  }
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return true;
}

// --- generation (worker) -------------------------------------------------
async function refreshIndexStatus() {
  try {
    const res = await callWorker({ type: 'indexStatus' });
    ui.setIndexStatus(res);
  } catch (err) { /* optional enrichment — the panel renders its default line */ }
}

async function generate(total, seed = null, materialise = false) {
  requestedTotal = total;
  // Three different numbers, and conflating them is a performance bug:
  //   `total`          what the operator asked for (may be 20 billion)
  //   MAX_RENDER       the largest sample a click may materialise (2 million)
  //   DEFAULT_SAMPLE   what a boot builds when nobody asked for anything
  // A boot passes DEFAULT_TOTAL, which is far above MAX_RENDER, so the old
  // min(total, MAX_RENDER) silently materialised the full ceiling on every
  // page load once the ceiling was raised. Requesting a large total must not
  // mean "build it now" — `materialise` is the explicit opt-in.
  const requested = total > BigInt(MAX_RENDER) ? BigInt(MAX_RENDER) : total;
  const n = Number(materialise ? requested : BigInt(Math.min(Number(requested), DEFAULT_SAMPLE)));
  ui.setGenerationProgress(0, n);
  sampled = n;
  visible = Math.min(n, 6000);
  const t0 = performance.now();
  let res;
  try {
    // `seed` makes the universe reproducible for DCL item D01 and for any
    // result that must be re-derivable; null keeps the live crypto RNG.
    // `seed` makes the universe reproducible for DCL item D01 and for any
    // result that must be re-derived; without one the live crypto RNG is used.
    // globalThis.__vsSeed lets a harness pin the population.
    const effectiveSeed = seed !== null && seed !== undefined ? seed
      : (globalThis.__vsSeed !== undefined ? globalThis.__vsSeed : null);
    res = await callWorker({ type: 'generate', n, bits, seed: effectiveSeed }, (done, tot) => ui.setGenerationProgress(done, tot));
  } catch (err) {
    ui.setGenerationProgress(0, 0);
    ui.toast('Generation failed: ' + (err && err.message || err));
    throw err;
  }
  scalarWords = res.words;
  // New population → the worker's record cache was rebuilt with it; restart
  // the background warm-up from the fresh draw window.
  prefetchedTo = 0;
  popToken++;
  ui.setIndexStatus(null);   // a fresh population starts with an empty inverse index
  inspectedIndex = -1;   // the old index refers to a population that no longer exists
  wordCount = res.wordCount;
  geo.setAttribute('position', new THREE.BufferAttribute(res.positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(res.colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(res.sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(res.phases, 1));
  geo.computeBoundingSphere();
  cachePopulation(res);
  marker.visible = false;
  pendingWallet = null;
  ui.clearStar();
  setDetail();
  const ms = performance.now() - t0;
  ui.setGenerationProgress(n, n);
  ui.toast('Universe generated · ' + formatGrouped(total) + ' mock wallets · ' + ms.toFixed(0) + 'ms (worker)');
  schedulePrefetch();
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

// Every describeStar() bumps this. A slower in-flight derivation that resolves
// after a newer one has begun must not overwrite the inspector: with a wallet
// lookup, a probe click and a pick all able to start derivations, the LAST
// response to arrive was winning rather than the LAST one requested. That read
// as "clicking a probe sometimes shows the wrong star".
let deriveSeq = 0;

async function describeStar(title, scalar, index, fly = false) {
  const seq = ++deriveSeq;
  const stale = () => seq !== deriveSeq;
  ui.showStarLoading(title);
  pendingIndex = (index === undefined) ? null : index;
  // what the keyboard stepper continues from
  inspectedIndex = pendingIndex;
  const t0 = performance.now();
  let res;
  try {
    res = await callWorker({ type: 'deriveOne', scalarHex: '0x' + scalar.toString(16), bits });
  } catch (err) {
    if (stale()) return;   // a newer selection owns the inspector
    ui.showStarError(title, err);
    throw err;
  }
  if (stale()) return;     // a newer selection started while we were deriving
  pendingWallet = { txt: res.txt, filename: res.filename };
  placeMarker(res.point.x, res.point.y, res.point.z);
  if (fly) controls.flyTo(new THREE.Vector3(res.point.x, res.point.y, res.point.z), 1.15);
  // First paint: the derived record IS the answer to the click — show it
  // now instead of holding the inspector hostage to two more round-trips.
  const base = {
    title,
    record: res.record,
    point: res.point,
    downloadName: res.filename,
    canSign: pendingIndex !== null,
  };
  ui.showStar({ ...base, vim: null, omega: null });
  ui.setLatency(performance.now() - t0);
  // Enrich with the VIM/Ω detail as each secondary round-trip lands.
  let vim = null, omega = null;
  if (index !== undefined && vimCache) {
    try {
      const d = await callWorker({ type: 'vimDetail', index });
      vim = { score: d.score, percentile: d.percentile, components: d.components };
    } catch (_) { /* VIM detail is optional */ }
  }
  if (stale()) return;
  if (index !== undefined && omegaCache) {
    try {
      const d = await callWorker({ type: 'omegaDetail', index });
      omega = { omega: d.omega, percentile: d.percentile, components: d.components };
    } catch (_) { /* Ω detail is optional */ }
  }
  if (stale()) return;     // the awaits above can outlive this selection
  ui.showStar({ ...base, vim, omega });
}

function selectIndex(i, fly = false) {
  if (i < 0 || i >= sampled) return;
  describeStar('Star #' + formatGrouped(BigInt(i + 1)), scalarAt(i), i, fly);
}

/**
 * Bring a star that the lookup just matched into the rendered field.
 *
 * A sample index is not a visible star: the renderer draws the first `visible`
 * points, and on a 200k population that is 3% of them. Flying to a matched
 * index without widening the draw range moves the camera to a point that is
 * simply not drawn — which reads as a failed lookup.
 */
function revealStar(index, point) {
  const reveal = revealRange(index, { visible, sampled });
  if (reveal.extended) {
    visible = reveal.drawCount;
    setDetail();
  }
  schedulePrefetch();   // the widened window wants warming too
  return reveal;
}

/**
 * The fallback for a lookup that missed, so the panel does not say "not part of
 * this simulation" and stop.
 *
 * The tier is S1: the browser session has no service contract of its own, and S1
 * is the tier whose corrective action is *re-issuing the bound* — the one a
 * stateless page can actually perform. It is not S2, because a page cannot name
 * an alternate specialist, and claiming a 72h disposition it cannot deliver
 * would be the exact failure this layer exists to prevent.
 */
function missFallback(address, kind) {
  const decl = fallbackDeclaration({ tier: 'S1', retrievalStatus: 'MISS' });
  return {
    fallback: decl,
    // Named `actionType`, not `type`: the panel reads the schema's field name,
    // and a second spelling in the UI layer is a second thing to keep in sync.
    actionResolution: (() => {
      const a = resolveAction({ verdictId: 'COVERED_UNKNOWN', retrievalStatus: 'MISS', fallback: decl });
      return { ...a, actionType: a.type };
    })(),
    lookupNote: `${kind} ${address.slice(0, 10)}… is out of sample; the fallback names who owes an answer and when`,
  };
}

// Index the star inspector is showing; the keyboard stepper continues from it.
// Declared before describeStar(), which assigns it.
let inspectedIndex = -1;

// --- keyboard point-to-point navigation ---------------------------------
// Arrow keys step the inspector to the next star in the direction of the
// ARROW ON SCREEN (camera space, not world space), fly the camera to it, and
// load its record into the star inspector. Holding a key repeats the step.
const navPositions = () => geo.getAttribute('position').array;

function stepStar(dir) {
  if (!scalarWords || !sampled) { ui.toast('Generate a universe first'); return; }
  if (inspectedIndex < 0) {
    // nothing inspected yet: begin at the middle of what is on screen, so the
    // first press does not jump somewhere arbitrary
    const start = Math.floor(visible / 2);
    selectIndex(start, true);
    ui.toast('Stepping from star #' + formatGrouped(BigInt(start + 1)));
    return;
  }
  const get = (i) => {
    const p = navPositions();
    return [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  };
  const res = stepFrom({
    from: inspectedIndex,
    count: visible,
    get,
    dir,
    basis: screenBasis(camera),
    candidates: neighbourWindow(inspectedIndex, visible, 20000),
  });
  if (!res) {
    ui.toast('No star further ' + dir + ' in view — zoom out or orbit');
    return;
  }
  selectIndex(res.index, true);
  ui.setLatency(0);
  ui.toast(dir.toUpperCase() + ' → star #' + formatGrouped(BigInt(res.index + 1)) +
    ' · ' + res.distance.toFixed(3) + ' away');
}

function isTypingTarget(el) {
  if (!el) return false;
  const tag = (el.tagName || '').toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}

window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (isTypingTarget(e.target)) return;
  const dir = keyToDirection(e.key);
  if (!dir) return;
  e.preventDefault();
  stepStar(dir);
});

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
  // The floor applies to INPUT, not only to the generator. Before this check,
  // `locateScalar(12345n)` mapped a 14-bit scalar onto a star and reported
  // "Scalar located in the keyspace" — an answer about a point that does not
  // exist in this space. No scalar below 2^128 is part of the universe, so
  // there is nothing there to fly to.
  const verdict = checkScalarInSpace(s, bits === 256 ? null : bits);
  if (!verdict.ok) {
    if (verdict.reason === 'below-floor') {
      ui.toast('Scalar is below the 2^128 floor — no such point exists in this space. '
        + 'The smallest scalar is 2^128 = ' + (1n << 128n).toString());
    } else if (verdict.reason === 'at-or-above-curve-order') {
      ui.toast('Scalar is at or above the secp256k1 curve order — not a valid key, so not a star');
    } else {
      ui.toast('Enter a decimal or 0x-hex scalar');
    }
    return null;
  }

  // The space has a top as well as a floor, and it is the selector's rung.
  //
  // This used to CLAMP: `s &= (1n << bits) - 1n`. That masks the scalar down to
  // its low `bits` bits, which maps a DIFFERENT number onto a star and then
  // renders the masked value as though it were what was pasted. A 236-bit
  // scalar typed while the selector said 192 came back as its low 192 bits,
  // displayed as "the scalar", with the wrong private key and the wrong
  // addresses attached — and no error anywhere.
  //
  // Silently altering a key is never acceptable, and a clamp cannot be made
  // safe by warning better: the user's number and the star's number are simply
  // not the same. Refuse, say exactly what is wrong, and let the user widen
  // the space, which is their decision to make about their own universe.
  if (verdict.reason === 'above-space-top') {
    ui.toast('This scalar is ' + s.toString(2).length + ' bits, but the space is set to 2^'
      + bits + '. Nothing was truncated. Widen the space to a rung that contains it'
      + ' (up to 2^256), or paste a scalar below 2^' + bits + '.');
    return null;
  }

  const p = pointFromScalar(s, bits, model);
  controls.flyTo(new THREE.Vector3(p.x, p.y, p.z), 1.15);
  describeStar('Located scalar', s);
  ui.toast('Scalar located in the keyspace');
  return s;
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

/**
 * Plain address list — "<public_ethereum_address> <scalar_value>" per line.
 *
 * Only two values, no key material, no headers. Derived in the worker (the
 * browser has no secp256k1 on the main thread) but returned as text, so the
 * file is exactly what the operator asked for and nothing else. Scope follows
 * the Dump scope selector, so "visible" gives the rendered points and
 * "sample" gives everything materialised.
 */
async function exportAddressTxt(scope, onProgress) {
  const from = 0;
  const to = scope === 'visible' ? visible : sampled;
  if (!scalarWords || to <= from) { ui.toast('Generate a universe first'); return; }
  const t0 = performance.now();
  const res = await callWorker({
    type: 'deriveBatch',
    payload: 'addresses',
    words: scalarWords, wordCount, bits, from, to, scope,
    requestedTotal: requestedTotal.toString(10),
    sampleCount: sampled,
  }, onProgress);
  if (!res.txt) { ui.toast('No valid wallets to write'); return; }
  downloadFile('Scalarverse_Addresses_Scalars.txt', res.txt, 'text/plain');
  const ms = performance.now() - t0;
  ui.toast('Addresses + scalars · ' + formatGrouped(BigInt(res.count)) + ' lines · ' + (res.cached ? 'cached · ' : '') + (ms / 1000).toFixed(1) + 's');
}

/** Addresses only — one address per line, no scalar/key material. */
async function exportAddrOnly(scope, onProgress) {
  const from = 0;
  const to = scope === 'visible' ? visible : sampled;
  if (!scalarWords || to <= from) { ui.toast('Generate a universe first'); return; }
  const t0 = performance.now();
  const res = await callWorker({
    type: 'deriveBatch',
    payload: 'addresses_only',
    words: scalarWords, wordCount, bits, from, to, scope,
    requestedTotal: requestedTotal.toString(10),
    sampleCount: sampled,
  }, onProgress);
  if (!res.txt) { ui.toast('No valid wallets to write'); return; }
  downloadFile('Scalarverse_Addresses.txt', res.txt, 'text/plain');
  const ms = performance.now() - t0;
  ui.toast('Addresses · ' + formatGrouped(BigInt(res.count)) + ' lines · ' + (res.cached ? 'cached · ' : '') + (ms / 1000).toFixed(1) + 's');
}

/** Readiness manifest — wallets THIS system generated, unsigned templates. */
async function exportReadiness(scope, onProgress) {
  const from = 0;
  const to = scope === 'visible' ? visible : sampled;
  if (to <= from) { ui.toast('Generate a universe first'); return; }
  const t0 = performance.now();
  const res = await callWorker({
    type: 'deriveBatch',
    payload: 'readiness',
    words: scalarWords, wordCount, bits, from, to, scope,
    requestedTotal: requestedTotal.toString(10),
    sampleCount: sampled,
  }, onProgress);
  downloadFile('Scalarverse_Readiness_Manifest.json', res.json, 'application/json');
  const ms = performance.now() - t0;
  ui.toast('Readiness manifest · ' + formatGrouped(BigInt(res.count)) + ' wallets · ' + (ms / 1000).toFixed(1) + 's (worker)');
}

/** Theoretical Proof Structure — the actual MSE deliverable. */
async function exportProofStructure() {
  if (!omegaCache) { ui.toast('Enumerate the manifold first (Generate universe)'); return; }
  if (!sihCache) ui.toast('No SIH result yet — exporting the Ω field only');
  const proof = buildProofStructure({
    omega: omegaCache,
    sih: sihCache,
    params: { samplePoints: sampled },
  });
  downloadFile('Scalarverse_Proof_Structure.json', JSON.stringify(proof, null, 2), 'application/json');
  ui.toast('Proof structure exported · Ω̄ = ' + proof.ontological_state.Omega.toFixed(5));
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
    cachePopulation(res);
    // Positions moved under the new model → cached point data is stale;
    // the worker cleared its record cache with the reproject, so restart.
    prefetchedTo = 0;
    popToken++;
    const source = meta && meta.payload ? meta.payload.source : 'live data';
    ui.toast('Population overwritten from ' + source);
    schedulePrefetch();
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
  // A click is an explicit request, so it materialises up to MAX_RENDER
  // (2,000,000) rather than the 200k boot default. The requested total above
  // that is still an aggregate statement, not an allocation.
  onGenerate: (total, seed) => generate(total, seed, true),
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
  onExportReadiness: exportReadiness,
  onExportAddressTxt: exportAddressTxt,
  onExportAddrOnly: exportAddrOnly,
  onChooseFolder: async () => {
    const ok = await chooseSaveFolder();
    if (ok) ui.toast('Saving downloads to folder: ' + saveFolderName());
    else ui.toast('Folder not set — downloads go to your browser download folder');
    return { ok, name: saveFolderName() };
  },
  onExportState: exportProofStructure,
  onOdal: async () => {
    if (!scalarWords) { ui.toast('Generate a manifold first'); return null; }
    const res = await callWorker({ type: 'odal', baseMass: 100, count: 12 });
    ui.toast('Executive view · DCQ ' + res.executive.dcqPercent + '/100 (' + res.executive.label + ')');
    return res;
  },
  onEdfp: async ({ tv, sentiment, volatility, wRwd, wDcq, wTopol, rwdSign }) => {
    if (!scalarWords) { ui.toast('Generate a manifold first'); return null; }
    // one executive cycle first: the chain links onto the stored reading
    await callWorker({ type: 'odal', baseMass: 100, count: 12 });
    const observation = {
      schema: 'scalarverse.edfp-observation/1',
      observed_at: new Date().toISOString(),
      window_seconds: 3600,
      streams: {
        transactionVelocity: { value: tv, reference: 1, unit: 'ratio-to-baseline' },
        sentiment: { value: sentiment, reference: 50, unit: 'index' },
        oracleVolatility: { value: volatility, reference: 1, unit: 'ratio-to-baseline' },
      },
    };
    const res = await callWorker({
      type: 'edfp', observation,
      weights: { rwd: wRwd, dcq: wDcq, topol: wTopol },
      opts: { rwdSign },
    });
    ui.toast(res.chain && res.chain.ran
      ? 'EDFP · RWD ' + (res.rwd.rwd ?? '—') + ' · chain ' + (res.chain.insight.actionable ? 'complete' : 'blocked')
      : 'EDFP · fusion only');
    return res;
  },
  onArbiter: async () => {
    if (!scalarWords) { ui.toast('Generate a manifold first'); return null; }
    const res = await callWorker({ type: 'arbiter', baseMass: 100, count: 12 });
    ui.toast('Arbiter: ' + res.decision.mode + ' · cascade ' + res.cascade.level);
    return res;
  },
  onIroi: async (baseMass) => {
    if (!scalarWords) { ui.toast('Generate a manifold first'); return null; }
    const res = await callWorker({ type: 'iroi', baseMass, count: 8 });
    ui.toast('IROI maximized · ' + res.perturbations.prescriptions.length + ' next-test prescriptions');
    return res;
  },
  onAtf: async (mass, targeting) => {
    if (!scalarWords) { ui.toast('Generate a manifold first'); return null; }
    atfState = 'THEORY';
    advanceAtf('SIGNAL');
    const res = await callWorker({ type: 'atf', count: mass, targeting });
    atfDecision = res.decision;
    if (res.sih) sihCache = res.sih;
    if (res.decision.candidates.length) advanceAtf('PRIORITIZED');
    if (res.decision.action === 'COMMIT') {
      advanceAtf('MANDATE_STAGED');
      advanceAtf('AWAITING_CONFIRMATION');
      ui.toast('COMMIT · mandate staged for index ' + res.decision.mandate.sample_index + ' — awaiting your confirmation');
    } else if (res.decision.action === 'INVESTIGATE') {
      advanceAtf('DATA_ACQUISITION');
      ui.toast('INVESTIGATE · acquisition plan issued (no mandate)');
    } else {
      advanceAtf('MONITORING');
      ui.toast('MONITOR · passive mode');
    }
    return res.decision;
  },
  onAtfConfirm: async (index) => {
    if (atfState !== 'AWAITING_CONFIRMATION' || !atfDecision || !atfDecision.mandate) {
      ui.toast('No staged mandate to confirm');
      return;
    }
    if (Number(atfDecision.mandate.sample_index) !== Number(index)) {
      ui.toast('Confirmation token does not match the staged mandate');
      return;
    }
    advanceAtf('EXECUTION_TRIGGER');
    // The engine re-derives the key from the index (provenance gate). The
    // signing form's funding fields are still supplied by the user.
    pendingIndex = Number(index);
    const scalar = scalarAt(pendingIndex);
    await describeStar('Mandate target · ATF COMMIT', scalar, pendingIndex, true);
    advanceAtf('COMPLETED');
    ui.toast('Mandate confirmed · signing enabled for this index — fill the funding fields and sign');
  },
  onAtfAbort: () => {
    if (atfState === 'MANDATE_STAGED' || atfState === 'AWAITING_CONFIRMATION') {
      advanceAtf('ABORTED');
      atfDecision = null;
      ui.toast('Mandate aborted — nothing signed');
    }
  },
  onVimToggle: (on) => {
    if (on && !omegaCache) return false;
    vimOverlayOn = on;
    const ok = applyVimOverlay(on);
    if (ok && on) ui.toast('Ω field overlay · p99 = ' + vimCache.thresholds.p999.toFixed(4));
    return ok;
  },
  onVimRecompute: async () => {
    if (!scalarWords) { ui.toast('Generate a manifold first'); return null; }
    const res = await callWorker({ type: 'omega' });
    omegaCache = res.omega;
    vimCache = { scores: res.omega.omega, thresholds: { p99: res.omega.thresholds.p99, p999: res.omega.thresholds.p90, p9999: res.omega.thresholds.p99 }, params: res.omega.params };
    if (vimOverlayOn) applyVimOverlay(true);
    ui.showOmega(res.omega.scalar, res.omega.params);
    ui.toast('Ω field recomputed · divergence = ' + res.omega.scalar.divergence.toFixed(5));
    return res.omega;
  },
  onOmegaRecompute: async (opts = {}) => {
    if (!scalarWords) { ui.toast('Generate a manifold first'); return null; }
    const res = await callWorker({ type: 'omega', ...opts });
    omegaCache = res.omega;
    ui.showOmega(res.omega.scalar, res.omega.params);
    ui.toast('Ω field recomputed · divergence = ' + res.omega.scalar.divergence.toFixed(5));
    return res.omega;
  },
  onSihStressTest: async (count) => {
    if (!scalarWords) { ui.toast('Generate a manifold first'); return null; }
    const btn = null;
    const res = await callWorker({ type: 'sih', count });
    sihCache = res;
    ui.showSih(res);
    ui.toast('SIH stress test · verdict: ' + res.verdict);
    return res;
  },
  onLocateIndex: (i) => selectIndex(i),
  onScanWeakKeys: async () => {
    // Audits the session's own generated sample in the worker (7–8 s for 200k),
    // then derives an address for the few hundred rows that carry a finding.
    if (!scalarWords) { ui.toast('Generate a universe first'); return null; }
    ui.setWeakScanBusy(true);
    try {
      const res = await callWorker({ type: 'weakKeys' });
      lastWeakScan = res;
      ui.showWeakScan(res);
      ui.toast(res.flagged === 0
        ? 'Weak-key scan: ' + formatGrouped(BigInt(res.scanned)) + ' keys, none flagged'
        : 'Weak-key scan: ' + res.flagged + ' flagged of ' + formatGrouped(BigInt(res.scanned)));
      return res;
    } finally {
      ui.setWeakScanBusy(false);
    }
  },
  onDownloadWeakTxt: () => {
    if (!lastWeakScan) { ui.toast('Scan for weak keys first'); return null; }
    const txt = buildWeakKeyTxt(lastWeakScan.rows);
    if (!txt) { ui.toast('Nothing to download — no key carries a weak-key finding'); return null; }
    downloadFile('Scalarverse_WeakKeys_' + lastWeakScan.flagged + '.txt', txt, 'text/plain');
    ui.toast('Downloaded ' + lastWeakScan.flagged + ' flagged keys');
    return { count: lastWeakScan.flagged };
  },
  onDownloadWeakJson: () => {
    if (!lastWeakScan) { ui.toast('Scan for weak keys first'); return null; }
    const doc = buildWeakKeyReport({
      scan: lastWeakScan,
      rows: lastWeakScan.rows,
      population: { n: lastWeakScan.n, bits: lastWeakScan.bits },
    });
    downloadFile('Scalarverse_WeakKeyReport_' + lastWeakScan.flagged + '.json',
      JSON.stringify(doc, null, 2), 'application/json');
    ui.toast('Downloaded the weak-key audit report');
    return { count: lastWeakScan.flagged };
  },
  onAuditKey: (text) => auditScalar(text),
  onAuditPhrase: (phrase) => ({ ...derivePhraseKeys(phrase), score: scorePhrase(phrase) }),
  onGenerateProbes: async (count) => {
    if (!scalarWords) { ui.toast('Generate a universe first'); return null; }
    const res = await callWorker({ type: 'probes', count });
    ui.toast('Probes generated · sparsest regions of the projection');
    return res;
  },
  onShowProbe: (scalarHex) => {
    const s = BigInt(scalarHex);
    describeStar('Probe star · synthetic', s, undefined, true);
    ui.toast('Probe located — signing unavailable (probes are not sample stars)');
  },
  onSignTransfer: async (form) => {
    if (pendingIndex === null) {
      ui.toast('Signing is limited to session-generated sample stars — pick a star from the population first');
      return null;
    }
    const res = await callWorker({ type: 'signTransfer', index: pendingIndex, ...form });
    ui.toast('Transaction signed offline — broadcast it yourself');
    return res;
  },
  onLookupAddress: async (address) => {
    const a = String(address || '').trim();
    // EIP-55: a mixed-case Ethereum address asserts a checksum in its casing.
    // Accepting a wrong case would resolve a typo to a different wallet, so it
    // is refused with the offending position rather than passed to the scan.
    const ethParsed = /^0x/i.test(a) ? parseEthAddress(a) : null;
    const isEth = !!(ethParsed && ethParsed.ok);
    const isBtc = /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(a);
    if (ethParsed && !ethParsed.ok) {
      ui.toast(ethParsed.status === 'malformed'
        ? 'Ethereum addresses are 0x followed by 40 hex characters'
        : 'Checksum mismatch — that address has a typo');
      return {
        invalid: true,
        found: false,
        status: ethParsed.status,
        canonical: ethParsed.canonical,
        errors: ethParsed.errors,
        checksummed: false,
      };
    }
    if (!isEth && !isBtc) {
      ui.toast('Enter a valid Ethereum (0x…) or Bitcoin (1…) address');
      return { invalid: true, found: false };
    }
    if (!scalarWords) {
      ui.toast('Generate a universe first');
      return { found: false };
    }
    const res = await callWorker(
      { type: 'findAddress', address: a, kind: isEth ? 'ethereum' : 'bitcoin' },
      (done, total) => ui.setLookupProgress(done, total),
    );
    // coverage context: a hit OR a miss is scoped to the sampled manifold,
    // never to the address — report the sample's density in the keyspace and
    // the index's health alongside every answer
    res.coverage = {
      n: sampled,
      bits,
      kind: isEth ? 'ethereum' : 'bitcoin',
      covered: typeof res.covered === 'number' ? res.covered : null,
      distinctEth: res.distinctEth ?? null,
      distinctBtc: res.distinctBtc ?? null,
      collisions: res.collisions ?? null,
      sampleDensity: typeof res.sampleDensity === 'number' ? res.sampleDensity : (sampled ? sampled / 2 ** bits : 0),
      indexBuilt: typeof res.covered === 'number' ? res.covered >= sampled : res.indexedCoverage === 1,
    };
    if (res.found && omegaCache) {
      // the matched star re-enters the audited Ω field — surface its Ω percentile here
      try {
        const d = await callWorker({ type: 'omegaDetail', index: res.index });
        res.omegaHit = { omega: d.omega, percentile: d.percentile };
      } catch (_) { /* Ω detail is optional enrichment */ }
    }
    if (res.found) {
      const reveal = revealStar(res.index);
      const p = pointFromScalar(scalarAt(res.index), bits, model);
      // Fly on the resolved POSITION rather than letting describeStar re-derive
      // it: the lookup already knows which star it found, and a fly-to that
      // waits on a worker roundtrip lands after the camera has settled.
      controls.flyTo(new THREE.Vector3(p.x, p.y, p.z), locateDistance(res.index, { sampled, size: p.size }));
      selectIndex(res.index, false);
      placeMarker(p.x, p.y, p.z);
      const summary = locateSummary(res.index, reveal);
      ui.toast('Located star #' + formatGrouped(BigInt(res.index + 1)));
      // Say which of the three states the supplied address was in. A lowercase
      // match is valid but carries no checksum, and that is worth one line so
      // the operator knows the typo-protection did not run.
      const checksumNote = ethParsed
        ? (ethParsed.checksummed
          ? 'checksum: EIP-55 valid'
          : 'checksum: none asserted (' + ethParsed.status + ') — casing did not protect this lookup')
        : null;
      return { ...res, reveal, locateSummary: summary.text, checksumNote, checksummed: !!(ethParsed && ethParsed.checksummed) };
    }
    // A MISS is composed through the same protocol the CLI runs, so the panel
    // and `--lookup` cannot say different things. No artefact is passed here:
    // the browser does not hold a verdict declaration, and the fallback is
    // computed from the contract alone.
    return { ...res, ...missFallback(a, isEth ? 'ethereum' : 'bitcoin') };
  },
  onLocateStarNumber: async (raw) => {
    if (!scalarWords) { ui.toast('Generate a universe first'); return { found: false }; }
    const cleaned = String(raw || '').trim().replace(/[,_\s]/g, '');
    if (!/^\d+$/.test(cleaned)) { ui.toast('Enter a star number (digits, e.g. 612)'); return { found: false, invalid: true }; }
    const num = BigInt(cleaned);
    if (num < 1n) { ui.toast('Star numbers start at 1'); return { found: false, invalid: true }; }
    if (num > BigInt(sampled)) {
      ui.toast('Only ' + formatGrouped(BigInt(sampled)) + ' stars exist in this session’s sample — the largest is #' + formatGrouped(BigInt(sampled)));
      return { found: false, outOfRange: true };
    }
    const idx = Number(num - 1n);
    const reveal = revealStar(idx);
    const p = pointFromScalar(scalarAt(idx), bits, model);
    // fly to the resolved position directly — don't wait on the worker roundtrip
    controls.flyTo(new THREE.Vector3(p.x, p.y, p.z), locateDistance(idx, { sampled, size: p.size }));
    selectIndex(idx, false);
    placeMarker(p.x, p.y, p.z);
    ui.toast('Star #' + formatGrouped(BigInt(idx + 1)) + ' located');
    return { found: true, index: idx, reveal };
  },
  onRunSNRMax: async (K) => {
    if (!scalarWords) { ui.toast('Generate a universe first'); return null; }
    // K is the caller's choice, bounded by the sample (the worker clamps to
    // [1, min(n, SNR_MAX_K)]). Addresses are derived eagerly only up to
    // SNR_EAGER_ADDRESS_K; past that the ranking comes back without key
    // material and snrDerive() materialises it for the rows actually used.
    const want = Number.isFinite(K) && K > 0 ? Math.floor(K) : undefined;
    const res = await callWorker({ type: 'snrMax', ...(want ? { K: want } : {}) });
    // fly to the rank-1 star exactly like a lookup hit — inspector only,
    // never the signing path: an SNR pick is not a mandate and stages nothing
    const idx = res.top[0].index;
    const reveal = revealStar(idx);
    const p = pointFromScalar(scalarAt(idx), bits, model);
    controls.flyTo(new THREE.Vector3(p.x, p.y, p.z), locateDistance(idx, { sampled, size: p.size }));
    selectIndex(idx, false);
    placeMarker(p.x, p.y, p.z);
    ui.toast('SNR_Max · rank #1 · star #' + formatGrouped(BigInt(idx + 1)) + ' · SNR = ' + Number(res.top[0].snr_max).toPrecision(4));
    return { ...res, reveal };
  },
  onDownloadSNR: async (res) => {
    // The documentation artifact: schema'd top-K tuples with SNR_Max values.
    //
    // Above SNR_EAGER_ADDRESS_K the ranking arrives WITHOUT key material — the
    // worker refuses to derive 100,000 secp256k1 keys inline because that is
    // ~90 s of blocking work. This path used to write `res.top` straight out,
    // so asking for K = 100,000 produced a 100,000-row JSON in which no row
    // had an address: the right length, the wrong content. Materialise the
    // missing rows here, page by page, so the file matches what was asked for.
    let top = res.top;
    const needAddresses = top.some((t) => typeof t.public_address_hex !== 'string');
    if (needAddresses) {
      // 5,000-row pages: ~5 s each, which keeps the progress figure moving at a
      // readable rate instead of jumping five times over two minutes.
      const slices = snrDeriveSlices(top.length, { size: 5000 });
      const derived = [];
      let page = 0;
      for (const { from, to } of slices) {
        const res2 = await callWorker(
          { type: 'snrDerive', from, to, done: derived.length, total: top.length },
          (p) => { if (p && typeof p.done === 'number') ui.setSnrDownloadProgress(derived.length + p.done, top.length); },
        );
        derived.push(...res2.rows);
        page += 1;
        ui.setSnrDownloadProgress(derived.length, top.length);
      }
      const merged = mergeDerivedRows(top, derived);
      top = merged.rows;
      if (merged.missing > 0) {
        ui.toast('SNR export: ' + merged.missing + ' row(s) skipped — not a valid secp256k1 key');
      }
      if (top.length === 0) {
        ui.toast('SNR export failed: no row could be derived');
        return null;
      }
    }
    const doc = buildSnrDocument({
      top,
      params: res.params,
      condition: res.nullCondition,
      population: { n: res.n, bits: res.bits },
      stats: { signal: res.signal, noise: res.noise },
    });
    // Name the file for what it actually holds: the old fixed "-Top100" name
    // was wrong at any other K, and actively misleading at K = 100,000.
    const name = 'Scalarverse_SNR_Top' + top.length + '.json';
    downloadFile(name, JSON.stringify(doc, null, 2), 'application/json');
    ui.toast('Downloaded ' + name + ' · ' + top.length + ' rows with addresses');
    return { name, count: top.length };
  },
  onRunPCI: async () => {
    // PCI — Possession Confidence Index (docs/PCI.md). Before the composite,
    // the worker measures the SNR↔wealth bridge over the full sample and
    // reports it; the bridge sign decides whether the SNR rank may lift the
    // composite or must be held inert (M07).
    if (!scalarWords) { ui.toast('Generate a universe first'); return null; }
    // PUL status: this session has no V1@95% Threshold_Failure and no MES
    // history, which is exactly what predict.js reports as
    // INSUFFICIENT_HISTORY — so the composite is correctly CEILED at the floor.
    // If a prior ODAL/ATF pass produced a health reading we pass it through;
    // otherwise the honest default is the failing one.
    const pulStatus = 'INSUFFICIENT_HISTORY';
    const res = await callWorker({ type: 'pci', pulStatus });
    ui.toast('PCI · bridge sign ' + res.bridge.sign + ' · ' + res.summary.distinctPciValues + ' distinct value(s) across the top-100');
    return res;
  },
  onGenerateTargetManifest: async () => {
    // HFPS: prove the stored ranking end-to-end and package the top M=10
    // into the Target Manifest. Staging only — the manifest downloads; the
    // signing path (signTransfer) keeps its provenance gate untouched.
    if (!scalarWords) { ui.toast('Generate a universe first'); return null; }
    const res = await callWorker({ type: 'hfps' });
    downloadFile('Scalarverse_Target_Manifest.json', res.json, 'application/json');
    ui.toast('HFPS · ' + res.count + ' targets proven · manifest downloaded');
    return res;
  },
  onBuildAddressIndex: async (onProgress) => {
    if (!scalarWords) { ui.toast('Generate a universe first'); return null; }
    // one chunked pass over the sampled manifold; resumable via the worker cache
    const res = await callWorker({ type: 'indexSample' }, onProgress);
    ui.setIndexStatus(res);
    ui.toast(res.collisions === 0
      ? 'Inverse index built · ' + formatGrouped(BigInt(res.distinctEth)) + ' ETH + ' + formatGrouped(BigInt(res.distinctBtc)) + ' BTC addresses · 0 collisions'
      : 'Inverse index built with ' + res.collisions + ' address collisions — report this');
    return res;
  },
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
    schedulePrefetch();
  },
  onRotateToggle: () => {
    controls.autoRotate = !controls.autoRotate;
    return controls.autoRotate;
  },
  onSpaceBits: (b) => {
    // Changing the rung changes what a scalar MEANS: the projection masks to
    // `bits`, and the floor/top tests are relative to it. The population on
    // screen was drawn under the old rung, so leaving the two disagreeing
    // would let `locate` answer about one space while the star field renders
    // another. Say so at the moment it happens instead of letting the next
    // lookup contradict the scene.
    const hadPop = !!scalarWords;
    bits = b;
    if (hadPop) {
      ui.toast('Space set to 2^' + b + '. The stars on screen were drawn at the previous rung'
        + ' — generate a universe to match, or locate will use 2^' + b + '.');
    }
  },
  onToggle: (name, on) => {
    if (name === 'nebula') nebula.visible = on;
    else if (name === 'foam') foam.visible = on;
    else if (name === 'lattice') lattice.visible = on;
    else if (name === 'twinkle') starUniforms.uTwinkle.value = on ? 1 : 0;
  },
});

if (canvasFallback) {
  const notice = document.createElement('div');
  notice.style.cssText = 'position:fixed;z-index:3;top:76px;left:50%;transform:translateX(-50%);padding:7px 11px;border:1px solid #65dfff66;border-radius:9px;background:#071a2ddd;color:#bcefff;font:11px system-ui,sans-serif;pointer-events:none';
  notice.textContent = 'WebGL unavailable · interactive CPU 3D view';
  document.body.appendChild(notice);
}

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
  // Track the near plane with the dolly distance: at the 0.05 zoom floor a
  // fixed 0.01 near plane sits at 20% of the whole range and clips the points
  // you are steering towards. Only ever shrinks below the old 0.01, so no
  // framing that worked before changes.
  const near = Math.max(0.001, Math.min(0.01, controls.distance * 0.04));
  if (Math.abs(camera.near - near) > 1e-6) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
  starUniforms.uTime.value = t / 1000;
  nebula.material.uniforms.uTime.value = t / 1000;
  nebula.position.copy(camera.position);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
// module boot complete: clear the inline watchdog in index.html
window.__scalarverseBooted = true;

setDetail();
ui.initSync('ethereum', loadEndpointConfig('ethereum'));
generate(DEFAULT_TOTAL).then(refreshIndexStatus).catch((err) => {
  console.error(err);
  ui.toast('Initial generation failed');
});
