# AM and IP — The Aggregation Model and the Interaction Protocol

**Status:** implemented. `src/am.js` (schema `scalarverse.am/1`, `scalarverse.ip/1`),
CLI `--am` and `--ip`. Artefacts: [`examples/am.json`](../examples/am.json),
[`examples/ip.json`](../examples/ip.json).
Aggregates: [`KGS`](KGS.md), [`DTE`](DTE.md), [`FTX`](FTX.md), [`DAM`](DAM.md),
[`FLIP`](FLIP.md), [`TCA`](TCA.md), and the sentence from [`SCT`](SCT.md).

---

## 1. The problem this layer exists to solve

Every mechanism in this repository is legible. None of them is **usable by a
person with ninety seconds and no intention of reading eleven specs**.

A reader in that position has three questions, in this order:

1. **Is there anything here?** — and how sure is it?
2. **What can go wrong with it?** — and who answers for that?
3. **How does it get fixed?** — and can I make it fix itself?

Those are the three views. They are not a summary of the architecture; they are
the architecture **projected onto the questions a decision-maker actually
asks**, and the projection is only admissible if it preserves one property.

### The property: aggregation must be a meet

A summary is safe if and only if it is **monotone** in its inputs: if any input
worsens, the summary cannot improve. Averaging fails this. Three good inputs and
one fatal one average to "fine", and "fine" is a lie that a reader has no way to
detect — E03, reproduced in the interface.

So all three views aggregate by taking the **worst** input on a declared ordinal
scale:

| View | Aggregates | Meet over |
|---|---|---|
| **L1 Confidence** | L0 signal (μ, CI95) + L3 window (TSW) | `unavailable < dominated < conditional < usable < strong` |
| **L2 Liability** | FTX constraints + DAM routing | `none < low < moderate < high < severe` |
| **L3 Covenant** | FLIP revisions | `resolved < attention < open < blocked` |

The scales are exported (`CONFIDENCE_RANKS`, `LIABILITY_RANKS`, `COVENANT_RANKS`)
because an implicit order is whatever the implementation happened to sort by. The
first version of `worst()` used a string comparison, which ranked `"strong"` below
`"dominated"` — a silent inversion of the truth in the one function whose job is
to never overstate.

**The rule the interface rests on: an aggregate may be less precise than its
inputs, never more confident than the weakest of them.**

---

## 2. Layer 1 — the Confidence View (the *what*)

> *Is there anything here, and how sure is it?*

Three gates, each pass/fail with its reading attached:

| Gate | Passes when | Reads |
|---|---|---|
| **signal** | L0 produced an estimate | `measured 0.4346 with a 95% interval of [0.1420, 0.7603]` |
| **volatility** | ψ ≤ threshold, i.e. the interval is narrower than the estimate | `ψ = 0.71 against a threshold of 1.0` |
| **window** | L3 produced a window | `82.0% of the generated sample` |

Four states, and none of them is a score:

| State | Meaning | Headline |
|---|---|---|
| `usable` | every gate passes | `0.435 ± 0.309 in-sample` |
| `conditional` | the estimate is real; one gate limits what may be done | `<value> — usable with a condition` |
| `dominated` | the uncertainty exceeds the estimate | **"No magnitude is reportable"** |
| `unavailable` | no estimate was produced | "No estimate for this run" |

`dominated` and `unavailable` are separate states on purpose. A busy reader will
collapse both into "0" if the interface prints a number with a wide interval —
which is exactly the error the volatility gate (Ψ) was built to prevent, and
printing `0.44 ± 3.1` would reintroduce it one layer up.

**The bound travels with the view**, in the data, not in a tooltip:

> This is a magnitude over a generated sample, not a probability and not a
> location. It says how unusual the arrangement is, not where anything is or what
> it might be worth.

This is the view people read first and read alone, which makes it the most
dangerous view in the product. It is the one that most needs its sentence.

---

## 3. Layer 2 — the Liability View (the *why*)

> *What can go wrong with it, and is anyone answerable?*

The 14 FTX entries compress into **three domains**, and the compression is chosen
so that each domain corresponds to a *different thing the user can do*:

| Domain | Deficits | Question | What the user can do |
|---|---|---|---|
| **Instrumental risk** | D1, D2 | Can this instrument see the thing at all, and can its arithmetic reach the answer? | Nothing in-session. Read the number as a bound. It is a property of the instrument. |
| **Process drift** | D3, D4 | Has a judgment entered the number, and is it the one you would have made? | Re-engage: ask the specialist to re-scope, or supply the evidence. **The only domain where an in-session action changes the output.** |
| **Oversight failure** | D5 | Is the apparatus itself still current, and does anyone have to answer for it? | Escalate. The system cannot certify itself and will not pretend to. |

That mapping is not cosmetic. A user cannot act on *"D3"*; they can act on
"someone's judgement is in this number and here is who to ask". The domains are
the **action classes** hidden inside the deficit taxonomy, and the test asserts
the exact partition (D1/D2, D3/D4, D5) so a future refactor cannot quietly mix
an instrument limitation into the escalation bucket.

Every active constraint arrives with a **plain sentence**, written once for each
of the 14 register entries (`plainConstrain`), so the view never asks a reader to
open the register to understand the view — and always gives them a reason to:

> **E08** — The system cannot see individual wallets, balances or holders. This is
> a design contract, not a coverage gap.

The profile's `level` is the **worst domain**, never a blend, and the headline
names the binding one. A veto or an escalation in a domain forces it to `severe`
whatever the severity table says, because a suspended action is a fact about the
run and not a severity judgment.

And the bound refuses to let the best possible reading be the one people take:

> These are the limitations that are ACTIVE on this run, not the whole register. A
> domain reading "none" means no constraint of that kind is attached to this
> output — **not that the risk is absent**.

A Liability View that reads all-clear is, by the schema, an **error**: the minimal
instance carries `E08`, `E02` and `E04` at all times. There is no run in which
this product shows a clean risk profile, because there is no run in which the
instrument can see an individual holder.

---

## 4. Layer 3 — the Covenant View (the *how*)

> *How does this system correct itself, and who may change the rules?*

The view exposes FLIP as **two buttons**, and the distinction between them is the
entire governance model:

| | **Data observation** | **Rule change proposal** |
|---|---|---|
| Claim | "the model is fine, the world moved" | "the rule is wrong" |
| Path | a new run, with the new stream or scale attached | `propose → replay → ratify` |
| Changes rules | no | yes |
| Who | anyone with a run to submit | ratifying roles only |
| Cost | **nothing already issued changes meaning** | **every artefact issued under the old value is re-interpreted under the new one** |
| Example | a new transaction stream contradicts the window | the positional tolerance is too loose for our risk appetite |

A user who cannot tell these apart will file the second as the first on every
occasion, and the distinction is precisely what stops a threshold being quietly
tuned by filing a data request. So the cost of the second option is stated in
the button itself, and the verifier enforces it: a rule change that does not
declare that it re-interprets the archive is rejected (`ip: a rule change must
state that it re-interprets past artefacts`), and an observation that claims to
re-interpret anything is rejected too.

The view also shows what **cannot** be changed at any tier — the five
non-calibratable modules — because a governance interface that shows only what is
negotiable implies everything is.

Its bound is the difference between governed learning and machine learning:

> The system corrects its RULES, never its measurements. A revision is bounded by
> a declared range, replayed against past decisions, and ratified by a named body
> — it is governed learning, not machine learning.

---

## 5. Admissibility

`verifyAM()` checks the two ways a summarising layer fails:

| Failure | Check |
|---|---|
| **Laundering** — a view without its limit is the dashboard value the KGS already refuses | every view carries a `bound` of ≥ 10 words, a non-empty `because`, a `question`, a `headline` |
| **Averaging** — the aggregate is better (or worse) than its own inputs | confidence reads `usable` iff every gate passed; liability `level` equals the worst domain |
| **Orphaning** — a fragment detached from the claim it is a fragment of | the 57-word thesis travels in every artefact |

`aggregate()` sets `admissible` from that verifier, and `amBrief()` refuses to
report a clean interface when it is false.

---

## 6. The Interaction Protocol

Eight steps. **Every step names what it refuses**, because a step that only lists
affordances is a funnel:

| | Step | Refuses |
|---|---|---|
| **I1** | Arrival — the one sentence | to show a number before the bound that limits it |
| **I2** | The Confidence View | to report a magnitude when uncertainty dominates; to combine gate states into a score |
| **I3** | The Liability View | to average domains into a risk score; to report "none" as safety |
| **I4** | **A HOLD — the branch** | **to let the user lift a hold** |
| **I5** | Observation or rule change — the fork | to accept a rule change from a non-ratifying role, or either kind without provenance |
| **I6** | Replay | to ratify without a replay; to replay a graph-layer parameter without a rebuild |
| **I7** | Ratification and the chain | to back-date a revision; to install one without a named body |
| **I8** | The remedy — the TCA tie-back | to offer a refund; to withdraw an artefact quietly |

I4 is the step the protocol exists for. A HOLD is not an error and not a queue
item: it is the statement that **the evidence does not support the action**. The
interface therefore offers three things a user may legitimately do with it and
refuses the fourth:

- **Accept it.** The action does not happen; the reason is on the record.
- **Ask the owning specialist to re-scope** (Tier 2) — supply the evidence the
  HOLD names. This is the only in-session route that changes the output.
- **File a rule-change proposal** (Tier 3) — the only route that changes the
  *rule* rather than the evidence. It cannot be done by the person holding the
  hold.
- *(refused)* **Lift it.** A hold is lifted by evidence or by a ratified revision,
  never by a click.

### The TCA tie-back — who owes the user an answer

`routeHold({ dam, tcaTier, elapsedHours })` joins the three mechanisms the brief
asks to be joined:

- **DAM** supplies the owner of each live hold and the tier it sits at.
- **TCA** supplies the clock and the remedy: if the bought tier covers this hold's
  tier and the elapsed time exceeds **that tier's** window, the remedy is owed.
- **FLIP** supplies the only route that changes the rule.

```
OPPORTUNITY:O3  [HOLD]  Instrumental risk  → duty-analyst
   contract: The window for S1 (24h) has passed with the hold open.
             The remedy is owed: annotation.

RISK:R3  [HOLD]  Process drift  → owning specialist
   contract: This hold is owned at S2, and the engagement is S1. The contract
             does not cover this disposition — the hold is reported and
             unowned, and the absence of a disposition is recorded.
```

Three behaviours are deliberate:

1. **An uncovered hold is reported, not hidden.** S1 does not buy judgment
   dispositions (TCA's S1 exclusion), so a Tier-2 hold under S1 arrives with *no
   owner and no disposition* — and the absence of a disposition is itself the
   finding. Dropping it would make the cheapest tier look complete.
2. **The clock belongs to the tier that was bought, not the tier of the hold.**
   The same 30h is a breach under S1 (24h) and not under S3 (720h). The test pins
   both, because the interesting case for a customer is exactly the one where
   buying a higher tier *reduces* the obligations that have come due — and that
   must be visible rather than convenient.
3. **No clock, no claim.** Without an elapsed time the interface asserts no
   breach, and says that it is asserting none.

---

## 7. Why this does not lose the warranty

The brief's constraint: *translate ontology into directive without sacrificing
the integrity of the underpinning warranty.* Compression may drop complexity; it
may never drop a limitation.

| Limitation | How it survives compression |
|---|---|
| the 14 register entries | three action domains, each naming its members and a plain sentence per entry |
| the volatility gate | a named gate inside L1, with `dominated` as its own refusal state |
| the window is over a generated sample | L1's bound, in the data, on the primary view |
| no individual-level visibility | E08 lands in Instrumental Risk on **every** run, so no profile reads clean |
| "none" is not safety | L2's bound, and the `severe` floor for vetoed domains |
| a hold cannot be clicked away | I4's refusal, tested |
| a rule change re-prices the archive | the fork's cost text, and the verifier that requires it |
| a service tier buys no better verdict | the uncovered-hold report, and the tier-owned clock |

Nothing in the compressed interface is *untrue*. What was dropped is the
derivation — and the derivation is one click away, because every view carries a
`because` list of node ids or module paths that resolve.

---

## 8. CLI

```bash
node src/atf-cli.js --am                                  # three views, admissibility, the HOLD branch
node src/atf-cli.js --ip                                  # the eight-step journey, with every refusal
node src/atf-cli.js --am --service S1 --elapsed 30        # with the contract clock applied
node src/atf-cli.js --am --write > examples/am.json       # exit 3 on verification failure
node src/atf-cli.js --ip --write --service S1 --elapsed 30 > examples/ip.json
```

---

## 9. Files

| File | Role |
|---|---|
| `src/am.js` | `confidenceView()`, `liabilityView()`, `covenantView()`, `aggregate()`, `verifyAM()`, `IP_STEPS`, `REQUEST_KINDS`, `routeHold()`, `verifyIP()`, `buildAM()`, `buildIP()`, `amBrief()`, `ipBrief()` |
| `examples/am.json` | the three views, verified, with the protocol and the one sentence |
| `examples/ip.json` | the journey on its own, with the live holds routed |
| `tests/run.mjs` | the meet in each layer, the three laundering failures, the eight refusals, the contract tie-back |

---

## 10. The last thing worth saying

The interface is the last place the warranty can be lost, and it is the most
likely place: every abstraction is an opportunity to say something the evidence
does not support, in a font that makes it easier to read.

The defence is not tone. It is that the aggregate is a **meet** — the summary can
never be better than the weakest thing underneath it — and that every view ships
with the sentence that limits it, checked at build time. A reader who trusts the
summary is trusting a function that cannot flatter them, and a reader who does
not is one click from the derivation.
