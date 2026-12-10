# Live Population Sync — Formal Integration Strategy

Status: implementation shipped (`src/sync/`), live verification requires a
user-supplied RPC endpoint. Companion specs:
[`AGGREGATE_STATS_ADAPTER.md`](AGGREGATE_STATS_ADAPTER.md) (payload contract),
[`DATA_SCHEMA.md`](DATA_SCHEMA.md) (export schema).

## 1. Goal & scope

Transition the simulation's population model from **internally generated
statistics** (Zipf/cluster/void prior) to **empirical grounding**: active,
indexed queries against a minimum viable blockchain endpoint pull the
*current state* of wallet distribution and feed it back into the
$N_{wallets}$ simulation space, dynamically re-weighting the existing mock
points.

**In scope**: the data synchronization process — collect → normalize →
validate → overwrite → reproject. **Out of scope** (deliberately): a full
API integration suite, per-wallet indexing, historical backfill.

## 2. Transition phases

| Phase | Source | Status |
|---|---|---|
| P0 | Built-in mock prior (`defaultModel`) | ✅ default |
| P1 | Fixture collector (recorded observations) | ✅ shipped, used in CI |
| P2 | **Windowed raw-RPC observation** (this document) | ✅ shipped |
| P3 | Index providers (Etherscan-style stats, electrum servers) | designed seam only |

## 3. Endpoints (minimum viable)

| Chain | Endpoint | Transport | Used methods |
|---|---|---|---|
| Ethereum | Infura / Alchemy / own node | JSON-RPC over HTTPS (CORS-enabled) | `eth_blockNumber`, `eth_getBlockByNumber(n, true)` |
| Bitcoin | own node / RPC provider | JSON-RPC over HTTPS (CORS-enabled) | `getblockchaininfo`, `getmempoolinfo`, `gettxoutsetinfo`, `getnetworkhashps`, `estimatesmartfee` |

Cadence: default poll **5 min**, hard floor 60 s, exponential backoff on
failure 30 s → 5 min. Block sampling window: **24 blocks** (~5 min of
Ethereum history) — enough signal, trivially within free-tier rate limits
(~25 calls/sync).

## 4. The synchronization process

```
┌────────────┐   observe()   ┌──────────────┐  normalize*  ┌───────────────────┐
│  schedule  │ ────────────► │  collectors  │ ───────────► │ aggregate-stats/1 │
│ (listener) │   untrusted   │ eth / btc    │   pure fn    │ payload           │
└────────────┘               └──────────────┘              └─────────┬─────────┘
      │                                                               │
      │                        validateAggregatePayload (schema gate)  │
      │                                                               ▼
      │                       fingerprint dedupe (ignore generated_at) │
      │                                                               │
      ▼                                                               ▼
 status: syncing / live / fallback          applyAggregates(model, payload, chain)
 (backoff + cooldown ≥60s)                             │
                                                       ▼
                                        worker 'reproject': SAME scalars,
                                        new model → geometry arrays rebuilt
                                                       │
                                                       ▼
                                        population overwritten · UI badge 'live'
```

Failure policy (normative): any transport/schema error keeps the **current**
model, emits the adapter error contract
(`UPSTREAM_UNAVAILABLE | SCHEMA_MISMATCH | UNAUTHORIZED | STALE_DATA`),
and the listener backs off. The simulation never blocks on sync.

## 5. Observation → model mapping (the overwrite table)

| Observed metric | Schema field | Model field | Calibration |
|---|---|---|---|
| unique `from`/`to` addresses in window | `active_wallets` | `N_wallets` context | ×(86400·30/windowSeconds)·CHURN(3) |
| tx-flow share per hub contract | `clusters[].share` | `clusters[].weight` | ×FLOW_TO_STOCK(3.2), per-hub cap 0.45, Σ cap 0.6 |
| hub hit depth (relative) | `clusters[].concentration` | `clusters[].hub`, `sigma = 0.22−0.14·c` | min-max in window |
| sender dispersion `unique/tx` | `wealth.zipf_alpha` | `wealthAlpha` | α ∈ [0.75, 2.4]; low dispersion ⇒ steep |
| mempool depth / UTXO count (BTC) | `clusters[0].share` | `clusters[].weight` | cap 0.4 |
| fee pressure (BTC sat/vB) | `clusters[0].concentration`, `wealth.zipf_alpha` | as above | documented linear proxies |

Rationale for flow→stock amplification (FLOW_TO_STOCK): block sampling
observes the *moving edge* of a cluster (transactions today), not its
stock (balances held). The amplification constant maps flow share to model
stock share and is the single tuning knob of the system (exported as
`CALIBRATION` in `src/sync/normalize.js`). All constants are unit-tested.

**Re-weighting semantics**: `reproject` re-runs the deterministic
`scalar → point` mapping with the *same scalars* under the *new model* —
positions shift toward observed cluster centers, luminosity/size follow
the observed wealth curve. The sample stays reproducible: sync twice with
the same payload and the geometry is identical.

## 6. Credentials & configuration

- The endpoint URL (which may embed the user's own provider key) lives in
  **browser localStorage only** — never committed to the repository, never
  proxied anywhere but the endpoint itself.
- **Recommendation for production**: put a thin server-side proxy in front
  of the provider key (keys shipped to browsers are readable by users; this
  is acceptable for personal/demo use with a free-tier key and strict
  provider rate limits, not for shared deployments).
- The sandbox/CI environment has no outbound RPC access — **all tests use
  injected `fetch` mocks and fixtures**; live behavior is verified on the
  deployed page.

## 7. Boundary (normative)

- **Aggregates only.** The collectors observe block-level and chain-level
  statistics and transaction flow against a small watchlist of *known,
  public hub contracts* (DEX router, WETH, major stablecoins).
- **No per-wallet balance queries.** `eth_getBalance`/`scantxoutset`-style
  per-address inspection is deliberately excluded: it is unnecessary for
  distribution *shape*, hostile to provider ToS, and outside the project's
  privacy contract (`AGGREGATE_STATS_ADAPTER.md` §7 — a payload containing
  per-wallet data is out of contract).
- **No key material, ever.** Sync touches no derivation path; exports
  remain local scalar derivations (DATA_SCHEMA.md §4).

## 8. Error handling

Errors normalize to the adapter contract
`{ error: { code, message, retry_after_s? } }`:

| Situation | Code | Listener behavior |
|---|---|---|
| fetch failure / HTTP 5xx / RPC error | `UPSTREAM_UNAVAILABLE` | fallback, backoff |
| HTTP 401/403 or auth-ish RPC message | `UNAUTHORIZED` | fallback, no hot retry |
| malformed JSON / missing fields / schema violation | `SCHEMA_MISMATCH` | fallback, surface detail |
| payload older than 2× window (P3 feeds) | `STALE_DATA` | fallback |

## 9. Extension points (P3)

- `EthIndexCollector` (Etherscan-compatible `stats` endpoints) → true
  supply/Gini series into `wealth` fields.
- `BtcElectrumCollector` (electrs/electrum RPC) → address-count series.
- Web-push sync (provider webhooks) replaces polling in `createSyncListener`
  without touching the normalize/apply pipeline.

## 10. Verification matrix

| Check | Where |
|---|---|
| collector protocol + error contracts (mock fetch) | `tests/run.mjs` |
| normalization bounds & calibration math | `tests/run.mjs` |
| fingerprint dedupe (ignores `generated_at`) | `tests/run.mjs` |
| listener apply/dedupe/backoff/cooldown | `tests/run.mjs` |
| model overwrite end-to-end (payload → weights) | `tests/run.mjs` |
| live RPC behavior | deployed page, user-supplied endpoint |
