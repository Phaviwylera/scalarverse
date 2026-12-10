# RADV — Deployment Vector & Fail-Safe Hierarchy

Status: implemented (`src/radv.js`, `--radv` CLI flag, worker `edfp` message
returns `brief`, UI panel). Companion specs: [`EDFP.md`](EDFP.md) (RWD and the
AHC), [`ODAL.md`](ODAL.md) (DCQ), [`MSE.md`](MSE.md) (Ω and LI).

This is the terminal output: one number, and a structured account of the case
where that number and the evidence disagree.

---

## 1. The vector

### 1.1 Specified form

```
RADV = w_RWD·SignedResidual + w_DCQ·DCQ − w_Topol·LI_Hybrid
```

### 1.2 Implemented form

```
RADV_raw = w_RWD·tanh(z/2) + w_DCQ·DCQ − w_Topol·LI_Hybrid
RADV     = min(RADV_raw, Σ gates)
```

Three changes, each forced by measurement:

**(1) Every term is normalized before weighting.**

| term | raw range | measured range | normalized |
|---|---|---|---|
| `SignedResidual` (z) | unbounded | 0–4, occasionally 12+ | `tanh(z/2) ∈ (−1,1)` |
| `DCQ` | [0,1] | 0.10–0.90 | already bounded |
| `LI_Hybrid` | [0,1] | 0.35–0.45 | already bounded |

In the specified form the z-score is *not* on the same scale as the other two:
at the brief's own weights, a z of 3 contributes 1.35 while DCQ and topology
together contribute under 0.4. The sum is a z-score with a rounding error. At
z = 12 it is 5.4 versus 0.39 — the other terms are noise.

`tanh(z/2)` maps z = 2 → 0.76 and z = 4 → 0.96, so the vector discriminates
across the range the fusion actually produces and stops discriminating past
~4σ. That is deliberate: an unbounded term lets one noisy window outvote every
other consideration in the system.

**(2) Weights are shares of one unit.** Scaling all three weights by 10 must not
change the output; `resolveWeights()` enforces this and reports every change.

**(3) Weights may be dialed, but they are not a licence.** A linear sum with
adjustable weights reproduces exactly the failure the HPA demonstrated: an
impressive number on an unsupported finding. The weights act **under a gate**.

### 1.3 Recommended initial weights

The brief asks for weights "maximizing the product RWD × DCQ". For two factors
with a fixed sum, the product is maximized at equality — an asymmetry multiplies
the smaller factor by less than the larger one gains. That gives the brief's own
50/50 across the two named factors, which is what ships:

```
w_RWD = 0.45   w_DCQ = 0.45   w_Topol = 0.10
```

The topology term is held small for two structural reasons, not aesthetic ones:

- **`LI_Hybrid` is high for dense-core points** — the ordinary interior. The
  boundary the framework studies lives at *low* LI. A heavy `w_Topol` would
  steer the vector away from the thing being studied. (`EDFP.md` §1.4.)
- After fusion, `LI_Hybrid` is a re-weighted version of the same field RWD is
  computed from, so a large `w_Topol` double-counts the model's own prior.

The sign is negative, as specified. Read literally, `−w·LI` penalizes proximity
to the core, which points the vector *away* from the ordinary interior and
toward the boundary — the correct direction, at a magnitude too small to
dominate.

### 1.4 Weight ceilings

| parameter | ceiling | why |
|---|---|---|
| `w_rwd`, `w_dcq` | 70% of the vector | one term must not swallow the others |
| `rwdContribution` | 0.45 | `w_RWD` at tanh saturation |
| `dcqContribution` | 0.45 | — |
| `topolPenalty` | 0.10 | — |

The 70% ceiling is applied by **water-filling**, not by clamping. Clamping and
then re-normalizing undoes the clamp: dividing a capped share by a smaller total
pushes it back over. Offending terms are pinned, and the remaining budget is
shared among the others.

Requesting `w = (10, 0, 0)` therefore yields `(0.70, 0.15, 0.15)`, with the
adjustment reported in `weightResolution.notes`. A silently clamped weight is a
lie about what the number means.

### 1.5 Sign convention — and the blind spot in the specified one

As specified, the vector is **maximized by alignment** (`z > 0`): the world
confirming the model. `EDFP.md` §2.2 established that this is the *least
informative* direction the fusion can report, because the model already assumed
it. Anti-alignment — informational debt — scores **negative**.

Both conventions ship, declared in `signConvention`:

| convention | anti-alignment scores | reading |
|---|---|---|
| `as-specified` (default) | negative | "the vector points where the world agrees" |
| `information` | positive | "the vector points where the world disagrees" |

The default follows the brief. The `signNote` on every vector states the blind
spot explicitly rather than leaving it to be discovered.

### 1.6 Gates

The band is derived from the **gates first and the number second**, because a
capped vector that rounds into "WATCH" contradicts its own headline.

| gate | cap | condition |
|---|---|---|
| no RWD | 0 | the vector has only one live term |
| RWD not significant | 0.30 | the market term is inside its own null |
| DCQ band not supported/directional | 0.10 | the finding did not survive |
| each inherited ODAL cap | `cap − 0.2` | C2, null verdict, LOCKED, underpowered |

All applicable gates are reported, not just the binding one.

| band | threshold |
|---|---|
| DEPLOY | ≥ 0.55 |
| STAGE | ≥ 0.30 |
| WATCH | ≥ 0.10 |
| STAND DOWN | < 0.10 **or any gate fires** |

### 1.7 Measured

`node src/atf-cli.js --n 3000 --mass 100 --radv`:

```
weights rwd 0.45 · dcq 0.45 · topol 0.10 (as-specified)
terms: rwd +0.4038 · dcq +0.1919 · topol -0.0396 → raw 0.5561
gate ≤ 0.10: The DCQ band is "Fragile", which does not endorse acting on this run.
RADV 0.10 — STAND DOWN
(the literal brief form would read 1.4648; it is dominated by the z-score
 and is not comparable across runs)
```

The raw term sits at 0.56, i.e. "STAGE" by the arithmetic and "STAND DOWN" by
the evidence. The gap between those two readings is the deliverable.

---

## 2. The Fail-Safe Hierarchy

### 2.1 The three mandated parts

When the AHC and the DCQ disagree, the output is a fixed-shape narrative:

| # | part | heading | content |
|---|---|---|---|
| 1 | **Best predictive signal** | RWD direction | the signed residual, its p, and which way it points |
| 2 | **Highest confidence ceiling** | DCQ | the score, its band, and the conditions that capped it |
| 3 | **Structural failure point** | mode | which limitation produced the gap, and what would resolve it |

Part 3 additionally carries `primaryInsight`: the conflict itself, promoted to
the actionable item. The brief's requirement — that the conflict *be* the
insight — is satisfied by stating what would close the gap rather than by
issuing an instruction.

### 2.2 The failure modes are diagnosed, not templated

```
diagnoseFailureMode({ executive, rwd, fusion, chain })
```

evaluation order, most specific first:

| mode | condition | means | resolves by |
|---|---|---|---|
| `NO_SIGNAL` | no RWD, or not significant | the streams did not move the field beyond their null | a window with actual activity — *not* a defect of the model |
| `AHC_FRICTION` | chain ran, blocked, DCQ unendorsed | the chain produced output the rigorous gate will not carry | raising power until the band endorses, not loosening the gate |
| `FROZEN_TOPOLOGY` | RWD significant but reordering ≈ 0 | external data reweights a frozen family of shapes | letting observed statistics move cluster centers (`adapter.js:applyAggregates`) |
| `NONE` | both sides agree | no conflict | nothing — this is the case the pipeline exists to produce |

Two runs with different failures produce different part-3 text; this is
asserted in `tests/run.mjs` rather than left to inspection.

`NO_SIGNAL` is deliberately separated from the structural failures. An empty
window is not a defect, and reporting it as one would train the operator to
mistrust a working detector.

### 2.3 Measured narrative

```
[FAIL-SAFE] three-part narrative · AHC friction
1. Best predictive signal — RWD direction = 2.917
   External activity aligns with the model's mass (RWD 2.92, p 0.0035).
   Alignment confirms the interior — the least informative direction.
2. Highest confidence ceiling — DCQ = 0.4265
   Capped at 43/100 (Fragile). This is the ceiling on how much of the signal
   above may be acted on — not a modifier of it.
3. Structural failure point — AHC friction
   The hypothesis chain produced output that the rigorous gate will not carry.
   It resolves by: Raising power (more sample mass) until the DCQ band endorses.

PRIMARY INSIGHT: The conflict is the finding: a real external signal (aligned)
meets a confidence ceiling of 43/100 through AHC friction. Acting on the signal
alone would repeat the optimistic-proxy error the HPA already demonstrated;
discarding it would hide a measured deviation. The primary actionable insight is
therefore not "trade" or "wait" — it is "Raising power until the DCQ band
endorses, rather than loosening the gate."
```

---

## 3. Boundary

Every brief, vector and narrative carries `whatThisDoesNotMean`:

> ✕ It is not a position size, a leverage recommendation, or a price target.
> ✕ It does not predict returns, and a high vector is not a probability of profit.
> ✕ Weights are an operator preference over the model's state, not a claim that any state is profitable.
> ✕ It is not financial advice; nothing here should move funds.

The vector orders the model's own state. It does not carry information about an
asset, and no weighting can produce a DEPLOY band while the evidence gates are
closed — asserted for every weight triple tested, including `(10, 0, 0)`.

---

## 4. Verification matrix

| Check | Where |
|---|---|
| normalization bounds, missing residual stays missing | `tests/run.mjs` |
| literal form explodes with z; bounded form does not | `tests/run.mjs` |
| weights are shares of one unit (scaling is a no-op) | `tests/run.mjs` |
| 70% ceiling enforced by water-filling, and reported | `tests/run.mjs` |
| negative / non-numeric / all-zero weights refused | `tests/run.mjs` |
| clean run reaches DEPLOY/STAGE; every gate caps | `tests/run.mjs` |
| band follows gates, not the rounded number | `tests/run.mjs` |
| no weight triple produces DEPLOY on an unendorsed run | `tests/run.mjs` + `tests/smoke.mjs` |
| sign convention is declared and both variants work | `tests/run.mjs` |
| all four failure modes diagnosed, each with distinct text | `tests/run.mjs` |
| three parts present, in order, carrying actual values | `tests/run.mjs` |
| primary insight names what would close the gap | `tests/run.mjs` |
| worker returns the brief; `radv:false` suppresses it | `tests/run.mjs` |
| UI renders vector, band, clamp notices, all three parts | `tests/smoke.mjs` |

Totals: **1365 assertions**, **SMOKE TEST PASSED**.
