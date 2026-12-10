# IROI — Informational Return on Investment inside INVESTIGATE

**Status.** Normative. Implements Action Sets 1–2 of the IROI directive.
Schema `scalarverse.iroi/1`. Implementation: `src/iroi.js`; exercised by
`node src/atf-cli.js --iroi`. Depends on [`MSE.md`](MSE.md) and [`ATF.md`](ATF.md).

The ATF established that COMMIT is infeasible (ATF §1.1), so the objective moves
from *executing a mandate* to *maximizing informational return per unit of
computation while inside the uncertainty envelope*.

---

## 1. Pareto Frontier Selector (Action Set 1)

Replaces "top-$K$ by $LI$" with a non-dominated sort over two competing
objectives, so candidates are chosen for **quality of insight**, not proximity
or breadth.

### 1.1 Objectives

**A — information yield per unit of divergence proximity**

$$
\text{infoYield}_i = \frac{H_i\,(1 - V_i)}{\max\left(1 - LI_i,\ d_{\min}\right)}
\qquad d_{\min} = \tfrac{1}{12}
$$

- $H_i$ — local entropy of $\mathcal{D}$ (how much structure is still unresolved)
- $(1 - V_i)$ — entropy *headroom*: variance already saturated carries little new information
- $1 - LI_i$ — divergence proximity (distance from the ridge core toward $\partial\mathcal{M}$)
- $d_{\min}$ — denominator clamp; without it a ridge-core point ($LI \to 1$) produces a spike that is arithmetic, not insight

**B — gap-filling coverage against the void density map**

$$
\text{coverage}_i = \text{sparsity}_i \cdot \text{voidAffinity}_i
$$
$$
\text{sparsity}_i = 1 - \frac{n_i}{\max_j n_j},
\qquad
\text{voidAffinity}_i = \begin{cases} 1 & d_{\partial V} \le 0 \\[2pt] \dfrac{1}{1 + d_{\partial V}/w} & d_{\partial V} > 0\end{cases}
$$

$n_i$ is the occupancy of the point's grid cell, $d_{\partial V}$ the signed
distance to the nearest void surface, $w = 0.15$ the shell width (§3 of MSE).

The two objectives genuinely conflict: maximizing A favours entropy-rich ridge
shoulders, maximizing B favours empty cells at void shells. Measured on a real
sample, A spans 0.4–3.8 and B spans 0.00–0.99 with a frontier of ~25 of 6000
points — the trade-off is substantive, not decorative.

### 1.2 Non-dominated sort

For both objectives **maximized**, point $i$ is dominated iff

$$
\exists j \neq i:\ a_j \ge a_i \ \land\ b_j \ge b_i \ \land\ (a_j > a_i \lor b_j > b_i)
$$

The frontier is the non-dominated set, ordered by descending A. Crowding
distance (normalized per objective, endpoints infinite) is reported alongside
every member.

### 1.3 Spread-preserving selection

Taking the frontier's head would collapse onto objective A. The selector uses
**greedy max-min (farthest-point) sampling** in normalized objective space:

```
S ← { argmax a }                                  # seed at the A-extreme
while |S| < count:
    pick c ∈ frontier \ S maximizing  min_{s∈S} ‖(â(c), b̂(c)) − (â(s), b̂(s))‖
```

Each pick maximizes its minimum distance to what is already chosen, so the
selection spans the trade-off. Deterministic; ties broken by index.

---

## 2. Minimal Perturbation Hypothesis Generation (Action Set 2)

The SIH verdict becomes an active experiment designer rather than passive
feedback.

### 2.1 Resolution ladder and the power law

Measure $\text{resolution}(m) = \lvert\text{effect}\rvert / (2\,\mathrm{sd}_{boot})$
at a small ladder of injection masses (default ×1, ×2, ×4 of the base), then fit

$$
\text{resolution}(m) = A\,m^{\beta}
$$

by least squares on $(\ln m, \ln\text{resolution})$. Solve for the smallest
integer mass clearing the bar:

$$
m^{*} = \left\lceil \left(\frac{\text{bar}}{A}\right)^{1/\beta} \right\rceil,
\qquad \text{bar} = 1.0
$$

### 2.2 The soundness gate — why $m^{*}$ is sometimes withheld

A power law assumes resolution **rises monotonically** with $m$. On real data at
small $n$ that assumption fails outright: the effect estimate changes sign across
the ladder (measured: $+2.6\times10^{-4}$ at $m{=}100$, $-4.0\times10^{-4}$ at
$m{=}400$ for one sample; the reverse for another). Fitting a power law anyway
produced $\beta = -0.66$ with $R^2 = 0.16$, and the fitted $m^{*}$ moved by an
order of magnitude between runs.

The law is therefore marked **unreliable** unless *all* of:

| condition | meaning |
|---|---|
| $R^2 \ge 0.9$ | the power law actually describes the ladder |
| $\beta > 0$ | resolution rises with mass |
| monotonicity $= 1.0$ | every adjacent pair increases |
| $\ge 3$ ladder points | enough to fit anything at all |

When unreliable:

- **$m^{*}$ is withheld** ($\texttt{minimalMass: null}$) — it is not reported as a guess;
- **P1 is suppressed** — no mass prescription is invented;
- **P0 (calibrate) is emitted instead** — the cheapest correct next test is to *characterize* the curve, not to extrapolate from it.

This is the same principle as the SIH's `underpowered` verdict: the system
reports that it cannot yet answer, rather than answering badly.

### 2.3 Prescription classes

Prescriptions are not interchangeable, so they are ranked in three classes:

| class | meaning | ranking |
|---|---|---|
| `evidence` | buys information | by IROI |
| `calibrate` | establishes the resolution curve so $m^{*}$ is interpolated, not invented | by IROI |
| `de-risk` | buys confidence in the measurement (seed replication) | by IROI |
| `robustness` | falsification checks paid exactly once | **last, by cost** |

`robustness` prescriptions (grid $B$, neighbourhood $k$) have IROI ≈ 0 by
construction — they buy no $\Omega$ precision. They are still **not optional**:
if $\bar\Omega$ turns out to be grid-dependent, every headline number is
disqualified. Ranking them last keeps the ordering honest; scheduling them at all
keeps it valid.

### 2.4 The IROI metric

$$
\text{IROI}_{\text{CI}} = \frac{\Delta\text{CI}}{\text{cost}_{\text{relative}}},
\qquad
\text{IROI}_{\text{res}} = \frac{\Delta\text{resolution}}{\text{cost}_{\text{relative}}}
$$

with the analytic CI model

$$
\text{CI}' = 1 - (1 - \text{CI})\sqrt{\frac{n}{n_{\text{eff}}}}
$$

*exact within the $\sqrt{n}$ sampling model*, not a fitted curve. Because
$n_{\text{eff}} = n + m$, raising the injection mass moves resolution (decision
power) far more than CI (estimation precision). Both are reported so the two are
never conflated.

**Cost model** (ordinal proxy, deterministic, documented):

$$
\text{cost}(n, m, B, k) = n\,(1 + \log_2 k) + B^3 + m
$$

$n\log k$ is the k-NN pass, $B^3$ the occupancy grid, $m$ the injection. Absolute
units are meaningless; ratios between prescriptions are not.

### 2.5 The goalpost exclusion

The perturbation set contains **measurement parameters only** — mass, seed, $B$,
$k$, $n$. It excludes every parameter of the decision rule:

```
RULE_PARAMS = ['sensitivity', 'effectFloorRatio', 'minPower', 'resolutionBar']
```

Tuning those also "resolves" ambiguity — by lowering the bar. A hypothesis
generator that can perturb its own acceptance criterion is not doing science; it
is goalpost-moving. The exclusion is reported in every output.

---

## 3. Output

```js
{
  schema: 'scalarverse.iroi/1',
  verdict: 'investigate',
  baseline: { Omega, ciLevel, interval, resolution, verdictLabel, samplePoints, baseMass, seed },
  ciModel: 'CI′ = 1 − (1 − CI)·√(n/n_eff) …',
  powerLaw: { A, beta, r2, n, bar, minimalMass, reliable, monotonicity, signFlips, note },
  ladder: [ { mass, resolution, ratio, power, verdict, noiseFloor, measured } ],
  prescriptions: [ {
    rank, id, class, hypothesis,
    perturbation: { param, from, to },
    rationale, predictedCI, deltaCI, predictedResolution, deltaRes,
    cost: { units, relative }, iroiCI, iroiRes, resolvesVerdict,
    falsifier, status: 'untested', pareto
  } ],
  paretoFront: ['P5', 'P1'],
  excluded: { params: [...], reason },
  costModel: '…'
}
```

Every prescription carries a **falsifier** and `status: 'untested'` — nothing is
pre-marked as verified.

---

## 4. Measured behaviour

```bash
node src/atf-cli.js --n 6000 --mass 100 --iroi
```

```
[IROI] Pareto frontier selector
  evaluated 6000 · frontier 25 · selected 8
  #1 idx   1329  A(infoYield) 3.59  B(coverage) 0.064  H 0.81  LI 0.860
  #2 idx    797  A(infoYield) 0.48  B(coverage) 0.991  H 0.66  LI 0.299

[IROI] Minimal perturbation hypotheses
  power law: resolution = 1.009e-5·m^1.822  R²=0.998  monotone=true  m*=554
  #1 P5 [evidence]  n: 6000 → 12000    ΔCI 2.14e-3 · Δres 0.019 · cost 0.998×  ★pareto
  #2 P1 [evidence]  mass: 100 → 554    ΔCI 3.15e-4 · Δres 0.957 · cost 1.011×  ★pareto
  #3 P2 [de-risk]   seed: …→ …+1       ΔCI 2.32e-4 · Δres 0.019 · cost 1.007×
  #4 P4 [robustness] k: 12 → 24        ΔCI 0 · cost 1.142×
  #5 P3 [robustness] bins: 24 → 48     ΔCI 0 · cost 3.333×
```

P5 outranks P1 on IROI: doubling the sample buys more *estimation precision* per
unit cost than buying decision power. Both sit on the $(\Delta\text{CI},
\Delta\text{resolution})$ Pareto front, which is why both are surfaced rather
than ranked into insignificance.

---

## 5. Boundaries

- Prescriptions are **testable next steps**, not actions. Nothing is staged,
  signed, or broadcast by this module.
- No perturbation of the acceptance criterion (§2.5).
- Every number is conditional on the sample; the ladder deliberately runs
  subsampled to keep the cost model honest.
