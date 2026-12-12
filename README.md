# Scalarverse — Metaphysical State Enumeration

A **theoretical proof structure** rendered as a navigable WebGL manifold: a
digital twin of the theoretical $2^{256}$ scalar universe, built with Three.js.

The system's object of study is no longer empirical discovery inside the
keyspace. It is the **ontological gap** between the discrete mathematical
construct (the simulation space, mapped by a deterministic function
$\mathcal{D}$) and the continuous probabilistic reality (the external market,
observed only as parameter variance $\mathcal{V}$). The system enumerates
metaphysical states of its own manifold $\mathcal{M}$ and reports how far its
model can be trusted.

> **The discrepancy is the commodity.** The deliverable is a confidence level
> $\text{CI}$, not a list of addresses.

Normative framework — $\Omega$, the Locality Index, the SIH and its stress
test: **[`docs/MSE.md`](docs/MSE.md)**.

```
Generation  →  Ω  →  Audit        (𝒟 → gap → induction)
```

Every scalar in the space maps **deterministically** to a Star Point and to
derived wallet data:

```
scalar ──► position             (hash projection + modeled density field)
       ──► PrivateKey_Hex       (the scalar, 0x-prefixed 64-hex)
       ──► Ethereum address     (secp256k1 → keccak256, EIP-55)
       ──► Bitcoin address      (secp256k1 → P2PKH base58check)
```

Because the mapping is deterministic, *any* scalar — sampled or not — can be
located in the universe: type it into **Locate a scalar** and the camera flies
to its exact star. That is the digital twin: the point exists mathematically
whether or not it has been rendered.

## Export pipeline — resolving informational debt

- **Single Point Export** — selecting a star (click, pick, or locate)
  immediately materializes `Wallet_[ScalarHash].txt` **asynchronously in the
  engine worker** and offers it as a one-click download. Fields, line by
  line: `ScalarValue`, `PrivateKey_Hex`, `Public_Ethereum_Address`,
  `Bitcoin_Address` (plus metadata lines).
- **Resolve informational debt · full dump** — materializes the visible or
  full sampled population into `BlockchainData_Dump.json` (schema
  `scalarverse.blockchain-dump/1`), a flat, BigInt-safe, machine-readable
  record of the deterministic mapping, for offline audit in Python/R.
- **Map stochastic economic leakage · manifest** — the readiness manifest
  (schema `scalarverse.readiness-manifest/1`): identity records of the sample
  this system generated, with unsigned placeholder-only skeletons.
- **Export proof structure (Ω + SIH)** — the actual deliverable. See below.

Normative schema: [`docs/DATA_SCHEMA.md`](docs/DATA_SCHEMA.md).

## Real Aggregate-Stats Adapter (blueprint)

The mock population model (Zipf wealth, exchange-hub clusters, cosmic voids)
is replaceable through a formal ingest contract for real aggregated chain
statistics — **without** per-wallet data and without chain integration.
Full interface specification (API contract, mapping rules, error contract,
fallback policy): [`docs/AGGREGATE_STATS_ADAPTER.md`](docs/AGGREGATE_STATS_ADAPTER.md).
Implementation seam + unit tests: `src/adapter.js`.

## Live population sync (mock → live)

The **synchronization listener** (`src/sync/`) actively queries a
minimum-viable blockchain endpoint — Ethereum JSON-RPC (Infura/Alchemy/own
node) or Bitcoin raw RPC — observes aggregate distribution metrics (windowed
unique senders, hub transaction-flow shares via a known public watchlist,
mempool/UTXO stats), normalizes them into the aggregate-stats contract, and
**overwrites the Zipf/clustering model**, dynamically re-weighting the
existing sampled points in the worker (`reproject`). Bounded cadence with
backoff, fingerprint dedupe, and the adapter fallback policy. Boundary:
aggregates only — **no per-wallet balance queries, no key material**.
Endpoint URL stays in browser localStorage (own key, proxy recommended for
production). Strategy + mapping tables: [`docs/LIVE_SYNC.md`](docs/LIVE_SYNC.md).

## Ontological State Vector Ω

The **VIM is redefined as $\Omega$**, the system's derived *Ontological State
Vector*: the weighted measure of informational distance between the
deterministic mapping $\mathcal{D}$ and the observed parameter variance
$\mathcal{V}$, localized by the **Locality Index** — the statistical measure of
proximity within $\mathcal{M}$.

```
Ω_i = ( H_i^wH · V_i^wV · LI_i^wL )^(1/Σw)      H = entropy of 𝒟
LI_i = exp(−r_k(i)/r_med)                        V = variance of 𝒱
Divergence := Ω̄ = n⁻¹ Σ Ω_i                     CI = 1 − (u95−l95)/2Ω̄
```

The panel reports divergence $\bar\Omega$, confidence $\text{CI}$ (bootstrap),
global entropy $H(\mathcal{D})$, and the informational entropy **density
gradient** $|\nabla\Omega|$ over the manifold. The Ω overlay recolors the
field by Ω percentile so the gradient is visible rather than read.
Derivation: [`docs/MSE.md`](docs/MSE.md). The older VIM formulation survives
only as a descriptive statistic of the projection — [`docs/METRICS.md`](docs/METRICS.md).

## Simulation Integrity Hypothesis (SIH)

The **SIH** posits that the divergence $\bar\Omega$ is the *boundary condition*
at which external, unmodeled capital can correlate with internal mathematical
instability. It is falsifiable by perturbation, and the system stress-tests it:

```
effect = ΔΩ_gap − ΔΩ_null        (boundary injection − equal-mass interior null)
```

The **gap-filling probe generator is repurposed as the boundary engine**: it
injects mass at void shells and the sub-median-density band. The verdict is one
of `supported` / `null` / `ambiguous` / `underpowered`, reported with injection
power $\varphi = m/(N+m)$, a sensitivity floor, and a $2\sigma$ noise floor. A
small injection is honestly reported as *underpowered* rather than as support.

## Decision Engine — Action Trigger Function (ATF)

The ATF converts the epistemic state into one of three prioritized mandates:

| action | urgency | condition |
|---|---|---|
| **COMMIT** | high | SIH `supported` **and** confidence level ≥ 0.90 **and** interval shrinkage ≥ 0.90 **and** effect ≥ 0.5σ of the Ω field **and** ≥ 5 points clearing the locality bar |
| **INVESTIGATE** | medium | SIH `ambiguous` / `underpowered`, or no candidate clears the locality bar |
| **MONITOR** | low | SIH `null` (or no SIH on record) |

A COMMIT stages a **mandate bound to a sample index** — never key material —
behind a mandatory human gate. The state machine forbids skipping it:
`MANDATE_STAGED → EXECUTION_TRIGGER` is not a legal edge.

```bash
node src/atf-cli.js --n 6000 --mass 120          # run the full pipeline
node src/atf-cli.js --oracle supported           # policy self-test (labelled)
```

**Current finding:** on a real sample the SIH effect sits at 0.001–0.003σ of the
Ω field, so the pipeline lands on **INVESTIGATE**, not COMMIT. Thresholds,
corrections to the spec, and the transition table: [`docs/ATF.md`](docs/ATF.md).

## IROI — maximizing informational return inside INVESTIGATE

Since COMMIT is infeasible, the objective is informational return per unit of
computation. Two mechanisms ([`docs/IROI.md`](docs/IROI.md)):

- **Pareto Frontier Selector** — replaces "top-K by LI" with a non-dominated sort
  over two competing objectives: `infoYield = H·(1−V)/max(1−LI, 1/12)` (entropy
  headroom per unit of divergence proximity) against
  `coverage = sparsity · voidAffinity` (gap-filling against the void map).
  Candidates are drawn by greedy max-min sampling so the set spans the trade-off.
- **Minimal Perturbation Hypothesis Generation** — measures a resolution ladder,
  fits `resolution(m) = A·m^β`, solves for the smallest mass clearing the bar,
  and ranks prescriptions by `IROI = ΔCI / cost`.

```bash
node src/atf-cli.js --n 6000 --mass 100 --iroi
```

**Two guards worth knowing about.** When the ladder is non-monotone — the effect
estimate changes sign across masses, which happens on real samples — the power
law is unsound, so `m*` is **withheld** and a calibration prescription is emitted
instead of an invented number. And the perturbation set excludes every parameter
of the decision rule (`sensitivity`, `minPower`, `resolutionBar`): tuning those
"resolves" ambiguity by moving the goalposts, so they are not perturbed and the
exclusion is reported.

## Mode Arbiter — POWER-LAW vs IROI

The two mandates can disagree, so a **Mode Arbiter Unit** decides which is
dominant and **damps** the switch ([`docs/ARBITER.md`](docs/ARBITER.md)).

The gate is measurably noisy: across 12 independent cycles at n=6000 the
power-law gate passed **4 times (33%)**, with β ranging −1.35 to +1.24.
Switching on the current cycle would oscillate, so a mode change requires two
consecutive agreeing cycles and a minimum dwell; a machine that still oscillates
**locks** and requests calibration instead of flipping again.

A **Cascading Falsification Strategy** fires when IROI produces no actionable
candidate: C1 runs an adversarial deviation test (void interiors and manifold
corners, against an equal-mass interior null), and C2 issues a **Defensive Risk
Brief** naming each assumption at risk and how to check it. HWI — undefined in
the brief — is defined as an IROI candidate clearing both the top-decile
information yield *and* median coverage.

**One refusal.** The brief asks the system to instruct users to inject external
"high-certainty seed data". It does not: every scalar is session-generated
because the same state can reach the signer, so the falsification uses
analytical injections that nobody supplies. The brief states the refusal and
its reason every time.

```bash
node src/atf-cli.js --n 5000 --mass 100 --arbiter
```

## Keyboard navigation

Arrow keys step the star inspector through the manifold one star at a time and
fly the camera to whatever it is showing
([`src/navigate.js`](src/navigate.js)).

The arrows are interpreted in **camera space**, not world space: left/right/up/
down mean what they look like on screen at the current orientation. A step
requires the candidate to be ahead of the pressed direction and then minimises
lateral drift, so the camera never wanders sideways or teleports to a distant
point that happens to line up. Steps are bounded by `maxStep` (local by
construction) and searched inside a capped index window.

```
←  ↑  ↓  →        step one star, load its record in the inspector
```

Typing in a field is left alone — the keys are only claimed when the page body
has focus and no modifier is held.

## Executive view — DCQ and the HPA

For a non-specialist, the internal state collapses into one number: the
**Decision Confidence Quotient** ([`docs/ODAL.md`](docs/ODAL.md)).

```
DCQ = min( (modeWeight · powerFactor · precisionFactor · integrityFactor)^(1/4), caps )
```

The geometric mean keeps "a weak factor cannot be rescued by a strong one"
without collapsing to zero; hard caps stop a disqualifying condition (C2 brief
0.35, null verdict 0.30, LOCKED arbiter 0.45, underpowered 0.55) from being
diluted below the noise floor. Bands are **Well supported / Directional only /
Fragile / Not supported** — deliberately not the internal action states.

The **Heuristic Proxy Agent** reads only its own optimistic score and produces a
Target Priority List above 0.8. Measured, that score is **0.98–0.995 on every
run** (it is CI-dominated) while the faithful DCQ is 0.10–0.20 — so the override
is computed, shown, and **declined** when the rigorous reading disagrees. The gap
between the two is promoted to the headline, because it is exactly the difference
between "I measured precisely" and "I found something".

```bash
node src/atf-cli.js --n 4000 --mass 100 --odal
```

## External data — T_Eco and the hypothesis chain

External signals are mapped onto the *same* locality scale by
[`docs/EDFP.md`](docs/EDFP.md), and the mapping is deliberately not a
multiplier: LI is a per-point topological quantity, so scaling every point by
one number changes the mean and nothing else. Instead each signal is calibrated
to a unit-free intensity against its own baseline

```
x = ln(v / v̄_ref)          j = σ(x / h)         j = 0.5 at baseline
```

and applied as an **exponent** of LI, so the world can reorder the manifold:

```
LI_H(i) = LI(i)^(1 + γ(J(i) − ½)),    J = fused, standardized exposure field
```

Measured: **1–7% of point pairs change order**, the mean shifts by under 1.5%,
and a neutral observation is a bit-exact no-op. A permuted null was tried first
and rejected — the exposure kernel is a function of position, so any signal
"aligns" and every run looks significant. The implemented null re-anchors the
same kernel at a random point, which is the only thing that can falsify *where
the world is*.

Real-world deviation (RWD) is a signed covariance z-score: positive means
activity confirms the interior, negative means activity is draining where the
model says the mass is — the only direction that says something new.

```
node src/atf-cli.js --n 4000 --mass 100 --edfp
```

The AHC chains DCQ → HPA gate → EDFP → RWD → insight, returns **both gates
independently**, and requires their conjunction plus a material, reordering
deviation before anything is called actionable. In the measured run the fusion
was 3σ and material, and the chain still refused: the DCQ band did not endorse
the finding.

## Terminal output — RADV and the fail-safe hierarchy

The last layer turns the state into one number and, when the number and the
evidence disagree, a three-part account of why ([`docs/RADV.md`](docs/RADV.md)).

```
RADV = w_RWD·tanh(z/2) + w_DCQ·DCQ − w_Topol·LI_Hybrid     (then gated)
```

The specified raw form is a z-score with a rounding error: at the brief's own
weights a z of 3 contributes 1.35 while DCQ and topology together contribute
0.39. Every term is normalized first, weights are shares of one unit, and the
z-term is squashed by `tanh` so one noisy window cannot outvote the system.
Recommended initial weighting is **0.45 / 0.45 / 0.10** — the 50/50 that
maximizes RWD × DCQ, with topology held to damping because `LI_Hybrid` is *high*
at the dense core, the opposite of the boundary under study.

Weights are adjustable, but they are not a licence: no weighting produces a
DEPLOY band while the evidence gates are closed. Requesting `(10, 0, 0)` yields
`(0.70, 0.15, 0.15)` — water-filled, and the adjustment is reported rather than
applied silently.

The **Fail-Safe Hierarchy** fixes the narrative shape: predictive signal (RWD
direction), confidence ceiling (DCQ), structural failure point. The third part
is *diagnosed* — `FROZEN_TOPOLOGY`, `AHC_FRICTION`, `NO_SIGNAL`, `NONE` — so
different failures read differently, and the conflict itself is promoted to the
primary actionable insight.

```bash
node src/atf-cli.js --n 3000 --mass 100 --radv
```

Measured: raw 0.56 ("STAGE" by arithmetic) gated to 0.10 ("STAND DOWN" by
evidence). The gap between those two readings is the deliverable.

## Portability and the risk register

Two artifacts close the project: how to move it, and what is wrong with it.

**FIP** ([`docs/FIP.md`](docs/FIP.md)) declares the eight seams a deployment
must fill and refuses to run until they are. Measured on the shipped framework:
**5 of 8 seams port unchanged (63%)** — the measurement, decision and
aggregation layers are domain-free; `project`, `sample` and `fusion` must be
written. A seam whose shipped implementation is domain-specific **cannot** be
declared reusable, which is the claim a port is most tempted to make.

The falsification suite re-runs against the new asset class's **own**
constraints. Running it on the reference implementation failed three checks and
changed the code: the population source was unseeded (no run was re-derivable),
the interior null was an artefact of near-duplicate jitter (effect went from
−0.19 to +1.85 CI widths once fixed), and one check was asking the wrong
question. It also found a void push-out degeneracy in `pointFromScalar`.

**ERR** ([`docs/ERR.md`](docs/ERR.md)) catalogues all **15** known limitations
with, for each, the control, the *residual the control does not fix*, and the
business trade-off:

```
15 known limitations: 3 critical, 6 high, 5 medium, 1 low.
6 are hard gates that refuse to produce output;
4 are disclosures that label it without stopping it.
```

Disclosure-only controls are the honest ones: the limitation is live and the
operator is the control. Every entry cites the code it describes, and the suite
fails if a citation stops resolving — a register that drifts from the code is
worse than none.

```bash
node src/atf-cli.js --n 50 --fip --template
node src/atf-cli.js --n 50 --err
```

## Magnitude estimation — TSF and the credible interval

Where RADV gives a deployment *vector*, TSF answers a different question: how
much composite residual signal is present, with what precision
([`docs/TSF.md`](docs/TSF.md)).

```
TSF = tanh(RWD/Z) · sqrt( min(1, |ΔLI|/τ) · DCQ )     ∈ (−1, 1)
```

Signed agreement × geometric mean of placement and confidence. Not a product
(0.17 on typical terms — the same collapse the raw-product DCQ had), not a sum
(lets one term rescue another). The DCQ ceiling enters as a factor under the
root, so it cannot be reasoned around.

A Monte Carlo loop synthesizes informative states (`|RWD| ≥ 1.5`, `DCQ ≥ 0.35`),
resamples them with hyper-parameter perturbation, and reports:

```
REPORT = { μ_TSF 0.408, CI95 [0.123, 0.728], volatility PASS }
```

The volatility gate is `Ψ = halfWidth(CI95) / |μ|` — a coefficient of variation,
because the brief's `Variance/|μ|` carries units of TSF and a threshold on it
would be a threshold on a convention. Above Ψ, the system reports
**UNCERTAINTY_DOMINATES** and hands back the risk register instead of a number.

Measured, the *signed* mean is −0.03 while the magnitude is 0.41: half the
states point each way, so the estimate is `E[|TSF|]` and direction consistency
(55%) is reported separately with the sentence *"the magnitude is reportable,
the direction is not."*

**TSF is dimensionless, not money.** The system holds no price, balance or
holding data; converting the index to currency needs an external scale factor
the operator supplies.

## Scaling to currency — DSM and the VPC

Two layers sit on top of TSF, and both are gates rather than conveniences
([`docs/DSM.md`](docs/DSM.md)).

**The Dynamic Scaling Module** accepts a scale factor *and the claim about how
it was obtained*. Three definitions compete — `historicalAverage` (180-day
half-life), `volatilityForecast` (30), `adversaryProxy` (14) — each shipping its
own weakest point. Support is rated:

```
S_conf = ( p_prov · p_fresh · p_disp · p_agree )^(1/4)
```

Geometric, not additive: a well-archived source whose own samples contradict
each other must not be rescued by its paperwork. A lone source scores agreement
**0.6 — "unverified" — never 1.0**, because a source cannot agree with itself.
Scales with no documented method, no currency, fewer than two observations, a
reversed window, a non-positive value or more than four half-lives of age are
**refused with a specific reason**, never clamped into usability. Competing
sources combine as a water-filled weighted geometric mean, so a contradictory
source drags the result down instead of being outvoted.

**The Value Proposition Converter** turns the TSF interval into currency:

```
value = TSF_percentile × S × exposureFactor
```

The brief's three slots ship as `conservative` / `central` / `upper`, and they
are **percentile bounds of one estimate**, not guaranteed value, predicted gain
or a best case — a percentile cannot promise anything, and the output says so in
a `doesNotMean` line per figure plus a `relabelling` clause. The ERR ledger
drives a **discount budget**, not a position size:
`exposureFactor = min(0.85, (gated + 0.5·disclosed)/n · (1 − criticalShare))`,
which on the shipped 15-entry register is **0.4267** and names the entries that
did the narrowing. At S = 1000, S_conf 0.8602, the reference run reports
CONSERVATIVE 42.78 USD / CENTRAL 167.42 USD / UPPER 345.87 USD against a raw
100.26 / 392.37 / 810.56. Conversions are refused outright on `NO_ESTIMATE`,
`NO_USABLE_SCALE`, `SCALE_BELOW_FLOOR` or `UNCERTAINTY_DOMINATES` — and a
refusal still hands back the register advice rather than an empty screen.

## The Methodological Covenant — the operating philosophy, made executable

The framework's intellectual property is not the engine. It is the discipline of
refusing to let a number mean more than it earned
([`docs/COVENANT.md`](docs/COVENANT.md)).

Three mandates run through this system and **contradict each other**. LI rewards
proximity; the system's interest is at the boundary where LI is lowest. RWD
rewards alignment; alignment is the least informative result, because the model
assumed it. DCQ rewards trust; it is structurally low on real data and reads as
a broken instrument. An operator given no rule invents one, differently each
shift. So the Covenant resolves each:

| Tension | Resolution |
|---|---|
| LI vs DCQ | **LI is a coordinate, not a virtue** — proximity is the null the search is measured against |
| RWD vs DCQ | **the sign is declared and confirmation scores as null** |
| DCQ vs usability | **the ceiling is the product** — DCQ is not a probability of being right |

Twelve articles follow, each stating its rule, its reason, **the skeptical
question it pre-empts in the words a reviewer would use**, and the mechanism
that enforces it. The suite fails if an article loses its enforcement, if a
citation stops resolving, if a tension loses its rule, or if a mandate drops out
of the reconciliations — *an article with no enforcement is a slogan, and an
article whose citation has moved is a document of what was once true.*

**The Minimum Viable Narrative** (`--mvn`) is three sentences in the brief's
three slots — what it does, why it beats a confidence score, what the operator
gains — and each sentence declares the articles that must remain true for it to
remain honest. Five articles are declared **pitch surplus**, each with a reason,
because a three-sentence pitch cannot cite twelve and a pitch that pretended to
would be the exact over-claim the Covenant forbids. The vocabulary is checked
against promise **stems** rather than phrases, since a literal list is defeated
by paraphrase. It ends on the limit of its authority:

> …a triage order and a liability ledger — where to look, how much of the run to
> read, and what they accepted in writing — which is authority over the search
> and **none over the outcome.**

The asset is not that we had these principles. It is that the repository fails
if we stop having them.

## From Gauge to Lever — the Scalar Target Window, and where the lever stops

[`docs/TSW.md`](docs/TSW.md) is the prescription layer: a sensitivity map over
the estimation loop, an ERR-budgeted tightening, and a final
`[Lower Scalar, Upper Scalar]` window.

**The leverage point is chosen only among admissible drivers.** On the shipped
configuration the largest raw reduction came from `tau` at the top of its grid —
and it was **refused by E01**, because an interval that narrows by admitting
nothing has not become more precise. The admissible driver is the **RWD gain**,
narrowing the interval from 0.66 to 0.41.

The brief's dials (RWD / DCQ / LI) are **not independent weights** in the loop:
RWD sits inside a `tanh`, DCQ both gates admission and scales the term, and LI
enters only through `ΔLI`.` So the map runs over the three hyper-parameters that
actually govern it, each declaring the term it stands in for — a substitution
that is reported, not hidden.

**The tightening stops at iteration 1, and that is the finding.** The brief's
`α = 0.82` discards 18.0% of placement mass in a single step; the register's FNR
budget — `0.05 + 0.10 · (disclosure-only critical / critical)` = **8.33%** —
funds less than one step. `N_iter = 20` is a budget, not a target. A gentler
`α = 0.99` runs the full twenty, which the tests assert.

The TSW is delivered as a contiguous scalar range over the **generated sample**,
with `scope.notOver` naming what it is not a window on.

**The final use is refused, not merely disclaimed.** The brief frames the window
as the input for deriving keys to "maximize the probability of identifying
existing funds." `checkIntent()` refuses that framing with three reasons — the
aggregate-only boundary (E08, a design contract), the Zero-Sum nature of a found
fund (M07), and the fact that the window is a slice of a mock sample. The
computation still runs; the framing does not. Its declared non-use is hoisted
above **every** return path, including the sample-free one, because a window
without its non-use is a window someone will use.

## The one sentence — SCT, NS, EC

Strip the architecture and this is what is left:

> **This system does not claim to know what is true; it claims that every statement
> it produces arrives with the structure that generated it, the limit of what it may
> mean, and the name of who must answer for it — and on that basis it offers a
> warranty with stated exclusions, never a promise without one.**

Fifty-seven words, and **no internal name appears in it** — which is a test, not a
style note. If the claim needs `KGS` or `FTX` to be stated, it is a claim about an
architecture rather than about the world, and the outsider cannot check it.

[`docs/SCT.md`](docs/SCT.md) carries three things, because each is the other's
limit. A thesis with no negative space is a slogan; a negative space with no exit
condition is an invitation to refine until the foundation moves.

**The Negative Space — the un-warrantyable, stated causally.** Not *"we have not
measured X"* but *"no measurement of this kind can identify X"*:

| Rung | Cannot identify | Why unkeepable |
|---|---|---|
| counterfactual | the effect of an action | promises a claim about an unobserved world |
| reflexivity | the effect of the reading | promises the act of reading has no effect — a promise about the reader |
| attribution | which decision produced which outcome | the system never observed the advice being taken |
| mechanism | why the co-variation exists | explanations are underdetermined by the statistic |
| individual | what happens to any one holder | promises a finding about real funds, refused since E08 |

These are not **hard** to keep. They are **unkeepable**, and the distinction is the
section. The boundary is also runnable: `outsideWarranty()` screens a statement
against 24 causal markers, so *"the window will cause a rise in flows"* is flagged
outside while *"the window covers 82% of the sample"* passes.

**The Exit Condition — saturated, and measured.** Six axioms may not be refined
(the aggregate boundary, the audit conjunction, the permutation null, the intent
gate, the bounding-edge rule, and — added by the forecasting layer — *a projection
is never a promise*), because changing one *re-prices the archive* rather than
moving a parameter: an average instead of a minimum retroactively re-scores every
trust score ever issued. Nine criteria decide when to stop, and all nine are
checkable against the live modules — **9/9 met**.

```bash
node src/atf-cli.js --sct    # the sentence, the ladder, the criteria, and the boundary applied
```

## The lookup — IP_Lookup, OSD and the enforced fallback

The wallet lookup was the simplest function in the product: an address in, a
sample index out. [`docs/LOOKUP.md`](docs/LOOKUP.md) keeps that function and
hangs the whole stack off it, without letting the stack change what the lookup
**found**.

```
address
  ├─ S0 normalise  →  S1 retrieve (HIT | MISS)  →  S2 context (FTX · ExE · STL · DAM)
  ├─ S3 verdict (UVG, contract first)  →  S4 resolve (ActionType)  →  S5 fallback (FES)
```

**A HIT is a provenance fact, not a balance.** It means *this session derives the
address*. `E08` is unchanged by a successful lookup: the overlay still reports
`D1 · Instrumental risk`, the verdict still refuses the funds question, and the
matched scalar — which **is** the private key — never enters the output. Finding
the star is not finding the money.

**The ActionType is derived, never chosen.** Four enumerators, each the
consequence of a rung and a mode:

| ActionType | Who acts | When |
|---|---|---|
| `MONITOR_IDLE` | the system | `LICENSED_ACT` under Mode A — the plan stands |
| `AUTOMATE_REMEDY` | the system, inside the named remedy | a live breach, a **covered** miss, or a covered unknown |
| `MANUAL_INVESTIGATE` | a named person | `GATED_ACT` or `LICENSED_PREPARE` |
| `HALT_OVERSEER` | a body above the operating unit | a fired detector, Mode C, no envelope, or an **uncovered** miss |

`expectedAction()` is the rule table, and the verifier fails any output whose
ActionType disagrees with the verdict that produced it. A miss resolves through
the **contract**, never through the sample's trajectory: letting a `GATED_ACT`
verdict decide what a miss does would read the sample's risk onto an address it
never held.

**The fallback is enforced, and it is the point.** A miss no longer says *"not
part of this simulation"* and stops — it carries a party, a clock, a remedy and
the automatic corrective action:

| Tier | Who owes | Clock | Automatic corrective action |
|---|---|---|---|
| `S1` | duty-analyst | 24h | re-issue the output with the miss labelled out-of-sample; record the acknowledgement |
| `S2` | owning specialist | 72h | re-issue the lookup scope and route it to an alternate specialist |
| `S3` | oversight-body | 720h | publish the miss as a governed finding and table the parameters for ratification |
| none | **nobody has been named** | no clock | **none — and the output says so rather than leaving it blank** |

The default responsible party is **the producer of the sample, never the
address's owner**: a miss is a fact about the sample this session generated. And
the corrective action is on the delivery — *"the address itself is not
pursued."* The provenance gate that predates this layer, restated where a lookup
would be most tempted to break it.

```bash
node src/atf-cli.js --lookup --hit-index 5 --population 16 --seed 7 --tca S2  # a HIT
node src/atf-cli.js --lookup --address 0x1111…1111 --tca S2                   # a covered MISS
node src/atf-cli.js --lookup --address 0x1111…1111                            # an uncovered MISS
```

`--hit-index N` looks up star N of the **seeded** sample, so a HIT is
demonstrable without knowing an address in advance — and because the sample is a
function of its seed, the run replays from its parameters. The browser panel now
composes the same fallback, so the page and the CLI cannot say different things.

## Ninety seconds — AM and IP

Everything above is legible and none of it is **usable by someone with ninety
seconds**. A reader in that position asks three questions, in this order, and
[`docs/AM.md`](docs/AM.md) answers exactly those:

| Layer | Question | Aggregates | Meet over |
|---|---|---|---|
| **L1 Confidence** — *what* | is there anything here, and how sure is it? | L0 signal μ/CI95 + L3 window | `unavailable < dominated < conditional < usable < strong` |
| **L2 Liability** — *why* | what can go wrong, and who answers? | FTX constraints + DAM routing | `none < low < moderate < high < severe` |
| **L3 Covenant** — *how* | how does it fix itself? | FLIP revisions | `resolved < attention < open < blocked` |

**The rule the interface rests on: an aggregate may be less precise than its
inputs, never more confident than the weakest of them.** So all three views
aggregate by taking the **worst** input on a declared ordinal scale — a *meet*,
never a mean. Three good inputs and one fatal one average to "fine", and "fine" is
a lie the reader cannot detect. That is E03 reproduced in the interface, and the
verifier rejects a confidence view that reads `usable` while a gate failed.

**The 14 entries become three domains**, chosen so each corresponds to a different
thing the user can *do*:

| Domain | Deficits | What the user can do |
|---|---|---|
| **Instrumental risk** | D1/D2 | nothing in-session — read the number as a bound |
| **Process drift** | D3/D4 | re-engage: re-scope, or supply the evidence |
| **Oversight failure** | D5 | escalate — the system cannot certify itself |

Every active constraint also arrives with a **plain sentence** (`plainConstrain`),
so the view never makes a reader open the register to understand the view. And no
run shows a clean profile: E08 — *the system cannot see individual wallets* — is
active on every one.

**Two buttons, and the difference is the governance model**: a **data observation**
is a new run and nothing already issued changes meaning; a **rule change** is
`propose → replay → ratify` and every artefact issued under the old value is
re-interpreted under the new one. The cost ships inside the button, and the
verifier fails a rule change that does not say so.

### The Interaction Protocol — eight steps, eight refusals

A step that only lists affordances is a funnel, so **every step names what it
refuses**. I1 won't show a number before its bound. I2 won't report a magnitude
when uncertainty dominates. I3 won't average the domains into a risk score. I5
won't accept a rule change from a non-ratifying role.

**I4 is the step the protocol exists for.** A HOLD is not a queue item; it is the
statement that the evidence does not support the action. The user may accept it,
ask the owning specialist to re-scope (Tier 2), or file a rule-change proposal
(Tier 3) — and the interface **refuses to let them lift it**. A hold is lifted by
evidence or by a ratified revision, never by a click.

`routeHold()` joins the three mechanisms: the **DAM** says who owns the hold, the
**TCA** says what the user is owed while it stands, and **FLIP** says what would
change it.

```
OPPORTUNITY:O3  [HOLD]  Instrumental risk  → duty-analyst
   contract: The window for S1 (24h) has passed with the hold open.
             The remedy is owed: annotation.

RISK:R3  [HOLD]  Process drift  → owning specialist
   contract: This hold is owned at S2, and the engagement is S1. The contract
             does not cover this disposition — the hold is reported and
             unowned, and the absence of a disposition is recorded.
```

An **uncovered** hold is reported rather than hidden — S1 does not buy judgment
dispositions, and saying so is what stops the cheapest tier looking complete. The
clock belongs to the **tier that was bought**, not the tier of the hold: the same
30 hours is a breach under S1 (24h) and not under S3 (720h), and both are pinned
by test.

## From prediction to strategy — STL, RAM and SFH

The engineering is done; [`docs/STL.md`](docs/STL.md) is the bridge a
decision-maker actually uses — and every step across it is a step **down** in
confidence.

**Three things this layer refuses, and each refusal is a test:**

1. **It refuses to compare two vectors in different units.** *Slope* is TSF per
   cycle; *shear* is share-of-landscape per cycle. "Slope dominates shear"
   compares a magnitude to a proportion, so the modes are keyed on each vector's
   distance from **its own resolution** instead: **momentum** = |slope| /
   projected SE, **turbulence** = shear / shear floor. Both dimensionless, and the
   substitution is stated in the artefact rather than smuggled.
2. **It refuses to invent a mode when no envelope exists.** "Slope dominates
   shear" presupposes both were computed. When either is refused the answer is
   **`0 UNLICENSED`** — never Mode B, because *"no projection"* and *"volatile
   projection"* demand opposite behaviour and the difference is the whole reason
   the state exists.
3. **It refuses to let a successful action improve the forecast.** See the hook.

| | Mode | When | Permits | Tier |
|---|---|---|---|---|
| **A** | `TREND_ADHERENCE` | momentum dominates | execute the standing plan; hold the cadence | T2 |
| **B** | `STOCHASTIC_UNCERTAINTY` | turbulence dominates | short, reversible commitments; staff evidence acquisition; hold a reserve | T2 |
| **C** | `EMERGENCE_HALT` | the detector fires | halt; convene **Tier-3 oversight immediately**; hold an unallocated reserve | T3 |
| **0** | `UNLICENSED` | no envelope | observe; record the absence as the result | T2 |

A **tie resolves to B** by a declared asymmetry of loss, not a taste for caution:
a standing plan that fails under turbulence **fails silently**; tactical action
under a trend merely costs optionality. And every mode carries `doNot` and
`failsWhen`, because a mode that cannot be wrong is an endorsement.

**The fusion is a meet.** The mode says what the projection supports; the DAM says
what authority permits. A real trend under a live Tier-3 finding is a trend nobody
may act on:

```
Mode A is licensed by the projection and blocked by authority: 2 live finding(s).
The projection is still true; acting on it is still not permitted.
```

**RAM turns the pair into capacity, and capacity is not money.** Intensity (review
slots per cycle, monotone in **both** vectors) and diversification (share of a
five-capability portfolio, each capability owned by a tier). Plus the quantity
resource models usually omit: **reserve** — capacity held *unallocated*, taken out
of the budget rather than added on top. A novelty event does not demand more
capacity; it demands capacity that is **not already spoken for**. A halt therefore
*adds* load and a 35% reserve, so it never reads as "spend nothing".

**SFH splits feedback into two ledgers, and that split is the mechanism:**

| Ledger | Question | Feeds | Automatic? |
|---|---|---|---|
| **calibration** | did the observation land in the band? | the envelope, **only** | yes — nothing chose it |
| **outcome** | did the action reach its registered goal? | the strategy and the record, **never** the envelope | no — the action partly caused it |

An action is registered **before** acting, with its band, its goal, its operator —
and a falsifier. An **intervened** cycle (observed under the action) is
`refitEligible: false`: fitting it would make the next projection forecast its own
consequences. That is N2 arriving in the code for the first time.

A breached calibration ledger never widens the band — *"fitting the band to its own
misses is a model learning to be vaguer"* — it produces a **re-declaration**, and
that is a real FLIP step on a real registry entry (`exe.horizonCycles`, range
`[0.5, 2]`): `propose()` → `replay()` → `ratify()` → a revision id. Covered by
governance, not around it.

And the honest limit, stated in the artefact:

> A successful action does not improve the forecast. That is not a missing
> mechanism; **it is the mechanism.**

```bash
node src/atf-cli.js --stl --series 0.402,0.418,0.431,0.437,0.451
node src/atf-cli.js --stl --series 0.402,0.418,0.431,0.437,0.451 --state-mu 0.60   # Mode C
node src/atf-cli.js --stl --series 0.402,0.418,0.431,0.437,0.451 --gate-demo        # fused with the DAM
node src/atf-cli.js --stl --series 0.402,0.418,0.431,0.437,0.451 --loop-demo        # the hook, closed
```

## The trajectory — ExE and ND (L5)

Everything above evaluates a **state**. [`docs/ExE.md`](docs/ExE.md) makes the
trajectory an object, and it is the first genuinely dangerous thing here: a
forecast is the first artefact whose subject is not a record, and a system that
forecasts is one adjective away from promising.

So the projection is made of a **reference class** rather than of a model of the
world. It projects the system's own past states, which means its error is
measurable (leave-one-out), its failure is falsifiable (the next cycle lands in
the band or does not), and its scope is declared. A model fitted to the history
would be a claim about the world, which N1 already says the system may not make.

**ExE is a dual vector, and the envelope is a meet:**

| | Measures | Refused when |
|---|---|---|
| **Vector_Slope** | the rate of change of μ_TSF per cycle, projected one cycle with a leave-one-out band | fewer than 4 cycles · trend explains < 50% of variance · one step carries > 70% of the movement (a *level shift*) · corrected residual autocorrelation > 0.5 · non-zero-width band not estimable |
| **Vector_Shear** | how fast the active-deficit set moves, as the total variation of the FTX incidence vector per cycle | shear > 50% per cycle — the landscape is changing faster than the register can name it |

Three of those refusals are worth their own line. A **level shift** passes the
trend-share test — a step projects onto a line beautifully — which is why a second
check exists: `[0.30, 0.30, 0.30, 0.60]` is refused for being a step and not a
trend. The **autocorrelation gate is one-sided**: positive autocorrelation makes
the band a fiction, negative makes it conservative, and a two-sided gate would
refuse exactly when the forecast is safest. And the residuals about a *fitted*
line are mechanically anti-correlated at small *n* (≈ −(1+2ρ)/n), so the gate uses
a bias-corrected value — otherwise it would be systematically lenient.

A refused vector **describes** the series and carries **no projection**. The
numbers are absent, not flagged, so no caller can read a forecast the checks
declined to make.

**The Novelty Detector** fires when a state lies outside the envelope — above it
*or* below it, because better-than-predicted is evidence that the envelope is
wrong, not a bullish signal. Four states, not two: `insufficient` (no envelope, no
distance — never a default "normal"), `inside`, `edge` (in-band but outside every
recorded value — unverified, not predicted), `novel`. And every non-covered state
carries the refusal that matters most:

> A novelty signal cannot distinguish an emergent event from a broken instrument,
> an instrument that has been re-scaled, or a reference class that was always too
> small. It says only that the state is not covered — never that it is real.

A novelty *signal* is a coverage
failure, and calling it a discovery is the error a forecasting engine is most
tempted into and least able to detect.

**It modifies the contract, not just the report.** The projection is sold at **S2**
(it is a judgment, not an instrument reading) with its band and its calibration
record; S1 is told explicitly that it carries none; a fired detector owes a T2
**disposition** that may not be a re-run. A missed projection is breach **B5**, and
its remedy is a **calibration record** — never a cost, because making a missed
forecast expensive is how a forecaster learns to forecast less boldly, and a timid
forecaster is the failure B5 exists to detect. When the envelope is inadmissible
it issues **no obligation at all**: refusal is not delivery, and it is not billed
as one.

```bash
node src/atf-cli.js --l5 --series 0.402,0.418,0.431,0.437,0.451
node src/atf-cli.js --l5 --series 0.402,0.418,0.431,0.437,0.451 --state-mu 0.60   # fires the detector
node src/atf-cli.js --l5 --cycles 6 --sample 120          # a live reference class: one design, six seeds
```

## The destination — UVG and FM

Everything above is a layer. [`docs/UVG.md`](docs/UVG.md) is the **one sentence a
user needs**, and it begins by refusing the question they actually asked.

**The refusal, stated as data.** *"When will I get the funds?"* is unanswerable
here, for three reasons that predate this layer: **E08** (no balance, key or holder
has ever been observed — there is no funds datum to be the subject of a
statement), **N5** (no per-holder causal claim at any sample size), and **M07** (a
found fund is zero-sum: one holder's discovery is another's exposure). A generator
that answered it would be the first artefact in the repository produced by deleting
the reason the rest of it exists.

So it answers the strongest question it can, and says which one:

| | |
|---|---|
| **ASKED** | *"When will I get the funds?"* — **refused** |
| **ANSWERED** | *"What is the most enforceable commitment available about this state, who owes it, and by when?"* — computed |

The boundary is runnable: `refusesFundsQuestion()` screens every string in the
declaration against the forbidden phrasings, *including the headline*, where a
reader will quote it.

**The verdict ladder is ranked by commitment, not by certainty.** Ranking it by
certainty would put "the signal is up" on top and "someone owes you a remedy"
below it — exactly backwards for a user. Two rungs that create an **obligation**
outrank every confident claim about a signal:

| | Verdict | Commitment | Means |
|---|---|---|---|
| **1** | `COVERED_BREACH` | contractual, **in remedy** | an obligation is owed and the clock has run out; the remedy is already due |
| **2** | `COVERED_UNKNOWN` | contractual, **in coverage** | *we do not know, and the not-knowing is covered* — a named party owes an answer in a stated window |
| **3** | `GATED_ACT` | operational, withheld | the evidence supports action; authority does not permit it yet |
| **4** | `LICENSED_ACT` | operational, licensed | execute the standing plan for one cycle |
| **5** | `LICENSED_PREPARE` | operational, tactical | short, reversible steps; do not commit |
| **6** | `UNLICENSED` | none | no projection exists, so there is no verdict about the trajectory |

Rung 2 **above** rung 4 is the claim: *"we do not know, and it is covered"* is
worth more than *"trend is up"*, because one of them is **owed**. That inversion is
a test.

**The Risk Quotient is arithmetic a reader can check.** `RQ = .4·static +
.4·dynamic + .2·novelty`, and the artefact prints `0.4×0.90 + 0.4×0.27 + 0.2×0.00 =
0.467` with its terms, because *a composite you cannot check is a number to be
trusted rather than used*. Turbulence outweighs momentum — speed is a fact about
the signal, turbulence a fact about the apparatus's ability to describe its own
failures — and **no projection scores 0.5, never 0**: absence of evidence is not
calm. It carries `notAProbability` and `notAPrice` as fields, because a composite
in a decision interface is read as a forecast within one conversation.

**The cascade is the argument, and it runs contract-first:**

```
1 TCA  live breach? ───────────────→ COVERED_BREACH, stop (no vector is read)
2 ND   outside the envelope? ──────→ COVERED_UNKNOWN + fallback, stop
3 ExE  both vectors defined? ──────→ COVERED_UNKNOWN + fallback, stop
4 STL  which mode, and does authority permit it? → GATED_ACT / LICENSED_ACT /
                                                     LICENSED_PREPARE / UNLICENSED
```

A breach is the only fact in the system that creates an obligation **owed to the
user**; a magnitude over a generated sample is a claim nobody owes you anything
for. So a live breach terminates before a vector is read. The meet, again: **the
verdict may not be more confident than the most enforceable thing that is true.**
And **no corpus ⇒ `UNASSESSED`, not clean** — a check that passes because nothing
was examined is the failure this system exists to prevent.

**The Fallback Mechanism is the safe failure**, and it is small on purpose:

> **Safe failure** means the user is not left without recourse. It does not mean
> the system knows more than it said, and it does not mean the state is safe. A
> covered unknown is still unknown.

It honours *"least human intervention"* **for the remedy and refuses it for the
acting**: establishing entitlement needs **nobody** (the clock and the breach
record are automatic), but acting needs **a person, always**. And when no service
tier exists it says so as the finding: *"Nobody has been named, and that absence is
the finding."* The fallback delivers a remedy, **not a permission** — it never
upgrades an unresolved state to an actionable one, because an automatic answer
that acted on its own would run exactly when nobody understands what happened.

```bash
node src/atf-cli.js --uvg --series 0.402,0.418,0.431,0.437,0.451
node src/atf-cli.js --uvg --series … --state-mu 0.60 --tca S2      # the fallback, covered
node src/atf-cli.js --uvg --series … --tca S1 --corpus corpus.json # the breach check, for real
node src/atf-cli.js --uvg --write --series … > uvg.json            # exit 3 on verify failure
```

## Ninety seconds — AM and IP

```bash
node src/atf-cli.js --ip                            # the journey, with every refusal
node src/atf-cli.js --am --service S1 --elapsed 30  # with the contract clock applied
```

## What the product is — VSL, SNS and TCA

The product is not the window. It is the **claim that the process which produced
the window can be inspected, bounded and refused** — sold under the same audit the
Covenant applies to any other pitch (M12).

**[`docs/VSL.md`](docs/VSL.md) — the Value Statement Layer.** Three claims, one per
historical failure, and each carries the modules that make it **true**, a command
that **demonstrates** it, the assertion that would show it **false**, and the
nearest inference a reader will make which is **not on offer**:

| | Claim | Answered by |
|---|---|---|
| **V1** | Every number arrives with its provenance and its bound | KGS |
| **V2** | The system cannot be talked up, and it cannot act outside its authority | FTX + DAM |
| **V3** | Nothing enters the record by fluency; a rule changes only by measurement | FLIP |

A buyer cannot audit a proof, but they can ask *"what would break this?"* and get a
file, a function, and a line in the suite. That is what makes the claim survive
contact with the complexity underneath it.

**The Sales Narrative Skeleton** is four sentences, ~110 words, every sentence
cited to a value claim, with the refusal **inside** the pitch:

> Every AI system you have bought arrived with a number and an assurance; this one
> arrives with the graph that produced the number, the limitation that bounds it,
> and the name of the person who must act on it. […] What we do not offer is a
> promise about outcomes: the system resolves informational debt, and its warranty
> covers the process rather than the result.

Note the noun. The brief called it *"the guarantee of the process"*; a guarantee is
an unconditional promise with an obligor, and this system's obligations are
**conditional and stated**. What is on offer is a **warranty** — bounded, dated,
with a named remedy and a stated exclusion. That is not a softer pitch; it is the
pitch.

**[`docs/TCA.md`](docs/TCA.md) — the Trust Contract Abstraction.** The DAM's
"owes back" becomes a service contract, keyed on the FTX classes:

| Tier | Focus | Answers | Window | Sells |
|---|---|---|---|---|
| **S1 Standard Monitoring** | D1/D2 | duty-analyst | 24h | the instrument's account of its own limits |
| **S2 Active Remediation** | D3/D4 | owning specialist | 72h | a named judgment, and the memo that would lift a hold |
| **S3 Governed Recalibration** | D5 | oversight-body | 720h | the ability to change a rule, within declared limits |

**Accountability is quantified as an obligation, not a price**: a duty, a clock, an
instrument, and a remedy — never money. *A refund would make unverified work
profitable to sell*, and it would make `BOUND_ABSENT` — delivering an output with
no bounding edge — the most profitable event in the contract. That breach
**withdraws the artefact**; the others merely degrade it.

Every tier carries an exclusion, and one rule is not purchasable: **a live Tier-3
finding suspends Tier-1 automation in every service tier.** A tier changes who
answers and how fast; it never changes what the system will do — tested
behaviourally, not asserted.

```bash
node src/atf-cli.js --vsl            # the claims, the falsifiers, the pitch as read aloud
node src/atf-cli.js --tca            # the tiers, the exclusions, and the artefacts assessed
```

## Who acts, and how the rules change — DAM and FLIP

The DTE says what follows from the state. It does not say **who may act** or
**what happens if nobody does**.

**[`docs/DAM.md`](docs/DAM.md) — the Decision Authority Matrix.** Each directive's
FTX class is routed to a tier of authority, and the routing follows from what the
deficit is a deficit *in*:

| Tier | Deficits | Authority | Owes back |
|---|---|---|---|
| **T1 Informational** | D1/D2 — instrument, arithmetic | duty-analyst | acknowledgement |
| **T2 Procedural** | D3/D4 — inference, decision | owning specialist | disposition to the ledger |
| **T3 Existential** | D5 — governance | oversight-body | **ratification** |

Two structural rules do the work. **Every tier owes something back** — a tier
that can act and owes nothing is how a governed system becomes an ungoverned one.
And **an object under existential review is not a healthy object**: a live Tier-3
finding vetoes Tier-1 automation on the same graph, the veto names its cause, and
it suspends automation without freezing the specialist. Every tier also declares a
disposition for every grade it can receive, because grade and deficit class are
orthogonal — the first version whitelisted grades, and a `HOLD` routed to a tier
that only "allowed" `CONDITION` vanished from the report. An undisposable grade is
a **deadlock**, listed with its reason.

**[`docs/FLIP.md`](docs/FLIP.md) — the Feedback Loop Integrity Protocol.** The
oversight body's ratification is not the end of a finding; it is a **proposal to
change a generative parameter**, and it travels four gates: **bound** (inside a
declared range), **ratify** (only the oversight body — a specialist disposing of a
directive is not a licence to rewrite the rule that produced it), **replay**
(against the artefact ledger, so the effect is measured rather than asserted), and
**revise** (versioned, dated, chained).

The loop closes by computation: the revision re-translates the *same* artefacts
and reports what moved. `tsw.minBandShare`, `edfp.minAvailability`,
`cah.passAt` and five others are calibratable; the aggregate boundary, the intent
gate, the permutation null, the audit conjunction and the schema boundary are
**not policy** and are refused at every tier — changing those would change what
was *measured*, not what was *concluded*.

One trap is now a test. A graph-layer parameter is baked into the nodes, so
re-translating an old graph with a new value reports *"no dispositions changed"* —
a false negative that reads as evidence of safety. It was reporting exactly that
before a rebuild requirement was added.

```bash
node src/atf-cli.js --dam --minimal
node src/atf-cli.js --flip --minimal --parameter cah.passAt --to 0.97 --deficit D5
node src/atf-cli.js --flip --write > flip.json   # the whole record, refused proposal included
```

## From the record to the playbook — DTE and FTX

The graph answers *what is true*. Two layers turn that into something an
executive can act on without reading JSON-LD.

**[`docs/FTX.md`](docs/FTX.md) — the Failure Taxonomy.** The register is a list
of fourteen limitations; FTX classifies it into five **Structural Deficits** by
the pipeline stage that introduces them — instrument → arithmetic → inference →
decision → governance — because that is the direction the ceiling travels. Each
class states the one claim it permanently forbids ("*cannot claim: that a precise
estimate is a finding*"), why no additional data closes it, and which mandate
kinds it imposes. Nothing is restated: severity, residual and citation are read
from `ERR_ENTRIES`, and the suite fails if a class drifts from the entry it
describes, drops an entry, or claims a stage with no members — *an empty class is
an unexamined stage, not a clean one*.

**[`docs/DTE.md`](docs/DTE.md) — the Directive Translation Engine.** Three
pathways over a KGS graph, each producing mandates that carry their provenance
and the sentence that bounds them:

| Pathway | Reads | Emits |
|---|---|---|
| **RISK** | the `boundedBy` edges actually attached | which failure mode is active, at what severity — never "no risk" |
| **OPPORTUNITY** | TSW bounds and the sample they cover | a numeric threshold, plus the permanent `HOLD` on reading it as an economic opportunity |
| **INTEGRITY** | the override ledger and the CAH | whether anything above may be acted on, and what must be audited first |

Three properties are enforced, not promised. **No directive without a
citation** — `because` names node ids, and the verifier rejects an empty or
dangling one. **No directive without its bound** — each carries the deficit
class sentence (`cannotClaim`) that limits it. **No silent resolution** —
conflicts are scoped: a `HOLD` suppresses the `ACT`s it governs, in its own
pathway, and the suppression records its cause.

That last rule is where the design earns its keep. On the delivered live run the
honest answer is *partly yes*: the in-sample window is open, and the opportunity
claim is refused. Reporting only the first is reckless; only the second, useless.
Both appear adjacent, with the same provenance — and the refusal is a `HOLD`, not
a footnote. The live snapshot ends with **no surviving ACT**, because the audit
reads `DEGRADED` and escalates. A run whose apparatus is not certifying itself
does not issue directives.

```bash
node src/atf-cli.js --ftx                    # the hierarchy, with coverage
node src/atf-cli.js --dte --minimal          # directives over the symbolic graph
node src/atf-cli.js --dte --graph examples/kgs-live.jsonld
node src/atf-cli.js --dte --write > d.json   # directive set only, exit 3 on failure
```

## The whole state, as a graph — KGS

[`docs/KGS.md`](docs/KGS.md) formalises the operational state as JSON-LD
(`scalarverse.kgs/1`), spanning five levels — **signal → constraint → status →
output → vocabulary** — with `examples/kgs-minimal.jsonld` (14 nodes) and
`examples/kgs-live.jsonld` (38 nodes, built from the live modules).

The edge that matters is **`boundedBy`**, from an output to the register entry
that says what the output cannot *mean*. A graph that links only values is a
dashboard in a different syntax; this one lets a query ask **which outputs are
downstream of a critical limitation** and get an answer. `verifyKGS()` rejects a
graph where an output has no bounding edge — *a number without its bounding edge
is a dashboard value*.

Two things the graph states about itself:

- **An absence is a node.** `ProxySignal` appears as `kg:Omission` with its
  measured `k = 2.7846` and the reason it was not implemented, because a query
  for a missing key returns nothing and **nothing is indistinguishable from an
  oversight**.
- **A refused override is bounded by what it tried to suspend.** An
  `ovr:OverrideEntry` with `REFUSED_STRUCTURAL` carries
  `boundedBy: [err:E08]` — the deviation is *in* the graph and *bounded by* its
  target.

The schema also forbids its own extension: no node may carry an address, key,
balance or holder identity, and that check runs on the raw JSON at any depth
before anything else. It is precise in both directions — a 40-hex address is
caught; a 64-hex window bound is **not**, so the check stays trustworthy.

## Deviating, and not deviating — the override ledger

An operator will sometimes want to run outside a default, and a system that
cannot record that is a system that gets bypassed silently. So deviations are
first-class ([`docs/OVERRIDE.md`](docs/OVERRIDE.md)) — but the split is data,
not discretion:

| Can be overridden | Cannot |
|---|---|
| operator attestation, the VPC volatility gate, the DSM confidence floor — each **scoped, attributable, expiring, and costed** | the aggregate-only boundary (**E08**), the zero-sum finding (**M07**), and `checkIntent()` itself |

The distinction is not severity. E08 says *"the system cannot see individual
wallets"* — a statement about **the instrument**. An override is a decision about
what may be *done*, never about what has been *observed*. **It can suppress a
label; it cannot supply the data.** A refused deviation still gets a ledger entry,
because the attempt is what the audit needs to see, and the CAH now accepts the
ledger: an attempted structural override **caps** the reported trust and is named
in the note. The bypass cannot hide inside the audit.

**`ProxySignal = TSW × (Conf_S / Var_TSF)` was not implemented**, for two reasons
that are checkable rather than rhetorical. `Conf_S` and `Var_TSF` are both
run-level scalars, so their ratio is a **positive constant** — making
ProxySignal a monotone rescaling of the window: the same information under a
larger number, bypassing the intent check by *renaming* rather than by computing.
And with variance in the denominator the quantity is **unbounded**: an interval
that collapses toward a point yields an *infinite* demand metric, rewarding
exactly the overconfidence the register exists to catch.

`utilityFraming()` replaces it: an artefact that states, on itself, what the
record has *not* established.

## Institutionalising it — the CAH endpoint and the operator lexicon

Two artefacts turn the discipline into something an institution can hold.

**The Compliance and Auditing Hook** ([`docs/CAH.md`](docs/CAH.md)) is a real
HTTP endpoint at which an investor, auditor or regulator verifies the system's
integrity without reading any mathematics:

```
POST /audit  { querySet: { scope }, driftTolerance, baseline }
        →    T_score = min( Audit(ERR), Consistency(MVN), ProcessState(codebase) )
```

**T_score is a conjunction, not an average.** A perfect liability ledger on an
ungated deployment is a well-documented liability, not a trustworthy system; an
average would report 0.67 and call it a pass. The minimum is what makes the
number safe to read without understanding it. Bands: `TRUSTED` ≥ 0.95,
`DEGRADED` ≥ 0.34, `REFUSE` below that, `DRIFT_EXCEEDED` when the fall from the
caller's own baseline exceeds tolerance, `REJECTED` for a malformed query.

Drift is measured against **the caller's recorded baseline**, not against
perfection — a deployment that always scored 0.80 has not drifted. An
improvement is explicitly *not* treated as evidence of correctness.

The response carries a `verify` block with every component value and a
`recompute` string (`min(1, 1, 0.5) = 0.5`), so a third party with a calculator
can confirm the score was **derived and not asserted**. Unknown request fields
are refused rather than ignored, because a dropped constraint looks satisfied.

```
$ node src/cah-server.js
CAH DEGRADED · T=0.500 · weakest ProcessState(codebase)
  Audit(ERR)             1.0000   register of 14: 3 critical, 0 stale citations
  Consistency(MVN)       1.0000   all 5 covenant checks pass
  ProcessState(codebase) 0.5000   6/12 deployment checks clear · NO-GO
```

That reading is the hook telling the truth: the register and the covenant audit
clean, and nobody has signed for the deployment yet.

**The Human Interface Specification** ([`docs/HIS.md`](docs/HIS.md)) is a
**closed** lexicon — four terms, a mandatory reading order, and forbidden
synonyms. Every synonym reintroduces the ambiguity the term was coined to
remove:

| Term | One line | Replaces |
|---|---|---|
| **Triage Speed** | how fast it points you somewhere worth looking, and how far short of "found" that falls | "signal strength" |
| **Authority Gap** | the distance between what was measured and what you may do about it | "confidence", "accuracy" |
| **Capped Virtue** | a strong result the system refuses to headline, because a disqualifier outranks it | "guaranteed" |
| **Zero-Sum Signal** | real as information, neutral as economics — so not a finding about value | "opportunity" |

Each term names the misreading it prevents, is bound to the mechanism that
produces it, and is asserted in the tests against the caps the code actually
applies — a glossary whose terms have stopped describing the code is worse than
no glossary, because operators keep using the words with confidence.

## Handover — the two documents that ship

**[Integration Manifesto](docs/INTEGRATION_MANIFESTO.md)** — the case for the
Chief Risk Officer, not the cryptographer. It defines the three figures a risk
function reads: **DCQ** as the trust ceiling on a run, **RWD** as the signed
direction (read the sign first — positive is a restatement, negative is the
finding), and **ERR** as the liability ledger. It opens with what adoption
commits the buyer to — a named auditor, three shadow runs, and accepting triage
rather than authority — and closes with the five failures that produced the
system, because a tool that has never failed in front of you has not been
tested.

**[Deployment Checklist](docs/DCL.md)** — twelve executable checks in five
phases, failing closed:

```
node src/atf-cli.js --dcl
→ NO-GO — 3 blocking check(s) uncleared: D10, D11, D12
```

D10 and D11 are manual by design: the gate verifies that a named human
acknowledged every critical limitation and pre-registered three shadow runs, not
that they were right to. Readiness is boolean — no score, no percentage. A
deployment that clears eleven of twelve produces numbers nobody can attribute,
which is the failure the whole project exists to prevent.

```bash
node src/atf-cli.js --audit-template  > audit.json
node src/atf-cli.js --shadow-template > shadow.json
node src/atf-cli.js --dcl --audit-file audit.json --shadow-file shadow.json \
  --acceptance "This system is a triage ordering; it is not financial advice."
→ GO — 12/12 checks cleared.
```

## The deliverable: proof structure, not dashboard

**Export proof structure (Ω + SIH)** writes `Scalarverse_Proof_Structure.json`
(schema `scalarverse.proof-structure/1`): the definitions, the ontological
state vector, the bootstrap confidence with its prior→posterior shrinkage, the
SIH verdict with power and noise floor, and two plain-language statements
("confidence given the known constraints" and "what the SIH test actually
showed"). It is the artifact, not a report about one.

**Readiness manifests** bundle the wallets *this system generated* with
identity records and **unsigned, placeholder-only** transfer skeletons
(`scalarverse.readiness-manifest/1`). The **defensive key audit** checks
your own scalars/phrases for known weak-key patterns (puzzle ranges,
patterned entropy, brain-wallet derivations) entirely in-browser.

**Offline transaction signing** (`src/txsign.js`) signs EIP-1559 and P2PKH
value transfers **from session-generated sample stars** to a destination you
enter — RFC 6979 ECDSA, low-s, broadcast-ready raw bytes, nothing broadcast
and nothing queried. The signing key is never an input: it is re-derived in
the worker from the sample index (provenance gate), so the module cannot
sign for keys obtained elsewhere. Full spec and limits:
[`docs/TRANSACTION_SIGNING.md`](docs/TRANSACTION_SIGNING.md).

**Wallet lookup (generated sample)** — paste an Ethereum or Bitcoin address
to find whether it belongs to a wallet *this session generated*: the camera
flies to its star with full metadata (self-custody recovery). Any other
address comes back as *not found in this session's sample* — a fact about the
sample, never a verdict on the address — and no key material is ever derived
for keys this system did not create. Scans run in the engine
worker with progress; bulk exports warm an address cache for instant hits.
An optional one-click inverse index ("Build inverse index") derives the whole
sampled manifold once (both key families per point, chunked, resumable, two
native hex-keyed hash maps) and reports throughput plus a collision audit of
the deterministic mapping; every lookup after it is O(1). Every hit *and* miss
carries the coverage metric (indexed fraction and the sample's density in the
2^256 space, ~1.7e-72) with the Ω percentile of the matched star. The index
covers the sample only — the 2^256 space cannot be enumerated, and a miss
never means "this address does not exist".

**Ethereum addresses are validated by their casing.** An address is 40 hex
characters after `0x`, and EIP-55 encodes a checksum in the capitalisation:
`keccak256` of the lowercase hex decides which characters are upper-case. So the
casing carries a free integrity check, and a wrong capital is a typo far more
often than a preference. The lookup distinguishes three states and never
collapses them:

| Supplied form | Result |
|---|---|
| all lower / all upper | **valid, checksum-free** — accepted, and reported as *"casing did not protect this lookup"* |
| mixed case, correct | **valid and checksummed** — reported as *EIP-55 valid* |
| mixed case, wrong | **refused before the scan**, with the offending position (`position 39 (B→b)`) and the correct form offered to paste |

The third case is the one that matters. A mistyped address still decodes to 20
bytes, so without the checksum it would silently resolve to a different wallet.
The bytes are unchanged by the error — the casing alone is what catches it.
Bitcoin was already protected (`base58checkDecode` throws); Ethereum was not.

A hit reports **the star's number** (`star #1,687`), moves the camera to it,
places the marker, and re-titles the inspector — and it will not report a
number it cannot show you. The renderer draws only the first `visible` points
of the sample, so on a 200k population with 6,000 drawn, 97% of matched indices
are in the geometry buffer but *not on screen*; flying to one is a flight to
empty space that reads as a failed lookup. `src/locate.js` closes that gap: it
computes whether the matched index is inside the drawn range, widens the range
to include it when it is not (`src/main.js` `revealStar()`), and says so in the
panel — *"was outside the drawn range — render window extended to 1,687
points"* — so a rendered-count jump is explained rather than mysterious. The
fly-to distance is also tightened from the generic 1.15 to a locate distance
(0.62–0.94, scaled by the star's size) so the matched star actually fills the
frame on arrival.

**Zoom and the draw window.** Zooming *in* draws the entire generated sample
at once — every point becomes visible and pickable the moment you close on the
field (the previous doubling step needed six wheel ticks to reveal a 200k
population, and points outside the draw window could not be clicked at all).
Zooming *out* halves the window back toward a 256-point floor for fill-rate.
The wheel clamps at 0.05–32 world units, sprite size is capped at 120px so
close-up stars stay distinct targets instead of merging into one blob, and the
camera's near plane tracks the dolly distance so nothing clips on approach.
While you browse, the engine keeps a bounded record cache warm for the drawn
window (debounced `prefetch` messages after each zoom), so a click resolves
from a map lookup rather than a fresh derivation: the wallet record paints
immediately and the VIM/Ω detail fills in as its round-trips land.

**SNR_Max · signal-to-noise maximization** — the primary selection
criterion (it replaces the decommissioned SVD diagnostic). Each star's
signal `S` is the deviation of its 16-feature `hashes.js` fingerprint
from the expectation of hashes output randomized against the Aggregate
Chain Statistics (positional bit densities, diffusion profiles, nibble
alternation, cross-primitive agreements — beyond simple entropy); its
noise `N` is the variance of the modeled density field ℳ across its
27-cell neighbourhood. `SNR_Max = S/N`, ranked strictly descending, with
the top 100 `(scalar_hex, public_address_hex)` tuples exported as
`examples/snr-top100.json` (simulation-internal; ranks the sample's
equally-random scalars, nothing about real keys or balances — wired to
nothing but the inspector). Full spec: [`docs/SNR.md`](docs/SNR.md).

**PCI · Possession Confidence Index** — the honest answer to *"is this star
wealthy?"*: `PCI` is the system's confidence, on `[0.1, 0.95]`, that a star is
a net accumulator **inside its model** — never a balance, a holding, or a
probability that an address is funded. It combines the population's declared
wealth shape (`wealthAlpha`), the star's rank as a Zipf wealth position, and
its spatial mode (`ClusterShare`), under a PUL health ceiling (closed ⇒ the
floor, 0.1). Crucially it **measures** the SNR↔wealth bridge instead of assuming
it: on the shipped model that bridge is **negative** (ρ = −0.26 — SNR rewards
density *quietness* while the wealth law rewards proximity), so the rank is
held **inert** and the number says so rather than manufacturing a spread. Spec:
[`docs/PCI.md`](docs/PCI.md).

**HFPS · high-fidelity proving subsystem** — the extraction layer over
the ranking: re-executes the complete Scalar → Public Key → Public
Address chain for **every** ranked tuple (plus `lookup.js` S0/S1
integrity and O(1) session provenance), then packages the activation set
`S_Act` — candidates strictly louder than `Threshold_Critical`, the
empirical average `SNR_Max` of the Aggregate Chain Statistics baseline,
capped at M = 10 — into a Target Manifest: scalar, address, derived
private key, and `SNR_Max` per row, with an unsigned transfer template
and a `signing_hook` descriptor. Staging only: execution stays behind
the gated `signTransfer` path (session-sample provenance, operator-supplied
destination/value, explicit confirmation) — HFPS never signs or
broadcasts. Spec: [`docs/HFPS.md`](docs/HFPS.md).

**Boundary probes of 𝓜** — deterministic synthetic probe scalars projected into
the sparsest regions of the manifold (sub-median-density band and void shells;
void interiors are unreachable by the projection's push-out). These are the
boundary engine of the SIH stress test. Probes are not sample stars — signing
stays unavailable for them. Spec: [`docs/MSE.md`](docs/MSE.md) §3.

**Defensive hardening** — the audit now also flags keyboard walks,
sequential runs, repeated tokens, and date-like fragments in keys you
supply, and meters phrase strength (dictionary content dominates real
guessability). Risk classes and mitigations for key-holders:
[`docs/DEFENSIVE_HARDENING.md`](docs/DEFENSIVE_HARDENING.md).

## Performance

Population generation, wallet derivation, and export-file building all run
in a **module web worker** (`src/worker.js`) — the render loop, camera
fly-to, and point selection never block on them.

A worker runs **one task at a time**, so `generate` is chunked and **yields to
the worker's event loop between chunks**, reporting progress as it goes. Without
that, the 200k boot build monopolized the worker: a `Locate` issued during it
waited **12,671 ms** with the inspector showing an indefinite "Deriving wallet in
engine worker…". With chunking the same request resolves in **≈4 ms** while the
build continues, and the panel shows an "Enumerating manifold… n%" readout. The
main thread additionally keeps a dispatch queue that sends interactive requests
(`deriveOne`, `vimDetail`, `omegaDetail`) ahead of a pending bulk job, and any
derivation failure now renders an explicit error instead of a silent spinner. The inspector shows live
**selection latency** (worker round-trip included). Derivation throughput
is measured in the test suite (~1,000+ keys/s single-thread; full 200k dump
runs in the worker with progress, minutes-scale by design).

## Simulation & safety

- Scalars are **randomly generated**. Derived addresses are real-format
  secp256k1 addresses of **new random keys** — with cryptographically
  negligible probability they collide with any funded wallet.
- This project **never** checks balances, never reads or touches existing
  wallets, and never handles key material beyond the locally generated
  scalars. It generates keys; it does not hunt them.
- $\Omega$ and the SIH statistic are properties of a **modeled projection**. A
  high-$\Omega$ state means "this region of the model is ontologically distant"
  — nothing about any external actor, balance, or address.
- Optional **Live Sync** queries public RPC endpoints for *aggregate block
  statistics only* (see docs/LIVE_SYNC.md §7 for the normative boundary).
- **Never fund a key generated by this simulation** — it was created in a
  browser page for research and visualization.

## Use

Open the deployed page, drag to orbit, scroll to zoom, click a star to
inspect its Ω state and identity record, or enter any decimal / `0x`-hex
scalar to locate its exact star. Then press **Stress-test SIH** and export the
proof structure — that is the result. Pick the **top** of the scalar space
(2^160 … 2^256) and set `N_wallets` (no ceiling; rendering samples up to
200,000 points). Every scalar is drawn from `[2^128, top)`: at 2^256 that is
2^128 = 340282366920938463463374607431768211456 up to `N − 1`, the largest
valid secp256k1 key (`N` is the curve order, so the 2^256 rung stops at `N`
rather than at 2^256). Nothing below 2^128 is ever generated — at 2^64 a GPU
rig finds a key in days — and nothing at or above `N` is generated either,
since such a scalar is not a key at all. Both bounds are excluded by
construction, not warned about.

## Architecture

Zero build step — static ES modules with vendored libraries:

```
index.html              page shell, UI panels, import map
src/main.js             engine orchestration + worker plumbing
src/keyspace.js         pure math: scalar → star mapping
src/population.js       mock wallet sampling, geometry fill
src/secp256k1.js        scalar → public key (Jacobian, Solinas reduction)
src/derivation.js       wallet records: ETH EIP-55 + BTC P2PKH, address parsing
src/hashes.js           sha256 / keccak256 / ripemd160 wrappers
src/export.js           Wallet_[hash].txt + BlockchainData_Dump.json + readiness manifest
src/mse.js              Ω field, Locality Index, gradient, bootstrap CI, SIH test
src/proof.js            proof-structure schema + plain-language statements
src/atf.js              Action Trigger Function, thresholds, state machine
src/atf-cli.js          runnable Decision Engine (Theory → Execution trace)
src/iroi.js             Pareto selector + minimal perturbation hypotheses
src/arbiter.js          Mode Arbiter Unit + cascading falsification
src/odal.js             DCQ executive metric + Heuristic Proxy Agent
src/edfp.js             T_Eco fusion, hybrid Locality Index, RWD, AHC chain
src/radv.js             deployment vector + fail-safe hierarchy narrative
src/fip.js              portability protocol: seams, validation, falsification
src/fip-crypto.js       reference FIP context (the shipped crypto profile)
src/err.js              epistemic risk register: limitations, controls, residuals
src/dcl.js              deployment readiness gate: 12 checks, fails closed
src/tsf.js              target scalar function + Bayesian credible interval
src/dsm.js              scale validation + S_conf + geometric source merge
src/vpc.js              percentile range conversion + ERR-derived discount
src/mc.js               covenant + narrative, verified against the code
src/cah.js              compliance hook: T_score as a conjunction + drift
src/cah-server.js       the /audit HTTP endpoint (/schema, /health)
src/his.js              the closed lexicon + its own drift test
src/tsw.js              Scalar Target Window: SA, tightening, intent check
src/override.js         operational override ledger + utility framing
src/kgs.js              knowledge graph builder + verifier + minimal instance
src/ftx.js              failure taxonomy, derived from the register
src/dte.js              directive translation: three pathways, scoped resolution
src/dam.js              authority matrix: tiers, dispositions, veto, deadlocks
src/flip.js             calibration registry, replay, ratification, revision chain
src/vsl.js              value claims with falsifiers + the two-paragraph narrative
src/tca.js              service tiers, breach kinds, and delivery assessment
src/sct.js              the foundational assertion, the negative space, the exit condition
src/am.js               the three views, the meet, and the eight-step interaction protocol
src/exe.js              the dual extrapolation vector, the novelty detector, the L5 contract
src/stl.js              the strategic modes, the capacity model, the two feedback ledgers
src/uvg.js              the verdict ladder, the risk quotient, the cascade, the safe failure
src/pci.js              Possession Confidence Index: measured bridge, gated composite
src/lookup.js           IP_Lookup: retrieval → overlay → verdict → ActionType → fallback
src/metrics.js          kNN primitives (r_k, median, quantile) + residual VIM
src/probes.js           boundary probe generator (SIH injection engine)
src/audit.js            defensive weak-key audit (local-only)
src/txsign.js           offline EIP-1559 / P2PKH signing (provenance-gated)
src/adapter.js          aggregate-stats adapter seam (fallback policy)
src/sync/collectors.js  ETH/BTC RPC + fixture collectors (aggregate only)
src/sync/normalize.js   observation → aggregate-stats/1 (calibrated)
src/sync/listener.js    synchronization listener (schedule/dedupe/backoff)
src/worker-core.js      engine message handlers (transport-free)
src/worker.js           thin module-worker entry (generate, derive, VIM,
                        exports, live-model re-projection)
src/field.js            nebula, quantum foam, curve lattice
src/controls.js         orbit / fly camera
src/navigate.js         camera-relative arrow-key stepping between stars
src/locate.js           reachability of a matched index + locate framing
src/ui.js               panels, inspector, export controls
src/shaders.js          GLSL programs (stars, nebula)
vendor/three.*          Three.js r187 (MIT)
vendor/noble/hashes/*   @noble/hashes 2.5.0 (MIT) — audited primitives
docs/DATA_SCHEMA.md     export schema (normative)
docs/AGGREGATE_STATS_ADAPTER.md  adapter interface (normative)
docs/MSE.md             Ω, Locality Index, SIH, stress test, proof schema
docs/ATF.md             ATF thresholds, corrections, state transition table
docs/IROI.md            Pareto selector, power-law gate, IROI cost model
docs/ARBITER.md         mode decision matrix, damping, cascade, risk brief
docs/ODAL.md            DCQ aggregation, caps, HPA flowchart, target list
docs/EDFP.md            T_Eco transform, permutation-anchored RWD, AHC loop
docs/RADV.md            vector normalization, weight ceilings, failure modes
docs/FIP.md             seam table, instantiation template, falsification suite
docs/ERR.md             the 15-entry risk register and its schema
docs/INTEGRATION_MANIFESTO.md  the CRO-facing case for adoption
docs/COVENANT.md        the operating philosophy, enforced by test
docs/DCL.md             handover gate, artifacts, and refusal semantics
docs/TSF.md             magnitude index, Monte Carlo loop, volatility gate Ψ
docs/COVENANT.md        twelve articles, three reconciled mandates, the narrative
docs/CAH.md             the external verification contract and its trust rule
docs/HIS.md             the mandatory four-term operator lexicon
docs/TSW.md             sensitivity map, ERR-budgeted tightening, the window
docs/OVERRIDE.md        deviations: overridable, structural, and the ledger
docs/KGS.md             the JSON-LD knowledge graph and its verification
docs/FTX.md             the register as five structural deficit classes
docs/DTE.md             the translation from graph state to actionable mandate
docs/DAM.md             the authority matrix: who may act, and what they owe back
docs/FLIP.md            the protocol by which governance revises a parameter
docs/VSL.md             the three claims, their falsifiers, and the sales narrative
docs/TCA.md             the service contract: tiers, exclusions, remedies
docs/SCT.md             the one sentence, the negative space, the exit condition
docs/AM.md              three views, the meet that keeps them honest, the user journey
docs/ExE.md             the extrapolation envelope, the novelty detector, and the L5 contract
docs/STL.md             three modes, the resource model, and the feedback hook
docs/UVG.md             the one sentence, the refusal it is built on, and the safe failure
docs/PCI.md            Possession Confidence Index: the refused inference, the measured bridge
docs/PCI_THESIS.md     the final narrative: what we know, and what we are claiming
docs/PCI_MANIFESTO.md  the final product: three pillars, one imperative
docs/DBR.md            ADR-001: the reconciliation sidecar, and why it suspends
docs/LOOKUP.md          the injection protocol, the output schema, the enforced fallback
docs/DSM.md             scale methods, S_conf derivation, VPC slots and refusals
docs/METRICS.md         VIM formulation (descriptive statistic), manifest schema
docs/TRANSACTION_SIGNING.md  offline signing spec + provenance gate
docs/DEFENSIVE_HARDENING.md  weak-key risk classes + mitigations
tests/run.mjs           test suite + benchmark
tests/dbr.test.js       DBR sidecar: refusal surface + the OBSERVER tautology
scripts/sweep-range.mjs sequential range -> address+scalar .txt (labelled enumeration)
tests/smoke.mjs         DOM smoke test (real main.js + in-process worker)
tests/cah-endpoint.mjs  boots the real CAH server and drives the HTTP contract
tests/stubs/            smoke-test DOM/THREE stubs + module hooks
```

## Testing

```
node tests/run.mjs
node --import ./tests/stubs/register.mjs tests/smoke.mjs
```

`tests/run.mjs` covers published hash/derivation vectors (ETH keys 1–3,
BTC keys 1–2), keyspace determinism and distribution, export formats,
adapter mapping and error fallback, the worker protocol (generation,
derivation, VIM, readiness payloads), the live-sync pipeline (mock fetch —
no network), VIM metric math (grid k-NN, ranks, geometric mean), the
readiness-manifest schema, the defensive key audit (published keccak/sha
phrase vectors, keyboard-walk/sequence/repetition/date pattern flags,
phrase-strength metering), offline signing (RFC 4231 HMAC vectors, ECDSA
sign/verify/recover round-trips, EIP-1559 sender recovery to published
addresses, P2PKH published address vectors, the provenance gate), the
gap-filling probe generator (determinism, acceptance-rule invariants,
void-shell labeling), **MSE** (Ω normalization to (0,1], component ranges,
weighted-geometric-mean identity, determinism, Locality Index ordering across
density ridges, bootstrap CI bracketing and seeding, SIH effect identity, φ
power, the underpowered guard, proof-structure schema and honest statements,
the `omega`/`omegaDetail`/`sih` worker messages), the **ATF** (COMMIT gate
precedence, effect-sigma and shrinkage gates, the two candidate orderings,
rationale on refusal, the strict state machine rejecting every confirmation-skip
edge, and the `atf` worker message), the **IROI** layer (dominance correctness,
spread preservation, the closed-form CI model, power-law recovery, the
monotonicity gate withholding `m*`, the goalpost exclusion, falsifier presence on
every prescription, and the `iroi` worker message), the **arbiter** (damped
switching, per-cycle alternation never committing, sustained regime changes
committing, the oscillation lock, HWI requiring both bars, the C1 deviation test
with its null control, and every C0→C2 cascade path including the refusal
record), the **ODAL** layer (DCQ monotonicity, the single-weak-factor property,
every cap binding, the optimistic-vs-rigorous divergence, HPA declining an
override, and scope exclusions surviving serialization), and a
derivation-throughput benchmark.

`tests/smoke.mjs` boots the real `src/main.js` against a stub DOM/THREE and
an in-process worker, then drives the full user flow — load, **Generate
button click**, Ω panel population, Ω overlay recolor/restore, Ω detail in the
inspector, SIH stress test, proof-structure export, star pick, locate, wallet
TXT + dump JSON exports. It is
the regression net for the engine message-transport layer (message-id
routing across `callWorker`): a broken roundtrip now fails CI-style
instead of hanging the live UI.

## Deployment

The `scalarverse` Vercel project is connected to this repository. Commits
pushed to `main` trigger Vercel deployments.
