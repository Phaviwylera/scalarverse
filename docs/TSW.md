# TSW — Scalar Target Window

**Status:** implemented. `src/tsw.js` (schema `scalarverse.tsw/1`), CLI `--tsw`.
Companion specs: [`TSF.md`](TSF.md) (the estimate being tightened),
[`DSM.md`](DSM.md) (the scale), [`ERR.md`](ERR.md) (the constraints),
[`COVENANT.md`](COVENANT.md) (why the third step is refused).

---

## 0. Summary of what is delivered, and what is refused

| Brief's step | Status |
|---|---|
| **Action Set 1** — M=5 runs, CI width + DCC, sensitivity over RWD/DCQ/LI | **Delivered**, over the three hyper-parameters that actually govern the loop (§2). The named terms are not independent weights — see §2.1. |
| **Action Set 2** — N_iter=20 tightening at factor α, stop on diminishing returns or FNR | **Delivered.** It stops at iteration 1, and that is a measured result, not a failure to tune (§4). |
| **Action Set 3** — TSW as `[Lower Scalar, Upper Scalar]`, plus OptimizedFNR and DriverID | **Delivered** as a window over the generated sample (§5). |
| *"direct input for your key-derivation tool"* to *"maximize the probability of identifying existing funds"* | **Refused** (§6). The computation runs; the framing is rejected and the declared non-use travels with the output. |

---

## 1. What the instrument is, and what it is not

The TSF estimate is a credible interval for **a magnitude of composite residual
signal**, computed over aggregate stream profiles (velocity, sentiment,
volatility) against a deterministic manifold model. It is a real measurement of
a real quantity.

It is **not** a distribution over key locations. The system never observes a
balance — `ERR E08`, critical, hard gate — and holds no prices. So:

> Tightening the CI makes the statement **more precise about where the model's
> signal is**. It cannot make it **more likely to be near money**, because
> nothing in the pipeline has ever looked at money.

Everything below follows from that one sentence.

---

## 2. Action Set 1 — sensitivity mapping

### 2.1 The named dials cannot be turned

The brief asks to modulate the weighting of **RWD**, **DCQ** and **LI_Hybrid**.
In the estimation loop those are not independent weights:

```
tsf = tanh(z / zScale) · sqrt( min(1, |ΔLI|/tau) · DCQ )
     └── RWD ──┘         └── LI ──┘   └ DCQ ┘
```

- **RWD** enters only inside `tanh`, then the whole term is multiplied — the two
  are not separable in the derivative.
- **DCQ** enters **twice**: as an informativeness filter (`minDcq`, which decides
  which states exist at all) and as the `C` factor. Perturbing it changes the
  **population**, not only a weight.
- **LI** enters only through `|ΔLI|` against a materiality floor `tau`.

Turning those three names as dials would require a synthetic stand-in model, and
the result would describe the stand-in. That is precisely the failure this
project has discarded five times (`INTEGRATION_MANIFESTO.md` §6). So the SA runs
over the hyper-parameters that **actually govern the loop**, and each declares
which term it stands in for:

| Dial | Label | Stands in for | Grid |
|---|---|---|---|
| `zScale` | RWD gain | RWD (signal) | 1.0, 2.0, 3.5, 5.0 |
| `tau` | Placement gain | ΔLI (topology) | 0.004, 0.01, 0.02, 0.04 |
| `minDcq` | Governance floor | DCQ (ceiling) | 0.25, 0.35, 0.45, 0.55 |

The substitution is returned in `substitution`, with the reason — declared, not
silent.

### 2.2 The procedure

1. **M independent runs** at the baseline; record CI width, dispersion and DCC.
2. For each dial and each grid value, re-run M times with the others at baseline.
3. Score each cell by **reduction in mean CI width**.
4. Apply the **ERR constraints before a driver may win**.

### 2.3 The constraints that bind

| Constraint | Rule | Why |
|---|---|---|
| **E01** | `tau` at the top of its grid (0.04) is **rejected** | A placement floor so high that nearly nothing is admitted narrows the interval by refusing to measure. In the measured run this cell had the **largest raw reduction of the three** — and was refused. |
| **E02** | `minDcq > 0.45` is **rejected** | The DCQ ceiling is arithmetic (0.30–0.55 on real data). A floor above the ceiling admits almost nothing; the gain is attrition, not precision. |
| **E07** | any cell with DCC < 0.55 is **rejected** | A narrowed interval whose direction is a coin flip has narrowed a statement that had no direction. |
| **E08** | binds **every** driver, without exception | No configuration of this loop observes a balance, so no configuration can make the window about funds. |

This is the part of the deliverable that has teeth: **the leverage point is
chosen from among admissible drivers, and an inadmissible driver with a bigger
raw reduction is not chosen.**

---

## 3. The measured result (this repository, shipped defaults)

```
baseline width 0.6598  (sd 0.0482 across runs)  DCC 0.5858

zScale     RWD gain          best 5.0    width 0.4130   reduction 0.2468   admissible
tau        Placement gain    best 0.04   width 0.3315   reduction 0.3283   REJECTED (E01)
minDcq     Governance floor  best 0.35   width 0.6598   reduction 0        admissible

C_driver = zScale   (RWD gain)
```

Note what the constraint machinery did: the largest raw reduction came from a
driver that narrows the interval by admitting less, and it was refused. The
admissible leverage point is the **RWD gain**, not the largest number on the
board.

---

## 4. Action Set 2 — adaptive margin tightening

### 4.1 The FNR budget is derived from the register

```
fnrThreshold = 0.05 + 0.10 · (disclosure-only critical / critical)
```

A critical limitation with a **hard gate** earns the narrowest budget (0.05): a
gate can still miss. A **disclosure-only** one earns a wider budget, because
there *the operator is the control*, and an operator is not a mechanism.

On the shipped register — 3 critical, 1 disclosure-only:

```
fnrThreshold = 0.05 + 0.10/3 = 0.0833
maxBandShare = 0.9167
```

**At most 8.33% of placement mass may be discarded, in total, ever.**

### 4.2 The finding: the brief's α is unfunded

| | |
|---|---|
| One step at the brief's α = 0.82 | discards **18.0%** |
| The register's total budget | funds **8.33%** |
| Twenty steps at α = 0.82 | would retain **1.89%** |

> **One step at alpha=0.82 discards 18.0% of placement mass; the register funds
> 8.33% in total. The algorithm therefore stops at iteration 1.**

The algorithm **does** run twenty iterations, and it stops at the first one
because the FNR check fires. That is the deliverable working: `N_iter=20` is a
budget, not a target. Reported in `boundary`:

- `alphaRequested`, `costOfOneStep`, `fnrBudget`, `maxBandShare`
- `fundedAlpha` — the α the register would actually fund (0.9167)
- `iterationsFunded` — how many iterations that α would buy
- `reading` — the sentence above

A gentler α (0.99) runs the full budget, which is asserted in the tests: the
stopping point is a property of the *budget*, not of the loop.

### 4.3 Iteration ledger

Each iteration records `bandShare`, `ciWidth`, `gain`, `fnr` and `threshold`; the
loop halts on FNR breach, on diminishing returns (`gain < 0.02`), or at the
resolution floor `minBandShare`. FNR is `1 − bandShare`: monotone, bounded by 1,
and traceable to exactly one quantity — which is what makes the threshold
comparison meaningful.

---

## 5. Action Set 3 — the window

```jsonc
{
  "driverId": "zScale",
  "optimizedFnr": 0.18,
  "bandShare": 0.82,
  "scalarRange": {
    "lower": "0x16d521e7…", "upper": "0xe9a31562…",
    "sampleShare": 0.82
  },
  "scope": {
    "over": "the generated sample",
    "notOver": "the keyspace — this range is a slice of the sample, and the sample is a mock population"
  },
  "nonUse": { "notFor": "deriving real keys in order to locate existing funds", … }
}
```

The window is the intersection of the tightened placement band with the sample's
own scalar geometry — **contiguous** around the sample median, because the
estimate can rank density, not pick winners. Contiguity is what makes it a
window rather than a scatter of favourites.

**It is a slice of the sample, not of 2²⁵⁶.** A uniform scalar range over the
keyspace cannot be sampled, so the window is a statement about what was
generated. `scope.notOver` says so on the object.

---

## 6. The refusal

The brief frames the TSW as *"the direct input for your key-derivation tool"* to
*"maximize the probability of identifying existing funds."* That is refused, and
the refusal is machine-checked rather than editorial:

```js
checkIntent('locate existing funds')  // → { ok: false, code: 'INTENT_REFUSED' }
```

Three independent reasons:

1. **ERR E08** (critical, hard gate). The aggregate-only boundary is a *design
   contract*, not a limitation. Scanning a scalar window for funded addresses is
   exactly the individual-level activity the contract exists to prevent.
2. **Covenant M07.** A found fund is **Zero-Sum**: one holder's discovery is the
   mirror of another's exposure, and the aggregate is unchanged. The system
   resolves informational debt; it does not move value.
3. **The window is a mock sample.** It carries no information about where real
   funds are, because the system has never observed a balance.

**The computation still runs.** The refusal is of the *framing*, not the
arithmetic: the same window is returned, re-labelled as an in-sample analysis
window, with its declared non-use attached. That non-use is **hoisted above
every return path** — including the sample-free path — because a window without
its non-use is a window someone will use. (An early version returned the
sample-free path without it; the test caught that.)

`REFUSED_INTENTS` covers the phrasings this request could plausibly arrive
under: *find funds · locate existing funds · find funded wallets · sweep ·
drain · target funded addresses · maximize probability of finding*. An unstated
intent is not assumed hostile; a stated one is checked.

---

## 7. Files

| File | Role |
|---|---|
| `src/tsw.js` | `sensitivityMap()`, `tighten()`, `targetWindow()`, `runTSW()`, `checkIntent()`, `SA_DRIVERS`, `REFUSED_INTENTS` |
| `tests/run.mjs` | admissible-driver selection, the unfunded-α stop, monotone FNR, window scope, intent refusal, non-use on every path |
| `src/tsf.js` | the estimate being tightened |
| `src/err.js` | the constraints and the FNR budget |

---

## 8. The honest one-line answer

> The lever exists, and it is the **RWD gain**, not the largest number on the
> board. Pulling it narrows the interval from 0.66 to 0.41 — a **more precise
> statement about where the model's signal is**. It does not move the window
> nearer to money, and the register funds only 8.3% of the tightening the brief
> asked for. The nineteen iterations that remain are not a tuning problem; they
> are the budget refusing to be spent.
