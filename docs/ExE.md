# ExE and ND — The Extrapolation Envelope and the Novelty Detector

**Status:** implemented. `src/exe.js` (schema `scalarverse.exe/1`, `scalarverse.nd/1`),
CLI `--l5`. Artefact: [`examples/exe.json`](../examples/exe.json).
Reads: [`TSF`](TSF.md), [`TSW`](TSW.md), [`FTX`](FTX.md), [`DAM`](DAM.md),
[`TCA`](TCA.md), and the negative space in [`SCT`](SCT.md).

---

## 1. What changes at L5, and what must not

Every layer before this one evaluated a **state**: this run, this window, this
register, this mandate, this view. The trajectory was never a first-class object,
so the system could say what is true now and not what is about to be. L5 makes the
trajectory an object.

That is the first genuinely dangerous thing the repository has done. A forecast is
the first artefact here whose subject is not a record, and a system that
forecasts is one adjective away from promising. So the layer is built with the
same move as every other: it produces the capability **and** the machinery that
can withdraw it, and the withdrawal is a gate rather than a disclaimer.

The claim, stated once:

> **The system projects a one-cycle trajectory using its own recorded states as
> the reference class, and it withdraws the projection whenever that class cannot
> support it. It forecasts its measurements, never the world.**

### Why a reference-class forecast is permissible where a model would not be

The obvious design is to fit the history and let the model project. That forecast
would be a claim about the world — and the negative space (N1) says the system has
no warrant for one: no intervention, no control arm, no identified mechanism. It
would be the first artefact in the product with nothing behind it.

The design here is narrower and is defensible precisely because it is narrower.
The projection is made **of the system's own past states**, so:

- its error is **measurable** — it is estimated by leaving each cycle out;
- its failure is **falsifiable** — the next measurement either lands in the band
  or does not, and the record says which;
- its scope is **declared** — `REFERENCE_CLASS` names the three things it
  forecasts and the four it refuses, by negative-space id.

A forecast made of a model of the world has none of those properties. A forecast
made of a reference class has all of them, and pays for them by being weaker.

---

## 2. Action Set 1 — the dual vector

$$\text{ExE} = \left(\text{Vector}_{Slope},\ \text{Vector}_{Shear}\right)$$

`buildExE()` returns it; `verifyExE()` checks it; `EXE_DEFAULTS` holds every
threshold it uses and `ND_DEFAULTS` holds the detector's.

Two independent failure modes of a state space, and the envelope exists only when
both are admissible.

### 2.1 Vector_Slope — the rate of expected change in μ_TSF

Input: the ordered series of measured magnitudes $y_1,\dots,y_n$ from $n$
recorded cycles.

| Quantity | Definition |
|---|---|
| **Slope** | ordinary least squares of $y$ on its index, in TSF per cycle (`olsSlope()`) |
| **Level at end** | the fitted value at the last observed index |
| **Projection** | $\hat{y}_{n+1} = \text{level} + \hat{\beta} \cdot h$, with $h = 1$ (`vectorSlope()`) |
| **Band** | $\hat{y}_{n+1} \pm 1.96\,\hat{\sigma}_{LOO}\sqrt{1+h}\cdot\sqrt{\tfrac{1+\rho}{1-\rho}}$ |

**Why the error is the leave-one-out error** (`looResiduals()`). The in-sample residual of a fitted
line measures how well the line describes the points *that set it*. A forecast's
error is the error on a point the line has never seen, and on a perfect trend the
in-sample error is exactly zero while the leave-one-out error is not — the first
point of a trend is only predictable in hindsight. The suite asserts both
numbers on the same series, because the difference is the whole point.

**Why one cycle.** Two cycles forward doubles the extrapolation and squares the
assumption. The horizon is exported (`EXE_DEFAULTS.horizonCycles`) and pinned.

#### The four refusals

Every one is conjunctive: a single failure suppresses the projection entirely. A
refused vector still **describes** the series — slope, trend share, events, all of
it — because "this series cannot be projected" is a result, not an error.

| Check | Fails when | Why that is a refusal |
|---|---|---|
| **cycles** | $n < 4$ | a slope through three points has one degree of freedom for its error, and the band would be an artefact of the sample size |
| **stationarity** | trend share $< 0.5$ | the share of variance the trend explains. Below it, a level shift describes the series at least as well as a trajectory |
| **no level shift** | one step $> 0.7$ of the movement | a step has a *large projection onto a line* and can pass stationarity — the trend share alone would have licensed it. This check is why the projection of `[0.30, 0.30, 0.30, 0.60]` is refused |
| **autocorrelation** | corrected $\rho > 0.5$ | consecutive cycles carrying each other's error inflates the true error and makes the band a fiction |

The autocorrelation gate is **one-sided**, and that is a correctness property
rather than a preference. Positive autocorrelation inflates a forecast's error;
negative autocorrelation *deflates* it, so the band is conservative. A two-sided
gate would refuse exactly when the projection is safest.

**The bias correction.** Residuals about a *fitted* line are not free: least
squares imposes $\sum r_i = 0$ and $\sum i\,r_i = 0$, which forces their
first-order serial correlation negative even for white noise. The bias is about
$-(1+2\rho)/n$, so at the sample sizes this module sees it is between −0.17 and
−0.33 — the same order as the floor it is compared to. Ignoring it would make the
gate systematically **lenient**, which is the wrong direction. `correctSerialBias()`
applies $\rho + (1+2\rho)/n$ once, exports the raw value alongside, and the tests
show the raw value of an accelerating series is unremarkable while the corrected
value is not.

### 2.2 Vector_Shear — how fast the failure landscape moves

"Are the failure modes evolving" has a precise reading: the FTX landscape is a
**set** of active deficits, and a set changes by an entry (an incident) or a
leaving (a repair).

| Quantity | Definition |
|---|---|
| **Incidence vector** | per cycle, the count of active deficits in each of the five classes (`REFERENCE_CLASS` names what the pair forecasts) |
| **Shear** | mean over transitions of $\tfrac{1}{2}\,\lVert v_t - v_{t-1}\rVert_1 / 5$ (`vectorShear()`) |
| **Events** | each membership change, classified `entered` or `left` and named by register id |
| **Refusal** | shear $> 0.5$ per cycle — membership is moving faster than the register can characterise it, and a class that changes every cycle is not a class |

The normalisation by class count puts a five-class landscape and a two-class one
on one scale, so a shear of 0.1 means the same thing in both.

The class of each register entry is read from `buildTaxonomy()`, **not** copied
here — `buildExE()` assembles the pair: a deficit that moves between classes must move the shear with it, and a
second copy of the mapping would not.

### 2.3 The meet

```js
defined = slope.admissible && shear.admissible
```

A good shear does not carry a refused slope into a "defined" envelope, for the
same reason no other layer in this repository averages: three good inputs and one
fatal one must not read as "fine". When either vector is refused, the envelope is
undefined and the contract is unmodified — L5's entire output is the refusal.

---

## 3. Action Set 2 — the Novelty Detector

The detector answers one question (`noveltyDetector()`): **is this state covered by the reference
class?** It does not answer *what the state means*, and it does not answer *is the
state real*.

| Status | Condition | Interpretation |
|---|---|---|
| `insufficient` | no admissible envelope, or no measured state | novelty is a relation to an envelope; with none there is no distance, and the module says so rather than defaulting to "normal" |
| `inside` | within 1σ of the projection, inside the observed history | covered |
| `edge` | in-envelope but within 1σ of its boundary, **or** outside every value the reference class has recorded | in-envelope, **unverified** |
| `novel` | beyond 3σ of the projection | not covered |

The `edge` state exists for the in-band extrapolation: a state can sit inside the
projection band while lying outside every value the class has ever observed. That
is still something never seen, and reporting it as `inside` would be the
interface reading "predicted" for a value the model has never met. The verifier
rejects exactly that confusion.

### Two directions, both fired

The detector fires **below** the envelope as readily as above it. A state better
than predicted is not a bullish signal; it is evidence that the envelope is
wrong, and an envelope that is wrong cannot certify anything. The test asserts a
firing at −5.7σ with the same severity as one at +9σ.

### The refusal

Every non-covered state carries the sentence, in the data:

> A novelty signal cannot distinguish an emergent event from a broken instrument,
> an instrument that has been re-scaled, or a reference class that was always too
> small. It says only that the state is not covered — never that it is real, and
> never what it means.

`verifyND()` enforces that this sentence travels with every non-covered state.

This is the deepest limit in the layer. A novelty *signal* is a coverage failure.
Calling it a discovery is the exact error that a forecasting engine is most
tempted into and least able to detect, because the state it fails on is by
definition the one for which it has no evidence either way.

That is why a fired event escalates to **T2** and why a re-run is not a
disposition: re-running the same configuration reproduces the same non-coverage.
Someone has to rule on whether the state was new or the instrument was broken, and
a machine cannot make that ruling.

---

## 4. Action Set 3 — integration into the warranty

The brief asks that ExE and ND **modify the operational contract** (`modifyContract()`), not merely
appear in a report. The modification is deliberately narrow, because a forecast is
the weakest artefact here and the easiest to sell.

| | Obligation | Window |
|---|---|---|
| **O-PROJ-1** | S2 issues the projection with its band and its calibration record, or declines it (`verifyModifiedContract()`) | 72h |
| **O-PROJ-2** | S1 receives the observed state and **no forecast** — stated explicitly, because an absence that is not stated is assumed away | 24h |
| **O-ND-1** | a fired detector owes a T2 **disposition**, which may not be a re-run | 72h |

The projection is sold at S2 because it is a **judgment about what the next cycle
will carry**, not an instrument reading — and S1's remit is the instrument's
account of its own limits.

### The fifth breach kind

```
B5  PROJECTION_MISSED
    detection: an issued projection past its 72h window with no calibration record
    remedy:    the projection and the observed value are re-issued together as a
               calibration record, with the residual between them published
```

The remedy is a **record**, never a cost. Making a missed forecast expensive is
how a forecaster learns to forecast less boldly, and a forecaster that forecasts
less boldly is the failure this breach exists to detect. The verifier rejects a
remedy that prices the miss and rejects a remedy that owes no record.

### The structural rule

> A projection changes who must answer and how fast. It never changes what the
> system will do, and it never converts a projection into a promise.

And the standing that keeps the layer honest in the other direction:

> An inadmissible envelope issues **no obligation**. The system does not owe a
> disposition for a forecast it declined to make. Refusal is not delivery, and it
> is not billed as one.

A contract that charged for a refused forecast would make refusal expensive, and a
refusal that is expensive is a refusal that stops happening. `PROJECTION_BREACH` is
the fifth breach kind, and `EXE_CONTRACT` carries the rest of the standing.

---

## 5. The reference class, and the design guard

A projection is meaningful only over cycles drawn from **one design**. A history
whose cycles were configured differently is not a time series, it is an anthology,
and a slope through it describes the configuration changes rather than the signal.

So every cycle carries a `design` string and `compareDesign()` refuses a mixed or
mismatched class. `withDesignCheck()` applies that comparison, `verifyExE()` and
`verifyND()` are the gates, `buildL5()` assembles the layer, and `l5Brief()`
renders it. The guard is separate from `buildExE` so the mathematical object
stays a pure function of the history; `withDesignCheck()` applies it where the
current run is known.

Two consequences worth stating plainly:

- **The CLI's `--cycles N` mode varies one thing only.** It holds the state count,
  draws and overlay fixed and varies the sample seed. Getting this right required
  a real fix: `buildKGS` never plumbed a seed into either estimator, so every
  "cycle" was bit-identical and the first live series was a flat line. The
  defaults are unchanged, so every pre-existing call is bit-identical too.
- **A degenerate series is refused, not projected.** Four identical cycles give a
  zero-width band, which is a claim of certainty that four identical cycles cannot
  support. `estimable` requires a non-zero residual scale.

### What it forecasts, and what it refuses

| Forecasts | Does not forecast |
|---|---|
| the rate of change of a measured index over recorded runs | **N1** — the effect of an action on the next cycle |
| the rate of change of the active-deficit set over recorded runs | **N4** — why the series moves as it does |
| whether a new state lies inside or outside the band those two imply | **N5** — anything about any individual holder or position |
| | **N2** — how publishing the projection changes the series |

---

## 6. Effect on the exit condition

A forecasting layer is the one addition that could end the exit condition, because
a system that predicts can always be refined toward predicting more. Two things
changed in [`docs/SCT.md`](SCT.md), and both are additions rather than rewordings:

- **A6** joins the foundation: *a projection is never a promise*. Anchored because
  converting a projection into a commitment retroactively re-interprets the
  archive of past forecasts as promises nobody made — and it fails only after the
  fact, which is the direction that matters.
- **EC9** joins the criteria: *every projection is withdrawable and bounded*. It
  measures the envelope's own withdrawal on a level shift, and that the contract it
  produces carries obligations and none of them a promise.

**Saturated: 9/9.** The verifier now also fails a foundation that protects the
measurements without protecting the forecasts.

---

## 7. Verification

| Check | Failure it prevents |
|---|---|
| an inadmissible vector carries no projection | a number that reads as a forecast the checks refused |
| an inadmissible vector states why | a refusal that is a bug report |
| an admissible vector carries its bound | a projection without its exclusions |
| `defined` iff both vectors are admissible | the meet degenerating into a mean |
| the band uses leave-one-out error | a forecast quoting its own in-sample fit |
| the autocorrelation gate is one-sided | refusing when the band is conservative |
| the bias correction is applied and the raw value kept | a lenient gate, and a silent adjustment |
| a level shift is refused despite a high trend share | a step read as a trajectory |
| a zero-width band is refused | certainty inferred from identical cycles |
| a mixed design is refused | a slope through configuration changes |
| `novel` requires a firing; a firing requires `novel` | the detector's two states disagreeing |
| every non-covered state carries the refusal | a coverage failure read as a finding |
| an in-band state outside the history is `edge` | "predicted" for a value never seen |
| the contract owes a record, not a cost | a forecast made expensive, hence timid |
| a novelty disposition is not a re-run | re-running a configuration that will not cover the state |
| no obligation without an issued projection | billing for a refusal |

---

## 8. CLI

```bash
node src/atf-cli.js --l5 --series 0.402,0.418,0.431,0.437,0.451
node src/atf-cli.js --l5 --series 0.402,0.418,0.431,0.437,0.451 --state-mu 0.60   # fires the detector
node src/atf-cli.js --l5 --cycles 6 --sample 120          # a live reference class, one design, six seeds
node src/atf-cli.js --l5 --history a.json,b.json          # recorded graphs
node src/atf-cli.js --l5 --write --series 0.402,0.418,0.431,0.437,0.451 > exe.json   # exit 3 on failure
```

`--state-mu` matters: without it the detector is asked about the last member of the
reference class it was fitted on, which is a **check** rather than a **test**. The
suite's detector cases all pass a state that was not in the series.

---

## 9. Files

| File | Role |
|---|---|
| `src/exe.js` | `vectorSlope()`, `vectorShear()`, `buildExE()`, `verifyExE()`, `noveltyDetector()`, `verifyND()`, `modifyContract()`, `verifyModifiedContract()`, `compareDesign()`, `olsSlope()`, `looResiduals()`, `correctSerialBias()`, `buildL5()`, `l5Brief()` |
| `examples/exe.json` | the verified envelope, detector and modified contract |
| `src/kgs.js` | accepts `opts.seed` and `opts.sampleSeed`; both default to the module defaults, so existing runs are unchanged |
| `src/sct.js` | A6 and EC9 |
| `tests/run.mjs` | the four slope refusals, the shear, the meet, the detector's four states, the contract, the design guard |

---

## 10. The last thing worth saying

The system can now say something it could not say before: *this is where the
measurement is going, on this evidence, until the evidence stops supporting it.*

That sentence is worth exactly as much as its willingness to be withdrawn, and the
withdrawal is not a caveat at the end of it — it is a gate that runs first, a
breach kind that records when it should have run and did not, and an axiom that
says the one thing this artefact may never become. The system moved from
evaluating a state to generating a trajectory, and the trajectory arrives with the
conditions of its own disproof attached. That is what makes it a forecast rather
than a promise.
