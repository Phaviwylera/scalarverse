# DSM + VPC — from a dimensionless index to a stated currency range

> **Status:** specification, `scalarverse.dsm/1` (`src/dsm.js`) and
> `scalarverse.vpc/1` (`src/vpc.js`). Two layers on top of TSF; neither
> modifies the engine underneath.

TSF returns a number with no units. That is a property, not a defect: a
dimensionless estimate can be compared across configurations, but it cannot be
printed next to a currency symbol without someone supplying the missing
conversion. The **Dynamic Scaling Module** supplies it, and refuses when it
cannot be justified. The **Value Proposition Converter** applies it, and refuses
to describe the result as anything it is not.

The chain is:

```
DCL observables → DCQ composite → TSF (dimensionless) → ×S → currency range
                                        ↑                    ↑
                                    DSM rates S          VPC discounts by ERR
```

Two independent gates. A scale that cannot be supported never reaches the
converter; an estimate whose uncertainty dominates never becomes a figure.

---

## 1. Why the scale factor is the hard part

Every other quantity in this pipeline is *derived*. S is *supplied*. That
asymmetry decides the whole design:

- A derived number can be re-derived; a supplied number can only be **checked**.
- A bare number with a currency label is indistinguishable from a researched
  one at the point of reading.
- The check is cheap; skipping it converts an unverifiable assertion into a
  priced-looking output.

So the DSM does not accept "S = 1000 USD". It accepts a **claim about how S was
obtained**, and the claim is machine-checkable.

### 1.1 Three competing definitions

The brief asks for multiple definitions of S to compete. They are methods, not
numbers — each says *what would have to be true* for its value to mean
anything, and each carries its own expiry.

| Method id | What S is | Half-life | Its own weakest point (shipped with it) |
|---|---|---|---|
| `historicalAverage` | Mean currency value historically associated with one unit of the composite index over a stated window | 180 d | Backward-looking: assumes the relationship that held in the window still holds, which nothing in this system tests. |
| `volatilityForecast` | Value per index unit implied by forward volatility, so S scales with expected dispersion | 30 d | A forecast is a model output; where it disagrees with history, the disagreement is information, not noise. |
| `adversaryProxy` | Value implied by what an adversary would have to spend to reach the same keyspace position | 14 d | A cost-of-attack proxy prices the *attacker's* economics, not the holder's. |

The half-lives differ by an order of magnitude on purpose. A cost-of-attack
estimate from four months ago is not stale in the same way a volatility
forecast from four months ago is; freshness is a property of the method, not of
the calendar.

Every method object carries `weakest`. There is no method whose caveat is
"none" — a catalogue of untroubled conversion factors would be a catalogue of
things nobody checked.

---

## 2. S_conf — how strongly the supplied scale is supported

`S_conf ∈ [0,1]` is a confidence that the conversion factor is *supported by
external data*. It is not a probability that the resulting currency figure is
achievable, tradeable, or comparable to a price.

### 2.1 The four factors

```
S_conf = ( p_prov · p_fresh · p_disp · p_agree )^(1/4)
```

| Factor | Definition | Range | Refuses to reward |
|---|---|---|---|
| `p_prov` | Provenance: `0.4·method_doc + 0.3·source + 0.3·archive` | {0, .4, .7, 1} | A number whose method is undocumented. Documentation is weighted highest because it is the only part that lets a third party repeat the derivation. |
| `p_fresh` | Freshness: `exp(−age / halfLife)` | (0,1] | Age alone. An old but well-documented source still loses freshness; a fresh source with no method gains nothing from being fresh. |
| `p_disp` | Stability: `1 / (1 + CV)` over the source's own raw samples | (0,1] | A source that disagrees with itself. Its own observations are the evidence it contradicts. |
| `p_agree` | Agreement: `clamp(1 − spread/tol, 0.05, 1)`, `tol = 0.35` | [.05,1] | Consensus reached by adding more sources — see §2.3. |

### 2.2 Why a geometric mean and not a sum or a product

Three candidates were considered:

| Form | Typical result | Verdict |
|---|---|---|
| Product of all four | Collapses toward 0 as soon as any factor is < 1 | **Rejected** — the same failure as the old raw-product DCQ: four mediocre-but-acceptable properties combine to "unusable". |
| Weighted sum / average | One strong factor cancels a fatal one | **Rejected** — a perfectly archived source with self-contradicting samples would score well. |
| Geometric mean (4th root) | Intermediate, falls off smoothly | **Chosen** — partial support for several properties is worth less than full support for all four, and no single property can rescue another. |

The 4th root is what makes the rating *anti-rescue*: a factor of 0.05 on
agreement pulls the whole root down hard regardless of how good provenance is.
That is the intended behaviour. A scale factor with excellent paperwork and
self-contradicting samples is not a good scale factor.

### 2.3 Single-source agreement is 0.6, never 1.0

If only one source is supplied there is nothing to agree *with*. Reporting
`p_agree = 1.0` would be a lie of omission; reporting `0.0` would punish the
operator for a fact about the evidence they had. The module reports
`0.6`, tags it `agreementBasis: 'unverified (single source)'`, and emits the
warning `agreement: single source — agreement cannot be verified`. The
consequence is measurable: **a single source caps at roughly 0.85 confidence**,
so S_conf can never reach 1 on one source alone.

### 2.4 Rejections — the scale is refused, not repaired

`validateScale()` never throws and never clamps. It returns
`{ ok: false, errors: [...] }` with a specific message. There is no path where
a bad scale becomes a slightly-worse scale.

| Condition | Message shape |
|---|---|
| Unknown `method` | `method: "x" is not a known scale definition (…)` |
| Non-finite or ≤ 0 `value` | `value: must be positive — the index is signed, the scale is a magnitude` |
| Missing/short `currency` | `currency: a value without a currency is not a value` |
| `< 2` raw samples | `samples: at least two raw observations are needed to estimate stability` |
| Missing `source` or `method_doc` | `…: required — an undocumented scale is an assertion` |
| Missing / unparseable window | `window: windowStart and windowEnd are required` / `dates must parse` |
| Reversed window | `window: windowEnd precedes windowStart` |
| Age > `maxHalfLives` (4) | `freshness: N days is N half-lives old (max 4) — the relationship it encodes may no longer exist` |

Note the last one: the refusal is not "this number is wrong". It is "the market
this number describes may no longer exist". Staleness is treated as a
*truth-aptness* problem, not a precision problem.

### 2.5 Combining competing sources

With several valid sources, the module:

1. Validates each independently; rejects are collected, not fatal.
2. Computes per-source weight `w = p_prov · p_fresh · p_disp`.
3. Water-fills those weights so no single source exceeds `maxSourceShare = 0.70`
   (the same anti-domination rule RADV uses).
4. Takes the **weighted geometric mean in log-space**:
   `S = exp( Σ wᵢ·ln Sᵢ / Σ wᵢ )`.

A weighted *arithmetic* mean would let one inflated source pull the result up;
a geometric mean is pulled toward the *lower* source, which is the conservative
direction for a claim about value. If a source would be outvoted, it can still
drag the result down — and that is correct, because a contradictory source is
evidence about the disagreement, not a pollutant.

Measured on the reference set:

| Sources | S_eff | S_conf | agreement | usable |
|---|---|---|---|---|
| 1 (`historicalAverage`) | 1000.00 | 0.8478 | 0.60 (unverified) | yes |
| 2 (`historicalAverage` + `adversaryProxy`) | 1065.16 | 0.8308 | 0.6013 | yes |
| 3 (+ distant `volatilityForecast`) | 1011.81 | 0.6899 | 0.2974 | yes |

Adding a *disagreeing* third source lowers S_conf below the two-source case even
though it is individually well-formed. That is the intended reading: more
sources that do not agree is worse support, not more support.

`usable = confidence >= minConfidence (0.45)`. Below that the scale exists but
may not be used to produce a currency figure.

---

## 3. What S_conf does not mean

Stated because it is the most likely misreading:

- It is **not** a probability that a currency figure will be realised.
- It is **not** a measure of how much value exists, only of how well the
  conversion factor is described.
- It does **not** compare across currencies. A high S_conf in USD and a high
  S_conf in EUR are two well-documented factors, not two comparable claims.
- It says nothing about liquidity, price, or whether any counterparty exists.

`S_conf` rates **bookkeeping**, not markets.

---

## 4. VPC — three bounds of one estimate

The brief asks for `CI_95` to be split into **Conservative Hedge**,
**Expected Value** and **Maximal Upside**. The converter is built, and the
three slots are delivered with those roles — but as **percentile bounds of a
single estimate**, not as instruments.

### 4.1 Why the labels are replaced

The TSF interval is a credible interval for a *magnitude of composite residual
signal*, estimated across simulated configurations. Its endpoints are not
scenarios; they are quantiles of one distribution's own uncertainty.

| Brief's label | What the bound actually is | The problem with the supplied word |
|---|---|---|
| "minimum guaranteed value" | 2.5th percentile of an estimate | A percentile cannot guarantee anything. A guarantee requires an obligor; there is none. |
| "predicted average gain" | Mean of the estimate, scaled | "Gain" implies a holder and a counterparty. The estimate is about the model's signal. |
| "best-case scenario" | 97.5th percentile | Not a scenario, and not reachable by any particular action. |

Shipping the words would be a mislabelling, not a simplification. So the three
figures ship with `slot` names (`conservative` / `central` / `upper`), readable
`label`s (`Low bound of the estimate (2.5th percentile)`, …), and a
`doesNotMean` line on each:

> `It is NOT a minimum guaranteed value. Nothing here guarantees anything.`

The output also carries a top-level `relabelling` clause: calling the lower
bound "guaranteed" changes its meaning, and this system cannot make good on
that. Consumers may not rename the endpoints. A test asserts that the strings
"guaranteed value", "predicted average gain" and "best-case scenario" do not
appear as descriptions anywhere in the output.

The **conversion itself is not refused** — the layer runs, and the deliverable
is a currency range. What is refused is the *framing*.

### 4.2 Arithmetic

```
value = TSF_percentile × S × exposureFactor
```

with `exposureFactor` applied toward zero, so the discount can only narrow the
range. Every figure is reported twice — `raw` (arithmetic conversion only) and
`discounted` (after the register) — plus a human-readable `derivations` string,
so a reader can see exactly what the limitations cost.

Reference run (`--n 1000 --mass 30 --vpc --scales scales.json`), S = 1000,
S_conf = 0.8602, exposure = 0.4209:

| Slot | Raw | Discounted |
|---|---|---|
| conservative | 100.26 USD | **42.20 USD** |
| central | 392.37 USD | **165.15 USD** |
| upper | 810.56 USD | **341.16 USD** |

### 4.3 The exposure discount, derived

The brief asks the VPC to "dynamically update its own risk exposure based on ERR
ledger entries". Implemented as a **disclosure and discount budget**:

```
effectiveCoverage = (gated + 0.5·disclosed) / n
criticalShare     = critical / n
exposureFactor    = min(0.85, effectiveCoverage · (1 − criticalShare))
```

- A **hard gate** counts 1.0: it can actually refuse an output.
- A **disclosure** counts 0.5: the operator is the control, and reading is not
  guaranteed.
- The `0.85` cap means even a spotless register cannot imply full exposure —
  unlisted limitations still exist.
- `criticalShare` discounts *in addition to* coverage, because a gate bounds the
  damage a limitation does; it does not remove the limitation.

On the shipped 14-entry register: 3 critical, 6 gated, 3 disclosure-only →
**0.4209**, with the binding entries named (E01 disclosure, E02 cap, E08 hard
gate) so the reader knows *which* limitations did the narrowing.

Monotonicity is tested: adding a critical entry lowers the factor; a
disclosure-only entry lowers it more than a gate.

**This is not a position size.** The system holds no prices, balances,
holdings or fills. An exposure factor is an accounting discount on a *claim*.

### 4.4 Refusals

`convertToRange()` returns `{ converted: false, refusals: [...] }` — never a
number — on:

| Code | Trigger |
|---|---|
| `NO_ESTIMATE` | TSF produced nothing (`available === false`) |
| `NO_USABLE_SCALE` | `combineScales()` failed or `usable === false` |
| `SCALE_BELOW_FLOOR` | `S_conf < 0.45` |
| `UNCERTAINTY_DOMINATES` | `tsf.verdict === 'UNCERTAINTY_DOMINATES'` (default `requireVolatilityPass: true`) |

Every refusal still returns `advice`: the register's critical and
disclosure-only entries, each with `id`, `limitation`, `impact`, `controlKind`,
`residual`. A refusal is a finding with a reason, not an empty screen.

---

## 5. CLI

```bash
node src/atf-cli.js --n 1000 --mass 30 --vpc --scales scales.json \
                    --states 20 --state-points 300
```

`--vpc` runs TSF, DSM and VPC in sequence and prints the scale, the three
figures with both values, the `doesNotMean` lines, the relabelling clause, the
disclaimer and the register advice. With no `--scales`, the scale is refused and
only the refusal is printed. `--scales` takes a JSON file containing either one
scale object or an array of them.

---

## 6. Limits of this layer, stated plainly

- **Every currency figure inherits the scale's uncertainty.** S_conf is a rating
  of documentation, so a well-documented factor applied to a poorly-supported
  estimate yields a confident-looking range over a weak estimate. VPC only gates
  on `UNCERTAINTY_DOMINATES`; it cannot detect a plausible-but-wrong S.
- **The exposure factor is a rubric, not a measurement.** Its weights (1.0 /
  0.5, the 0.85 cap) are chosen to be defensible, not derived.
- **The range is not additive across targets.** Percentiles of separate
  estimates do not sum to a percentile of the total; no portfolio arithmetic is
  offered.
- **The layer does not price anything.** No order books, no liquidity, no
  counterparties, no fills. The output is a discounted, scaled, percentile
  statement about a model, and the labels say exactly that.

The DSM and VPC are, in the end, a **translation layer with a receipt**: the
number is only ever printed next to how it was obtained, how well that was
supported, what the register cost it, and what it does not mean.

---

## 7. Files

| File | Role |
|---|---|
| `src/dsm.js` | `SCALE_METHODS`, `validateScale()`, `combineScales()`, `DSM_DEFAULTS` — schema `scalarverse.dsm/1` |
| `src/vpc.js` | `convertToRange()`, `exposureFromRegister()`, `registerAdvice()`, `VPC_DEFAULTS` — schema `scalarverse.vpc/1` |
| `src/tsf.js` | Produces the interval that VPC converts (§`docs/TSF.md`) |
| `src/err.js` | The risk register the exposure factor is derived from (`docs/ERR.md`) |
| `tests/run.mjs` | DSM rejection paths, geometric-mean anti-rescue, single-source agreement, VPC refusals, exposure monotonicity |
