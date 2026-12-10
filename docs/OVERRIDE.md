# Operational Override — the ledger, and the line that does not move

**Status:** implemented. `src/override.js` (schema `scalarverse.override/1`),
CAH integration, CLI `--override` / `--utility`.
Companion: [`TSW.md`](TSW.md) (the window being overridden around),
[`ERR.md`](ERR.md), [`COVENANT.md`](COVENANT.md), [`CAH.md`](CAH.md).

---

## 0. The response, in one paragraph

Two thirds of this request are buildable and are built: **an override ledger**
(a genuine governance artefact — deviations should be declared, scoped,
attributed and reviewable) and a **utility framing report** that states, in the
operator's own vocabulary, what the record says has *not* been established.
The third component — an override that **suspends** the aggregate-only boundary
(E08) or the zero-sum finding (M07) so that the window can be treated as found
capital — is not implemented, because an override is a decision about what may be
**done** and never a decision about what has been **observed**. `ProxySignal` is
not implemented either, because it is a scalar multiple of the window (see §4).
Both refusals are stated *on the artefacts*, not only here.

---

## 1. Why the refusal is not deference to a principle

The request treats E08 and M07 as "conflicting philosophical mandates" that can
be subordinated. They are not mandates. Look at what each one actually says:

| Entry | Text | What kind of claim is it? |
|---|---|---|
| **E08** | *"The system cannot see individual wallets, balances, or holders."* | A statement about **the instrument**. |
| **M07** | *"The sign is declared and confirmation scores as null"* → a found fund is **zero-sum**. | A statement about **arithmetic**: the aggregate is unchanged. |

An override is a decision about what may be done. It is never a decision about
what has been observed.

- No ledger entry, signature or contingency mode changes **what the pipeline has
  measured**. There is no disposition of E08 under which a balance becomes
  visible to it, because it has never had one to begin with. **An override can
  suppress the label. It cannot supply the data.**
- No entry makes a transfer non-zero-sum. Declaring a window a *"Found Fund"*
  makes the phrase **true in the record and false in the world** — which is the
  definition of a relabelling, and relabelling is the failure mode the Covenant
  was written to prevent (M12).
- `checkIntent()` is **not an obstacle standing between the system and its use**.
  It is the last line of a computation that was correct at every step before it.
  Routing around it produces a number that *resembles* this system's output
  without having been computed by it — while every downstream artefact (the
  register's citation check, the Covenant's drift test, the CAH's
  `Consistency(MVN)`) would still report the system as **intact**.

That last point is the decisive one. A bypass would not merely be a bad number;
it would be a **silent** bad number, certified as trustworthy by machinery that
had no way to see it. That is precisely the failure the CAH exists to detect —
committed inside the thing that reports it.

---

## 2. What the ledger does — the buildable part

### 2.1 The split is declared as data

| Non-overridable | Why |
|---|---|
| `E08` | bounds what was **measured**; suppressing the label does not supply the data |
| `M07` | bounds what is **arithmetically true**; an override changes the description, not who bears the mirror loss |
| `INTENT_GATE` | the last line of a correct computation; bypassing it yields a silent failure |

| Overridable | Cost |
|---|---|
| `DCL_OPERATOR_ATTESTATION` | the deployment gate reads `DEGRADED` rather than `GO` for the duration |
| `VPC_VOLATILITY_GATE` | currency figures produced for an interval the estimate calls dominated |
| `DSM_CONFIDENCE_FLOOR` | a scale converted below the support level the register sets |

**The system is not immovable.** Genuine strictness settings can be relaxed —
scoped, attributable, expiring, and **with their cost acknowledged in the same
request**. An override accepted without its cost stated is a defeat, not a
decision, so that case is refused (`COST_NOT_ACKNOWLEDGED`).

### 2.2 Every outcome is a ledger entry

```js
requestOverride({ operator, constraint, justification, scope, expiresAt, acknowledgedCost })
```

| Status | Meaning |
|---|---|
| `GRANTED_SCOPED` | effective within scope, and the deployment gate degrades for its duration |
| `REFUSED_STRUCTURAL` | **recorded and not effective** — the entry exists in the audit trail |
| `COST_NOT_ACKNOWLEDGED` | an overridable constraint, but the deviation did not name what it spends |
| `UNKNOWN_CONSTRAINT` | refused rather than assumed benign — a system that defaults to yes is a rubber stamp |
| `INVALID` | no operator, no constraint or no reason; what cannot be logged is not an override |

A refused deviation **still gets an entry**. The fact that it was attempted is
exactly what a compliance function needs to see.

### 2.3 The attempt is visible to the auditor

The CAH now accepts `overrideLedger`:

```
CAH DEGRADED · T=0.340   (before overrides: 0.500)
recompute  min(1, 1, 0.5) = 0.5
           then capped to 0.34 by 1 attempted structural override(s) = 0.34
note       1 attempt(s) were logged to override a STRUCTURAL constraint.
           Those attempts were recorded and were not effective; they cap this
           reading at 0.34. An override can suppress a label; it cannot supply
           a measurement.
```

An attempted structural bypass **caps** the reported trust; a granted scoped
override costs 0.05 each. This is the mechanism that makes the refusal
compliance-grade rather than editorial: the bypass cannot hide inside the audit.

---

## 3. Action Set 3 — the deployment pathway, honestly

There is no pathway to *"immediate resource extraction"* from this system,
because the pipeline contains no observation of resources. What exists is a
pathway to **a defensible deviation record**, which is what a real deployment
needs when an operator wants to run outside a default:

```
1. request the override            --override --constraint <id> --operator <name> \
                                   --justification <text> --cost <what it spends>
2. read the outcome                GRANTED_SCOPED → proceed inside scope and expiry
                                   REFUSED_STRUCTURAL → the entry is logged; the
                                   measurement is unchanged
3. the CAH reflects it             the reading drops; the note names who tried what
4. the record outlives the run     the ledger is the artefact
```

That is the "cheat sheet for making the system work in the real world" the
request asked for — with the one line it cannot contain: **there is no setting
under which this system knows where money is.**

---

## 4. ProxySignal — not implemented, and why

The request proposes:

```
ProxySignal = TSW × (Confidence_S / Variance_TSF)
```

Two defects, both checkable without trusting this document:

### 4.1 It is a constant multiple of the window

`Confidence_S` (from `combineScales`) and `Variance_TSF` (from `estimateTargetScalar`)
are **run-level scalars** — single numbers per run. Their ratio `k` is a positive
**constant across the entire run**:

```
Confidence_S = 0.8609    Variance_TSF = 0.3092    k = 2.7846

TSW 0.1 → ProxySignal 0.278
TSW 0.4 → ProxySignal 1.114
TSW 0.9 → ProxySignal 2.506        order preserved
```

`ProxySignal = k × TSW` is a **monotone rescaling**. It preserves the complete
ordering of the window while adding **no information whatsoever**. It does not
bypass `checkIntent()` by *computing* anything new — it bypasses it by **being
named differently**. The "demand metric" and the "prediction metric" are the same
metric in a larger font.

### 4.2 Divided by variance, it diverges in the wrong direction

If `Variance_TSF` is a variance, it has units of TSF² and dividing a TSF-scaled
window by it is **dimensionally incoherent** — the same error rejected earlier
for Ψ. Taking the only coherent reading (variance of the interval):

| Interval width | Ratio `Conf / Var` |
|---|---|
| 0.66 (unsure) | 7.9 |
| 0.20 (sure) | 86 |
| 0.02 (collapsed) | **8600** |

The metric is **unbounded**: as the interval narrows toward a point,
`ProxySignal` → ∞. A run whose estimate *collapsed* produces an **infinite
demand for resources**. That is the inverse of a confidence measure, and it
rewards precisely the failure the entire register exists to catch — an
overconfident instrument shouting its loudest when it knows least.

**What would be needed for a real demand metric:** a quantity that varies with
information *not already in the window* — for instance a computation over the
independent aggregate stream data. That is a legitimate artefact and a different
request; it is not obtainable by multiplying the window by a constant.

### 4.3 What replaced it

`utilityFraming()` — an artefact that cannot be mistaken for an output stream:

- `proxySignal.implemented === false`, with the derivation and both defects
  stated **on the object**;
- `notEstablished` — the three things the record says are *not* known (the
  location of any funded key; that a window is a found fund; any expected
  utility gain);
- `standing` — *"An override can suppress a label. It cannot supply a
  measurement. The ledger records the attempt; the world does not change."*

---

## 5. Files

| File | Role |
|---|---|
| `src/override.js` | `NON_OVERRIDABLE`, `OVERRIDABLE`, `requestOverride()`, `utilityFraming()`, `overrideSummary()` |
| `src/cah.js` | `overrideLedger` — attempts lower the reported trust and are named in the note |
| `tests/run.mjs` | the overridable/structural split, every refusal status, the ProxySignal derivation checked arithmetically, and the CAH penalty |
| `docs/TSW.md` | the window this module is a ledger about |

---

## 6. The one line

> An override can suppress a label. It cannot supply a measurement.
> The ledger records the attempt; the world does not change.
