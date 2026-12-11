# ADR-001 — the Declared Balance Reconciliation sidecar, and why it suspends

**Status:** accepted. Module [`../src/dbr.js`](../src/dbr.js) (schema
`scalarverse.dbr/1`). Tested by [`../tests/dbr.test.js`](../tests/dbr.test.js).
Deliberately **unwired**: no runtime module imports it.

**Decision.** There will be no balance adjudicator inside this system. There
will be one sidecar, invoked out of band, that reconciles an operator's two
declared vectors and refuses when they disagree — and that refuses, on
principle, to run in either of the two modes that would have made it a balance
instrument. The sidecar is **SUSPENDED**: it computes, it refuses, and it emits
no directive. Its output is an audit artefact, not an input to a decision.

---

## 1. The problem this record decides

Three designs were on the table for turning a declared balance into something
the pipeline could rank:

| Design | What it would do | Verdict |
|---|---|---|
| **TRANSACTIONAL** | the pipeline observes per-wallet balances and reconciles against them | **forbidden** — §3 |
| **OBSERVER** | the pipeline derives the balance from the reference it then checks | **tautological** — §2 |
| **SUSPENDED** | an out-of-band sidecar reconciles two operator-supplied vectors and refuses on disagreement | **adopted** — §4 |

The order matters: the two rejections are not preferences, they are proofs. The
adopted design is what remains when both proofs hold.

---

## 2. OBSERVER is tautological

OBSERVER proposes that the system *infer* each row's balance from the reference
series it will later be checked against — "observe" the balance by setting it
equal to the model's own scalars, scaled to the declared total.

### 2.1 The algebra

Let the reference be the weight vector $w$ with $W = \sum_i w_i$, total declared
balance $S$, and $n$ rows. OBSERVER sets

$$b_i^{\text{OBS}} := \frac{S}{W}\, w_i \qquad\text{(the balance vector is the weight vector, rescaled)}$$

The realized share and the declared share are then

$$s_i = \frac{b_i}{S} = \frac{w_i}{W}, \qquad \hat{w}_i = \frac{w_i}{W}$$

so the proof ratio collapses to the identity

$$\text{RatioProof}_i \;=\; \frac{s_i}{\hat{w}_i} \;=\; \frac{w_i/W}{w_i/W} \;=\; 1 \quad \forall i.$$

**The reference cancels.** No property of the data survives — not the number of
rows, not the shape of the distribution, not the total, not the scale. Every
input whatsoever produces RatioProof $= 1$ on every row, and OBSERVER certifies
every input as consistent, including input that is pure invention.

> A test that cannot fail is not a test. OBSERVER does not measure a
> reconciliation; it restates its own assumption with more arithmetic.

This is the same class of error the register already records as **E15**: a proxy
read as if it were its referent. OBSERVER is E15 with a reconciliation step
bolted on, and the reconciliation step is what hides it.

### 2.2 The claim is executable, not asserted

`observerTautology(weights)` in [`../src/dbr.js`](../src/dbr.js) returns exactly
the vector OBSERVER would certify. On any admissible input its `vacuous` flag is
`true` and `maxDeviation` is below $10^{-12}$ — the only deviation available is
floating-point error. The ADR does not ask to be believed; it ships the
counter-example and a test that drives it.

`dbr({mode: 'OBSERVER', …})` refuses with `MODE_REFUSED` and names this
derivation in the reason string.

### 2.3 The residual

OBSERVER's degeneracy is not repaired by requiring the weights to be
"independent" within a run: the pipeline has exactly one reference series per
population, so *any* balance derived from it is the same vector. There is no
weaker version of OBSERVER that measures anything, which is why the mode is
refused rather than bounded.

---

## 3. TRANSACTIONAL is forbidden

TRANSACTIONAL proposes that the pipeline *observe* per-wallet balances — read
them at the boundary, hold them in the state vector, reconcile against them.

This is not a strictness setting. It is a different system.

### 3.1 The two boundaries that forbid it

`NON_CALIBRABLE` ([`../src/flip.js`](../src/flip.js)) lists the parameters that
no authority tier may revise, because moving one changes what the system
**observed** rather than what it **concluded**. Two of its five entries are
exactly the boundaries TRANSACTIONAL would have to repeal:

| Entry | Module / path | Why it forbids TRANSACTIONAL |
|---|---|---|
| `edfp.aggregateOnly` | `src/edfp.js` → `validateObservation()` | the **observation** boundary: the frame cannot see individuals. Per-wallet balances are not a finer setting of it — they are outside it. |
| `kgs.boundary` | `src/kgs.js` → `kg:Boundary` | the **schema** boundary: address, key, balance and holder fields are forbidden in the graph. A balance vector has no legal representation. |

`validateObservation()` refuses any stream carrying `balance`, `address`,
`wallet`, `privateKey` or `key`, by name. `kgs.js`'s `FORBIDDEN_FIELDS` repeats
the refusal at the schema level. TRANSACTIONAL would have to defeat both, and
FLIP cannot propose against either: a proposal returns
`REFUSED_NON_CALIBRABLE` **at every tier** — it is recorded as a governance
event, not applied (docs/FLIP.md §4).

### 3.2 Why the refusal is derived, not cited

Citing a registry is not a proof: a registry can change. So the module checks
the premise before relying on it. `transactionalBasis()` re-reads
`NON_CALIBRABLE` and reports which blockers are missing (the ids themselves live
in `TRANSACTIONAL_BLOCKERS`); `dbr()` calls it before refusing on TRANSACTIONAL
grounds and — if a blocker had been repealed — refuses
with a *different* code and a different reason, because the original argument
would no longer be true.

> A refusal that keeps citing a rule after the rule is gone is worse than no
> refusal: it launders a repealed boundary as a live one.

A test removes a blocker from the registry and asserts the refusal changes its
grounds. That is the difference between a documented constraint and an enforced
one.

### 3.3 The residual

The module cannot prove that its *caller* is not running a TRANSACTIONAL
pipeline somewhere else. It can only refuse to be the module that does. That
residual is the reason §4 keeps the sidecar unwired and audited rather than
merely optional.

---

## 4. SUSPENDED: what is actually adopted

`dbr()` accepts **operator-supplied** vectors — declared balances, declared
weights, and a provenance record — and answers one question: *do these two
vectors agree with each other?*

### 4.1 The quantities

With $b_i \ge 0$, $w_i > 0$, $S = \sum_i b_i$, $n$ rows:

$$\text{DBR}_i \;=\; \frac{b_i/S}{1/n} \;=\; \frac{n\,b_i}{S},
\qquad
\text{RatioProof}_i \;=\; \frac{b_i/S}{w_i/W}.$$

$\text{DBR}_i$ is a pure shape statistic: $\frac{1}{n}\sum_i \text{DBR}_i \equiv 1$
and $\sum_i \text{DBR}_i \equiv n$ for **any** input, so it is always meaningful
and never wrong — and, precisely for that reason, never evidence. The test is
$\text{RatioProof}$: the realized share against the declared share. For a
consistent input ($b_i = B \cdot w_i$) every ratio is exactly 1; for unrelated
vectors it spans orders of magnitude.

### 4.2 The three gates

| Gate | Refuses when | Code |
|---|---|---|
| **provenance** | class not in {`ATTESTED_CHAIN`, `ATTESTED_OPERATOR`}, no source, no parseable `observedAt`, or both anchors identical | `CONFLICTED_ANCHOR` / `NO_INDEPENDENT_ANCHOR` |
| **schema** | rows < 2, non-finite or negative balance, weight ≤ 0, duplicate index, zero total | `SCHEMA_MISMATCH` |
| **proof** | any row's RatioProof outside `TargetTolerance` `[0.9, 1.1]` | `CONFLICTED_ANCHOR` |

`TargetTolerance` (`TARGET_TOLERANCE` in the module) is **±10% symmetric in log
space** about 1 — $1/1.1 = 0.909\ldots$,
so the band is $[0.9, 1.1]$ by construction rather than by round numbers. It is a
judgement, it is echoed on every record, and it is the one number in this ADR a
deployment may choose differently.

`MODEL_DERIVED` is admitted to `PROVENANCE_STRENGTH` only so it can be refused
**by name**: this system's model holds no balance column
(docs/LIVE_SYNC.md §7), so a model-derived balance is a relabelled scalar — E15
again, arriving through the front door of a field called `provenance`.

### 4.3 Independence is a gate, not a comment

§2 showed that a proof between a vector and a rescaling of itself is vacuous.
The same failure returns in a subtler form if both declared vectors share one
origin. So `balanceAnchor` and `weightAnchor` are required, and must differ.
This is the only defence against a *consistent fabrication*: the module cannot
tell whether a pair of vectors is true, but it can refuse a pair that is
self-referential, and it names which one it did.

### 4.4 Why "suspended"

The mode is not a severity. It is a statement that the reconciliation emits
**no directive**: the record carries `emitsDirective: false` and appears
nowhere in the directive graph, the knowledge graph, or the UI. It is an audit
artefact. Every record also carries `doesNotProve[]`, because the most
dangerous artefact in this system is a number that has travelled one step
further than its evidence.

---

## 5. Consequences

1. **`src/dbr.js` stays unwired.** Nothing in `main.js`, `worker-core.js`,
   `adapter.js` or `ui.js` imports it, and a test asserts that. Wiring it would
   put an operator-supplied vector inside a pipeline whose entire published
   finding is that no balance is observable — and would let E15's fence be
   walked around rather than tested.
2. **The module cannot make the bridge positive.** PCI's measured bridge
   (ρ ≈ −0.26, E15) is unaffected here. A reconciliation says two vectors
   agree; it says nothing about whether SNR orders wealth. Fixing *that* is the
   FLIP action in the manifesto, and it is not this module's job.
3. **A refused reconciliation is a governance event.** It is recorded with its
   code, its row and its reason, exactly as a `REFUSED_NON_CALIBRABLE` proposal
   is. A refusal is an output, not a crash.
4. **The tolerance is the only tunable.** Everything else in this ADR is
   derived. If a deployment widens `[0.9, 1.1]`, it widens the claim that a
   disagreement is a disagreement — and that is a decision that belongs on the
   record, not in a default.
5. **The reconciliation is O(n) and stack-safe to scale.** The extremes are
   folded, not spread, so a 300,000-row vector reconciles in a few hundred
   milliseconds rather than overflowing the argument stack. There is no
   sampling and no streaming: the whole vector is held, because a "share"
   is meaningless without the total it is a share of.
6. **What this does not buy.** No balance becomes observable. No possession
   claim becomes available. PCI is unchanged. The system still cannot see the
   money; it can now say, of two vectors it was handed, whether they were
   describing the same population — and refuse to say more.

---

## 6. Reproducing this document's claims

```
node tests/dbr.test.js
```

The suite drives all three modes, both refusal families, the tolerance
boundary, and the OBSERVER identity. The identity in §2.1 is asserted
numerically: `maxDeviation < 1e-12`.
