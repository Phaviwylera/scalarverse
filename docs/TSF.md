# TSF — Target Scalar Function & Bayesian Interval Estimation

Status: implemented (`src/tsf.js`, `--tsf` CLI flag). Companion:
[`EDFP.md`](EDFP.md) (RWD), [`ODAL.md`](ODAL.md) (DCQ), [`RADV.md`](RADV.md)
(the deployment vector this does *not* replace), [`ERR.md`](ERR.md) (the
register the refusal routes to).

The objective shifts from hypothesis testing — *is there a gap?* — to parameter
estimation: *how large is it, and how tightly do we know that?*

---

## 1. The function

```
A(t) = tanh( RWD(t) / Z )                     agreement, signed, bounded
P(t) = min(1, |ΔLI(t)| / τ)                   placement magnitude
C(t) = DCQ(t)                                 the confidence ceiling

TSF(t) = A(t) · sqrt( P(t) · C(t) )            ∈ (−1, 1)
```

with `Z = 2` (so |RWD| = 2 maps to 0.76) and `τ = 0.01` LI units — the same
materiality unit EDFP already uses for actionability, so "placement" here means
the same thing it means everywhere else in the system.

### Why this aggregation

| candidate | typical terms (0.8, 0.6, 0.35) | problem |
|---|---|---|
| product `A·P·C` | **0.168** (0.004 on a weak state) | collapses; the same failure the raw-product DCQ had, where a dashboard reads 2/100 forever |
| sum `A+P+C` | 1.75 | lets a strong term rescue a weak one — the one property the framework denies everywhere else |
| **geometric mean `A·√(P·C)`** | **0.398** | keeps "both must be present" without collapsing |

The sign is applied *after* the geometric mean because a geometric mean cannot
carry one. The negative branch is not symmetric in meaning: a negative TSF is
anti-alignment — informational debt — which is the only direction in which the
system can say something the model did not already assume.

### The DCQ ceiling is a factor, not a clip

`C` enters under the square root, so a Fragile state cannot produce a large TSF
however strong its RWD. Making it a post-hoc `min()` would let a caller reorder
the terms and reason around it; as a factor, the cap is structural. A zero in
either magnitude term zeroes the index — no rescue, by construction.

`targetScalar()` reports which term is binding (`limiter`), because that is the
reader's actual next question. On the measured runs, **placement is the limiter
in ~90% of informative states** — the confidence ceiling is doing work, but the
materiality of the shift is what usually binds.

---

## 2. The Monte Carlo loop

```
repeat until `states` informative states (or 3× that many examined):
    seed       ← derived from the run seed and the state index
    streams    ← random profile: magnitude 0.4×…3.8× baseline, direction ±
    state      ← synthesize: manifold(seed) → Ω → fuse(streams) → RWD → DCQ
    score      ← TSF(state)
    keep the state only if  |RWD| ≥ 1.5  AND  DCQ ≥ 0.35      ← "informative"

for d in 1…draws:
    state      ← resample with replacement from the informative set
    Z', τ'     ← perturb by ±10% (Gaussian, seeded)
    samples[d] ← TSF(state; Z', τ')

μ, CI95, sd    ← over the samples
Ψ             ← halfWidth(CI95) / |μ|
```

**Two sources of uncertainty are pooled deliberately:** which states you got
(bootstrap over states) and how the index's own constants were chosen (Z and τ
are conventions, not measurements). Reporting only the first would understate
the interval.

**Reproducibility.** The whole loop is driven by one seeded LCG; two runs with
the same seed produce bit-identical intervals. This is asserted in the suite,
for the same reason DCL item D01 exists.

### A deviation from the brief, and why

The brief specifies "the last N = 120 maximally informative states". This engine
keeps no history buffer — the worker holds one population at a time — so the
loop **reconstructs a state distribution** rather than replaying a recorded
one.

That is a real difference and the report says it: the interval is over **the
system's behaviour at this configuration**, not over a particular past window of
market history. A deployment with a recorded history would substitute the real
states here and the rest of the machinery is unchanged.

---

## 3. The volatility gate Ψ

```
Ψ = halfWidth(CI95) / |μ_TSF|
report the estimate  if  Ψ ≤ Threshold_Volatility   (default 1.0)
report UNCERTAINTY_DOMINATES otherwise
```

### The brief's expression is dimensionally inconsistent

The brief writes `Variance(CI95) / |μ_TSF|`. Variance is in squared units of
TSF, the mean in units of TSF, so the ratio has units of TSF and its value
depends on the scale of the index — a "threshold" on it would be a threshold on
an arbitrary convention.

`halfWidth / |μ|` is a coefficient of variation: dimensionless, scale-free, and
it asks precisely the question that matters — **is the interval wider than the
estimate itself?** At Ψ = 1.0 the interval is twice as wide as the number it
surrounds, at which point no magnitude is worth reporting.

The gate changes the **verdict only**. The estimate is computed either way and
appears in the report either way, so the refusal is auditable rather than
opaque.

### Measured

```
node src/atf-cli.js --n 2000 --mass 60 --tsf --states 40 --state-points 400
```

```
states 40/43 informative (|RWD| ≥ 1.5, DCQ ≥ 0.35) · 4000 posterior draws · 551ms
limiters: placement 37 · confidence 3

μ_TSF   = 0.407878   (magnitude)
CI95    = [0.122543, 0.727918]   half-width 0.302687
Ψ       = 0.7421  (bar 1)  → volatility check PASS
signed  = -0.029999 [-0.727918, 0.585058] · direction consistency 55% (aligned)

REPORT = { μ_TSF 0.407878, CI95 [0.122543, 0.727918], volatility PASS }
```

Note the signed mean: **−0.03** against a magnitude of **0.41**. Half the states
are aligned and half anti-aligned, so the signed expectation cancels almost
exactly. This is why the reported estimate is `E[|TSF|]` and the signed figure
is kept as a separate diagnostic:

- **magnitude** — how much composite residual signal is present, in the
  manifold's dynamic range;
- **direction consistency** — the share of states agreeing with the majority
  sign. At **55%** the direction is a coin flip and the report says so in
  its own sentence: *"the magnitude is reportable, the direction is not."*

Estimating the signed mean instead would have produced μ ≈ −0.05 with an
interval spanning ±0.7, a Ψ of 15, and a confident "uncertainty dominates" — a
correct verdict on the wrong statistic.

---

## 4. What TSF is not

**It is not an amount of money.** The system holds no prices, balances or
holdings — that boundary is `LIVE_SYNC.md` §7 and it is enforced at the payload
level. TSF is a dimensionless index of composite residual signal.

Converting it to a currency requires a scale factor supplied by someone who does
have the price data. That conversion is an act of estimation by the operator,
not a measurement by the system, and every report says so:

> TSF is a dimensionless index in (−1, 1), not a currency amount. The system
> holds no price, balance or holdings data, so converting it to money requires
> an external scale factor that the operator — not the system — supplies.

A reader who wants "the magnitude of the actionable wealth" will find in this
module the magnitude of the *signal*. The difference between those two phrases
is the entire risk register.

---

## 5. Output contract

```jsonc
{
  "schema": "scalarverse.tsf/1",
  "available": true,
  "verdict": "ESTIMATE | UNCERTAINTY_DOMINATES",
  "mu": 0.407878,                      // E[|TSF|]
  "ci95": [0.122543, 0.727918],
  "halfWidth": 0.302687,
  "psi": 0.7421,
  "psiThreshold": 1.0,
  "volatilityCheck": "PASS",
  "muSigned": -0.029999,               // diagnostic: cancels across directions
  "ci95Signed": [-0.727918, 0.585058],
  "directionConsistency": 0.55,
  "majorityDirection": "aligned",
  "directionStable": false,
  "draws": 4000,
  "states": 40,
  "thresholds": { "minAbsRwd": 1.5, "minDcq": 0.35, "zScale": 2, "tau": 0.01 },
  "limiters": { "placement": 37, "confidence": 3 },
  "report": { "meanEstimate": 0.407878, "interval": [0.122543, 0.727918], "volatilityCheck": "PASS" }
}
```

`report` is the brief's requested three-field shape, assembled once so every
caller emits it identically.

---

## 6. Verification matrix

| check | where |
|---|---|
| TSF is signed, antisymmetric in the agreement term | `tests/run.mjs` |
| bounded in (−1,1) even at saturation | `tests/run.mjs` |
| ceiling bounds by √C, not by a post-hoc clip | `tests/run.mjs` |
| a zero in either magnitude term zeroes the index (no rescue) | `tests/run.mjs` |
| the binding term is identified | `tests/run.mjs` |
| geometric form keeps a typical state informative vs the product | `tests/run.mjs` |
| μ lies inside its own interval; magnitude interval never crosses zero | `tests/run.mjs` |
| same seed reproduces the interval exactly | `tests/run.mjs` |
| Ψ gate flips the verdict at both extremes, never the estimate | `tests/run.mjs` |
| refusal (not zero) when no state clears the informativeness bar | `tests/run.mjs` |
| the not-money caveat is present | `tests/run.mjs` |

Totals: **1577 assertions**, **SMOKE TEST PASSED**.
