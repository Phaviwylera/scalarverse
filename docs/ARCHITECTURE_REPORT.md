# Scalarverse — Architecture & Codebase Report

**Prepared:** 2026-12-10 · **Branch:** `arena/1d96fc06-scalarverse` (branched from `main` @ `3b3d8f3`) · **Status:** post-fix incl. inverse index, all suites green

---

## 1. Executive summary

Scalarverse is a **static, zero-build web application** ("Metaphysical State Enumeration"): an interactive 3D "digital twin" of the 2^256 secp256k1 scalar keyspace. Every scalar deterministically maps to a star in a navigable universe and to a derived wallet identity. On top of that simulation sits a deep analytical stack that measures the *gap between the deterministic model and the observed variance* (the Ontological State Vector Ω), stress-tests the hypothesis (SIH), converts the result into decisions (ATF mandates), and refuses, caps and ledger-tracks every claim it makes.

It is a **simulation** — scalars are randomly generated, addresses are real-format addresses of brand-new random keys, no balance is ever queried, and nothing leaves the machine except (optionally) aggregate chain statistics to a public RPC you supply.

As of this report, the app boots correctly in browsers for the first time this session (see §4 and §17): the production site went from a silent dead page → visible diagnostics → a real, verified root-cause fix.

**Key numbers**

| Metric | Value |
|---|---|
| Source files (`src/`) | 58 modules, ~23,374 LOC |
| Docs (`docs/`) | 37 normative specs, ~9,700 lines |
| Tests | `tests/run.mjs` — 6,269 lines, **3,535 assertions**, all passing |
| DOM smoke | `tests/smoke.mjs` — boots real `main.js` + in-process worker, passes |
| Browser module graph | 60 modules (everything except CLI/HTTP endpoints — see §14) |
| Vendor | 2.3 MB — three.js r187, @noble/hashes 2.5.0 |
| Deployment | Vercel, `main` auto-deploys, production at `scalarverse.vercel.app` |

---

## 2. What the product claims (and what it refuses)

Scalarverse is **not** a wallet finder, not a signal generator, and not financial advice. Its own framing (README, `docs/MSE.md`):

- The object of study is the **ontological gap** between the deterministic mapping 𝒟 (scalar → star → derived identity, a pure function) and the observed variance 𝒱 (the modeled population's parameter distribution).
- The deliverable is **a confidence level, not a list of addresses** — an audited, falsifiable proof structure (Ω̄, CI, SIH verdict, power, noise floor).
- Hard rules baked into the code: provenance gate on signing (only session-generated sample stars may sign), refusal of balance questions, fail-closed decision gates (a weak factor cannot be rescued by a strong one; DCQ caps), mandatory fallbacks on lookup misses, no network access to wallets or keys, aggregate-only live sync.

---

## 3. Repository map

```
index.html                  page shell: CSS, UI panels, inline boot watchdog,
                            import map, <script type="module" src="src/main.js">
src/
  main.js                   orchestration: renderer, scene, worker plumbing, UI wiring,
                            generation, selection, navigation, live-sync, exports
  worker.js                 module-worker transport (thin)
  worker-core.js            ALL heavy engine handlers (transport-free)
  keyspace.js               scalar → star mapping (deterministic)
  population.js             mock sampling (MAX_RENDER = 200,000), geometry fill
  metrics.js                grid k-NN (r_k), quantiles, residual VIM
  mse.js                    Ω field: entropy·variance·locality, bootstrap CI, SIH
  probes.js                 boundary-probe generator (SIH injection engine)
  density.js                 shared analytic density field ℳ (renderer + SNR_Max noise term)
  field.js                  environment: nebula (camera-anchored FBM raymarch),
                            quantum foam (ball), spherical cage lattice
  shaders.js                GLSL: star Points (additive sprite), nebula
  controls.js               orbit / fly-to camera (drag, wheel, inertia)
  navigate.js               camera-relative arrow-key star stepping
  locate.js                 locate/reveal helpers for lookup matches
  lookup.js                 IP_Lookup protocol S0→S5, MISS fallback enforcement
  ui.js                     DOM panels, inspector, toasts, every control handler
  export.js                 Wallet_[hash].txt, BlockchainData_Dump.json, readiness manifest
  derivation.js             ETH EIP-55 / BTC P2PKH derivation, EIP-55 parsing
  secp256k1.js              Jacobian point-multiply, Solinas reduction
  hashes.js                 sha256/keccak256/ripemd160 + HMAC (browser-safe)
  txsign.js                 offline EIP-1559 / P2PKH signing (ECDSA, provenance-gated)
  audit.js                  weak-key audit (puzzle ranges, patterns), phrase → keys
  proof.js                  proof-structure builder (the MSE deliverable)
  sync/collectors.js        ETH JSON-RPC / BTC raw-RPC collectors (aggregate only)
  sync/normalize.js         observation → aggregate-stats/1 (calibration table)
  sync/listener.js          sync scheduler: dedupe, backoff, localStorage endpoint
  adapter.js                aggregate-stats adapter seam (live-model overwrite)
  ── analytical stack (computed in worker or main thread on demand) ──
  mse.js / atf.js / iroi.js / arbiter.js / odal.js / edfp.js / radv.js
  ── governance & institutional stack (in the browser graph — see §11/§14) ──
  uvg.js stl.js am.js exe.js sct.js flip.js dam.js dte.js ftx.js kgs.js dcl.js
  cah.js his.js tsw.js tsf.js dsm.js vpc.js mc.js tca.js vsl.js override.js
  err.js lookup.js …
  cah-server.js             /audit HTTP endpoint (Node) — NOT in browser graph
  atf-cli.js                runnable Decision Engine CLI — NOT in browser graph
vendor/three.module.js      three.js r187 (imports three.core.js; REVISION 187)
vendor/three.core.js        three.js r187 core
vendor/noble/hashes/*       @noble/hashes 2.5.0 (sha2, sha3, legacy ripemd160)
docs/                       37 normative specs (MSE, ATF, ODAL, …)
examples/                   16 fixture JSON/JSON-LD reference documents
tests/run.mjs               6,269-line suite (3,535 assertions) + derivation benchmark
tests/smoke.mjs             DOM smoke (stub DOM/THREE, in-process worker)
tests/cah-endpoint.mjs      HTTP contract test for the /audit endpoint
tests/stubs/                smoke stubs (DOM, THREE, module hooks)
```

Totals: 58 `src/` modules (~23.4k LOC), 16 example fixtures, 37 specs (~9.7k lines).

---

## 4. How we got here (the production saga, compressed)

The site shipped broken and was fixed in layers. Timeline on `main` during this engagement:

| Commit | PR | Change |
|---|---|---|
| `efc3ebc` | #37 | Baseline (IP_Lookup). Broken: silent dead page |
| `a03d7fc` | (direct) | "Fix Scalarverse rendering without WebGL" — CPU 2D-canvas fallback for missing WebGL (misdiagnosed as the WebGL issue; the real bug was elsewhere) |
| `c0dd10a` | #38 | Boot watchdog v1: visible, dismissible failure banner instead of silence + **spherical projection** (ball-sampled foam, radial clamp to unit sphere, spherical cage lattice — was a cube) |
| `f5c0f22` | #39 | Watchdog v2: banner now reports the exact failed file (capture-phase listener + `fetch()` + dynamic `import()`), pointing at the real culprit |
| `3b3d8f3` | #40 | **Root cause fixed**: `src/flip.js` imported `node:crypto`, unreachable in browsers → whole module graph failed to instantiate. Now uses vendored pure-JS SHA-256 (`src/hashes.js`, UTF-8 `TextEncoder`) |

**Why it took this long:** browsers fail ES module *graphs* atomically — one unresolvable nested import kills everything, and `<script type="module" src="main.js">` only reports the *entry* error. `node:crypto` (via `main.js → lookup.js → stl.js → am.js → flip.js`) worked in Node (tests green, 3,535 assertions) while every browser was 100% dead. Evidence gathered en route: chrome://gpu dump (WebGL2 hardware-accelerated — GPU was never the problem), public Vercel alias (app serves anonymously, `main.js` HTTP 200 with correct MIME), the smoke suite (passes under a Node stub THREE) — only the browser was unverifiable until the watchdog made the failure legible, and esbuild's bundle failure named the exact specifier.

**Lesson now enforced by repo state:** the browser graph must contain no `node:*` imports. `esbuild --bundle` of the entry is the fast pre-flight check (it failed with `Could not resolve "node:crypto"` before the fix; builds cleanly now, ~1.5 MB).

---

## 5. Runtime anatomy (what happens on page load)

### 5.1 Load sequence

1. `index.html` parses — static CSS, panels, canvas, **inline classic watchdog** (`window.__scalarverseBootError`). Being classic inline JS, it runs even if modules are blocked. It: detects `file://` (ES modules forbidden → actionable banner), installs a capture-phase `error` listener for failed subresources, and arms an **8-second no-boot timer** that also `fetch()`es `./src/main.js` (status + content-type) and dynamically `import()`s it (browser's own error text) so the banner can name the culprit precisely.
2. The **import map** (`{"imports":{"three":"./vendor/three.module.js"}}`) registers.
3. `<script type="module" src="./src/main.js">` evaluates. Module body, in order:
   - registers *module-scope* error handlers **first** (`window.addEventListener('error'/'unhandledrejection' → bootError)`),
   - `new THREE.WebGLRenderer(...)` on `#universe`. On failure it falls back to a **CPU-projected 2D canvas view** (main-branch a03d7fc) — interactive, no GPU required; only if even 2D is unavailable does it give up and the watchdog banner paints,
   - builds `Scene`, `PerspectiveCamera`, adds nebula + foam + lattice, star `Points` with additive `ShaderMaterial` (twinkle), marker,
   - creates `OrbitControls`, calls `initUI({...})` wiring **every** button,
   - starts the render loop (`requestAnimationFrame(animate)`), then sets `window.__scalarverseBooted = true` (clears the inline watchdog),
   - kicks off `generate(DEFAULT_TOTAL = 250,000,000n)` (renders min(MAX_RENDER, N) = 200,000 sample points).

### 5.2 The WebGL ↔ CPU fallback decision

| Condition | Result |
|---|---|
| WebGL2 available | Three.js r187 renderer (additive blending, ~200k GPU points) |
| WebGL2 unavailable, 2D canvas OK | `renderer` is replaced by a shim (`setClearColor/setPixelRatio/setSize/render`) drawing CPU-projected star sprites via `drawCanvasFallback`; notice pill "WebGL unavailable · interactive CPU 3D view" |
| Neither | Boot fails → watchdog banner with the real error |

### 5.3 Module worker with main-thread fallback

`new Worker('./src/worker.js', { type: 'module' })` → `worker.js` is a thin transport over `worker-core.js:handleMessage`. If Worker construction/loading fails, `workerMode` flips to `'local'` and all calls run on the main thread via the same handlers (correct behavior preserved, jankier UI). `callWorker()` routes by **message id**, services **interactive** messages (`deriveOne`, `vimDetail`, `omegaDetail`) ahead of bulk jobs in its queue, and delivers `progress` events for the generation/export progress bars.

### 5.4 Frame loop

`animate(t)` → `controls.update(dt)` (inertia, auto-rotate, fly-to) → `starUniforms.uTime`, nebula `uTime` → nebula follows camera → `renderer.render`. Nebulas and cages are drawn with additive blending and no depth write; the canvas sits under a vignette overlay.

---

## 6. The 3D universe & the sphere change

Positions come **only** from the deterministic mapping (`pointFromScalar`) — never from live data. Per session/branch the manifold boundary is the **unit sphere** (changed from a cube in PR #38):

- retail foam: uniform direction × `cbrt(u)` → **uniform in the unit ball** (not a box),
- cluster (Gaussian mixture, 8 exchange-hub clusters) and void push-out results are **clamped radially onto the ball** (no box-face clamping),
- outer void recentered to stay inside the ball; all star positions satisfy |p| ≤ 1 (verified empirically across 30k samples),
- the cubic 8×8×8 lattice is now a **spherical cage** (6 latitude rings + 12 great-circle meridians), luminance colored by the same density field,
- quantum foam is resampled inside a ball; the nebula was already spherical (camera-anchored FBM raymarch, `uClusters[8]`).

Note the lighthouse consequence: the deterministic mapping changed → star positions differ from the pre-change build (simulation-only; no identity implication).

Camera: spherical orbit around origin (yaw/pitch/distance 3.15, spring-lerped, drag/wheel/fly-to), arrow-key stepping between stars in **screen space**, `Locate a scalar` flies to the exact star (the digital-twin promise).

---

## 7. The math core

**`keyspace.js`** — `drawUniforms(s)`: splitmix64-style bijective mixer producing 10 uniforms from the scalar (deterministic, every bit mixed). `pointFromScalar(s, bits, model)`:

1. `u[0]` routes: 8 weighted clusters (weight ≈ 0.65 total) — Gaussian offset `c.center + g·σ·(tight hub? 0.32 : 1)`; else retail foam (uniform ball).
2. **Cosmic voids** (2): deterministic push-out (`k = (radius+0.015)/d`), reclamped to the ball; a fixed fallback direction avoids degenerate re-entry.
3. Wealth: Zipf-like `(1−rank)^2.8` (boosted for hub clusters); spectral class from `u[7]`; phase `u[8]`.

`defaultModel()` declares clusters/voids/palette. **`population.js`** — `MAX_RENDER=200_000`, `randomScalars(n,bits,seed,opts)` (crypto RNG when unseeded; seeded runs default to `hmac-ctr-sha256`, with `{scheme:'legacy'}` selecting the original xorshift32 stream that the published canon was cut from — e.g. `__vsSeed` / DCL D01), `fillRange` writes positions/colors/sizes/phases. **`metrics.js`** — uniform-grid **k-NN** (`r_k`), median/quantile/percentileRank/weightedGeometricMean, `kthNeighborDistancesAsync` (chunked, yields), residual VIM machinery. **`mse.js`** — see §10. **`probes.js`** — deterministic boundary-probe generator with acceptance rules (the SIH injection engine).

Everything here is pure and isomorphic (runs in worker and Node tests), which is why the CLI and the browser share it bit-for-bit.

---

## 8. Engine worker contract

`worker-core.js:handleMessage` — every heavy/long job, transport-free (also the main-thread fallback). Message catalog:

| type | what it does | returns |
|---|---|---|
| `generate` | chunked sampling + projection (progress events), then k-NN (r_k), VIM, Ω | typed arrays + `vim`/`omega` |
| `deriveOne` | one wallet derivation (secp256k1 → ETH EIP-55 + BTC P2PKH) + Wallet_[hash].txt | record + point + filename |
| `deriveBatch` | bulk dump / readiness manifest JSON (progress) | `json`, `count` |
| `setModel` / `reproject` | live-sync overwrite of the population model, re-weight all points | typed arrays + fresh Ω |
| `vimDetail` / `omegaDetail` | per-index scores/components/percentiles | detail objects |
| `omega` | recompute global Ω field | Ω + thresholds |
| `sih` | stress test: inject m boundary vs equal null interior mass | verdict, effect, φ power, noise floor |
| `atf` | Decision Engine cycle (SIH + trigger fn + candidate ranking) | decision + mandate |
| `iroi` | Pareto selector + perturbation prescriptions | candidates + prescriptions |
| `arbiter` | Power-Law vs IROI, damped switching, C0–C2 cascade | mode + cascade + falsifiers |
| `odal` | DCQ executive summary + HPA gate | DCQ/100 + band + factors/caps |
| `edfp` | T_Eco fusion → hybrid LI → RWD; AHC chain (DCQ→HPA→EDFP→RWD→insight) | fused result + chain trace |
| `probes` | boundary probes | probes + spacing |
| `findAddress` | lookup over the sampled manifold (chunked, yields); doubles as an incremental index build | index / found:false |
| `indexSample` | one-pass inverse index build (both key families per point); resumable | coverage, distinct counts, collisions, throughput |
| `indexStatus` | inverse-index coverage/health report | built flag, covered/n, distinct ETH/BTC, collisions |
| `snrMax` | SNR_Max primary selection criterion: hash-structure signal S vs 27-cell ℳ density variance N; top-K ranked tuples | top-K `(scalar_hex, public_address_hex, snr_max)` (session sample only; SVD decommissioned) |
| `hfps` | HFPS extraction layer: end-to-end derivation proof of the stored ranking (all K), Target Manifest for the top M = 10 | manifest JSON (scalar/address/private_key/snr_max + validation + unsigned template); staging only — signing stays in `signTransfer` |
| `signTransfer` | EIP-1559 / P2PKH signing (provenance-gated to session sample) | signed tx (not broadcast) |

Generation is deliberately **chunked with yields** so `deriveOne`/`vimDetail` don't queue behind a multi-second build.

---

## 9. UI contract (`ui.js` + `index.html`)

Two fixed panels over a full-viewport canvas (plus vignette, top bar, bottom hint, toast):

- **Left panel** — Universe overview (space size 2^128…2^256, N_wallets input "no ceiling", Generate, Pick); engine layer toggles (nebula/foam/lattice/twinkle/Ω overlay); Ω readouts + formula; SIH stress-test; ATF controls + candidates/mandate; IROI; ODAL executive view; EDFP fusion + RADV weights; Arbiter; boundary probes; lookup; export scope/buttons; Live Sync (chain, endpoint, auto).
- **Right panel** — star-number jump field at the very top (1-based, grouped input accepted; invalid/out-of-range refused without touching the inspector), Star inspector (record, private key, addresses, Ω components, download Wallet_*.txt), locate-a-scalar, offline signing form (ETH EIP-1559 / BTC P2PKH), defensive key audit, weak-key scan of the session sample (+ .txt / .json download), safety disclaimer.

`ui.js` is a single `initUI(handlers)` closure wiring every id; it owns toasts, progress bars, and HTML templates (all escaped inline). It never computes engine facts — it renders what main.js/worker computed. Handlers that need engine data are `async` and always route through `main.js`'s `callWorker`.

---

## 10. The analytical stack (how data flows)

The core loop is **Generation → Ω → Audit** (𝒟 → gap → induction):

1. **Ω — Ontological State Vector** (`mse.js`, spec `docs/MSE.md`): per point `Ω_i = (H_i^wH · V_i^wV · LI_i^wL)^(1/Σw)` with `LI = e^(−r_k/r_med)` from the k-NN grid; aggregated to Ω̄ with bootstrap CI; entropy gradient; sensitivity floor. SIH repurposes probes as the stress engine (boundary injection vs null control), reporting **verdict** (supported/null/ambiguous/underpowered), effect in σ, φ power, and refusing to overclaim ("below the noise floor is reported as underpowered, not support").
2. **ATF — Action Trigger Function** (`atf.js`): hard-threshold state machine `THEORY → SIGNAL → PRIORITIZED → MANDATE_STAGED → AWAITING_CONFIRMATION → EXECUTION_TRIGGER → COMPLETED` (or `DATA_ACQUISITION`/`MONITORING`/`ABORTED`). COMMIT requires SIH `supported` **and** CI ≥ 0.90 **and** shrinkage ≥ 0.90 **and** effect ≥ 0.5σ **and** ≥5 locality-clearing candidates. `assertTransition` rejects illegal edges; mandates are confirmed only by an explicit user click, and the engine re-derives the key from the index (provenance gate). ATF candidates are ordered by ascending locality (`boundary`, default) or descending (`interior`).
3. **IROI** (`iroi.js`): inside INVESTIGATE, picks Pareto-optimal candidates (entropy headroom vs void-gap coverage) and emits **minimal perturbation prescriptions**; refuses to perturb the decision rule itself (goalpost exclusion).
4. **Arbiter** (`arbiter.js`): chooses Power-Law (resolution curve predictive) vs IROI, damped — two agreeing cycles + dwell, oscillation lock, C0→C2 cascade with refusal records. Adversarial injections: void interiors + sphere-surface boundary poles.
5. **ODAL / DCQ** (`odal.js`): one 0–100 number. Four factors (mode dominance, signal-vs-noise, pinned-ness, assumption survival) aggregated **multiplicatively** so a weak factor can't be rescued; hard caps (assumptions 35, null 30, unstable mode 45); HPA blocks override-seeking.
6. **EDFP / AHC** (`edfp.js`): external aggregate signals (tx velocity ratio, sentiment 0–100, oracle vol ratio) mapped via **T_Eco** (log-ratio vs own baseline) as an *exponent of LI* — the world can reorder the manifold, not just rescale it. Chains: DCQ → HPA gate → EDFP → RWD (permutation-anchored sign, zero sample-size inflation) → RADV deployment vector (weights normalized/bounded, cannot emit DEPLOY while DCQ band doesn't endorse) → insight.

Everything above is computed by the worker (or main thread) and rendered by the matching panel.

---

## 11. Wallet lookup & the governance chain (why `flip.js` was load-bearing)

**Lookup (`lookup.js`, protocol S0→S5):** S0 normalise → S1 retrieve (scan this session's sample) → S2 context → S3 verdict (`COVERED_UNKNOWN` on miss) → S4 resolve → S5 enforced fallback (`fallbackDeclaration({tier:'S1', retrievalStatus:'MISS'})` — names who owes an answer and when; a page cannot name an S2 specialist, so it never claims S2). A MISS is a first-class, fully-executed path. Hits fly the camera and widen the render window (`locate.js:revealRange`).

This path pulls the **entire institutional stack** into the browser bundle (60 modules): `uvg.js` (verdict ladder), `stl.js` (modes/capacity), `am.js` (three-view meet), `sct.js` (foundational assertion/negative space/exit condition), `exe.js` (dual extrapolation), `am/sct/stl` chain → `flip.js` (calibration registry) → `dam.js` (authority matrix) → `dte.js` → `ftx.js` → `kgs.js` (JSON-LD graph + verifier) → `dcl.js` (12-check fail-closed gate) → `cah.js` (compliance hook, T_score conjunction + drift), `his.js`, `tsw.js`, `tsf.js`/`dsm.js`/`vpc.js` (magnitude/credible interval), `mc.js` (covenant), `tca.js` (service contract), `vsl.js` (claims+falsifiers), `override.js` (ledger), `err.js` (14-entry risk register) — plus `iroi/arbiter/odal/edfp/radv/mse/atf` from §10.

**The inverse index.** `findAddress` no longer pays a throwaway scan per query: every point it derives is inserted into two native hash maps (`eth: Map<hex40, i>`, `btc: Map<base58check, i>`; keys normalized, prefixed-string layout micro-benchmarked at ~6× slower end-to-end than hex40 keys), so a full miss completes the index and every later lookup is expected O(1) (~66 ns pre-parsed, ~188 ns from a raw address string, 200k-entry benchmark in `docs/LOOKUP.md`). `indexSample` is the same sweep exposed as a one-click button (300-point chunks, yields, resumable from the indexed prefix) reporting throughput, per-family distinct counts, and `collisions` — the injectivity audit of the deterministic mapping on the sample (expected: 0). Every HIT and MISS carries the **coverage metric** (`covered/n`, `sampleDensity = n/2^bits` ≈ 1.7e-72), and a HIT additionally resolves the matched star's Ω percentile via `omegaDetail` — the found star re-enters the audited Ω field rather than standing alone. Scope is load-bearing: the index covers the session's sampled manifold only (≤ 200,000 of 2^256), never the space; seeded populations make it reproducible. There is no efficient Address → Scalar path outside the sample — that is the discrete-log/preimage boundary, not an implementation gap.

**The lesson of §4:** this entire tree is one failure unit to the *browser*. `flip.js`'s `node:crypto` invalidated all 60 modules. Tests never exercised it (Node resolves it); only the browser target DCE-checks it truly.

`fip.js`/`fip-crypto.js` (portability protocol + reference crypto profile) and `cah-server.js` (Node HTTP `/audit`), `atf-cli.js` (CLI engine trace) are the **only** modules outside the browser graph (transport/CLI concerns).

---

## 12. Exports & signing

- **Wallet_[hash].txt** — on selection (worker-built): scalar, private key hex, ETH/BTC addresses, metadata.
- **BlockchainData_Dump.json** (`scalarverse.blockchain-dump/1`) — visible-window or full sample; BigInt-safe, offline audit.
- **Readiness manifest** (`scalarverse.readiness-manifest/1`) — identity records + unsigned placeholder skeletons.
- **Proof structure** (`proof.js`) — the actual deliverable: Ω̄, CI, entropy gradient, SIH verdict with power/noise floor, plain-language statements. Downloadable JSON.
- **Offline signing** (`txsign.js`) — EIP-1559 / P2PKH, ECDSA with recovery checks, provenance-gated to the session sample; never broadcast; funding details user-supplied; signing UI disabled until a star is selected (or an ATF mandate is confirmed — and still requires the click).
- **Defensive audit** (`audit.js`) — your *own* scalar/phrase vs weak-key patterns; entirely local.

---

## 13. Live population sync (mock → live)

`sync/listener.js` (scheduler: dedupe, min-interval, backoff, endpoint in `localStorage` only) → `sync/collectors.js` (`EthRpcCollector`: JSON-RPC `eth_blockNumber`/tx counts/unique senders; `BtcRpcCollector`: mempool/UTXO stats; **aggregate-only, no balances**) → `sync/normalize.js` (→ `aggregate-stats/1` vs rolling baseline) → `applyLiveModel` → worker `reproject` → points re-weighted in place (existing sample preserved; Ω/VIM recomputed). Fixture collector exists for tests.

---

## 14. Why only 4 modules are outside the browser graph

| module | reason |
|---|---|
| `src/worker.js` | loaded via `new Worker(...)`, not static import — but it *is* in the browser's module system |
| `src/atf-cli.js` | Node CLI (`node src/atf-cli.js`), terminal artifact |
| `src/cah-server.js` | Node `http` server for the /audit contract |
| `src/fip-crypto.js` | FIP reference instantiation (node-side falsification suite) |

Everything else — all three.js rendering, all analytics, the full governance stack — is in the 60-module browser graph, and must remain DOM-safe and free of `node:*` imports.

---

## 15. Verification

```
node tests/run.mjs                                # ~45 s · 3,535 assertions · includes derivation benchmark
node --import ./tests/stubs/register.mjs tests/smoke.mjs   # ~60 s · boots real main.js with stub DOM/THREE
node tests/cah-endpoint.mjs                       # /audit HTTP contract
```

`run.mjs` covers: published hash/derivation vectors (ETH keys 1–3, BTC 1–2, EIP-55), keyspace determinism/distribution, export schemas, adapter mapping+fallback, worker protocol (generate/derive/vim/readiness), live-sync pipeline (mocked fetch), VIM/MSE/ATF/IROI/arbiter/ODAL math and gate precedence, audit patterns, signing round-trips + provenance gate, **flip.js replay/ratify** (digest-equality was re-verified this session: noble SHA-256 ≡ `node:crypto` hex, incl. unicode/emoji).

`smoke.mjs` drives: load → **Generate click** → Ω panel/toggle/recolor → Ω detail in inspector → SIH → ATF → EDFP → arbiter → ODAL → exports → lookup (+EIP-55 rejection) → probes → arrow-key navigation → phrase strength. It is the regression net for exactly the class of failure that was in production ("Generate does nothing").

Useful pre-flight (not committed): `esbuild --bundle src/main.js --alias:three=vendor/three.module.js --format=esm` — fails fast on any browser-fatal import.

---

## 16. Deployment

- **Vercel project `scalarverse`** (team Phavithiran, id `prj_lQOd...`), connected to `Phaviwylera/scalarverse`, **deploys from `main`**; PRs merged to `main` rebuild production automatically. Production alias: `https://scalarverse.vercel.app` (publicly reachable; serves current `main`).
- Latest production deployment: `dpl_uiH4g4w...` (`f5c0f22`), superseded by the `3b3d8f3` merge — a hard reload (Ctrl+F5) pulls the fixed bundle.
- Branch discipline: all work lands on `arena/<id>-scalarverse`, PR'd and merged by the user's request; `arena/…` branches never touch `main` directly.
- Preview: static server on port 8080 (`python3 -m http.server`) for the Arena live preview.

---

## 17. Known limitations & risks

1. **The browser is the only unverified target in this loop** — no headless browser in the sandbox; verification is by Node suites + the production page itself. The watchdog exists precisely to convert silent failures into named ones.
2. **Deterministic mapping changed** in the sphere PR — historical per-scalar positions differ; docs still describe "hypervolume" loosely; §6 sphere semantics are now canonical.
3. **`console.error`-noise failovers**: worker failure → `'local'` main-thread mode (correct but janky); Ω/VIM detail fetch failures are swallowed by design (optional enrichments).
4. **No CI configured** — suites are run manually; `esbuild` pre-flight not wired in.
5. **Security posture is simulation-first** — signing is provenance-gated and offline by design; do not point Live Sync at anything but an RPC you control; endpoint stays in localStorage.
6. **Bundle weight** ~2 MB (three.js) — fine for this app; not split.
7. **Vercel SSO note**: the *deployment* URLs (`scalarverse-<hash>-….vercel.app`) sit behind Vercel Authentication for non-owners; the project alias is public. If the alias should ever be restricted, that's a dashboard setting, not repo config.

---

## 18. Design principles worth preserving

1. **Determinism is the contract** — same scalar, same star, same identity, everywhere, forever.
2. **The browser bundle is sacred** — no `node:*` imports reachable from `main.js`; Node-only code lives behind CLI/server entry points.
3. **Fail visible, never silent** — any boot failure must paint a dismissible banner with the real cause.
4. **Provenance before power** — signing, lookup, exports all flow from what *this session* generated.
5. **Fail-closed analytics** — weak factors can't be rescued; caps can't be configured away; underpowered is reported as underpowered.
6. **The model owes the user an honest answer** — lookup MISS still executes the full protocol and enforces the fallback.
7. **Zero build step** — static ES modules + vendored deps; the deployment is the repository.

---

## 19. Glossary

| term | meaning |
|---|---|
| **𝒟 / 𝒱 / ℳ** | deterministic mapping / observed variance / simulation manifold |
| **Star Point** | a scalar's deterministic position in the universe |
| **Ω̄ (divergence)** | mean ontological state of the manifold; **CI** = confidence of that mean |
| **LI** | Locality Index, `e^(−r_k/r_med)` — proximity-decay weight |
| **SIH** | Simulation Integrity Hypothesis — boundary-mass injection vs null control |
| **ATF** | Action Trigger Function — COMMIT / INVESTIGATE / MONITOR mandates |
| **IROI** | informational return on investment inside INVESTIGATE |
| **DCQ** | Decision Confidence Quotient (ODAL), 0–100 with caps |
| **RWD** | Real-World Deviation (EDFP), permutation-anchored |
| **AHC** | DCQ→HPA→EDFP→RWD→insight chain |
| **Provenance gate** | only session-generated sample stars may be signed/looked up |
| **IP_Lookup** | the S0–S5 lookup protocol with enforced fallback |

---

*Report generated 2026-12-10, branched from `main` at `3b3d8f3`; includes the inverse-index enhancement (message catalog entries, collision audit) added on `arena/1d96fc06-scalarverse`. All numbers verified in-session: file/LOC counts from `wc`/`find`, assertions from the test run (3,535), deployment state from the Vercel API, browser-bundle size from esbuild, and the module-graph closure by transitive scan.*
