# EDFP — External Data Fusion Protocol & Automated Hypothesis Chaining

Status: implemented (`src/edfp.js`, worker `edfp` message, `--edfp` CLI flag,
UI panel). Companion specs: [`ODAL.md`](ODAL.md) (DCQ/HPA, the inputs to the
chain), [`MSE.md`](MSE.md) (Ω and the Locality Index), [`LIVE_SYNC.md`](LIVE_SYNC.md)
§7 (the aggregate-only boundary inherited here).

The engine was a closed loop: generate, measure Ω, audit, report. EDFP defines
its relationship to data it did not generate, and the AHC turns that
relationship into a hypothesis chain.

---

## 1. The transformation T_Eco

### 1.1 Why the obvious form is wrong

The brief asks for a function mapping external economic signals onto the
Locality Index scale. The intuitive form is a weighting:

```
LI_Hybrid(i) = LI(i) · g(signal)          ← discarded
```

This fails twice. First, signals arrive in incommensurate units — transactions
per second, a bounded 0–100 opinion index, a sat/vB fee, an oracle deviation in
basis points — so no `g` exists that takes all three. Second, and fatally:

> **LI is a per-point topological quantity.** `LI(i) = exp(−r_k(i)/r_med)` is a
> property of where point *i* sits relative to its k-th neighbour. An external
> macro signal has no index *i*. Multiplying every point's LI by one scalar does
> not change *which* points are local; it changes the mean and nothing else.

A scalar multiplier is a change of units dressed as a measurement. It produces
a number that moves, and no information that is new.

### 1.2 The two-stage transform

**Stage (a) — calibration to a common, dimensionless intensity.** Each raw
signal `v` is compared to its own trailing baseline `v̄_ref` and squashed:

```
x  = ln(v / v̄_ref)                         log-surprise, unit-free
j  = σ(x / h) = 1 / (1 + e^(−x/h))         h = 0.35  (halfwidth)
```

Properties, all unit-tested:

| property | statement |
|---|---|
| scale-free | `j(2/1) = j(200/100)` exactly |
| no privileged zero | `v = v̄` ⇒ `j = 0.5` — "baseline" is the neutral point, not zero |
| monotone | more activity always reads higher |
| log-symmetric | `3×` and `⅓` are equally surprising |
| bounded | `j ∈ (0,1)`; saturation at either end is *reported*, not hidden |
| zero-safe | `v = 0` pins to `j = 0` rather than `−∞` |

Both "no activity observed" and "activity collapsed" map near the floor; the
warning list distinguishes them from a genuinely quiet-but-observed window.

**Stage (b) — localization through the exponent.**

```
J(i)     = ½ + ½·tanh( κ · Σ_s w_s (2j_s − 1) ẑ_s(i) / Σ_s w_s )     fused field
ẑ_s(i)   = (A_s(i) − mean A_s) / sd(A_s)                              standardized exposure
A_s(i)   = exp(−‖p_i − c_s‖² / 2σ_s²)                                 exposure kernel
σ_s      = spread_s × RMS(‖p − c_core‖)                               scale-free width
α(i)     = 1 + γ (J(i) − ½)                                           exponent
LI_H(i)  = LI(i)^α(i)                                                 hybrid index
```

with `κ = 1.2`, `γ = 0.5`, `spread` per stream (velocity 0.45, sentiment 1.20,
oracle volatility 3.00 — all *fractions of the manifold's own spread*, never
absolute keyspace units).

Three design commitments, each of which was a bug before it was a commitment:

1. **The exponent, not the multiplier.** Because the signal enters as a power
   of LI, it can change the **order** of points. A multiplier cannot. Measured
   reordering at default coupling: **1–7% of sampled pairs**.
2. **Standardized exposure.** `ẑ` has zero mean by construction, so a stream
   whose kernel is effectively global contributes *nothing positional*. Without
   this step a uniform multiplier reappears as a "result".
3. **Scale-free kernel widths.** A fixed σ tuned at one population density is
   wrong at every other.

A neutral observation (`v = v̄` for all streams) is a **bit-exact no-op**:
`max |LI_H − LI| = 0`.

### 1.3 The decomposition, so fusion can be audited

Everything is reported back to `(signal, kernel, exponent)`:

```
kinematicMean, hybridMean, shift, shiftRelative
jMean, jSpread
reorderFraction            fraction of sampled pairs whose LI order flipped
perStream[s] = { j, x, ratio, deviation, exposure, sigma, exposureSpread }
kernelSpec   = { stream, center, params:{ sigma, signedDev } }
```

### 1.4 What fusion cannot do — measured, not assumed

`applyAggregates()` (`src/adapter.js`) anchors cluster **centers** to the base
model and lets external statistics move only weight, sigma and hub. **The
topology is frozen.** External data re-weights a fixed family of shapes; it
cannot create structure inside them.

Consequence, stated in the fusion verdict itself: a real signal reorders a few
percent of pairs and shifts the mean by under ~1.5%. That is enough to say *the
world weights the interior differently than the model assumed*. It is **not**
enough to claim a new boundary was found, and the code says so in the same
object that reports the numbers.

Notable measured surprise: a **narrow** kernel reorders *less* than a broad one.
A tight kernel anchored on the dense core agrees with the density field, and a
monotone reweighting of an already-ordered field preserves its order. Reordering
comes from *disagreement* between exposure and density. This is recorded as a
test assertion rather than smoothed away.

---

## 2. Real-World Deviation (RWD)

### 2.1 The naive statistic is a trap

The obvious choice is the mean per-point residual, standardized by its own
standard error:

```
μ(i) = LI_H(i) − LI(i),    RWD = |E[μ]| / (σ_μ/√n)          ← dead end
```

`J` is built from a **zero-mean** standardized exposure, so positive and
negative exposures cancel by construction: `E[μ] ≈ 1e-4` while the naive SE
reports `p < 1e-6`. The number would look spectacular and measure nothing.

### 2.2 The real question, and a null that is actually null

What is being asked is whether the external field **aligns** with the geometry:
are the points the world calls busy the points the model calls dense? That is a
covariance, and its null is not "zero mean" — it is "the exposure pattern
carries no information about the locality field".

```
S   = mean_i (J(i) − J̄)(LI(i) − L̄)                    signed alignment
```

Permuting α across points is **not** a valid null: the kernel is a fixed
function of position, so any non-zero signal aligns with a smooth locality
field by construction. Every run would be "significant". The implemented null
re-anchors the identical kernel at a random point in the same manifold:

```
for b = 1..B (B = 200, seeded):
    c_b  ~ random point of the observed manifold
    J_b  = fused field with the same signal, σ, κ — anchored at c_b
    S*_b = alignment(J_b, LI)

RWD = (S − mean S*) / sd(S*)       z-score against a displaced anchor
p   = 2(1 − Φ(|RWD|))
```

This preserves kernel shape, signal magnitude and *n*, and destroys only the
thing under test: **where the world is**. It is deterministic for a fixed seed
and cannot be inflated by sample size.

**The statistic is signed**, and the sign is the finding:

| sign | reading |
|---|---|
| `RWD > 0` — aligned | activity concentrates where the model already places the mass: confirmation of the interior |
| `RWD < 0` — anti-aligned | activity is draining exactly where the model says the mass is: **informational debt**, the only direction that says something the model did not already assume |

The two are antisymmetric in the signal (`RWD(+v) ≈ −RWD(1/v)`), as a
covariance must be.

### 2.3 Actionability is three gates, not one

```
significant  = p < 0.05  and  |RWD| ≥ 2
material     = mean|LI_H − LI| ≥ 0.01          (LI units)
reordered    = >1% of sampled pairs flipped order
actionable   = significant ∧ material ∧ reordered
```

Materiality is judged on `mean|Δ|`, not the signed mean: half the manifold
legitimately gets heavier while the other half gets lighter. `mean|Δ|` at
default coupling: **0.028** — above the bar, which is the honest reading: the
fusion is significant *and* material *and* still only reweights the interior.

---

## 3. Automated Hypothesis Chaining (AHC)

### 3.1 The contradiction in the brief

The brief fires the AHC when the HPA "triggers an Override (due to high DCQ)".
Read literally that is impossible: the HPA fires on its **own optimistic
score**, which the previous release measured at 0.98–0.995 on every run
*precisely because it ignores the DCQ*. There are two candidate gates and they
disagree:

| gate | condition | measured behaviour |
|---|---|---|
| optimistic | `hpa.score > 0.8` | fires on every run, including nulls |
| rigorous | `DCQ ≥ directional` | fires only when the finding survived |

### 3.2 The resolution, and the flowchart

The chain runs on the **optimistic** gate — it is a hypothesis *generator*, and
generation should be cheap — but every output is scored against the rigorous
reading, and the object carries **both gates independently**.

```
DCQ ──► HPA gate ──► EDFP(T_Eco) ──► RWD ──► Actionable insight
 │        │                                   │
 │        └─ fired? ──no──► stop, "nothing to chain"
 │                                            │
 └─ band?                                     └─ actionable =
      supported/directional ─► endorsed            endorsed ∧ rwdActionable
      fragile/unsupported   ─► NOT endorsed
```

Exactly **3** candidates are chained (fewer if the target list is shorter —
never padded with invented points), each producing:

```
{ index, rank, localityKinematic, localityHybrid, exponent α, delta,
  rwdPoint = delta / nullSd }        per-candidate deviation in null-sd units
```

`gates = { optimisticFired, dcqEndorsed, rwdActionable }` is returned verbatim,
so the disagreement is visible rather than hidden. Refusing to run would hide
it; running as if endorsed would be a false claim. Naming the gap is the third
option and the only honest one.

### 3.3 Measured sequence

```
node src/atf-cli.js --n 4000 --mass 100 --edfp
```

```
[EDFP] streams: velocity ×1.35 · sentiment 62/50 · oracle-vol ×1.8
  availability 100% · κ=0.5 · baseWeight=0.6
  LI kinematic → hybrid: 0.4023 → 0.4033 (shift 0.001, 0.3%)
  J mean 0.5035 spread 0.5883 · reordered pairs 4.30%
  kernel: transactionVelocity σ=0.344 at dense core

[AHC]
  1. DCQ — DCQ 0.480 (Fragile); optimistic HPA score 0.986
  2. HPA gate — optimistic score above 0.8 → override requested
  3. EDFP — T_Eco applied to 3 candidates; availability 3/3 streams
  4. RWD — RWD 3.09 (aligned, p 0.002); mean|ΔLI| 0.028; 200 nulls, sd 0.008
  5. Actionable insight — Blocked at the rigorous gate: the DCQ band does not
     endorse acting on this run, so the output is a hypothesis to test,
     not an instruction.
```

Note stage 5. The fusion did real work — the alignment is 3σ against a
displaced anchor, and material in LI units — and the chain still refuses to call
it actionable, because the DCQ band says the finding itself was not supported.
That is the intended behaviour, and it is the reason the chain is worth having.

---

## 4. Contract & boundary

**Accepted payload** (`scalarverse.edfp-observation/1`):

```jsonc
{
  "schema": "scalarverse.edfp-observation/1",
  "observed_at": "2026-12-10T00:00:00Z",
  "window_seconds": 3600,
  "streams": {
    "transactionVelocity": { "value": 1.35, "reference": 1,     "unit": "ratio-to-baseline" },
    "sentiment":           { "value": 62,   "reference": 50,    "unit": "index" },
    "oracleVolatility":    { "value": 1.8,  "reference": 1,     "unit": "ratio-to-baseline" }
  }
}
```

**Refused at the boundary, with a message** (not silently dropped): any field
named `address`, `addresses`, `wallet`, `balance`, `privateKey`, `key` inside a
stream; unknown stream names; unknown schema; non-positive references; negative
values. This inherits `docs/LIVE_SYNC.md` §7 — aggregates only, no per-wallet
inspection, no key material — and is the same boundary that refuses per-address
data everywhere else in the project.

**Availability floor.** Below 25% of stream weight present, fusion is declined
outright and the kinematic LI stands unchanged. **An unobserved stream is not a
calm one** — absence never reads as zero, and the decline is explained in
`reason`.

**What this is not.** RWD is a standardized deviation of the locality field. It
is not a price forecast, not a return, not a valuation of any asset, and not
financial advice. Every chain output carries these exclusions to the UI and
across the worker boundary.

---

## 5. Verification matrix

| Check | Where |
|---|---|
| calibration: scale-free, monotone, log-symmetric, zero-safe, rejects bad input | `tests/run.mjs` |
| neutral observation is a bit-exact no-op | `tests/run.mjs` |
| real signal reorders 1–7% of pairs; α is not constant | `tests/run.mjs` |
| kernel widths are fractions of manifold spread, never absolute | `tests/run.mjs` |
| narrow vs broad kernel reordering (broad wins — recorded, not assumed) | `tests/run.mjs` |
| decline below availability floor, field returned unchanged | `tests/run.mjs` |
| wallet-level payload refused at the boundary | `tests/run.mjs` |
| RWD: baseline observation not significant; antisymmetric; null ensemble used | `tests/run.mjs` |
| RWD undefined (not zero) with no located kernel | `tests/run.mjs` |
| AHC: 5 links, ≤3 hypotheses, gates independent, conjunction for actionability | `tests/run.mjs` |
| worker `edfp` end-to-end + invalid observation rejected | `tests/run.mjs` |
| UI: panel, chain trace, RWD, exclusions rendered | `tests/smoke.mjs` |
| live external streams | deployed page, operator-supplied aggregates |

Totals: **1303 assertions** (`tests/run.mjs`), **SMOKE TEST PASSED**.
