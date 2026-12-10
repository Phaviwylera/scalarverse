# ODAL — the Operational Dashboard Abstraction Layer

**Status.** Normative. Schema `scalarverse.odal/1`. Implementation
`src/odal.js`; exercised by `node src/atf-cli.js --odal`. Depends on
[`MSE.md`](MSE.md), [`ATF.md`](ATF.md), [`IROI.md`](IROI.md),
[`ARBITER.md`](ARBITER.md).

ODAL collapses the internal state into one number a non-specialist can act on,
and it owns the question of what that number is **allowed** to claim. The
internal vocabulary ($H_i$, $V_i$, $LI_i$, COMMIT/INVESTIGATE/MONITOR) does not
appear in the executive view at all.

---

## 1. The Decision Confidence Quotient (DCQ)

$$
\text{DCQ} \;=\; \min\Bigl(\ \bigl(\omega_{\text{mode}}\cdot p\cdot c\cdot i\bigr)^{1/4},\ \ \text{caps}\ \Bigr)
$$

| term | meaning | values |
|---|---|---|
| $\omega_{\text{mode}}$ | which mandate is dominant | POWER-LAW 1.00 · IROI 0.50 · LOCKED 0.25 |
| $p$ | power over noise | $\min(1,\ \text{resolution} / 1.0)$ |
| $c$ | estimate precision | bootstrap CI level |
| $i$ | assumption health | C0 1.00 · C1 0.70 · C2 0.35 |

### 1.1 Why a geometric mean and not a product

A raw product of four typical real values $(0.5,\ 0.07,\ 0.99,\ 0.70)$ is
**0.024**. A dashboard that reads 2/100 on every run is not a decision tool, it
is a brick — and in practice it teaches the reader to ignore the number, which
is worse than not showing one.

The geometric mean of the same terms is **0.39**. It keeps the property that
matters — *a weak factor cannot be rescued by a strong one* — while remaining
informative across the range a real system occupies.

### 1.2 Why caps are still needed

A geometric mean dilutes a disqualifying condition below the noise floor. An
otherwise excellent run that produced a Defensive Risk Brief would still score
0.77 and read as "supported". Each of these therefore applies a hard ceiling:

| condition | cap | the sentence the reader gets |
|---|---|---|
| C2 brief issued | 0.35 | the model's assumptions are in question in this run |
| SIH verdict `null` | 0.30 | no signal was measured |
| arbiter LOCKED / oscillating | 0.45 | the system cannot settle on a mode |
| SIH verdict `underpowered` | 0.55 | not enough evidence to decide |

Caps compose by taking the minimum, and **all** applicable caps are reported —
not just the binding one — so the reader sees every disqualifying condition, not
merely the worst.

### 1.3 Bands

| DCQ | band | what it says |
|---|---|---|
| ≥ 0.80 | **Well supported** | the evidence is strong enough to act on |
| ≥ 0.50 | **Directional only** | something is there, not yet resolved enough to rely on |
| ≥ 0.25 | **Fragile** | the assumptions are in question; treat every number as provisional |
| < 0.25 | **Not supported** | no usable signal; nothing here should inform a decision |

These are deliberately **not** COMMIT / INVESTIGATE / MONITOR. The internal
states are about what the engine does next; the bands are about how much a
reader should trust the output.

---

## 2. The Heuristic Proxy Agent (HPA)

As specified: deliberately over-simplified, ignores the MAU's internals, looks
only at its own score, and produces the Target Priority List when that score
clears the gate.

```
        ┌──────────────────────────────────────────┐
        │ HPA score = max(CI level, resolution)    │   ← the most optimistic
        └──────────────────┬───────────────────────┘     single number available
                           │
                 score > 0.8 ?
                    │            │
                  no           yes
                    │            │
             no override    build Target Priority List (top 5 by LI)
                                 │
                     does the rigorous DCQ agree?
                        │                    │
                      yes                   no
                        │                    │
              override ACCEPTED      override DECLINED
              list shown as a        list shown WITH its caveat,
              priority ordering      and the decline reason recorded
```

### 2.1 The measurement that forced a change

The brief asks the HPA to be "the most optimistic, lowest-effort interpretation"
acting as a "gut feeling override". Measured on the real pipeline:

| n | mode | CI | resolution | optimistic score | faithful DCQ |
|---|---|---|---|---|---|
| 2000 | IROI | 0.980 | 0.250 | **0.980** | 0.098 |
| 8000 | POWER-LAW | 0.995 | 0.202 | **0.995** | 0.201 |

The optimistic score is **0.98–0.995 on every run** — it is dominated by the
confidence interval, which is high at any workable sample size. Taken literally,
the HPA would fire and override on essentially every run, including runs where
the finding is a null result.

So the optimistic score **is** computed and **is** shown — that is the brief, and
it is genuinely informative. What it may not do is set the headline. The agent's
override is reported, and declined when the rigorous reading disagrees.

### 2.2 The gap is the most useful thing on the dashboard

The difference between the two numbers is exactly the difference between
*"I am confident in my estimate"* and *"my finding is supported"* — the two
things a non-technical reader is most likely to conflate. When the gap is large
the headline changes from a band label to:

> **A confident-looking number here is not a supported finding.**

### 2.3 The Target Priority List, faithfully

The brief specifies "highest $LI_i$ points" for "maximum perceived impact". That
ranking ships exactly as specified — and is labelled honestly:

$LI_i = \exp(-r_k/r_{med})$ is proximity to the **dense core** of the manifold,
so the highest-$LI$ points are the most ordinary, most interior points — the ones
*furthest* from the boundary the entire framework exists to study. The output
therefore states:

> This ordering reflects proximity to the dense core, which is the opposite of
> the boundary the model is designed to study. It is a perceived-impact ranking,
> not an evidence-based one.

The list is never padded: a four-point field yields four points.

---

## 3. Output (`scalarverse.odal/1`)

```js
{
  headline, band, label, dcq, dcqPercent, says,
  plainLanguage: ['This run scores 41 out of 100…', …],
  whatThisDoesNotMean: [
    'It does not mean any point, address or wallet is valuable.',
    'It does not predict prices, returns, or any market outcome.',
    'It is not financial advice, and nothing here should move funds.',
    'A high score means the model is internally trustworthy in this run…'
  ],
  capped, caps: [{ cap, reason }],
  divergence: { flagged, optimisticScore, rigorousScore, gap, note },
  terms: { modeWeight, powerFactor, precisionFactor, integrityFactor },
  hpa: { score, basis, note }
}
```

The `whatThisDoesNotMean` block is part of the schema, not decoration. A number
handed to someone who cannot audit it carries an obligation to state its scope.

---

## 4. Boundaries

- DCQ is a statement about **model trustworthiness in one run**, never about
  value, price, or any external outcome.
- The executive view never surfaces key material, balances, or addresses.
- The HPA cannot promote a reading to "supported"; it can only request it.
- Scope exclusions travel with every summary, through serialization, to the UI.

---

## 5. Measured behaviour

```
$ node src/atf-cli.js --n 4000 --mass 100 --odal

  A confident-looking number here is not a supported finding.
  DCQ 41/100 — Fragile
   · This run scores 41 out of 100 on decision confidence.
   · The model's own assumptions are in question in this run.
   · A simpler check would have scored this 99 out of 100, because it only
     looks at how precisely the numbers are measured — not at whether the
     finding holds up.
  WHAT THIS DOES NOT MEAN
   ✕ It does not mean any point, address or wallet is valuable.
   ✕ It does not predict prices, returns, or any market outcome.
   ✕ It is not financial advice, and nothing here should move funds.
   ✕ A high score means the model is internally trustworthy in this run —
     nothing about the world outside it.

  HPA score 0.986 (from confidence interval) · gate 0.8 · fired=true · override=false
   Declined: the optimistic score measures estimation precision, which stays high
   at any workable sample size, while the finding itself is not supported.
   Target Priority List (highest LI):
     #1 idx 1755 LI 0.883 …
   This ordering reflects proximity to the dense core, which is the opposite of
   the boundary the model is designed to study.
```
