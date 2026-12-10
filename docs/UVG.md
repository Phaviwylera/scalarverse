# UVG and FM — The Unified Verdict and the Safe Failure

**Status:** implemented. `src/uvg.js` (schemas `scalarverse.uvg/1`,
`scalarverse.fm/1`), CLI `--uvg`. Artefact: [`examples/uvg.json`](../examples/uvg.json).
Reads: [`TCA`](TCA.md) (the contract), [`ExE`](ExE.md) (the envelope and the
detector), [`STL`](STL.md) (the modes), [`FTX`](FTX.md) and [`DAM`](DAM.md) (the
risk and the authority), and the negative space in [`SCT`](SCT.md).

---

## 1. The question, refused, and the question answered

The brief defines the Verdict as *"the definitive statement on the existence or
availability of the funds (the answer to 'When will I get the funds?')"*.

**The system does not answer that question, and it is not a gap in the
engineering.** It is three constraints, all of which predate this layer:

| | Why the question is unanswerable |
|---|---|
| **E08** | The pipeline has never observed a balance, a key or a holder. It reads aggregate stream profiles. There is no funds datum in the system to be the subject of a statement. |
| **N5** | No per-holder causal claim is available at any sample size. It is not a finer reading of what the system does — it is a different instrument. |
| **M07** | A found fund is **zero-sum**: one holder's discovery is another holder's exposure, and the aggregate is unchanged. The answer is not that the system cannot compute it; the answer is not what the user thinks it is. |

E08 is axiom A1 in the foundation, and N5 is a rung of the negative space. A
verdict generator that answered "when will I get the funds?" would be the first
artefact in this repository produced by deleting the reason the rest of it
exists. So it answers the strongest question it can, and says which one:

| | |
|---|---|
| **ASKED** | *"When will I get the funds?"* — **refused** |
| **ANSWERED** | *"What is the most enforceable commitment available about this state, who owes it, and by when?"* — computed |

The substitution is data (`QUESTION`), not a paragraph, and the boundary is
runnable: `refusesFundsQuestion()` screens every string in the declaration against
the forbidden phrases, and the suite fails if one gets through — including in the
verdict's headline, where a reader will quote it.

> The system can commit to a party, a clock and a remedy. It cannot commit to a
> date on which money moves, because it has never observed money move.

---

## 2. Action Set 1 — the tripartite declaration

### 2.1 The verdict ladder, ranked by commitment

The brief asks for the output to be "ranked by certainty". Ranking this by
certainty would put *"the signal is up"* on top and *"someone owes you a remedy"*
below it, which is exactly backwards for a user. The ladder is ranked by
**commitment** — how much is *enforceable* — and the two rungs that create an
obligation outrank every confident claim about a signal.

The table is `VERDICTS`, sorted by `rank`; `VERDICT_BY_ID` is how `verifyUVG()`
names a rung in its failures.

| | Verdict | Commitment | Means |
|---|---|---|---|
| **1** | `COVERED_BREACH` | contractual, **in remedy** | the answer is owed and the clock has run out; the remedy is specified and already due |
| **2** | `COVERED_UNKNOWN` | contractual, **in coverage** | *we do not know, and the not-knowing is covered* — a named party owes an answer inside a stated window |
| **3** | `GATED_ACT` | operational, withheld | the evidence supports action; authority does not permit it yet |
| **4** | `LICENSED_ACT` | operational, licensed | execute the standing plan for one cycle |
| **5** | `LICENSED_PREPARE` | operational, tactical | do not commit; short, reversible steps |
| **6** | `UNLICENSED` | none | no projection exists, so there is no verdict about the trajectory |

Rung 2 ranks **above** rung 4, and that ordering is the claim: *"we do not know,
and it is covered"* is worth more to a user than *"trend is up"*, because one of
them is owed and the other is not. That inversion is tested.

### 2.2 The Risk Quotient

A composite in $[0,1]$, computed by `riskQuotient()`, from three terms with the
weights in `RQ_DEFAULTS` that sum to 1:

$$RQ = 0.4\cdot S_{static} + 0.4\cdot S_{dynamic} + 0.2\cdot S_{novelty}$$

| Term | Definition | Why this shape |
|---|---|---|
| **static** | the heaviest active deficit class (`D1` 0.9 … `D5` 1.0) | read from the taxonomy's membership table, so a moved entry moves the quotient |
| **dynamic** | $\max(\text{turbulence},\ 0.35\times\text{momentum})$ | turbulence is worse than speed: speed is a fact about the signal, turbulence is a fact about the apparatus's ability to describe its own failures. **No projection scores 0.5, never 0** |
| **novelty** | fired 1.0, edge 0.6, insufficient 0.5, inside 0.0 | its own term, not a multiplier: an undiscovered fault is a different kind of risk from a described one, not merely more of it |

Two properties are enforced rather than promised:

- **The arithmetic is printed.** `0.4×0.90 + 0.4×0.27 + 0.2×0.00 = 0.467`, and the
  suite recomputes it from the terms. *A composite a reader cannot check is a
  number to be trusted, not used.*
- **It refuses to be read as a probability.** `notAProbability` is a field, and a
  band (`low`/`moderate`/`high`/`severe`) is reported because a precise number
  invites a precision the inputs do not have.

### 2.3 The Action Mandate

The mandate is returned by `actionMandate()`: the STL mode's own actions,
unedited — a generator that paraphrased them would be a second place for the
strategy to drift. Where the verdict and the
mode disagree, the mandate takes the **meet**:

| Verdict | Mandate from | Steps |
|---|---|---|
| `COVERED_BREACH` | **TCA** | cite the breach record · claim the specified remedy · do not act on the trajectory until the remedy is issued |
| `GATED_ACT` | STL | observe · answer the live finding · prepare — do not commit |
| `LICENSED_ACT` | STL:A | the mode's own actions |
| `COVERED_UNKNOWN` under Mode C | STL:C | halt · convene Tier-3 oversight · hold an unallocated reserve |
| `UNLICENSED` | none | observe · record the absence as the result |

One inversion was found by testing and fixed: applying the authority gate before
the mode turned **Mode C's halt into "prepare — do not commit"**. A halt *is* the
authority response, so the gate must not soften it — the same defect the STL
layer already fixed for `blocked`.

---

## 3. Action Set 2 — the Fallback Mechanism

Triggered when the cascade cannot produce a trajectory verdict (the detector fired,
or no envelope exists).

> **Safe failure** means the user is not left without recourse. It does not mean
> the system knows more than it said, and it does not mean the state is safe. A
> covered unknown is still unknown.

The fallback answers the **enforceable half** of the question and cites it:

| | With a tier | Without a tier |
|---|---|---|
| who | `owning specialist` | *nobody has been named* |
| clock | 72h | — |
| remedy | re-run and re-dispose | none is owed |
| entitlement | *the user does not have to establish entitlement: the clock started when the output was delivered* | **NOT COVERED** — the absence of a named party is the finding |

### "Least human intervention" — read precisely

The brief asks the fallback to require "the least human intervention". That is
honoured **for the remedy and refused for the acting**:

| | Intervention required |
|---|---|
| **establishing entitlement** | **none** — the clock and the breach record are automatic |
| **obtaining the answer** | a disposition from the named party inside the window |
| **acting** | **a person, always** — the fallback resolves the obligation, never the trajectory |

> The fallback delivers a remedy, not a permission. It never upgrades an
> unresolved state to an actionable one: an automatic answer that acted on its own
> would run exactly when nobody understands what happened.

The guarantees, which hold regardless of whether the science resolved: the
observed state is reported with its bound · the refusal is on the artefact, not in
an annex · the reason the verdict could not be resolved is named · and either a
named party owes a disposition, or the absence of one is recorded as the finding.

---

## 4. Action Set 3 — the operational synthesis

### The cascade, as `CASCADE` declares it

```
1  TCA   Has a service tier been breached on this delivery?
         ├─ live breach → rung 1 COVERED_BREACH, STOP.  (no vector is read)
         └─ met / unassessed → continue

2  ND    Is the state outside the envelope the reference class defines?
         ├─ fired (or no envelope to fire against) → rung 2 COVERED_UNKNOWN + fallback, STOP.
         └─ inside / edge → continue

3  ExE   Did both vectors survive their own checks?
         ├─ undefined → rung 2 COVERED_UNKNOWN + fallback, STOP.
         └─ defined → continue

4  STL   Which mode does the pair license, and does authority permit it?
         ├─ Mode 0        → rung 6 UNLICENSED
         ├─ Mode C        → rung 2 COVERED_UNKNOWN + fallback (the halt mandates)
         ├─ gated by DAM  → rung 3 GATED_ACT
         ├─ Mode A        → rung 4 LICENSED_ACT
         └─ Mode B        → rung 5 LICENSED_PREPARE
```

**The order is the argument.** The contractual check runs first because a breach
is the only fact in the system that creates an obligation **owed to the user**. A
magnitude over a generated sample is a claim nobody owes you anything for; a
service tier is a named party, a clock, a remedy and a record. When the two
disagree, the enforceable statement is the one a user can act on — so a live breach
terminates before a vector is read, and the suite fails a declaration where a live
breach was outranked.

This is the repository's meet, applied to a new pair:

> **The verdict may not be more confident than the most enforceable thing that is
> true.** A beautiful trend does not upgrade a breached contract, and a breached
> contract does not get downgraded by a beautiful trend.

### Unassessed is not clean

A breach may only be called when `breachCheck()` (over `assessContract()`) says so, and an assessment
needs the delivered artefacts. Without them:

> No delivery corpus was supplied, so no breach can be found and none can be ruled
> out. An unassessed contract is reported as unassessed: a check that passes
> because nothing was examined is the failure this system exists to prevent.

---

## 5. Verification

| Check | Failure it prevents |
|---|---|
| the refused question is on the artefact, with three structural reasons | a verdict that quietly became a funds promise |
| every string in the declaration screened against six funds phrasings | a promise in the sentence a reader quotes |
| six rungs with distinct ranks, ranked by commitment | a ladder sorted by optimism |
| a covered unknown outranks a licensed action | confidence valued above enforceability |
| the cascade ran in the declared order and began with the contract | the signal outranking the contract |
| a live breach that did not terminate the cascade | a verdict contradicting its own cascade |
| the Risk Quotient's weights sum to 1 and its arithmetic is printed | a composite the reader must trust |
| the quotient refuses the probability and price readings | a number read as a forecast of loss |
| no projection scores 0.5, never 0 | absence of evidence scored as calm |
| the fallback exists for every unanswerable rung | a shrug with a schema |
| the fallback refuses to proceed silently | the most dangerous state in the product |
| the fallback still needs a person to act | an automatic answer acting on its own |
| a halt is not softened by the authority gate | Mode C inverted into preparation |

---

## 6. CLI

```bash
node src/atf-cli.js --uvg --series 0.402,0.418,0.431,0.437,0.451
node src/atf-cli.js --uvg --series … --state-mu 0.60 --tca S2      # the fallback, covered
node src/atf-cli.js --uvg --series … --tca S1 --corpus corpus.json # the breach check, for real
node src/atf-cli.js --uvg --write --series … > uvg.json            # exit 3 on verification failure
```

`--corpus` supplies the delivered artefacts the breach check needs. Without it the
cascade reports `UNASSESSED` and continues — the honest behaviour — rather than
passing a check it never performed.

---

## 7. Files

| File | Role |
|---|---|
| `src/uvg.js` | `QUESTION`, `refusesFundsQuestion()`, `VERDICTS`, `riskQuotient()`, `CASCADE`, `breachCheck()`, `fallback()`, `generateVerdict()`, `actionMandate()`, `verifyUVG()`, `buildUVG()`, `uvgBrief()` |
| `examples/uvg.json` | the verified declaration, with the ladder and the cascade definition |
| `tests/run.mjs` | the refusal, the ladder's ranking, all four cascade paths, the quotient's arithmetic, the safe failure |

---

## 8. The last thing worth saying

The brief wanted complexity collapsed into a single executable imperative, and it
got one — but the imperative is not *"do this"*. It is:

> **Here is the strongest thing that is true, here is what it is worth in risk, and
> here is the step it licenses — and if the system cannot resolve the state, here
> is who owes you an answer and by when.**

The destination is not a number. It is the point at which the user stops needing to
understand the system, because the artefact has already said what is enforceable,
what is uncertain, and which of the two they are holding.
