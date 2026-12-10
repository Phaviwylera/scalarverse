# Metaphysical State Enumeration (MSE)

**Status.** Normative. This document supersedes the "wealth metric" reading of
the old Vector Imbalance Metric (VIM). Everything the system reports is a
statement about the **ontological gap** between a discrete mathematical
construct and a continuous probabilistic reality — not a statement about any
real wallet, balance, or address.

The reframing in one line:

> The system no longer searches the keyspace for pre-existing outliers. It
> **enumerates metaphysical states** of the simulation manifold and reports how
> far its own deterministic model can be trusted — the discrepancy is the
> object of study, and the result is a confidence level, not a list.

---

## 0. The two sides of the gap

| construct | symbol | what it is |
|---|---|---|
| deterministic mapping | $\mathcal{D}$ | `scalar → position → derived identity`, a pure function, no randomness |
| observed variance | $\mathcal{V}$ | the input-parameter distribution (modeled luminosity / aggregate-conditioned attributes) |
| simulation manifold | $\mathcal{M}$ | the occupancy field that $\mathcal{D}$ induces over the sampled space |
| external reality | — | the continuous probabilistic market, which the system never touches |

The gap between $\mathcal{D}$ (exactly known, discrete, finite) and $\mathcal{V}$
(estimated, continuous, unbounded) is what every metric below measures.

---

## 1. The Ontological State Vector $\Omega$

$\Omega$ is defined **per point** and is a vector field over $\mathcal{M}$. It is
*not* a wealth score. It is the weighted measure of the informational distance
between the deterministic mapping $\mathcal{D}$ and the observed statistical
variance $\mathcal{V}$, localized by proximity within $\mathcal{M}$:

$$
\Omega_i \;=\; f\bigl(\operatorname{Entropy}(\mathcal{D})_i,\ \operatorname{Variance}(\mathcal{V})_i,\ \operatorname{Locality}_i\bigr)
\;=\; \bigl(H_i^{w_H}\, V_i^{w_V}\, LI_i^{w_L}\bigr)^{1/(w_H+w_V+w_L)}
$$

Defaults: $w_H=w_V=w_L=1$, $k=12$, grid $B=24$. All three components live in
$[0,1]$; $\Omega \in (0,1]$. The **weighted geometric mean** is not a stylistic
choice — it forces a state to be *simultaneously* degenerate in all three
respects to register as high-$\Omega$, which is the definition of "ontologically
distant". An arithmetic mean would let one loud axis mask the other two.

### 1.1 Entropy of $\mathcal{D}$ — $H_i$

Discretize $\mathcal{M}$ into a uniform grid of $B^3$ cells and let $p_j$ be the
occupancy mass of cell $j$ within the 27-cell neighbourhood $\mathcal{N}_{27}(i)$:

$$
\hat p_j = \frac{p_j}{\sum_{m\in\mathcal{N}_{27}(i)} p_m},
\qquad
H_i = \frac{-\sum_j \hat p_j \log \hat p_j}{\log 27}
\;\;\in [0,1]
$$

$H_i \to 0$: $\mathcal{D}$ is locally degenerate (one cell carries the mass).
$H_i \to 1$: $\mathcal{D}$ is locally maximal-entropy (uniform over the neighbourhood).

### 1.2 Variance of $\mathcal{V}$ — $V_i$

The observed parameter $L$ (luminosity in $[0,1]$) is the only non-geometric
input. With local and global second moments:

$$
\rho_i = \frac{\operatorname{Var}_{\mathcal{N}}(L)}{\sigma^2},
\qquad
V_i = \frac{\rho_i}{1+\rho_i} \in [0,1)
$$

The saturation is deliberate: variance is unbounded, the state vector must not be.

### 1.3 Locality Index — $LI_i$

**The Locality Index is the statistical measure of proximity within the
manifold.** It is a function of the $k$-th nearest-neighbour radius $r_k(i)$,
normalized by the population's median spacing $r_{med}$ (the intrinsic scale of
$\mathcal{M}$):

$$
LI_i = \exp\!\left(-\frac{r_k(i)}{r_{med}}\right) \in (0,1]
$$

$LI_i \to 1$: maximally local (interior of a density ridge).
$LI_i \to 0$: maximally remote (void shell / boundary of $\mathcal{M}$).

The exponential kernel is chosen so that $LI$ falls off on the *manifold's own*
spacing scale — it is scale-free with respect to the embedding.

### 1.4 Derived system scalars

$$
\boxed{\;\text{Divergence} \;:=\; \bar\Omega \;=\; \frac{1}{n}\sum_{i=1}^{n}\Omega_i\;}
$$

$$
\nabla\Omega(\mathbf{c}) = \left(\frac{\Omega(\mathbf{c}+e_x)-\Omega(\mathbf{c}-e_x)}{2\Delta},\ \dots\right),
\qquad
\texttt{gradientDensity} = \frac{1}{|\mathcal{C}|}\sum_{\mathbf{c}\in\mathcal{C}}\lVert \nabla\Omega(\mathbf{c})\rVert
$$

where $\mathcal{C}$ is the set of occupied cells, $\Omega(\mathbf{c})$ the
cell-mean $\Omega$, and $\Delta = 1/B$. This is the **informational entropy
density gradient** across the simulated manifold.

---

## 2. The Simulation Integrity Hypothesis (SIH)

**Statement.** The divergence $\bar\Omega$ between the model's expectation and
the observed input data is not sampling noise. It is the *boundary condition* at
which external, unmodeled capital can be most strongly correlated with internal
mathematical instability. The discrepancy is therefore the commodity — not any
point inside the space.

### 2.1 Falsifiability by perturbation

Inject mass at the **boundary** of $\mathcal{M}$ and compare against an
equal-mass **null** injection at interior points:

$$
\Delta\Omega_{\text{gap}} = \bar\Omega(\mathcal{D}\oplus P_{\text{gap}}) - \bar\Omega(\mathcal{D}),
\qquad
\Delta\Omega_{\text{null}} = \bar\Omega(\mathcal{D}\oplus P_{\text{null}}) - \bar\Omega(\mathcal{D})
$$

$$
\boxed{\;\text{effect} \;=\; \Delta\Omega_{\text{gap}} - \Delta\Omega_{\text{null}}\;}
$$

SIH predicts $\text{effect} \neq 0$: boundary mass perturbs the divergence in a
way interior mass cannot. If $\text{effect} \approx 0$, the hypothesis is false at
that scale.

### 2.2 Power, floor, noise

Injecting $m$ points into $N$ can move a mean by at most the mass fraction, so
small effects are not evidence:

$$
\varphi = \frac{m}{N+m}, \qquad
\text{effectFloor} = \varepsilon\,|\bar\Omega|\,\varphi, \qquad
\text{ratio} = \frac{|\text{effect}|}{\text{effectFloor}}
$$

with sensitivity $\varepsilon = 0.01$. Sampling noise comes from the bootstrap:

$$
\text{noiseFloor} = 2\,\operatorname{sd}_{\text{boot}}(\bar\Omega),
\qquad
\text{resolution} = \frac{|\text{effect}|}{\text{noiseFloor}}
$$

### 2.3 Verdict

| verdict | condition | meaning |
|---|---|---|
| `underpowered` | $\varphi < 0.005$ | the test cannot decide; increase $m$ |
| `null` | $\text{ratio} < 1$ | effect below the sensitivity floor |
| `supported` | $\text{ratio}\ge 1$ **and** $\text{resolution}\ge 1$ **and** $\lvert\text{effect}\rvert \ge \tfrac12\lvert\Delta\Omega_{\text{null}}\rvert$ | boundary mass separates from interior mass above noise |
| `ambiguous` | otherwise | effect present, not resolved above noise |

`boundary_share_not_reproduced` $= \max\left(0,\,1-\lvert\Delta\Omega_{\text{gap}}\rvert/\lvert\Delta\Omega_{\text{null}}\rvert\right)$
reports how much of the interior response boundary mass does *not* reproduce.

The test is **designed to be able to fail**, and at small injection counts it
reports `underpowered` rather than manufacturing support. That is the point.

---

## 3. The Gap-Filling Probe Generator, repurposed

Previously a model-fidelity toy; it is now the **boundary engine** of the SIH
stress test. Its acceptance rule is exactly the definition of $\partial\mathcal{M}$:

$$
\text{accept} \iff r_{\text{near}}(p(s)) \ge \tau \ \ \lor\ \ p(s) \text{ within } 0.15 \text{ of a modeled void}
$$

with $\tau$ the 90th percentile of the population's nearest-neighbour distances.
Void interiors are unreachable by construction (the projection pushes points
out); void *shells* are therefore the operative boundary band. Each probe carries
its label (`void-i`, `void-shell-i`, `low-density`), its $r_{\text{near}}$, and its
deterministic scalar — so any stress test is reproducible from the seed alone.

Probes are **not** sample stars: no signing, no key material, no identity record.

---

## 4. Process as proxy for truth — the Bayesian induction

The operational flow is itself the argument:

```
Generation  →  Ω  →  Audit
   D             gap        induction
```

1. **Generation** fixes $\mathcal{D}$: a deterministic, exactly-known map.
2. **$\Omega$** measures the gap to $\mathcal{V}$ and reports $\bar\Omega$ with a
   bootstrap interval.
3. **Audit** (SIH stress test) perturbs the manifold and states whether the gap
   behaves as the hypothesis predicts.

This is **Bayesian induction under extreme parameter-space scarcity**: the space
is $2^{\text{bits}}$, only $n$ points are ever enumerable, and the system must
state what it believes *given that scarcity*. The induction step is made
auditable through the interval shrinkage from prior to posterior:

$$
\text{CI} = 1 - \frac{u_{95}-l_{95}}{2\bar\Omega},
\qquad
\text{prior width} = 0.25
$$

$\text{CI}$ is the fraction of the estimate *not* consumed by sampling
uncertainty — a direct, quantitative statement of confidence.

---

## 5. The deliverable

The final artifact is `Scalarverse_Proof_Structure.json`
(schema `scalarverse.proof-structure/1`), **not** an address list. It contains:

- the definitions above, verbatim, so the claims travel with their axioms;
- `ontological_state`: $\bar\Omega$, entropy, variance, locality mean, gradient
  density/max, occupied cells, thresholds;
- `confidence`: bootstrap interval, $\text{sd}$, $\text{CI}$, prior width, and
  the induction note;
- `sih`: verdict, effect, deltas, floor, ratio, $2\sigma$ noise floor, resolution,
  power $\varphi$, boundary share not reproduced, seed;
- `statements`: two plain-language sentences — one on confidence, one on SIH;
- `constraints`: the sample size, grid, $k$, and the scarcity notice.

A proof structure that cannot say "underpowered" or "not supported" is not a
proof structure. Both are first-class outputs.

---

## 6. Boundaries that do not move

- No balances, no per-wallet data, no network queries for individual keys.
- No key material beyond the session-generated sample (see `docs/TRANSACTION_SIGNING.md`).
- Live Sync remains aggregate-only (`docs/LIVE_SYNC.md` §7).
- $\Omega$ and the SIH statistic are properties of a **modeled projection**. A
  high-$\Omega$ state means "this region of the model is ontologically distant",
  nothing about any external actor.

---

## 7. Implementation map

| file | role |
|---|---|
| `src/mse.js` | $\Omega$ field, Locality Index, gradient, bootstrap CI, SIH stress test |
| `src/proof.js` | proof-structure schema + plain-language statements |
| `src/worker-core.js` | `omega`, `omegaDetail`, `sih` message handlers |
| `src/main.js` | Ω cache, overlay recoloring by Ω percentile, proof export |
| `src/ui.js` | ontological state panel, SIH verdict panel, inspector Ω bars |
| `src/metrics.js` | kNN primitives ($r_k$, median, quantile) reused by $\Omega$ |
| `src/probes.js` | boundary injection generator |
| `tests/run.mjs` | Ω normalization, determinism, geometric-mean identity, CI, SIH power/verdict, schema, worker protocol |
