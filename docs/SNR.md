# SNR_Max — signal-to-noise ratio maximization (simulation-internal)

**Status:** implemented. Engine worker message `snrMax`
([`../src/worker-core.js`](../src/worker-core.js)), renderer-visible as
"Rank top-K by SNR_Max". Shared math:
[`../src/snr.js`](../src/snr.js). **The primary selection criterion** —
it supersedes the decommissioned [SVD](SVD.md) diagnostic (deemed too
structurally conservative: it coupled two derived fields but never
measured a star against the aggregate-conditioned expectation of its own
hash structure).

**Hypothesis being operationalized.** Any wallet tied to a real-world
asset (an *external driver*) is assumed to introduce a quantifiable
perturbation that makes its local statistical environment measurably
"louder" than the simulated noise floor. SNR_Max is the instrument that
tests *within the model*: signal = how far a star's derived structure
sits from the aggregate-conditioned population average; noise = how much
uncertainty the geometric distribution itself carries locally. The
deliverable is a ranked list, not an explanation (§5).

Everything below is pure math over the **simulated** star population and
the **aggregate** model terms already part of it (mock defaults or the
live-synced `scalarverse.aggregate-stats/1` payload). Nothing queries a
balance, scans a third-party key, or produces an executable transfer; the
`docs/LIVE_SYNC.md` §7 boundary applies in full.

---

## 1. Signal — `S` (hash/key-structure deviation)

### 1.1 The fingerprint `f(s)`

Per scalar `s` (32 bytes), a **16-feature structural fingerprint** of its
`hashes.js` output — deliberately *not* a plain entropy scalar:

| # | feature | primitive |
|---|---------|-----------|
| 0 | bit density of the scalar bytes | — |
| 1–4 | bit density per 8-byte quarter of the scalar | — |
| 5 | bit density of `keccak256(s)` | keccak_256 |
| 6–9 | bit density per 8-byte quarter of `keccak256(s)` | keccak_256 |
| 10 | bit density of `sha256(s)` | sha256 |
| 11 | nibble alternation rate of `keccak256(s)` (63 adjacent pairs) | keccak_256 |
| 12 | lag-1 byte autocorrelation of `sha256(s)` | sha256 |
| 13 | bit agreement `keccak256(s)` ↔ `sha256(s)` | both |
| 14 | bit agreement `sha256(s)` ↔ `hmacSha256(K_agg, s)` | hmacSha256 |
| 15 | bit density of `ripemd160(sha256(s))` (hash160 structure) | sha256, ripemd160 |

Features 0–12 measure *positional* structure (where the ones sit, how the
primitives diffuse, how the bytes co-vary); 13–15 measure *cross-primitive*
structure. Each lives in a different range, so they can only be combined
after standardization (§1.3).

### 1.2 The expected distribution — randomized against the Aggregate Chain Statistics

The null expectation of `f` is measured on an ensemble of `R = 8192`
reference scalars drawn from an HMAC stream **keyed on the Aggregate
Chain Statistics** as they exist in the population model:

```
condition = canonical JSON { schema: scalarverse.snr-null/1,
                             wealthAlpha, clusters[{weight,σ,hub,label}],
                             voids[{radius,label}] }
K_agg     = sha256(condition)
r_j       = HMAC-SHA256(K_agg, be64(j)),  j = 0 .. R−1,   masked to the
            sample's bit width (a 128-bit sample is never z-scored
            against 256-bit draws)
```

This is `hashes.js` output randomized *against* the aggregate statistics:
the adapter contract (`docs/AGGREGATE_STATS_ADAPTER.md` §3) maps mock and
live aggregates into exactly these model fields, so live-synced chain
statistics move `K_agg`, and with it the expectation. Per-feature
expectation and scale over the ensemble:

```
μ_t = mean_j f_t(r_j)          σ_t = sd_j f_t(r_j) ∨ sigmaFloor   (1e−6)
```

### 1.3 The signal

```
S_i = ‖ (f(s_i) − μ) / σ ‖₂
```

`S_i` is the magnitude of agreement/disagreement of star `i`'s derived
hash/key structure with the population averages — how far it sits from
the aggregate-conditioned expectation, beyond simple entropy. Under the
null, `S_i` follows a χ-like distribution over 16 standardized
dimensions; the ranking uses its raw value.

## 2. Noise — `N` (density uncertainty of the geometric distribution)

The field ℳ (`density.js`, re-exported by `field.js` — the same weighted
Gaussian-hub / void-mixture the nebula, foam and cage render) is sampled
at the **centers of the 27-cell (3×3×3) neighbourhood** of the star's
grid cell (uniform grid, `bins = 24` per axis over the sample's bounding
box — the same 27-cell neighbourhood concept as Ω):

```
N_i = Var { ℳ(center(c)) : c ∈ 𝒩₂₇(i) }   ∨ noiseFloor   (1e−12)
```

Evaluated at cell centers, the estimate is **occupancy-independent**: a
sparse region's uncertainty is measured, not defaulted. ℳ is analytic, so
each cell center costs one `densityAt` call (B³ ≈ 13.8k calls total);
per star the variance reads ≤ 27 precomputed values.

The floor guards division where ℳ is flat to double precision (the
outermost foam); those cells report `stats.noise.atFloor` in the result
and in the artifact. The ranking stays **continuous** across the floor —
in the canonical sample the rank-100 `SNR_Max` and the best non-floor
`SNR_Max` interleave — so the floor bounds the denominator, it does not
gate the list.

## 3. The metric

```
SNR_Max_i = S_i / N_i
```

A loud star (large structural deviation) in a quiet neighbourhood (small
density uncertainty) ranks first. **Ordering is strict:** descending
`SNR_Max`, ties broken by sample index ascending — the sort key is
`SNR_Max` alone (the index only resolves exact ties, so the ordering is
total and reproducible).

## 4. Computation

Message `snrMax` (`{ K?, nullSize? }` → result), over the session's
generated population:

1. build the aggregate-conditioned null (`R` fingerprints) — O(R);
2. fingerprint all `n` sample scalars → `S` — O(n) hash work, chunked
   with yields so the worker keeps servicing queued messages;
3. precompute ℳ at B³ cell centers → `N` per star — O(B³ + n·27);
4. rank, derive **public addresses for the top K only** (one
   `deriveWallet` per tuple — never a full-sample key pass), reply.

Result: `{ metric, K, n, bits, top[K], params, nullCondition, signal,
noise, elapsedMs }`, where each `top` entry is
`{ rank, index, scalar_hex, public_address_hex, snr_max, signal, noise }`.

Deterministic for a given (sample, model, params): seeded populations
reproduce the list exactly (`tests/run.mjs` asserts it). Failure modes:
no population → throws before computing; `σ` and `N` are floored so no
entry can divide by zero; a top-K scalar outside the secp256k1 range
(expected count ≈ 0) is skipped, not emitted.

## 5. Output — the ranked tuples

**Deliverable:** the top `K` tuples `(scalar_hex, public_address_hex)` ordered
strictly by `SNR_Max`, with the `SNR_Max` value carried on every row as the
documentation metric. `K` defaults to 100 and is the caller's choice, bounded
only by the sample: ranking costs the same whether `K` is 100 or `n`, because
the 16-feature pass already touches every point (measured: 2.6 s for
`n = 200,000` including the feature pass, and 2.3 s for that same population at
`K = 100,000` — the ranking is not the expensive part).

**Address derivation is the expensive part, and it is opt-in.** Each
`scalar_hex → public_address_hex` row costs one secp256k1 derivation at
≈ 897 µs, so materialising 100,000 addresses would block for ~90 s. The worker
therefore derives addresses eagerly only up to `SNR_EAGER_ADDRESS_K` (5,000);
above that the ranking is returned without key material and the `snrDerive`
message materialises a bounded slice (≤ 20,000 rows per call) for the rows a
caller actually exports or inspects.

The canonical artifact is [`../examples/snr-top100.json`](../examples/snr-top100.json)
(schema `scalarverse.snr-top100/1`, `K = 100`); regenerate it with:

```
node scripts/export-snr-top100.mjs
```

(reproducible: seeded population `n = 200000`, `bits = 256`,
`seed = 20261211`). The in-app **Download ranked JSON** button emits the same
schema for the current session population at whatever `K` was requested. The
renderer panel shows ranks 1–8 and flies the camera to rank 1.

**The download fills in what the ranking withheld.** Above
`SNR_EAGER_ADDRESS_K` the `snrMax` reply carries no key material, so the
download walks the ranking in bounded pages through `snrDerive`, merges the
derived rows back by rank, and only then writes the file. Asking for
`K = 100,000` therefore produces 100,000 rows **with** addresses — which the
button used to skip, writing the address-less ranking out unchanged and naming
the file `…Top100.json` regardless of `K`. The filename now names the row count
it actually holds.

Because that derivation is ~1 ms of secp256k1 per row, a 100,000-row export
takes roughly two minutes and reports progress on the button. This is the one
place where the honest cost is high enough to notice.

Top 10 of the canonical artifact (all 100 rows in the JSON; `n = 200,000`,
seed `20261211`, signal mean 3.925 / max 8.100, noise mean 8.01e-4 /
min 1e-12 with 500 of 200,000 stars on the floor, rank-100
`SNR_Max` 4.56967e+12):

<!-- SNR-TOP10:BEGIN -->
| rank | `scalar_hex` | `public_address_hex` | `SNR_Max` |
|---|---|---|---|
| 1 | `0x196aece9da0a3cd22f96715ad61571047e8c6ede99ad39d5ec67555edf5e5138` | `0x85993E61843BeECb558004a05443d2B02D1ff4E1` | 6.60304e+12 |
| 2 | `0x932d8dff70ddea767ffadb5fb6b40bf7ce94f2524b0ddd9de77ebd8229125945` | `0xB3ee682f21F01B36C52EE6257fD3B650B1699056` | 6.44606e+12 |
| 3 | `0x54a9692e481e28e82d6ea349d9f8068afc0c69de57c5b9e5ffd45ab9e4eb5ff8` | `0x801154Da12729C0BC5c3Ed09478cDc2c653114Ed` | 6.29416e+12 |
| 4 | `0xd99ebaf5d6c3af35c78e8a47ce0a45a4516e599bd1f3e2151b938d6d2dfd1632` | `0xAAfEaB781b5e9394C72463d98f213686e8D3d964` | 6.24614e+12 |
| 5 | `0xf7d2d31f1b9ddd27a714ca5bf5a91bf40c29e37f388570dc4549c9f3f2856ec8` | `0x5454588b0D49e451646ad03850f09C31270DF392` | 5.98100e+12 |
| 6 | `0x9c591574600e8bef9f155996b0d7f32598ddfbfcd3ef6d8df58486e2ce467d8e` | `0xB48a39B99C02a0A8f84Bc2F2441560823155e9bb` | 5.83829e+12 |
| 7 | `0x1cdcd55a488d1a41936cbbc3868fe0e928cd49a0bed822dceafc0c3d0408a980` | `0x75260A89D4a923F45259EFb890D9f6a0B9D30bAc` | 5.77634e+12 |
| 8 | `0xbbd919738611940826890640ce61a96092f74c061581861d8d04a33c3506de2d` | `0x2bE0D69C09D091BC307F595926b2928d7E9E23f1` | 5.76120e+12 |
| 9 | `0x7b3e9e01b723a5beb1148af4290940f123fb6f3a8d9d0eb4a5388ab139b0e046` | `0xa6BdAcBaD2876A9184Fb386204B03cf99F90E0e7` | 5.67734e+12 |
| 10 | `0xf082fbc450bfab191e47e717b60bbee5fb38bfce74e03c6e1ed57ed890caedbf` | `0x0C9a3d1536ae4E18d64374AE02666254d807988E` | 5.67582e+12 |
<!-- SNR-TOP10:END -->

## 6. Non-goals (load-bearing)

- **Not evidence about real wallets.** Every ranked scalar was drawn by
  this simulation; the "external driver" hypothesis above is what the
  metric *operationalizes*, not a finding it reports. A high `SNR_Max`
  means "structurally loud relative to the aggregate-conditioned null,
  in a geometrically quiet cell of the model" — nothing more.
- **Not a selection rule for action.** Transfer flows (ATF mandates)
  keep their own gates — SIH support, CI, shrinkage, an explicit click.
  The ranking may be *packaged* by [HFPS](HFPS.md) (validation +
  Target Manifest staging), but execution still only ever happens
  through the provenance-gated `signTransfer` path — never from the
  metric alone.
- **Not a census.** The sample is ≤ 200,000 of 2²⁵⁶ (~1.7e−72); ranking
  says nothing about any key outside it. Keys are the session's own —
  never fund them.
- **Not SVD.** The decommissioned diagnostic's field-stress ×
  entropy-deviation coupling is retired (see [SVD.md](SVD.md)); its
  non-goals remain binding on this successor.
