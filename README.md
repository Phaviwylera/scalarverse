# Scalarverse

An interactive WebGL **3D keyspace observatory** — a navigable digital twin of
the theoretical $2^{256}$ scalar universe, built with Three.js, with a
hardened **wallet-data export pipeline**.

Every scalar in the space maps **deterministically** to a Star Point and to
derived wallet data:

```
scalar ──► position             (hash projection + modeled density field)
       ──► PrivateKey_Hex       (the scalar, 0x-prefixed 64-hex)
       ──► Ethereum address     (secp256k1 → keccak256, EIP-55)
       ──► Bitcoin address      (secp256k1 → P2PKH base58check)
```

Because the mapping is deterministic, *any* scalar — sampled or not — can be
located in the universe: type it into **Locate a scalar** and the camera flies
to its exact star. That is the digital twin: the point exists mathematically
whether or not it has been rendered.

## Data export (primary utility)

- **Single Point Export** — selecting a star (click, pick, or locate)
  immediately generates `Wallet_[ScalarHash].txt` **asynchronously in the
  engine worker** and offers it as a one-click download. Fields, line by
  line: `ScalarValue`, `PrivateKey_Hex`, `Public_Ethereum_Address`,
  `Bitcoin_Address` (plus metadata lines).
- **Download All Blockchain Details** — aggregates the visible or full
  sampled population into `BlockchainData_Dump.json` (schema
  `scalarverse.blockchain-dump/1`), a flat, BigInt-safe, machine-readable
  dump for Python/R analysis.

Normative schema: [`docs/DATA_SCHEMA.md`](docs/DATA_SCHEMA.md).

## Real Aggregate-Stats Adapter (blueprint)

The mock population model (Zipf wealth, exchange-hub clusters, cosmic voids)
is replaceable through a formal ingest contract for real aggregated chain
statistics — **without** per-wallet data and without chain integration.
Full interface specification (API contract, mapping rules, error contract,
fallback policy): [`docs/AGGREGATE_STATS_ADAPTER.md`](docs/AGGREGATE_STATS_ADAPTER.md).
Implementation seam + unit tests: `src/adapter.js`.

## Live population sync (mock → live)

The **synchronization listener** (`src/sync/`) actively queries a
minimum-viable blockchain endpoint — Ethereum JSON-RPC (Infura/Alchemy/own
node) or Bitcoin raw RPC — observes aggregate distribution metrics (windowed
unique senders, hub transaction-flow shares via a known public watchlist,
mempool/UTXO stats), normalizes them into the aggregate-stats contract, and
**overwrites the Zipf/clustering model**, dynamically re-weighting the
existing sampled points in the worker (`reproject`). Bounded cadence with
backoff, fingerprint dedupe, and the adapter fallback policy. Boundary:
aggregates only — **no per-wallet balance queries, no key material**.
Endpoint URL stays in browser localStorage (own key, proxy recommended for
production). Strategy + mapping tables: [`docs/LIVE_SYNC.md`](docs/LIVE_SYNC.md).

## Anomaly metrics (VIM) & defensive audit

The **Vector Imbalance Metric** scores every simulated star on three axes —
k-nearest-neighbour density in the projection, aggregate-conditioned
velocity, and luminosity differential — combined as a weighted geometric
mean. An overlay recolors the field by score percentile, the anomaly panel
ranks the top signatures, and gates sit at p99.9 / p99.99. Full formulation:
[`docs/METRICS.md`](docs/METRICS.md). Everything is computed over the
simulation (aggregates only — the live-sync boundary holds).

**Readiness manifests** bundle the wallets *this system generated* with
identity records and **unsigned, placeholder-only** transfer skeletons
(`scalarverse.readiness-manifest/1`). The **defensive key audit** checks
your own scalars/phrases for known weak-key patterns (puzzle ranges,
patterned entropy, brain-wallet derivations) entirely in-browser.

**Offline transaction signing** (`src/txsign.js`) signs EIP-1559 and P2PKH
value transfers **from session-generated sample stars** to a destination you
enter — RFC 6979 ECDSA, low-s, broadcast-ready raw bytes, nothing broadcast
and nothing queried. The signing key is never an input: it is re-derived in
the worker from the sample index (provenance gate), so the module cannot
sign for keys obtained elsewhere. Full spec and limits:
[`docs/TRANSACTION_SIGNING.md`](docs/TRANSACTION_SIGNING.md).

**Wallet lookup (generated sample)** — paste an Ethereum or Bitcoin address
to find whether it belongs to a wallet *this session generated*: the camera
flies to its star with full metadata (self-custody recovery). Any other
address returns a plain "not part of this simulation" — no key material is
ever derived for keys this system did not create. Scans run in the engine
worker with progress; bulk exports warm an address cache for instant hits.

**Gap-filling probes (model fidelity)** — deterministic synthetic probe
scalars projected into the sparsest regions of the twin (sub-median-density
band and void shells; void interiors are unreachable by the projection's
push-out). Probes are not sample stars — signing stays unavailable for
them. Spec: [`docs/METRICS.md`](docs/METRICS.md) §6.

**Defensive hardening** — the audit now also flags keyboard walks,
sequential runs, repeated tokens, and date-like fragments in keys you
supply, and meters phrase strength (dictionary content dominates real
guessability). Risk classes and mitigations for key-holders:
[`docs/DEFENSIVE_HARDENING.md`](docs/DEFENSIVE_HARDENING.md).

## Performance

Population generation, wallet derivation, and export-file building all run
in a **module web worker** (`src/worker.js`) — the render loop, camera
fly-to, and point selection never block on them. The inspector shows live
**selection latency** (worker round-trip included). Derivation throughput
is measured in the test suite (~1,000+ keys/s single-thread; full 200k dump
runs in the worker with progress, minutes-scale by design).

## Simulation & safety

- Scalars are **randomly generated**. Derived addresses are real-format
  secp256k1 addresses of **new random keys** — with cryptographically
  negligible probability they collide with any funded wallet.
- This project **never** checks balances, never reads or touches existing
  wallets, and never handles key material beyond the locally generated
  scalars. It generates keys; it does not hunt them.
- Optional **Live Sync** queries public RPC endpoints for *aggregate block
  statistics only* (see docs/LIVE_SYNC.md §7 for the normative boundary).
- **Never fund a key generated by this simulation** — it was created in a
  browser page for research and visualization.

## Use

Open the deployed page, drag to orbit, scroll to zoom, click a star to
inspect and export its wallet record, or enter any decimal / `0x`-hex scalar
to locate its exact star. Select a mock space size from 2^64 through 2^256
and set `N_wallets` (no ceiling; rendering samples up to 200,000 points).

## Architecture

Zero build step — static ES modules with vendored libraries:

```
index.html              page shell, UI panels, import map
src/main.js             engine orchestration + worker plumbing
src/keyspace.js         pure math: scalar → star mapping
src/population.js       mock wallet sampling, geometry fill
src/secp256k1.js        scalar → public key (Jacobian, Solinas reduction)
src/derivation.js       wallet records: ETH EIP-55 + BTC P2PKH
src/hashes.js           sha256 / keccak256 / ripemd160 wrappers
src/export.js           Wallet_[hash].txt + BlockchainData_Dump.json + readiness manifest
src/metrics.js          VIM: kNN density, velocity, luminosity differential
src/probes.js           gap-filling probe generator (model fidelity)
src/audit.js            defensive weak-key audit (local-only)
src/txsign.js           offline EIP-1559 / P2PKH signing (provenance-gated)
src/adapter.js          aggregate-stats adapter seam (fallback policy)
src/sync/collectors.js  ETH/BTC RPC + fixture collectors (aggregate only)
src/sync/normalize.js   observation → aggregate-stats/1 (calibrated)
src/sync/listener.js    synchronization listener (schedule/dedupe/backoff)
src/worker-core.js      engine message handlers (transport-free)
src/worker.js           thin module-worker entry (generate, derive, VIM,
                        exports, live-model re-projection)
src/field.js            nebula, quantum foam, curve lattice
src/controls.js         orbit / fly camera
src/ui.js               panels, inspector, export controls
src/shaders.js          GLSL programs (stars, nebula)
vendor/three.*          Three.js r187 (MIT)
vendor/noble/hashes/*   @noble/hashes 2.5.0 (MIT) — audited primitives
docs/DATA_SCHEMA.md     export schema (normative)
docs/AGGREGATE_STATS_ADAPTER.md  adapter interface (normative)
docs/METRICS.md         VIM formulation, scan protocol, manifest schema, probes
docs/TRANSACTION_SIGNING.md  offline signing spec + provenance gate
docs/DEFENSIVE_HARDENING.md  weak-key risk classes + mitigations
tests/run.mjs           test suite + benchmark
tests/smoke.mjs         DOM smoke test (real main.js + in-process worker)
tests/stubs/            smoke-test DOM/THREE stubs + module hooks
```

## Testing

```
node tests/run.mjs
node --import ./tests/stubs/register.mjs tests/smoke.mjs
```

`tests/run.mjs` covers published hash/derivation vectors (ETH keys 1–3,
BTC keys 1–2), keyspace determinism and distribution, export formats,
adapter mapping and error fallback, the worker protocol (generation,
derivation, VIM, readiness payloads), the live-sync pipeline (mock fetch —
no network), VIM metric math (grid k-NN, ranks, geometric mean), the
readiness-manifest schema, the defensive key audit (published keccak/sha
phrase vectors, keyboard-walk/sequence/repetition/date pattern flags,
phrase-strength metering), offline signing (RFC 4231 HMAC vectors, ECDSA
sign/verify/recover round-trips, EIP-1559 sender recovery to published
addresses, P2PKH published address vectors, the provenance gate), the
gap-filling probe generator (determinism, acceptance-rule invariants,
void-shell labeling), and a derivation-throughput benchmark.

`tests/smoke.mjs` boots the real `src/main.js` against a stub DOM/THREE and
an in-process worker, then drives the full user flow — load, **Generate
button click**, star pick, locate, wallet TXT + dump JSON exports. It is
the regression net for the engine message-transport layer (message-id
routing across `callWorker`): a broken roundtrip now fails CI-style
instead of hanging the live UI.

## Deployment

The `scalarverse` Vercel project is connected to this repository. Commits
pushed to `main` trigger Vercel deployments.
