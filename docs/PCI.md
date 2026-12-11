# PCI — the Possession Confidence Index

**Status:** implemented. Module [`../src/pci.js`](../src/pci.js) (schema
`scalarverse.pci/1`), CLI `--pci`, artifact
[`../examples/pci-snr-top100.json`](../examples/pci-snr-top100.json).
Consumes [`SNR.md`](SNR.md) (the ranking), `src/adapter.js` (`wealthAlpha`),
`src/keyspace.js` (family / cluster share), and [`../src/predict.js`](../src/predict.js)
(PUL health).

**One sentence.** PCI is the system's confidence, on
$[0.1,\ 0.95]$, that a simulated star represents a net accumulator of value
**inside its own model** — computed from the population's declared wealth
shape, the star's position in it, its spatial mode, and the **measured sign**
of the SNR↔wealth bridge.

---

## 1. The inference this document refuses

The brief behind this module states:

$$\text{SNR} \propto \text{Balance} \quad\Longrightarrow\quad \text{PCI}_i := f(\text{SNR}_{\text{Max},i}) \quad\Longrightarrow\quad \text{PCI}_i \text{ behaves like possession.}$$

The first arrow is not available to this system, and §2 shows it is not merely
missing but **inverted**. Two independent reasons:

1. **There is no Balance column.** The data layer is aggregate-only by
   contract (`docs/LIVE_SYNC.md` §7): no per-wallet balance is queried, stored,
   or joined. Every scalar ranked by SNR_Max is a draw of the session's own
   generator. A function of SNR_Max therefore cannot reach a balance, because
   there is no balance in its domain.
2. **SNR_Max is anti-correlated with the model's own wealth attribute.**
   Measured on the shipped model over the full population, ρ(SNR_Max, modelled
   wealth) ≈ **−0.26** (§2). A monotone increasing function of SNR would be a
   *decreasing* function of the only wealth axis the model owns.

So PCI is **not** a possession measure and is never reported as one. What it
computes is the narrowest honest scalar the validated inputs support:

> **PCI is a confidence in a claim, not a probability of a holding.** PCI = 0.9
> means "the model's evidence for accumulation at this star is strong". It never
> means "90% that this address is funded".

The result object carries `notAMeasureOf[]` naming what it is not: a balance, a
holding, a UTXO set, the likelihood that any real address is funded, a value, a
price, an expected return, or permission to move funds.

---

## 2. The measured bridge — and why the brief's direction is inverted

The only wealth quantity this system owns is the model's own `wealth` attribute
(`src/keyspace.js`: `wealth = (1−rank)^2.8`, boosted for hub clusters). That
makes the brief's bridge **measurable** rather than merely assumable. Three
seeded populations, full sample, `n = 8000`, `nullSize = 2048`:

| seed | ρ(SNR_Max, modelled wealth) | ρ(SNR_Max, ℳ) | ρ(wealth, ℳ) |
|---|---|---|---|
| `20261211` | **−0.2544** | −0.26 | +0.26 |
| `5150` | **−0.2666** | −0.27 | +0.27 |
| `7` | **−0.2701** | −0.25 | +0.25 |

The mechanism is structural, not sampling noise:

```
SNR_Max = S / N,        N = Var{ ℳ(c) : c ∈ 𝒩₂₇(i) }
                        ℳ(c) = Σ w_k · 1.9 · exp(−‖c − μ_k‖² / 2σ_k²)   (+ void crushing)

modelled wealth ↑ with cluster proximity   (hub cores mean 0.438, foam 0.262)
ℳ ↑ with cluster proximity                 (ρ = +0.26)
⇒ Var ℳ ↑ with cluster proximity
⇒ N ↑ for high-wealth stars
⇒ SNR_Max is SUPPRESSED exactly where modelled wealth is HIGH
```

The empirical signature confirms it exactly: the canonical top-100 is
**100% retail foam** — the density null. SNR_Max is monotone increasing in the
signal and *decreasing* in local density variance, so it selects the quietest
cells, and the wealth law rewards the densest ones. The two orderings point in
opposite directions.

### 2.1 A second, sharper defect: the top-100 is degenerate in `N`

The inversion above is the *structural* problem. There is also a **numerical**
one that makes the ranking even thinner than it looks. In the canonical artifact
every one of the 100 rows has `noise = 1e-12` — the floor — so all 100 share
`N`, and `SNR_Max = S / N` reduces to a constant-scaled `S`:

```
noise values in the top-100 : { 1e-12 }        (1 distinct value)
⇒ SNR_Max ordering ≡ S ordering               (monotone transform, verified)
⇒ the "top-100 by SNR_Max" is really "the top-100 by hash-structure deviation
   among the sample's quietest 27-cell neighbourhoods"
```

That `S` is the 16-feature structural fingerprint's distance from the
aggregate-conditioned null (`docs/SNR.md` §1) — a statistic of **hash bytes**,
which have no relationship to the model's wealth attribute by construction. So
the top of the ranking is ordered by a quantity that was never intended to
carry wealth information at all, and the density *variance* component contributes
nothing across the cohort (it only decided which cells qualified).

PCI does not consume `N` and is not affected by this directly, but it is why the
bridge in §2 is so cleanly negative and why the cohort's PCI is flat: the
ranking's internal variation is `S`-variation, and `S` is orthogonal to wealth
(`ρ(S, wealth) ≈ −0.01`, i.e. zero within noise). The negative `ρ(SNR, wealth)`
therefore comes almost entirely from the **selection** (which cells made the
top-100), not from the ordering within it.

This is recorded as part of ERR **E15** rather than repaired here: changing
SNR_Max's noise handling is a change to the primary selection criterion, and
that belongs to [`FLIP.md`](FLIP.md), not to the index that consumes it.

This is a property of the **metric**, not a defect of PCI. PCI's job is to read
the sign before it uses the magnitude (Covenant **M07**) — so the measured sign
is an **input** to the composite, not a caption on it.

---

## 3. The composite

Notation: for star $i$ in a cohort of the top $K$ (the ranking determines $K$),
with population size $N$ and the model's declared Zipf exponent
$\alpha = \text{model.wealthAlpha} \in (0,3]$:

### 3.1 The three evidence terms

**$S_\alpha$ — the distributional scale** (how concentrated the population is
expected to be). The mass share of the top $0.1\%$ of a finite Zipf law:

$$S_\alpha = \frac{H(\alpha, m)/H(\alpha, N)}{H(3, m)/H(3, N)},\qquad
m = \max(1,\, \mathrm{round}(0.001N)),\qquad
H(\alpha, N) = \sum_{k=1}^{N} k^{-\alpha}$$

normalized against the declared maximum $\alpha = 3$. Canonical values at
$N = 200{,}000$:

| α | 0.25 | 0.75 | **1.2** | 1.9 | 2.4 | 3.0 |
|---|---|---|---|---|---|---|
| $S_\alpha$ | 0.0056 | 0.1431 | **0.7485** | 0.9946 | 0.9997 | **1.0000** |

$\alpha = 1.2$ is the adapter default and the model's own prior, so it is the
scale of "ordinary".

**$G_\alpha$ — the rank as a wealth position.** The Zipf mass ratio of the
$r$-th ranked member over the first:

$$G_\alpha(r) = r^{-\alpha} \in (0, 1],\qquad G_\alpha(1) = 1$$

This is not a fitted exponent: under the population law the adapter publishes,
the $r$-th ranked member's expected mass is $\propto r^{-\alpha}$, so $G$ is a
consequence of the law the population was built from. What **is** assumed is the
correspondence *SNR rank ≡ wealth rank* — and §2 measures that assumption and
finds it reversed.

| α | r=1 | r=2 | r=10 | r=100 |
|---|---|---|---|---|
| 1.2 | 1.0000 | 0.4353 | 0.0631 | 0.0040 |
| 1.9 | 1.0000 | 0.2679 | 0.0126 | 0.0002 |
| 3.0 | 1.0000 | 0.1250 | 0.0010 | 1e−6 |

**$A_i$ — the accumulation authority of the spatial mode.** Family × share:

$$g_i = w_c \cdot M,\qquad A_i = \phi(\text{family}) \cdot \left(\frac{g_i}{1+g_i}\right)^{1/4}$$

where $M$ is the number of spatial modes ($|\text{clusters}|$ plus foam when
$1 - \sum w > 0$), $w_c$ is the star's cluster weight (or the foam weight), and
$\phi$ is the model's family authority:

| family | φ | meaning |
|---|---|---|
| `hub core` | 1.00 | the sampler's tight branch: σ × 0.32, membership probability = the cluster's `hub` |
| `cluster member` | 0.72 | σ × 1 |
| `retail foam` | 0.50 | uniform background — the spatial null |

The exponent $\tfrac14$ combined with the saturating factor makes the share
term *deliberately* weak: a mode's weight is a *population* statistic and says
little about one star. Across the whole span of the canonical model's shares
(0.04 → 0.35) the share term moves $A$ by only **1.30×** — against a **2×**
swing from family alone (0.50 → 1.00). Family dominates, share nudges, and the
exponent says which the evidence actually supports.

### 3.2 The bridge gate — the measured sign decides the formula

Let $\beta = \operatorname{sign}\rho(\text{SNR\_Max}, \text{modelled wealth})$,
measured over the **full population** (not the survivorship-selected top-K):

$$\boxed{
\text{PCI}_i =
\begin{cases}
\min\Bigl(\text{ceil}(\text{PUL}),\ \max\bigl(\text{floor},\ (S_\alpha\, G_\alpha(r_i)\, A_i)^{1/3}\bigr)\Bigr), & \beta > 0 \\[6pt]
\min\Bigl(\text{ceil}(\text{PUL}),\ \max\bigl(\text{floor},\ (S_\alpha\, A_i)^{1/2}\bigr)\Bigr), & \beta \le 0
\end{cases}}$$

with $\text{floor} = 0.1$ and $\text{ceil}(\text{PUL})$ from §4.

**Why the sign changes the formula.** A positive bridge means the ranking orders
stars the way the brief assumes, and the rank may lift the composite — the
brief's full form. A non-positive bridge means a high rank is evidence about the
**instrument** ("quiet cell, loud hash structure"), not about accumulation.
Multiplying it into a possession claim anyway would be exactly the failure M07
exists to stop: a large number whose sign nobody read. So under $\beta \le 0$
the rank is **removed from the product entirely** — not inverted, not
down-weighted, both of which would be a rescue (**M02**) — and the index becomes
rank-independent: it varies only with the population shape and the star's mode.

Two consequences, stated plainly because they are the result:

- The shipped top-100 is 100% retail foam, so under the measured negative bridge
  **every one of those stars receives the same PCI**. That is what the evidence
  supports: the ranking does not discriminate accumulation among them, and PCI
  refuses to invent a difference. The artifact
  [`examples/pci-snr-top100.json`](../examples/pci-snr-top100.json) records
  `summary.distinctPciValues: 1`.
- A positive bridge — on a future model or a revised metric — restores the
  brief's full form **with no code change**. The decision is driven by the
  measurement, not by a constant.

---

## 4. The PUL gate — a ceiling, not a multiplier

PUL is [`../src/predict.js`](../src/predict.js)'s health verdict. It enters as a
**hard ceiling** (Covenant **M03**), applied with `Math.min`:

| PUL status | ceiling | why |
|---|---|---|
| `THRESHOLD_UNAVAILABLE` | **0.1** | no V1@95% threshold: no failure regime is defined, so no per-star claim is supported |
| `INSUFFICIENT_HISTORY` | **0.1** | fewer than 2 MES windows: no trajectory, no health statement |
| `NO_BOUNDARY_MARGIN` | **0.1** | the manifest has no positive exit margin (ranks 5/6 not separated) — the ordering PCI consumes is unstable |
| `OK` | 0.95 | the projection ran and crossed a horizon |
| `RELIABLE` | 0.95 | the magnitude axis is certified reliable |
| `NO_FAILURE_PROJECTED` | 0.95 | **not** a failure: the projection ran and saw no crossing; the instrument works |
| `null` / `undefined` | **refused** | missing status ⇒ `missing_pul_status`, PCI = 0.1, `ok: false` (**M05**: absence is not calm) |
| anything else | **refused** | `unrecognized_pul_status`, PCI = 0.1, `ok: false` (**M09**: fail closed, never guess) |

A multiplier would let strong evidence argue its way past a closed gate
($0.1 \times \text{evidence}$ is still a penalty the evidence can negotiate). A
ceiling is a sentence: it names the condition and cannot be talked up.

**The canonical session is in `INSUFFICIENT_HISTORY`** — there is no V1@95%
`Threshold_Failure` and no MES history — so the artifact's PCI is **0.1 on every
row**, which is the brief's directive applied verbatim: *if system health is
unknown or failing, PCI is the conservative floor.* The `evidence` field is
retained on every row for diagnosis and is explicitly not a reading.

---

## 5. The two outputs the brief asks for

**PCI → 1** happens only through the conjunction — top SNR rank (when
$\beta > 0$), densest mode, steep α, healthy PUL — and even then stops at
**0.95**. The ceiling is not modesty: a model with no Balance column may not
claim certainty about possession. At the declared maximum
($\alpha = 3$, rank 1, hub core, share 0.15, PUL `OK`) the composite evaluates
to **0.9549**, clipped to **0.95**, with `cappedBy: "PCI_CEILING"`.

**PCI → 0.1** whenever system health is unknown or failing, and as the no-claim
floor of any healthy reading whose evidence does not clear it. It is never 0:
0 would read as "measured, empty", which is a stronger claim than the system can
make (**M05**).

### 5.1 Bands

Bands restate [ODAL](ODAL.md) §1.3 at PCI scale, because the reader who
misreads PCI will read it as a probability of holdings:

| PCI | band | what it says |
|---|---|---|
| ≥ 0.80 | Well supported | the model's evidence for accumulation is strong here |
| ≥ 0.50 | Directional only | something is there, not resolved enough to rely on |
| ≥ 0.25 | Fragile | the assumptions are in question; treat it as provisional |
| < 0.25 | Not supported | no usable accumulation evidence at this star |

---

## 6. What the canonical model actually produces

`node scripts/export-pci-snr-top100.mjs` (seeded `n = 200,000`, `bits = 256`,
`seed = 20261211`, the same population as [`snr-top100.json`](../examples/snr-top100.json)):

| quantity | value |
|---|---|
| measured bridge ρ(SNR, modelled wealth) | **−0.2556** (sign −1) |
| $S_\alpha$ at α = 1.2, N = 200,000 | 0.748525 |
| top-100 spatial composition | **100% retail foam** |
| PUL status of the canonical session | `INSUFFICIENT_HISTORY` |
| **PCI on every row** | **0.1** (floor, per §4) |
| distinct PCI values in the top-100 | **1** |

At the same α and N, if the PUL gate were **open** (which the canonical session
is not), the composite would report:

| star | $S_\alpha$ | $G_\alpha$ | $A_i$ | evidence | PCI (β ≤ 0) |
|---|---|---|---|---|---|
| rank 1, hub core, share 0.15 | 0.7485 | 1.0000 | 0.8706 | **0.8073** | 0.8073 |
| rank 1, cluster member, share 0.04 | 0.7485 | 1.0000 | 0.5164 | **0.6217** | 0.6217 |
| rank 1, retail foam, share 0.35 | 0.7485 | 1.0000 | 0.4667 | **0.5910** | 0.5910 |
| rank 100, retail foam | 0.7485 | 0.0040 | 0.4667 | **0.5910** | 0.5910 |

Note the last two rows: they are **identical** under $\beta \le 0$. That is the
rank being inert, made visible. Under an (unmeasured, hypothetical) positive
bridge the same stars would read 0.866977 / 0.728467 / 0.704283 / 0.111621 respectively.

These open-gate figures are what the index *would* say; the artifact reports
them nowhere as a reading, because the session's gate is closed.

---

## 7. Covenant obligations, and where each is enforced

| article | obligation | enforcement in `src/pci.js` |
|---|---|---|
| **M02** no factor rescues another | geometric mean, never a sum | `Math.cbrt` / `Math.sqrt` of the terms; arithmetic check: $S{=}0.10$, $G{=}0.95$, $A{=}0.90$ sums to 0.65 but the geometric mean reads **0.4405** |
| **M03** disqualification outranks arithmetic | PUL is a ceiling | `Math.min(gate.ceiling, …)`; a closed gate returns the floor regardless of `evidence` |
| **M05** absence is not calm | missing status ≠ healthy | `healthGate(null)` → `missing_pul_status`, no reading |
| **M07** read the sign before the magnitude | measured bridge sign decides the formula | `bridgeSign` branch in §3.2; `bridge.note` names the inversion |
| **M08** every output carries its residual | limitations travel with the value | `limitations[]`, `notAMeasureOf[]` on every result and every export |
| **M09** refusal is a deliverable | unknown status refuses | `ok:false, refused:true` + reason; the factors are still reported for diagnosis |
| **M10** nothing unreproducible | pure function | no I/O, no clock, no RNG; seeded inputs reproduce the artifact exactly |

---

## 8. The four required inputs, mapped

The brief names four inputs; each enters exactly once, and none is decorative:

| brief input | computed as | where |
|---|---|---|
| $\text{SNR}_{\text{Max},i}$ | rank $r_i$ → $G_\alpha = r_i^{-\alpha}$; admitted as a **factor only if** the measured bridge is positive, otherwise reported and **inert** | §3.1, §3.2 |
| $\text{wealthAlpha}$ | used twice: $S_\alpha$ (population concentration) and the exponent of $G_\alpha$; validated to $[0.05, 3]$ with reference 1.2 | §3.1 |
| $\text{ClusterShare}_i$ | family $\phi$ × share $w_c \cdot M$ → $A_i$; from `keyspace.js` `family`/`cluster` and the model's cluster weights | §3.1 |
| $\text{PUL status}$ | a **ceiling** of 0.1 or 0.95; unknown statuses refused | §4 |

---

## 9. Module index — the symbols this document describes

Enumerated so the documentation cannot drift from the code (ERR `E14`,
Covenant `M12`). Every name below is a live export of
[`../src/pci.js`](../src/pci.js); the suite fails if one disappears.

| export | role |
|---|---|
| `PCI_SCHEMA_ID` | `'scalarverse.pci/1'` — the schema every artifact carries |
| `PCI_FLOOR` / `PCI_CEILING` | the `0.1` floor and `0.95` ceiling |
| `ALPHA_RANGE` | the validated α domain `{min: 0.05, max: 3, reference: 1.2}` |
| `PCI_WEIGHTS` | the equal `{1, 1, 1}` weights (§3.1) |
| `PCI_GATE_OPEN` / `PCI_GATE_CLOSED` | the PUL status partition (§4) |
| `FAMILY_AUTHORITY` | `hub core 1.00 · cluster member 0.72 · retail foam 0.50` |
| `PCI_BANDS` / `pciBand()` | the ODAL-aligned bands (§5.1) |
| `PCI_LIMITATIONS` / `PCI_NOT_A_MEASURE_OF` | the M08 residual and the non-goal list |
| `harmonic(α, N)` | $H(\alpha,N)$ — exact to 10⁶ terms, Euler–McLaurin tail |
| `topShare(α, N, f)` | the $f$-top mass share of a finite Zipf law |
| `distributionScale(α, N)` | $S_\alpha$, normalized to α = 3 |
| `snrTerm(rank, α)` | $G_\alpha = r^{-\alpha}$, the Zipf mass ratio |
| `accumulationAuthority({family, clusterWeight, modeCount})` | $A_i$ |
| `spearmanRank(a, b)` | the rank correlation the bridge is measured with |
| `measureBridge({indices, snrOf, wealthOf})` | the bridge on an arbitrary index set |
| `measurePopulationBridge(snr, wealth)` | the bridge over a whole sample (§2) |
| `healthGate(status)` | the PUL ceiling (§4) |
| `possessionConfidence({…})` | the composite (§3.2) |
| `pciForRanking(ranking, ctx)` | the per-row assembly over a stored ranking |

---

## 10. Non-goals (load-bearing)

- **Not evidence about real wallets.** Every star is a simulated scalar; PCI
  says nothing about any address outside the sample, and nothing about funds
  inside it.
- **Not a balance, not a holding, not a probability.** It is a confidence in a
  model claim. See §1 and `notAMeasureOf[]`.
- **Not a ranking.** PCI is reported alongside the SNR_Max order and does not
  re-rank; the artifact's `ordering` field says so.
- **Not a selection rule for action.** Execution stays behind the gated
  `signTransfer` path; PCI stages nothing.
- **Not a rescue of the SNR metric.** §2 reports the inversion; it does not
  repair SNR_Max. Any revision of SNR's noise term is a separate, measured,
  ratified change ([`FLIP.md`](FLIP.md)).
