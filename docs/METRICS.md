# Scalarverse Metrics — VIM (descriptive), Readiness Manifest

> **Superseded as the system's primary instrument.** The wealth reading of VIM
> has been replaced by the Ontological State Vector $\Omega$ and the SIH stress
> test: see **[`MSE.md`](MSE.md)** (normative). What remains here is the VIM as
> a descriptive statistic of the projection, plus the readiness-manifest schema.
> The k-NN primitives in §1.1 ($r_k$, $r_{\text{med}}$, quantiles) are the
> substrate of the Locality Index in MSE §1.3.

**Scope.** Every metric here is computed over the **simulated** star population
(deterministic scalar → Star Point projection) and *aggregate* model terms
that are already part of the population model (mock defaults or the
live-synced `scalarverse.aggregate-stats/1` payload). Nothing in this
document queries per-wallet balances, targets third-party keys, or produces
executable transfers. The boundary in `docs/LIVE_SYNC.md` §7 applies in full.

---

## 1. Vector Imbalance Metric (VIM) — descriptive statistic

VIM scores how *anomalously* a simulated point sits relative to its local
neighborhood, its modeled activity, and its own luminosity — a descriptive
statistic of the simulation (a "quantified entropy premium" over the
projection), not a claim about any real wallet.

### 1.1 Components (each in (0, 1]; higher = more anomalous)

Let point *i* have projection position `(x, y, z) ∈ [-1, 1]³`, intrinsic
luminosity `L_i ∈ [0, 1]` (the model's static wealth attribute), and model
cluster `c(i)` (if any) with hub concentration `h` and population weight `w`.

**D — Scalar Proximity Density** (local competition):

```
r_k(i)   distance to the k-th nearest neighbour in the projection
         (exact Euclidean distance, uniform-grid search; default k = 12)
r_med    median of r_k over the population
D_i      = r_med / (r_med + r_k(i))          ∈ (0, 1]
```

**V — Flow Ingress/Egress Velocity** (aggregate-conditioned activity):

```
base_i   = (0.4 + 0.6·L_i) · (1 + 2·h·w)      per-point modeled activity
T(α)     = clamp(α / 1.2, 0.5, 2.0)           aggregate turnover gain
           (α = model.wealthAlpha — live aggregate Zipf α, default 1.2)
v_raw_i  = T · base_i · (1 + 0.5·D_i)
V_i      = percentileRank(v_raw)              ∈ (0, 1]
```

`T(α)` is the only live-aggregate input: it conditions the whole
population's velocity scale on aggregate chain statistics (flow in/egress
at the network level). No per-wallet data enters at any point.

**Λ — Luminosity Differential** (intrinsic vs. observed engagement):

```
e_raw_i  = (0.55 + 0.45·D_i) · (0.6 + 0.4·L_i) · T
Λ_i      = percentileRank( | L_i − percentileRank(e_raw) | )   ∈ (0, 1]
```

### 1.2 Score — weighted geometric mean

```
VIM_i = ( D_i^{w_D} · V_i^{w_V} · Λ_i^{w_Λ} )^{ 1/(w_D + w_V + w_Λ) }
```

Default weights `(1, 1, 1)`. Components are floored at `ε = 10⁻⁹` before
exponentiation. The geometric mean is the natural aggregator here: a point
must be anomalous on **all three axes** to score high; a single loud
component cannot mask two quiet ones (unlike an arithmetic mean).

### 1.3 Gates

Empirical quantiles of the score distribution:

| gate  | meaning                              | UI use                          |
|-------|--------------------------------------|---------------------------------|
| p99   | top 1%                               | —                               |
| p99.9 | top 0.1% (gate)                      | size boost in the field overlay |
| p99.99| top 0.01% (statistical outlier band) | "signature" ranking threshold   |

The **Anomaly Signature panel** lists the top-8 scores with their sample
indices. The overlay recolors the field
by score percentile (navy → ice → gold → ember) and highlights gate-passers.

### 1.4 Computation

Runs in the engine worker at `generate`/`reproject` time (grid k-NN is
O(n)–O(n·c) with bounded candidate scans; 200k points ≈ one frame budget
off-thread). `vim` recomputes with caller-chosen `k`/weights;
`vimDetail` returns the component triple for one index.

---

## 2. Legacy signature scan (retained for provenance)

An auditable, sequential procedure for finding **statistically significant
points in the simulation**:

1. **Baseline derivation.** Compute VIM for all sampled points of the
   deterministic projection (`generate` → `vim`), recording `k`, weights,
   `T(α)`, and gates.
2. **Aggregate corroboration.** When live sync is enabled, the normalized
   aggregate payload overwrites the population model (`reproject`), the
   baseline is recomputed under the new model, and signatures are ranked
   again. Corroboration means: a signature that persists across model
   overwrites is robust to the population prior; it says nothing about any
   individual outside the simulation.
3. **Export readiness.** For the user's **own generated** sample, the
   Readiness Manifest (§3) packages identity + unsigned skeletons for
   record-keeping and downstream analysis.

This protocol deliberately stops at the simulation boundary: it ranks
simulated points, never real keys, and the Phase-3 package contains only
keys this system itself generated.

---

## 3. Transaction Readiness Manifest (`scalarverse.readiness-manifest/1`)

Structure (JSON, one download, engine-worker generated):

```
schema · generated_at · simulation_notice · purpose
space_bits · n_wallets_requested · sample_count · scope · count
checks: { key_range, derivation }
records[]:
  index
  identity:  { scalar_value, scalar_hex, private_key_hex,
               public_ethereum_address, bitcoin_address, scalar_hash }
  population:{ position{x,y,z}, family, luminosity }
  readiness: { key_valid, range: '1 <= k < secp256k1 n', status: ready|review }
  simulated_transfer_template:
    warning        'SIMULATION TEMPLATE — unsigned, placeholder recipient…
                    Do not broadcast.'
    ethereum       { type, signed:false, chainId, nonce, to: PLACEHOLDER,
                     value: PLACEHOLDER, data, gasLimit, note }
    bitcoin        { type, signed:false, inputs:[PLACEHOLDER],
                     outputs:[PLACEHOLDER], note }
```

Templates are **unsigned** and carry **placeholder recipients by design** —
they document the structure of a transfer for wallets the system generated;
they are not executable instruments and cannot move anyone's funds.

---

## 4. Defensive key audit (`src/audit.js`)

Local-only auditing of key material **the user already holds**, against
patterns that third-party scanners probe:

| code              | level    | trigger                                        |
|-------------------|----------|------------------------------------------------|
| UNPARSEABLE       | critical | input not hex/decimal                          |
| OUT_OF_RANGE      | critical | scalar ∉ [1, secp256k1 n − 1]                  |
| PUZZLE_RANGE      | critical | scalar < 2³² (published puzzle range)          |
| SMALL_SCALAR      | warn     | scalar < 2⁶⁴                                   |
| LOW_BIT_ENTROPY   | warn     | < 8 set bits in 256                            |
| PATTERNED_NIBBLES | warn     | single repeated nibble                         |
| PATTERNED_REPEAT  | warn     | ≤ 8-nibble block repeated across all 64 hex    |
| ASCII_DERIVED     | warn     | ≥ 24 printable ASCII bytes                     |
| UNIFORM           | info     | no weak-key patterns found                     |

`derivePhraseKeys` shows what a phrase maps to under keccak256/sha256
(validated against the published `keccak256("")`/`sha256("")` vectors) so
users can recognize and migrate brain-wallet keys. Nothing is transmitted.

---

## 5. Interpretation limits

- VIM is a statistic of a **modeled projection**; percentile gates are
  properties of the sample, not of any real keyspace census.
- Velocity/engagement components are **aggregate-conditioned proxies**,
  deliberately aggregated so the no-per-wallet boundary holds.
- A high VIM score means "this simulated point is geometrically and
  statistically unusual in the model" — nothing more. It is a visualization
  and analysis aid for the simulation, not financial advice or a targeting
  instrument.

## 6. Boundary Probe Generator (SIH boundary engine)

> This generator is now the boundary engine of the SIH stress test — the
> normative description is [`MSE.md`](MSE.md) §3. Summary retained below.

Generates **synthetic probe scalars** whose deterministic projections land in
the statistically lowest-density regions, so the twin can be inspected where
the population is sparsest. Probes are not sample stars (no signing) and
carry no relationship to any real key.

Candidate stream: a seeded LCG produces uniform scalars in `[0, 2^bits)`;
the stream is deterministic per seed, so an experiment is reproducible.

Acceptance rule for candidate scalar `s` with projection point `p(s)`:

```
accept  ⇔  r_near(p(s)) ≥ τ   OR   p(s) within 0.15 of a modeled void

r_near(y) = min distance from y to the existing population
            (population subsampled at ≤ 20 000 points for the estimate)
τ         = 90th percentile of the population's nearest-neighbour
            distances — the "lowest density" band
```

Void interiors are unreachable by construction (the projection's push-out
moves points outside every void), so void proximity is reported as
`void-shell-i` labels; the operative sparsity condition is `r_near ≥ τ`.
Each probe records its label (`void-i` / `void-shell-i` / `low-density`)
and its `r_near`, and the UI reports the attempts-per-hit ratio and `τ` —
a small fidelity instrument for the rarefied regions of the model.
