# SCT — The Foundational Assertion, the Negative Space, and the Exit Condition

**Status:** implemented. `src/sct.js` (schema `scalarverse.sct/1`), CLI `--sct`.
Artefact: [`examples/sct.json`](../examples/sct.json).
Synthesises: [`KGS`](KGS.md), [`FTX`](FTX.md), [`DAM`](DAM.md), [`FLIP`](FLIP.md), [`VSL`](VSL.md), [`TCA`](TCA.md).

---

## 1. The assertion

> **This system does not claim to know what is true; it claims that every
> statement it produces arrives with the structure that generated it, the limit of
> what it may mean, and the name of who must answer for it — and on that basis it
> offers a warranty with stated exclusions, never a promise without one.**

Fifty-seven words. No internal name appears in it, and that is a **test**, not a
style note: if the claim needs `KGS` or `FTX` to be stated, it is a claim about an
architecture rather than about the world, and the outsider cannot check it.

| Clause | Carries |
|---|---|
| *does not claim to know what is true* | the refusal, **stated first** |
| *the structure that generated it* | KGS — structural provenance |
| *the limit of what it may mean* | KGS — the bound |
| *the name of who must answer for it* | TCA — conditional commitment |
| *a warranty with stated exclusions* | TCA — the shape of the offer |
| *never a promise without one* | VSL — warranty over guarantee |

**Why it allows the system to function ethically despite its compromises:** the
sentence concedes the compromises in the same breath as the capability. Fourteen
known limitations, a composite that can almost never read "go", a window over a
mock sample, an instrument blind by design to individuals — none of these are
problems the sentence works around. They are the reason it is phrased as a
warranty. A claim that admitted no limitation would have to hide them; this one
would be false if it did.

---

## 2. The negative space — stated causally

A data limitation says *we have not measured X*. The un-warrantyable space is
different: **no measurement of the kind the system performs can identify X**,
because X is not a property of a single observed world. Ordered by the causal
ladder, each rung naming the causal quantity it cannot identify.

| | Rung | Cannot identify | Would require |
|---|---|---|---|
| **N1** | counterfactual | the effect of an action | an intervention with a control arm |
| **N2** | reflexivity | the effect of the reading on the thing read | a report that cannot reach the reported population |
| **N3** | attribution | which decision produced which outcome | instrumented action with comparison groups |
| **N4** | mechanism | the mechanism behind the co-variation | competing mechanistic models with distinguishable predictions |
| **N5** | individual | what happens to any one holder | individual-level observation — refused on principle |

### Why these cannot be warranted

The distinction the section turns on: these promises are not **hard** to keep,
they are **unkeepable**.

- **N1** — a warranty on a counterfactual promises a claim about an unobserved
  world. There is nothing to check it against.
- **N2** — it would promise that the act of reading has no effect. That is a
  promise about the *reader*, not about the system.
- **N3** — it would promise a result followed from the advice. The system never
  observed the advice being taken, only the order it printed.
- **N4** — it would promise an explanation. Explanations are underdetermined by
  the statistic, so the promise would be true or false for reasons the system
  cannot see.
- **N5** — it would promise a finding about real funds. That is the one thing the
  system has refused since E08, and a warranty is not a way around a refusal.

### The boundary is runnable

`outsideWarranty(text)` screens a client-facing statement against 24 causal
markers. This is what makes the negative space enforceable rather than announced:

```
inside   "The window covers 82% of the generated sample."
OUTSIDE  "Acting on the window will cause a measurable rise in flows."
         markers: will cause
```

The reading is deliberate: *a causal claim is not a stronger version of a
measurement; it is a different kind of claim, and needs evidence this instrument
does not produce.*

The verifier rejects a rung whose `cannot` describes insufficient data — a
coverage gap masquerading as a boundary would make the boundary look temporary.

---

## 3. The exit condition

### The axiomatic set — what may not be refined

| | Axiom | Why changing it is **unbounded**, not merely expensive |
|---|---|---|
| **A1** | The aggregate boundary (E08) | Every past artefact is retroactively re-interpreted as a statement about data the system said it never had |
| **A2** | The audit is a conjunction (E02) | Every historical trust score was a minimum; an average re-scores the archive upward without a single new measurement |
| **A3** | The permutation null (E04) | Every published significance was earned against it; re-tuning retroactively changes which past findings were findings |
| **A4** | The intent gate (`checkIntent`) | Every refused framing was refused by it; bypassing it retroactively makes the refusal record unfalsifiable |
| **A5** | A number without a bounding edge is not admissible | The archive becomes a set of numbers with no recoverable meaning |
| **A6** | A projection is never a promise ([`ExE`](ExE.md)) | Every forecast already issued was a one-cycle reference-class projection; converting one into a commitment re-interprets the archive of past forecasts as promises nobody made — and it fails only after the fact |

The distinction is the whole point: a parameter change is *bounded* — it moves
within a declared range, is replayed, and is ratified ([`docs/FLIP.md`](FLIP.md)).
An axiom change is *unbounded* — it re-prices the archive.

A6 is the axiom the forecasting layer ([`docs/ExE.md`](ExE.md)) had to add, and it
adds it against itself: a system that projects is one adjective away from
promising, and the only durable defence is that no tier, parameter or contract may
convert a projection into a promise without re-interpreting every forecast already
issued as something it never claimed to be.

### The nine criteria

Measurable against the live modules. Not one of them is an opinion:

| | Criterion | As measured |
|---|---|---|
| EC1 | The register is fully classified | 14/14 entries in 5 classes |
| EC2 | Every output is bounded | every output node carries a bounding edge |
| EC3 | Every claim is falsifiable | 3 claims, 3 falsifiers |
| EC4 | Every calibratable parameter is bounded | 8 parameters, 5 refused at every tier |
| EC5 | Every authority owes something back | T1, T2, T3 |
| EC6 | Every deficit has a home | 5 classes, 5 routed, 14 entries placed |
| EC7 | The thesis is self-contained | 57 words, no internal names |
| EC8 | The negative space is causally stated | 5 rungs |
| EC9 | Every projection is withdrawable and bounded | envelope withdraws on a level shift; no obligation is a promise |

**Saturated: 9/9.** The exit condition is not a mood; it is this list going
empty, and it has.

### The refinement test

`assessRefinement({gain, foundationDistance})` returns one of three verdicts:

| Verdict | When | Why |
|---|---|---|
| **TAMPERING** | it reaches an axiom | *the gain is not the relevant quantity* — the cost is paid by the archive, not by the change |
| **REFINE** | gain ≥ 0.02, no axiom in reach | refinement at the edges, replayed and ratified |
| **SATURATED** | gain < 0.02 | the remaining space is smaller than the risk of touching a working mechanism |

Proximity to the foundation is **sufficient on its own** — a caller cannot opt out
by forgetting to declare that a proposal touches an axiom.

The 0.02 floor is a declared judgement, labelled as one, and the tests pin the
verdict flip on both sides of that number so it cannot drift silently.

---

## 4. What the three parts are, together

- A thesis with no negative space is a **slogan**.
- A negative space with no exit condition is an **invitation to refine until the
  foundation moves** — which is the one change that silently rewrites what every
  past artefact meant.
- An exit condition with no thesis is a **stopping rule for something nobody can
  name**.

The three are one artefact because each is the other's limit.

---

## 5. Verification

| Check | Failure it prevents |
|---|---|
| one sentence terminator | a position paper |
| 35–70 words | too short to carry three mechanisms; too long to repeat from memory |
| no internal name | a claim only an insider can check |
| every declared clause is in the sentence | a carried element that is not carried |
| all three mechanisms present | a synthesis that dropped one |
| refusal present, first | an assertion with no checkable limit |
| no forbidden stem or phrase | a promise no obligor stands behind |
| rung present for each of five causal stages | an incomplete ladder |
| `cannot` is not a data gap | a boundary that looks temporary |
| criterion returns a boolean **and** its evidence | an unarguable verdict |
| axiom justifies itself by re-interpretation, not cost | an axiom that is merely expensive |
| foundation covers the refusal surface | an axiom set smaller than what it protects |

---

## 6. CLI

```bash
node src/atf-cli.js --sct            # thesis, negative space, criteria, and the boundary applied
node src/atf-cli.js --sct --write > sct.json   # exit 3 on verification failure
```

---

## 7. Files

| File | Role |
|---|---|
| `src/sct.js` | `CORE_THESIS`, `NEGATIVE_SPACE`, `FOUNDATION`, `EC_CRITERIA`, `outsideWarranty()`, `assessRefinement()`, `assessSaturation()`, `verifyThesis()`, `verifyNegativeSpace()`, `verifyEC()` |
| `examples/sct.json` | the verified synthesis |
| `tests/run.mjs` | the sentence, the ladder, the criteria, and the three verdicts |

---

## 8. The last thing worth saying

The system's place in the broader landscape of knowledge is not that it knows
more. It is that it is **legible about what it does not know**, in a form a
reader can act on and disagree with — and that its own improving is bounded by
the same discipline as its measuring.

That is a weaker claim than the one this kind of system usually makes, and it is
the only one that survives being checked.
