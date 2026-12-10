# Real Aggregate-Stats Adapter — Interface Specification (blueprint)

Schema id: `scalarverse.aggregate-stats/1` · Status: **specification only**
Implementation seam: `src/adapter.js` (`applyAggregates`, `validateAggregatePayload`,
`resolveAggregateModel`) with unit tests in `tests/run.mjs`.

## 1. Purpose

Define how Scalarverse ingests **real, aggregated on-chain statistics**
(exchange concentration, wealth distribution, entropy deviation, low-activity
regions) and maps them onto the mock population model — replacing the built-in
Zipf/cluster/void model **without importing any per-wallet data** and without
blockchain integration in this repository.

The adapter is *statistics-in, model-out*: the engine consumes only the
population model (`clusters`, `voids`, `wealthAlpha`), so real data and mock
data are interchangeable behind one contract.

## 2. API contract

```
GET {base}/v1/aggregates?chain=ethereum|bitcoin&window=24h|7d|30d
Accept: application/json
X-Scalarverse-Schema: 1
```

- Auth (optional): `Authorization: Bearer <token>` — for protected feeds the
  static app must route through a proxy; tokens are never shipped to clients.
- Caching: responses SHOULD carry `Cache-Control: max-age=300`.
- Idempotent, read-only. No request body.

### 2.1 Success response — `200 OK`

```json
{
  "schema": "scalarverse.aggregate-stats/1",
  "generated_at": "2026-12-10T06:00:00Z",
  "source": "example-analytics-feed",
  "window": "30d",
  "chains": {
    "ethereum": {
      "active_wallets": 300000000,
      "wealth": { "zipf_alpha": 1.18, "gini": 0.94 },
      "clusters": [
        { "label": "exchange-hot-1",  "share": 0.21, "concentration": 0.80 },
        { "label": "exchange-cold-1", "share": 0.14, "concentration": 0.55 },
        { "label": "defi-pools",      "share": 0.10, "concentration": 0.40 }
      ],
      "voids": [
        { "label": "dormant-region", "radius": 0.30 }
      ],
      "entropy": { "uniformity_deviation": 0.037 }
    }
  }
}
```

Field semantics:

| Field | Type | Constraint |
|---|---|---|
| `generated_at` | ISO-8601 string | REQUIRED |
| `chains.<c>.active_wallets` | integer | > 0 (informational) |
| `chains.<c>.wealth.zipf_alpha` | number | (0, 3] — wealth rank exponent |
| `chains.<c>.wealth.gini` | number | [0, 1] (informational) |
| `chains.<c>.clusters[].share` | number | (0, 1]; Σ share ≤ 1.0 |
| `chains.<c>.clusters[].concentration` | number | [0, 1] |
| `chains.<c>.voids[].radius` | number | (0, 1.5] in model units |
| `chains.<c>.entropy.uniformity_deviation` | number | [0, 1] (informational) |

`clusters` MAY be ordered by descending share; the mapper preserves order.

## 3. Mapping rules (payload → population model)

| Source | Target | Rule |
|---|---|---|
| `clusters[i].share` | `model.clusters[i].weight` | direct; foam fraction = `1 − Σ share` |
| `clusters[i].concentration` | `model.clusters[i].hub` | direct (higher = tighter, brighter cores) |
| `clusters[i].concentration` | `model.clusters[i].sigma` | `sigma = 0.22 − 0.14·concentration` |
| `clusters[i]` order i | anchor center | `defaultModel().clusters[i % 8].center` |
| `voids[j].radius` | `model.voids[j].radius` | direct; center from `voids[j].center` or default anchor |
| `wealth.zipf_alpha` | `model.wealthAlpha` | direct (consumed by luminosity shaping) |

Validation failures (Σ share > 1, out-of-range numbers, missing schema id)
MUST reject the payload and trigger the fallback — never silently clamp.

## 4. Error contract

All non-200 responses and transport failures normalize to:

```json
{ "error": { "code": "UPSTREAM_UNAVAILABLE", "message": "adapter HTTP 503", "retry_after_s": 30 } }
```

| `code` | HTTP | Client behavior |
|---|---|---|
| `SCHEMA_MISMATCH` | 422 | fallback to mock model; surface badge "adapter: schema error" |
| `UPSTREAM_UNAVAILABLE` | 503 | fallback; retry with exponential backoff (30 s → 5 min cap) |
| `STALE_DATA` | 409 | use payload if age < 2× window; else fallback |
| `UNAUTHORIZED` | 401 | fallback; do not retry until credentials rotate |

## 5. Fallback policy (normative)

On ANY failure the engine keeps the built-in mock model (`makeFallbackPayload()`
yields a schema-valid description of it) and reports `source: "fallback"`.
The simulation must never block on adapter availability.

## 6. Versioning

- The `schema` field is the sole compatibility key; consumers ignore unknown
  fields (forward compatible) and reject unknown schema ids.
- Breaking changes ship as `scalarverse.aggregate-stats/2`; adapters MAY serve
  multiple versions via content negotiation on `X-Scalarverse-Schema`.

## 7. Privacy & scope boundary

- The contract accepts **aggregates only** — no addresses, no balances, no
  per-wallet rows, no key material. A payload containing per-wallet data is
  out of contract and MUST be rejected by policy.
- The engine continues to derive its own keypairs locally (see
  docs/DATA_SCHEMA.md §4); the adapter never supplies keys.

## 8. Reference seam

```js
import { resolveAggregateModel } from './src/adapter.js';

const { model, source, error } = await resolveAggregateModel({
  endpoint: null,            // set when a feed exists
  chain: 'ethereum',
});
// source: 'adapter' | 'fallback'  — drive the UI badge from this
```

`applyAggregates(model, payload, chain)` is pure and unit-tested; wiring a
real endpoint later requires no engine changes.
