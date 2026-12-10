# The Methodological Covenant

**Status:** normative. Implemented in `src/mc.js` (schema `scalarverse.mc/1`),
verified by `verifyCovenant()` and by `tests/run.mjs`. Every article cites the
mechanism that enforces it; the test fails if a citation stops resolving.

**What this document is:** the operating philosophy of the framework, stated
once, in a form that can be checked against the code. It is the reason the
numbers have the shape they have.

**What it is not:** a summary. A summary can drift from its subject without
failing anything. This document cannot — an article with no enforcement is a
slogan, and the suite rejects it.

---

## 1. Why a Covenant has to exist

Three mandates run through this system, and taken plainly **they contradict each
other**:

| Mandate | What it rewards | The contradiction |
|---|---|---|
| **LI** (Locality Index) | proximity — the interior of a density ridge | The system's interest is at the boundary, where LI is *lowest* |
| **RWD** (Real-World Deviation) | alignment — the world confirming the model | Confirmation is the *least* informative result, because the model assumed it |
| **DCQ** (Decision Confidence Quotient) | trust — a number a desk can act on | It is structurally low on real data, so it reads as a broken instrument |

An operator who has not been given a rule will invent one, and will invent a
different one each shift. A framework that has not answered *"so which of these
wins?"* is three numbers and a shrug. The Covenant answers it once.

It does **not** answer "all three win". A framework where every principle wins
has no ordering, which is to say no principles.

---

## 2. The three reconciliations

### T1 — LI vs DCQ: **LI is a coordinate, not a virtue**

Proximity is the **null the search is measured against.** The interior is where
the model already agrees with itself; that is what "ordinary" means. Remoteness
is where computation is spent — and it is rewarded only by *subtracting*
locality inside the trust gate, never by ignoring it.

> A star is not valuable because it is close to other stars. It is interesting
> because we do not yet know what it is — which is a claim about **our state of
> knowledge**, not about the star.

*Enforced by* `src/radv.js:deploymentBrief` (− `w_Topol`·`LI_Hybrid`, inside the
gate), `src/iroi.js:selectParetoCandidates` (entropy headroom against void-gap
coverage). *See* `docs/RADV.md`, `docs/IROI.md`.

### T2 — RWD vs DCQ: **the sign is declared and confirmation scores as null**

Read the sign before the magnitude. A large positive RWD is a well-measured
**restatement** and is reported as one. Only anti-alignment carries information.
The convention is printed on every vector (`signNote`, `rwdSign`) so it cannot
be read backwards by a reader who joined late.

> A high score on the brief's own terms is a score for agreeing with ourselves.
> The system says so on the object, not in the manual.

*Enforced by* `src/radv.js` (signed residual, `signNote`), `src/edfp.js:realWorldDeviation`
(permutation-anchored null). *See* `docs/RADV.md`, `docs/EDFP.md`, ERR `E05`.

### T3 — DCQ vs usability: **the ceiling is the product**

DCQ is not a probability of being right. It is the maximum share of the run's
claims that may be used, and it names the condition that set the ceiling. A low
reading is not a malfunction; it is the instrument working.

> Every competitor sells a number that goes up. This one goes down and tells you
> why — which is the only version of that number a risk function can defend.

*Enforced by* `src/odal.js:executiveSummary` (geometric mean + caps),
`src/dcl.js` (gate fails closed). *See* `docs/ODAL.md`,
`docs/INTEGRATION_MANIFESTO.md`.

---

## 3. The articles

Twelve rules. Each states what it requires, why it exists, **the skeptical
question it pre-empts** in the words a reviewer would actually use, and the
mechanism that enforces it.

### M01 · Measurement and meaning are separate objects
> A tight interval is not a finding, and a finding is not an interval. They are
> computed, reported and refused separately.

**Why:** the most expensive error in quantitative work is not a wrong number —
it is a correct number read as the answer to a question it never addressed.

**Pre-empts** *"Your interval is tight — so your signal is real?"* No. Precision
is a statement about the measurement; significance is a statement about the
divergence. Two objects, two questions.

*Enforced by* `src/mse.js:omegaConfidence`, `src/odal.js` (the precision and
signal factors cannot substitute for each other).

### M02 · No factor may rescue another
> Every composite in this system is a geometric mean — never a sum, never a
> rescue.

**Why:** an arithmetic composite lets one excellent term carry a fatal one, and
the operator never learns which was which. This failure was measured and
discarded five times before it was designed out: the raw product collapses to
0.024, the arithmetic sum inflates to whatever the strongest term is worth.

**Pre-empts** *"Can a very strong signal overcome weak integrity?"* No, by
construction. DCQ terms 0.50 / 0.07 / 0.99 / 0.70 give a geometric mean of 0.39
and a raw product of 0.024 — the first carries information, the second is a
brick, and neither can be talked up.

*Enforced by* `src/odal.js`, `src/tsf.js`, `src/dsm.js:combineScales`,
`src/vpc.js`.

### M03 · Disqualification outranks arithmetic
> A condition that disqualifies a run caps the score. The cap is a sentence, not
> a penalty term.

**Why:** a geometric mean still dilutes a fatal condition. An excellent run with
assumptions in question would otherwise read 0.77 — a number a desk will act on.

**Pre-empts** *"What happens when the assumptions are in question but everything
else is perfect?"* The run is capped at 35 and the reason is printed. No
weighting reaches past a cap; that is the difference between a gate and a
preference.

*Enforced by* `src/odal.js` (caps), `src/dsm.js:validateScale` (refusals, never
clamps), `src/vpc.js:convertToRange` (refusal codes).

### M04 · The null is constructed, not assumed
> Every statistic is expressed against a null built by relocating the
> measurement, not by a formula.

**Why:** the naive standard error on a zero-mean residual field reports
p < 1e-6 on nothing at all. A permutation null re-anchors the same kernel, the
same magnitude and the same n, and destroys only location.

**Pre-empts** *"How do I know your p-value is not an artefact of your own
construction?"* The null is built by moving the measurement. If there is no
structure, the statistic returns to its null by construction — and that is
checked.

*Enforced by* `src/edfp.js:realWorldDeviation`, `src/mse.js:stressTestSIH`.

### M05 · Absence is not calm
> A missing stream is reported as absent. It is never read as a quiet market,
> and never as zero.

**Why:** treating missing data as zero converts absence of evidence into
evidence of stillness — a confident finding generated entirely by an outage.

**Pre-empts** *"What if a feed goes down mid-run?"* Below 25% stream
availability the fusion is declined with a reason. Absent streams are labelled
absent; zero observations are warned as *"no activity observed"*, never
*"suppressed"*.

*Enforced by* `src/edfp.js` (availability gate), `src/vpc.js` (`NO_ESTIMATE`),
`src/dcl.js`.

### M06 · Proximity is the null, not the goal
> LI measures how ordinary a point is. Ordinary is what the system is looking
> *past*, not what it is looking *for*.

**Why:** a locality index that rewards nearness sends the operator to the centre
of the crowd — where the least is unknown and the most is already priced.

**Pre-empts** *"Why are you showing me the sparse edge instead of the busy
centre?"* Because the centre is the null: it is where the model already agrees
with itself. The edge is where the two can disagree, which is the only place a
finding can live — and it is also where the evidence is thinnest, which is why
it is discounted twice.

*Enforced by* `src/radv.js` (LI subtracted, inside the gate), `src/iroi.js`
(void-gap coverage), `src/keyspace.js:pointFromScalar` (void push-out).

### M07 · Read the sign before the magnitude
> A large confirming number is a restatement. A modest contradicting one is the
> finding.

**Why:** every score in this class of system is maximised by agreement, and
agreement is what the model assumed on the way in — so a score that rises when
the world repeats you back is measuring your own prior.

**Pre-empts** *"Your headline score is high — why are you not deploying?"*
Because the sign says the world is confirming the model, and confirmation is the
least informative result available.

*Enforced by* `src/radv.js` (signed residual), `src/tsf.js` (signed mean and
direction consistency reported separately).

### M08 · Every output carries its residual
> No number leaves this system without the limitation that produced it and the
> part of that limitation the control does not fix.

**Why:** a control that removes a limitation is a fact; a control that only
labels it is a residual, and **the operator is the control.** Conflating the two
is how a disclosed risk becomes an accepted one that nobody remembers accepting.

**Pre-empts** *"If you know the limitation, why is it still there?"* Because most
are not fixable by engineering — the aggregate-only boundary is a legal
contract, the frozen topology is a theorem, the DCQ ceiling is arithmetic.
Fourteen are named, three are critical, each with the mechanism that bounds it.

*Enforced by* `src/err.js:verifyRegister`, `src/vpc.js:registerAdvice`,
`src/radv.js` (fail-safe hierarchy).

### M09 · Refusal is a deliverable
> When the system will not produce an answer, the reason *is* the answer. A
> refusal hands back what it knows, not an empty screen.

**Why:** a tool that fails silently gets trusted less than one that fails loudly
— and one that fails loudly *with a reason* gets trusted for the right reasons.

**Pre-empts** *"What does it do when it cannot answer?"* It refuses with a code,
a reason, the register entries that stopped it, and what you may read instead.
`NO-GO` is an output. `SCALE_BELOW_FLOOR` is an output. Neither is a crash.

*Enforced by* `src/vpc.js:convertToRange`, `src/dcl.js:runReadiness`,
`src/dsm.js:validateScale`.

### M10 · Nothing unreproducible may be reported
> If it cannot be re-derived from its stated inputs, it is not a result — it is
> an anecdote with a decimal point.

**Why:** for four releases the population source was never seeded. Every number
was arithmetically correct and **no result could be reproduced from its own
parameters.** That defect was found by an audit, not by a bad number — which is
exactly why the rule is structural rather than attentional.

**Pre-empts** *"Show me the same result twice."* The seeded path is mandatory,
and the portability suite re-runs the falsification checks against a new
deployment's own constraints rather than trusting the original run.

*Enforced by* `src/population.js:randomScalars`, `src/fip.js` (F1b),
`src/dcl.js` (D01).

### M11 · No dial reaches past a gate
> Where a weight can be turned, a ceiling bounds it; where a decision can be
> flattered, a gate refuses it.

**Why:** an adjustable weight on a linear sum is a licence — `w_RWD`·12 outvotes
a DCQ of 0.10, reproducing the HPA failure with a slider.

**Pre-empts** *"Can I configure it to tell me to deploy?"* You can configure the
weights. You cannot configure past the caps, and no weighting produces a DEPLOY
band while the trust band does not endorse the run. That limit is tested, not
promised.

*Enforced by* `src/radv.js` (water-filling, gate conjunction),
`src/dsm.js:combineScales` (source ceiling), `src/dcl.js` (attestation).

### M12 · The pitch is under the same audit as the register
> Every sentence of the narrative names the articles that back it, and a claim
> no article supports fails the suite.

**Why:** the most common way a rigorous system becomes an unsafe one is
re-description. The mechanism is unchanged, the marketing drifts, and the
liability follows the words. A register that rots is checked — so is a pitch.

**Pre-empts** *"Who wrote this summary, and what makes it true?"* The three
sentences are in the repository, each mapped to articles, each article mapped to
a mechanism, and the check runs with the tests. If the code moves and the
sentence does not, the build fails.

*Enforced by* `src/mc.js:verifyCovenant`, `tests/run.mjs`.

---

## 4. The Minimum Viable Narrative

Three sentences, in the brief's three slots. Each declares the articles that
must remain true for it to remain honest.

> **[1 · What it does]** It measures how far a deterministic model of a keyspace
> sits from the aggregate activity it claims to describe, and reports that
> distance with a ceiling on how much of it you may use and a named cause for
> the remainder.
>
> **[2 · Why it is better]** It beats a confidence score by refusing to let any
> strong factor rescue a weak one — every composite is a geometric mean beneath
> explicit caps, so the number can fall and cannot be talked up, and each of
> fourteen failure modes ships with the control that bounds it and the residual
> the control leaves.
>
> **[3 · What the operator gains]** The operator gains a triage order and a
> liability ledger — where to look, how much of the run to read, and what they
> accepted in writing — which is authority over the search and **none over the
> outcome.**

Backing: (1) → M01, M08 · (2) → M02, M03, M08 · (3) → M06, M09, M12.

Five articles — M04, M05, M07, M10, M11 — are declared **pitch surplus**, each
with a reason. A three-sentence pitch cannot cite twelve articles, and a pitch
that pretended to would be precisely the over-claim this covenant forbids.
Surplus is declared, never silent.

**One claim the narrative does not make:** that any of this improves an
outcome. The system resolves informational debt. *The process is the profit.*

---

## 5. What the Covenant forbids

The narrative and every derivative summary are checked against a forbidden
vocabulary — words the system cannot honour:

`guaranteed value` · `guarantees a return` · `predicted gain` ·
`best-case scenario` · `risk-free` · `proven safe` · `proven profitable` ·
`will not fail` · `always accurate`

Each is refused for the same structural reason: the system holds no prices,
balances, holdings or fills, and has no obligor. A claim requiring either is a
claim about a different system.

---

## 6. Why this is the intellectual property

Not the engine. The engine is a competent measurement pipeline over an unusual
manifold, and a competent team could rebuild it.

What transfers is the **discipline of refusing to let a number mean more than it
earned** — and the discipline is only an asset if it is enforced rather than
espoused. So the Covenant is executable:

- every article names a mechanism, and the suite fails on a dangling citation;
- every conflict is resolved by a rule that ends in a decision;
- every pitch sentence names its backing, and unbacked claims fail the build;
- every declared surplus of coverage states why it is surplus.

The register taught this lesson first (`E14`): *a document that drifts from the
code becomes a document of what was once true, and someone trusts it.* The
Covenant is the same rule applied to the philosophy, and to the pitch.

**The asset is not that we had these principles. It is that the repository fails
if we stop having them.**
