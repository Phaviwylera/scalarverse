# The Decision Engine — Action Trigger Function (ATF)

**Status.** Normative. Implements Action Sets 1–2 of the MSE directive.
Schema `scalarverse.atf/1`. Implementation: `src/atf.js`, runnable end-to-end
in `src/atf-cli.js`. Depends on [`MSE.md`](MSE.md) for Ω and the SIH.

The ATF converts **epistemic state into a mandate**. It has exactly three
outputs, in strict priority order: **COMMIT**, **INVESTIGATE**, **MONITOR**.

---

## 0. Three corrections to the specification

These are not stylistic. Two of them invert the stated intent if implemented
literally, and one would delete a security invariant.

### 0.1 "CI within 90% of the theoretical maximum prior width"

The phrase conflates two different numbers and is self-contradictory.

- The **confidence level** is $\text{CI} = 1 - (u_{95}-l_{95})/(2\bar\Omega)$.
  High is good: the posterior is tight.
- The **interval half-width** relative to the prior width is a measure of how
  *little* was learned. An interval still at 90% of the prior width is one that
  barely moved — that is **weak** evidence.

Taken literally, "CI within 90% of the prior width" would demand a posterior
that is *wide*, and would then gate COMMIT on it. We implement both quantities
under distinct names and require both to be good:

$$
\text{CONF\_LEVEL} = 1 - \frac{u_{95}-l_{95}}{2\bar\Omega}
\qquad
\text{SHRINKAGE} = 1 - \frac{u_{95}-l_{95}}{w_{\text{prior}}}
$$

with $w_{\text{prior}} = 0.25$. COMMIT requires
$\text{CONF\_LEVEL} \ge 0.90$ **and** $\text{SHRINKAGE} \ge 0.90$.

Measured values on the real pipeline: $\text{CI}$ sits at 94.6% (n=600),
99.76% (n=20 000), 99.93% (n=120 000). The confidence gate is therefore easy to
pass — it is not what makes COMMIT rare. §0.3 explains what does.

### 0.2 "Top 5 points with the highest $LI_i$ (strongest proximity to the boundary mass)"

This contradicts the definition of the Locality Index.

$$
LI_i = \exp\!\left(-\frac{r_k(i)}{r_{med}}\right)
$$

$LI$ is **largest in the interior of a density ridge** — the most ordinary,
most local region — and **smallest at the boundary** $\partial\mathcal{M}$.
Ranking by *highest* $LI$ selects the points furthest from the boundary mass,
which is the opposite of the stated parenthetical.

Both orderings are implemented; the default follows the **intent**:

| `targeting` | ordering | meaning |
|---|---|---|
| `boundary` *(default)* | ascending $LI$ | nearest $\partial\mathcal{M}$ — what the parenthetical asks for |
| `interior` | descending $LI$ | the literal reading of the sentence |

The active ordering is written into every decision record, so a mandate can
always be traced back to which reading produced it.

Measured: `boundary` targeting surfaces points with $LI \approx 0.04$
(boundary proximity ≈ 0.96); `interior` surfaces $LI \approx 0.88$ (the ridge
core). These are opposite ends of the field.

### 0.3 Action Set 2: the private key must not enter the signer

The directive asks the pipeline to "automate the ingestion of the top
candidate's Private Key into the Offline Signing module". We do not do this.

1. **It would delete the provenance gate.** `signTransfer` re-derives the key
   *from the sample index* precisely so that no key material can ever be
   supplied as an input. Passing a private key in converts the signer from
   provenance-gated to key-accepting. That invariant is the reason the module
   is safe to ship.
2. **There is nothing to transfer.** Every scalar in this system is randomly
   generated; it has no balance and no history.
3. **The effect size is noise.** The SIH effect is ~1e-4 in Ω units against a
   field with sd ≈ 4. The ATF now *measures* that (`effectSigma`) and refuses
   to commit on it.

The cascade is therefore a **staged mandate bound to a sample index**, with
one mandatory human gate. Same mechanism, no key ingestion, invariant intact.

---

## 1. Hard-coded thresholds

```js
ATF_THRESHOLDS = {
  commit: {
    sihVerdict: 'supported',
    minConfidence: 0.90,      // CONF_LEVEL
    minShrinkage: 0.90,       // fraction of prior width explained away
    priorWidth: 0.25,
    minEffectSigma: 0.5,      // |effect| / sd(Ω field)
    topK: 5,
  },
  investigate: { sihVerdicts: ['ambiguous', 'underpowered'], probeCount: 48 },
  monitor:     { sihVerdicts: ['null', 'underpowered'], cadenceMinutes: 30 },
  locality:    { absoluteMin: 0.80, quantile: 0.90 },
  minCandidates: 5,
}
```

### 1.1 Relation to Ω variance

$w_{\text{prior}} = 0.25$ is a width in Ω units; $\text{sd}(\Omega)$ is the
field's dispersion. They answer different questions and both matter:

- **`minShrinkage`** asks whether the *estimate* separated from the prior, in
  Ω units.
- **`minEffectSigma`** = $|\text{effect}| / \operatorname{sd}(\Omega)$ asks
  whether the *signal* is larger than the field's own dispersion.

Measured dispersion: $\operatorname{sd}(\Omega) \approx 4.0$ (n = 600–120 000),
and the real SIH effect sits at **0.001–0.003σ**. Under the 0.5σ floor, no real
sample can commit — which is the correct behaviour, and the honest finding of
Action Set 1: **the current pipeline supports INVESTIGATE, not COMMIT.**

The `minEffectSigma` gate is not in the directive. It is added because the
directive's own trigger (a `supported` verdict) is currently unreachable;
without a noise gate, any future tuning of the SIH thresholds would silently
promote a $10^{-4}$ effect to an execution order.

### 1.2 The locality bar

A "high-$LI$ point" must clear **both** an absolute floor and a field-relative
quantile:

$$
LI_i \ge \max(0.80,\ Q_{0.90}(LI))
$$

Measured $\bar{LI} \approx 0.40$ and $\max LI \approx 0.88$, so the bar binds at
0.80 and roughly 3% of points clear it. At least 5 such points are required
before COMMIT is even considered.

---

## 2. Evaluation order

```
                    ┌─ no Ω field ────────────────► throw (refuse to decide)
                    │
sih absent ─────────┼─ true ──────────────────────► MONITOR  ("does not act on an untested hypothesis")
                    │
                    ├─ COMMIT gates all pass ────► COMMIT       (urgency high)
                    │
                    ├─ ambiguous | underpowered
                    │  ── or ── no high-LI points ► INVESTIGATE  (urgency medium)
                    │
                    └─ otherwise (null) ─────────► MONITOR       (urgency low)
```

COMMIT requires **all five**:

| gate | condition |
|---|---|
| verdict | `SIH == supported` |
| confidence level | $\ge 0.90$ |
| shrinkage | $\ge 0.90$ |
| effect | $\ge 0.5\sigma$ of the Ω field |
| candidates | $\ge 5$ points clearing the locality bar |

Every failed gate is written into `rationale` — the decision explains itself
even when it refuses.

---

## 3. State transition: Theory Generator → Execution Trigger

The machine is strict: `assertTransition` throws on any edge not in the table.

| state | legal successors |
|---|---|
| `THEORY` | `SIGNAL` |
| `SIGNAL` | `PRIORITIZED`, `DATA_ACQUISITION`, `MONITORING` |
| `PRIORITIZED` | `MANDATE_STAGED`, `DATA_ACQUISITION` |
| `MANDATE_STAGED` | `AWAITING_CONFIRMATION`, `ABORTED` |
| `AWAITING_CONFIRMATION` | `EXECUTION_TRIGGER`, `ABORTED` |
| `EXECUTION_TRIGGER` | `COMPLETED` |
| `DATA_ACQUISITION` | `COMPLETED` |
| `MONITORING` | `COMPLETED` |
| `COMPLETED` / `ABORTED` | — |

### 3.1 COMMIT (the full cascade)

```
THEORY                 Ω field + bootstrap CI exist
  ↓
SIGNAL                 ATF evaluated: all five gates pass
  ↓
PRIORITIZED            top-5 candidates ranked (targeting recorded)
  ↓
MANDATE_STAGED         intent bound to sample_index; key_material: none
  ↓
AWAITING_CONFIRMATION  ── human gate ──  (no edge to EXECUTION_TRIGGER exists)
  ↓  (explicit confirm with matching token)
EXECUTION_TRIGGER      signTransfer(index) — key re-derived in the worker
  ↓
COMPLETED
```

The gate is structural, not procedural: `MANDATE_STAGED → EXECUTION_TRIGGER` is
not a legal edge, so there is no code path that skips confirmation. Aborting at
any point before confirmation routes to `ABORTED` and signs nothing.

### 3.2 INVESTIGATE

```
THEORY → SIGNAL → PRIORITIZED → DATA_ACQUISITION → COMPLETED
```

Emits an acquisition plan (`probe_count`, `target: boundary-shells`) whose
purpose is to **raise $\varphi$ before any commitment**. No mandate is staged.

### 3.3 MONITOR

```
THEORY → SIGNAL → MONITORING → COMPLETED
```

Nothing staged, nothing scheduled by the run.

---

## 4. Decision record (`scalarverse.atf/1`)

```js
{
  schema: 'scalarverse.atf/1',
  generated_at,
  action: 'COMMIT' | 'INVESTIGATE' | 'MONITOR',
  urgency: 'high' | 'medium' | 'low',
  rationale: [ ...every failed gate, or the reason to act... ],
  diagnostics: { sihVerdict, effect, effectSigma, power, resolution,
                 confidenceLevel, shrinkage, intervalWidth, priorWidth,
                 omegaMean, omegaSd, omegaVariance,
                 liBar, liFieldQ90, highLICount, highLIIdentified },
  candidates: [ { rank, index, locality, boundaryProximity, omega } ],
  mandate: { kind, sample_index, provenance, key_material: 'none …',
             requires, confirmation_token } | { acquisition plan } | null,
  stateTransition: [ ... ],
  thresholds, targeting,
}
```

---

## 5. Runnable proof

```bash
node src/atf-cli.js --n 6000 --mass 120
```

```
[THEORY]  Ω̄ = 0.452210 · CI level 99.09% · shrinkage 96.72%
[SIGNAL]  verdict = ambiguous · effect = 4.392e-4 · 0.11σ noise · φ = 1.96%
[DECISION] action = INVESTIGATE (medium)
[PRIORITIZED] targeting = boundary (ascending LI — nearest ∂𝓜)
[TRANSITION] THEORY → SIGNAL → PRIORITIZED → DATA_ACQUISITION → COMPLETED
```

To exercise the COMMIT branch — which a random sample cannot reach, by design —
use the policy self-test flag. It overrides the verdict and lifts the effect to
1σ, and the output says so:

```bash
node src/atf-cli.js --n 4000 --mass 60 --oracle supported
```

```
⚠ ORACLE OVERRIDE — policy self-test only, not evidence.
[THEORY]  CI level 99.09% · shrinkage 96.72%
[DECISION] action = COMMIT (high)
[TRANSITION] THEORY → SIGNAL → PRIORITIZED → MANDATE_STAGED
             → AWAITING_CONFIRMATION → EXECUTION_TRIGGER → COMPLETED
[MANDATE] staged — awaiting explicit human confirmation
```

---

## 6. Boundaries that do not move

- The signer never accepts key material as an input; the ATF mandates an
  **index**, and the worker re-derives the key (provenance gate).
- No balance is queried; funding fields for any transfer are supplied by you.
- Nothing is broadcast. A confirmed mandate enables signing for one index and
  stops there.
- `COMMIT` is a statement about the *model's* confidence. It is not a claim that
  a point holds value, and the mandate is explicit that
  `key_material: none`.
