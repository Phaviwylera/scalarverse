# STL, RAM and SFH — The Strategic Bridge

**Status:** implemented. `src/stl.js` (schemas `scalarverse.stl/1`,
`scalarverse.ram/1`, `scalarverse.sfh/1`), CLI `--stl`.
Artefact: [`examples/stl.json`](../examples/stl.json).
Reads: [`ExE`](ExE.md) (the envelope and the detector), [`FTX`](FTX.md) and
[`DAM`](DAM.md) (the qualitative risk), [`FLIP`](FLIP.md) (where a re-declaration
is ratified), [`TCA`](TCA.md) (who owes what), and [`AM`](AM.md) (the three
domains the capabilities derive from).

---

## 1. What this layer is for, and the three things it may not do

L5 produces a dual vector and a novelty signal. A decision-maker cannot act on a
vector. They act on a **mode**, spend **capacity**, and — if the action works —
they expect the system to have learned something.

That expectation is where a forecasting system usually stops being honest, so
this layer refuses three things explicitly, and each refusal is a test.

### 1.1 It refuses to compare two vectors in different units

The brief asks for a rule set keyed on whether **Slope dominates Shear**. Slope is
in **TSF per cycle**. Shear is in **share of landscape per cycle**. One is not
larger than the other in any meaningful sense; the comparison as written is
dimensionally empty, and a decision rule built on it would be a rule that fires
according to which quantity happened to be measured in bigger numbers.

What *is* comparable is each vector's distance from **its own resolution**:

| | Ratio | Reads as |
|---|---|---|---|
|---|---|---|
| **momentum** | $\lvert \text{slope}\rvert / \hat{\sigma}_{proj}$ | how many units of the projection's own error the signal moved per cycle |
| **turbulence** | $\text{shear} / \text{shearFloor}$ | how close the failure landscape is to being indescribable |

Both are dimensionless and mean the same thing at any scale. The substitution is
exported as data, `DIMENSIONAL_NOTE`, and the layer states its own limit:

> It is not a significance test. Momentum above the floor says the movement
> exceeds the projection's error; it does not say the movement is real, caused,
> or persistent.

### 1.2 It refuses to invent a mode when no envelope exists

"Slope dominates shear" presupposes both were computed. When either vector was
refused there is no comparison, and the layer resolves to **`0 UNLICENSED`** — a
fourth state, and the only one in which the interface says nothing about what to
do.

This is the most important state in the document, because the error it prevents
is a one-word error. **"No projection" and "volatile projection" demand opposite
behaviours**, and a decision-maker who reads the first as the second will start
manoeuvring against a forecast that was never made. The test asserts that the
unlicensed state does not contain the words *manoeuvre*, *volatile* or any
instruction to move.

### 1.3 It refuses to let a successful action improve the forecast

See §4. It is the whole of SFH.

---

## 2. Action Set 1 — the Strategic Triangulation Layer

### The modes (`MODES`, and `UNLICENSED` beside them)

| | Mode | When | Premise | Permits | Authority |
|---|---|---|---|---|---|
| **A** | `TREND_ADHERENCE` | momentum − turbulence ≥ margin, no novelty | the next cycle resembles the last closely enough that the standing plan still describes it | execute the standing plan; hold the cadence; spend nothing on scenario work | T2 |
| **B** | `STOCHASTIC_UNCERTAINTY` | turbulence − momentum ≥ margin | the system is not predictable at the level the plan assumes. The plan is not wrong; it is not specific enough | short commitments, reversible steps; staff evidence acquisition; hold an uncommitted reserve | T2 |
| **C** | `EMERGENCE_HALT` | the detector fires | the reference class does not cover this state, so nothing the plan says about it derives from anything observed | halt commitments; convene **Tier-3 oversight immediately**; hold an unallocated reserve | T3 |
| **0** | `UNLICENSED` | no envelope, or a refused vector | there is no projection to adhere to, move against, or halt for | operate from the observed state; record the absence as the result | T2 |

Resolution order is not arbitrary (`strategicMode()`), and `triangulate()` is
the composition that fuses the mode with the `DAM`. `momentum()` and
`turbulence()` are the two ratios `allocate()` consumes:

1. **No envelope → `0`.** Nothing else can be computed.
2. **Detector fired → `C`.** A state outside the envelope cannot be described by
   a relationship between two vectors fitted inside it.
3. **Otherwise compare.** Margin: 0.25. A tie resolves to **B**, and the reason is
   a declared asymmetry of loss rather than a taste for caution: a standing plan
   that fails under turbulence **fails silently**, while tactical action under a
   trend merely costs some optionality.

Every mode declares three things, and the verifier requires all three:

- `when` — the condition, in quantities the layer computed;
- `doNot` — the nearest misreading, refused by name (*"Mode A is not a guarantee
  of the trend"*, *"volatile is not dangerous"*, *"a novelty event is not a
  finding"*);
- `failsWhen` — how the mode itself fails. A mode that cannot be wrong is an
  endorsement.

### The fusion — quantitative meets qualitative

The mode says what the projection supports. The **DAM** says what authority
permits. They can disagree, and the disagreement is the interesting case: a real
trend under a live Tier-3 finding is a trend **nobody may act on**.

```
Mode A is licensed by the projection and blocked by authority: 2 live finding(s).
The projection is still true; acting on it is still not permitted.
```

The composition is a **meet**, not an average — whichever is more restrictive
wins — and the result is a `permitted` list rather than something for the reader
to infer:

| Situation | `permitted` |
|---|---|
| mode licensed, no live finding | the mode's first two actions |
| mode licensed, live finding/HOLD | `observe`, `answer the live finding`, `prepare — do not commit` |
| Mode C | `halt commitments`, `convene Tier-3 oversight`, `hold an unallocated reserve` |
| UNLICENSED | `observe`, `record the absence of a projection` |

`blocked` is reserved for the case where an action **was** available and authority
withheld it. Under a halt nothing was available, so a halt is not "blocked" — it
is the authority response.

---

## 3. Action Set 2 — the Resource Allocation Model

Two quantities, because *how much* and *how varied* are different questions and
one number answers neither:

| | Definition | Scales with |
|---|---|---|
| **Resource_Intensity** | review slots per cycle, where 1.0 is the standing plan's load (`allocate()`) | momentum **and** turbulence (monotone in both) |
| **Resource_Diversification** | share of the capability portfolio that must be staffed | turbulence and novelty |

And a third that resource models usually omit and that novelty most needs:

| | Definition | Why |
|---|---|---|
| **Reserve** | capacity held **unallocated**, taken out of the slots rather than added on top | a novelty event does not demand *more* capacity; it demands capacity that is **not already spoken for** |

$$I = \text{base} + \alpha\cdot\text{momentum} + \beta\cdot\text{turbulence} + \gamma\cdot[\text{mode}=C]$$

with `base = 2`, `α = 1` and `β = 3` (`RAM_DEFAULTS`): turbulence is dearer than speed, because
speed is spent on execution and turbulence is spent on evidence.

### The five capabilities are derived, not invented

| Capability | From | Tier | Does |
|---|---|---|---|
| instrument-review | Instrumental risk | T1 | re-read the measurement and its bound — the only domain that **cannot** be improved in-session |
| judgment-review | Process drift | T2 | re-scope a specialist's inference — the only domain where an in-session action **changes the output** |
| governance-hold | Oversight failure | T3 | convene the body that may rule; a specialist prepares and may not decide |
| evidence-acquisition | — | T2 | buy the next cycle better inputs, the one response to turbulence that compounds |
| novelty-disposition | — | T2 | rule on whether a state outside the envelope was new or the instrument was broken |

`evidence-acquisition` and `novelty-disposition` come from the L5 layer rather
than from the risk domains, and they are the two that cost money **before** the
cycle turns — which is the point of pre-positioning. Every capability names the
tier that owns it, because capacity nobody answers for does not exist when the
cycle turns.

### Three behaviours worth naming

- **A halt is not "spend nothing."** Mode C adds a novelty load and a 35% reserve.
  A model that let *halt* read as *zero* would answer the one state that most
  needs staff with the smallest number in its table.
- **The reserve is inside the budget.** `reserveShare × intensity`, not
  `intensity + reserve`. A reserve that is added is a reserve that only exists
  when someone is feeling generous.
- **Unlicensed returns the standing load unchanged** and invents no demand from
  vectors that do not exist.

And the boundary that keeps the model from becoming a budget:

> These are capacity units normalised to the standing plan, not a budget, a
> headcount or a price. Converting them to money requires a wage and a contract
> the system does not hold.

`notPricedIn: 'money'` is a field, and `verifyRAM()` rejects a model that puts a
currency, a wage or a price-per-head into its own output.

---

## 4. Action Set 3 — the Systemic Feedback Hook

### Two ledgers, and why they cannot be one

| Ledger | Question | Feeds | May be automatic |
|---|---|---|---|
| **calibration** | did the observation land inside the band the projection quoted? | the envelope, and only the envelope | **yes** — nothing chose it |
| **outcome** | did the action achieve the goal registered *before* acting? | the strategy layer and the record, **never** the envelope | **no** — the action partly caused it |

`calibrationLedger()` and `outcomeLedger()` are two functions and not one
function with a flag, because a flag is a thing a caller can pass wrong.

This is the answer to the brief's question — *how does a successful action refine
the OLS fit* — and the honest answer is that **it does not**.

> A successful action is partly caused by the action. Rewarding the forecast for
> it teaches the model to prefer the actions it can predict over the actions that
> matter, and that is the one bias a forecasting layer cannot detect from the
> inside.

So `outcomeLedger().feedsEnvelope === false`, and `verifySFH()` fails an outcome
ledger that sets it true. The separation is structural, not stylistic.

### Registration, and the three things it refuses (`verifySFH()` enforces each)

An action is registered **before** it is taken (`registerAction()`):

```js
registerAction({
  actId: 'A1', mode: 'A',
  prediction: { lower: 0.433, upper: 0.493 },
  intendedGoal: 'hold the window at the standing plan',
  operator: 'ops-lead',
})
```

| Refusal | Why |
|---|---|
| no prediction | the band would be reconstructed after the result |
| no goal | an action with no stated goal cannot succeed or fail, only happen |
| mode `0` | there is no projection to act on |
| no operator | nobody to learn from |

The record carries its own `falsifier`: *if the observation falls outside
`[lower, upper]`, the projection that licensed this action was wrong as stated*.

### The observation, and N2 in the code (`observeCycle()`)

`observeCycle()` returns two fields that decide what may happen next:

| | Meaning |
|---|---|
| `intervened` | the cycle was observed while an action taken under the projection was in force |
| `refitEligible` | **false** for an intervened cycle |

> Fitting it would make the next projection forecast its own consequences.

This is reflexivity (N2) arriving in the code for the first time, and the guard is
that the intervened cycle is **reported** and **quarantined**, never fitted.
`verifySFH()` fails an intervened cycle declared fit-eligible.

An action with no separate registered goal is still judged — on its band — rather
than being silently exempt. `basis` says which test was applied.

### The calibration ledger is a measurement, not a parameter (`calibrationLedger()`)

| Records | Coverage | Verdict | Response |
|---|---|---|---|
| 0 | — | `NO_RECORDS` | none |
| < 4 | — | `INSUFFICIENT` | none — coverage over fewer is an anecdote |
| ≥ 4 | ≥ 0.95 | `CALIBRATED` | none |
| ≥ 4 | ≥ 0.80 | `DEGRADED` | re-declaration |
| ≥ 4 | < 0.80 | `BREACHED` | **re-declaration, ratified** |

The response is never to widen the band:

> Fitting the band to its own misses is a model learning to be vaguer. Coverage is
> evidence that a declaration was wrong, not a parameter that may be tuned.

And the denominator is stated, because it is the quiet way a forecaster passes:

> Coverage is measured over projections that were **checked**, not over all
> projections issued. A band that is never tested looks calibrated forever.

### The loop closes through governance, not around it (`recalibrationProposal()`)

`recalibrationProposal()` turns a breached ledger into the exact arguments
`propose()` requires:

```
exe.horizonCycles : 1 → 0.5, "shorter"
  rationale: calibration coverage 0.0 against a nominal 0.95 over 5 checked
             projections; the one-cycle horizon claims more than the class delivers
  evidence:  sfh:calibration:5:0
```

`exe.horizonCycles` is a real registry entry in [`FLIP`](FLIP.md) — range
`[0.5, 2]`, strictly inside its own bounds, deficit D3 — so the full chain runs:

| Step | Result |
|---|---|
| `propose()` | `PROPOSED` |
| `replay()` | `REPLAYED` (graph-layer parameter; needs a rebuild hook, as FLIP requires) |
| `ratify()` | `RATIFIED` → `urn:scalarverse:flip:exe-horizonCycles:…` |
| `referenceClassUpdate()` | `F1`/`F2`/`F3`, and the one route that does not exist |

Three refusals keep the hook from being a way to move a parameter on thin
evidence: an insufficient ledger proposes nothing (*"an anecdote may not move a
parameter"*), a calibrated ledger proposes nothing (*"a change looking for a
reason"*), and **no proposal widens the band** — the only direction available is
shorter.

### What the loop actually closes

| | What | How |
|---|---|---|
| **F1** | natural cycles extend the class (`referenceClassUpdate()`) | automatic; the fit is **recomputed**, never tuned — a slope is not a parameter and has no range |
| **F2** | intervened cycles are quarantined | automatic, and the quarantine is visible in the artefact |
| **F3** | a calibration failure re-declares the envelope | proposal → replay → ratification, never an automatic widening |

And what it does not close:

> A successful action does not improve the forecast. That is not a missing
> mechanism; **it is the mechanism**.

The loop closes on the forecast, not on the world. What improves is the accuracy
of the statements the system makes about its own measurements — never its
knowledge of what an action would cause.

---

## 5. Verification

| Check | Failure it prevents |
|---|---|
| two vectors expressed as ratios to their own resolution, and the substitution stated | a decision rule comparing a magnitude to a proportion |
| unlicensed is its own state, never Mode B | "no projection" read as "volatile projection" |
| a fired detector outranks the comparison | a state outside the envelope described by vectors fitted inside it |
| a tie resolves by an asymmetry of loss, with the reason | a comparison that silently picks a side |
| every mode declares `doNot` and `failsWhen` | a mode that reads as an endorsement |
| the fusion is a meet and produces a `permitted` list | a projection assumed actionable because it is true |
| a halt is not `blocked` | an authority failure implied where none occurred |
| intensity is monotone in momentum and turbulence | a model where more trouble demands less capacity |
| Mode C adds load and a reserve | "halt" reading as "spend nothing" |
| the reserve is inside the budget | a reserve that exists only in generous cycles |
| unlicensed invents no demand | pre-positioning against a forecast nobody made |
| capabilities name their owning tier | capacity nobody answers for |
| the model refuses to price capacity in money | a resource model read as a budget |
| registration requires prediction, goal, operator, and a licensed mode | feedback that is hindsight |
| an intervened cycle is never fit-eligible | a projection learning to predict its own consequences |
| the outcome ledger cannot feed the envelope | a forecast rewarded for the actions it recommended |
| calibration below the floor proposes nothing | a parameter moved on an anecdote |
| a calibrated ledger proposes nothing | a change looking for a reason |
| no re-declaration widens the band | a model learning to be vaguer |
| the re-declaration is a ratified FLIP step | a governance claim with no mechanism behind it |

---

## 6. CLI

```bash
node src/atf-cli.js --stl --series 0.402,0.418,0.431,0.437,0.451
node src/atf-cli.js --stl --series 0.402,0.418,0.431,0.437,0.451 --state-mu 0.60   # Mode C
node src/atf-cli.js --stl --series 0.402,0.418,0.431,0.437,0.451 --gate-demo        # fused with the DAM
node src/atf-cli.js --stl --series 0.402,0.418,0.431,0.437,0.451 --loop-demo        # the feedback hook, closed
node src/atf-cli.js --stl --write --series 0.402,0.418,0.431,0.437,0.451 > stl.json # exit 3 on failure
```

`buildSTL()` and `stlBrief()` assemble and render the whole artefact;
`verifySTL()`, `verifyRAM()` and `verifySFH()` are the gates.

`--gate-demo` is a demonstration and not a default: the minimal KGS instance is
permanently gated by two live findings, so fusing by default would hide every
mode behind a gate and make the layer look like it always says *prepare*.

---

## 7. Files

| File | Role |
|---|---|
| `src/stl.js` | `DIMENSIONAL_NOTE`, `MODES`, `CAPABILITIES`, `LEDGERS`, `momentum()`, `turbulence()`, `momentum()`, `turbulence()`, `allocate()`, `registerAction()`, `observeCycle()`, `calibrationLedger()`, `outcomeLedger()`, `recalibrationProposal()`, `referenceClassUpdate()`, `verifySTL()`, `verifyRAM()`, `verifySFH()`, `buildSTL()`, `stlBrief()` |
| `src/flip.js` | `exe.horizonCycles` joins the calibratable registry |
| `examples/stl.json` | the verified mode, resource model and feedback hook |
| `examples/am.json` | regenerated: the covenant layer now reports 9 calibratable parameters |
| `tests/run.mjs` | the dimensional substitution, four states, the fusion, monotonicity, both ledgers, the ratified re-declaration |

---

## 8. The last thing worth saying

The bridge is built so that every step from a vector to a decision is a step
**down** in confidence:

- the vector is a projection over a reference class;
- the mode is a response *shape*, not a forecast, and it says which kind of plan
  the evidence supports for one cycle;
- the resource model is capacity normalised to the standing plan, not a budget;
- the feedback hook improves the accuracy of the system's statements about its own
  measurements, and nothing else.

At no point does the chain get more confident than the observation it started
from. That is what makes it a bridge between advanced computation and applied
strategy rather than a ramp from one to the other.
