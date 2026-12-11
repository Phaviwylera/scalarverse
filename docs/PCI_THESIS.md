# The PCI Thesis — what we know, and what we are claiming

**Status:** narrative. Grounded in `docs/PCI.md`, `src/pci.js`, `src/err.js` (E15),
and `examples/pci-snr-top100.json`. Every figure quoted here is reproducible from
those artefacts; none is asserted without a mechanism behind it.

---

## The statement

> **We did not find the money. We found the edge of our ability to look for it,
> measured it, and named it — and that edge is the deliverable.**

PCI is the arithmetic form of that sentence. It is not a balance estimate that
failed to become one. It is the receipt for having refused to produce one.

---

## I · The Truth of the Mechanism — PCI is a quantified belief, not a balance

**PCI is a confidence, and every confidence has a subject.** Its subject is:
*"star `i` accumulates value inside the model."* It is not: *"this address holds
funds."* The two sentences differ in their domain of verification — one is
checked against code, the other against a blockchain this system has never read.

The number lives on **[0.1, 0.95]**, and both endpoints are load-bearing rather
than decorative:

- **0.95 is a ceiling, not modesty.** A model with no Balance column may not
  claim certainty about possession. At the maximum of every input — α = 3, rank 1,
  hub core, healthy PUL — the raw evidence evaluates to **0.9549** and is clipped
  to **0.95**. The cap does work: there is a configuration that would have
  exceeded it.
- **0.1 is not pessimism, it is the value of "no claim."** It is never 0, because
  0 would read as a measured emptiness — a stronger statement than the system can
  support. Absence of evidence is reported as absence, not as zero.

A quantified belief is only honest if it can be *wrong in a stated direction*.
PCI's error is one-sided by construction: it can under-claim (a star may
accumulate more than the model can see) and cannot over-claim (the ceiling
forbids it). **An instrument whose only failure mode is under-confidence is one
a risk function can actually use.**

---

## II · The Truth of the Artifact — what PCI is relative to the original goal

The original goal was to identify possession. **PCI does not do that, and the
honest measure of its worth is how precisely it says so.**

The request that produced PCI assumed a bridge: `SNR ∝ Balance`, therefore a
monotone function of SNR would be a possession measure. We measured the bridge
instead of assuming it. It is **inverted**:

| quantity | measured |
|---|---|
| ρ(SNR_Max, modelled wealth), full population, 3 seeds | **−0.26** |
| ρ(signal `S`, modelled wealth) | −0.01 — orthogonal |
| ρ(noise `N`, modelled wealth) | +0.26 — the entire inversion lives here |
| spatial composition of the canonical top-100 | **100% retail foam** |

The mechanism is structural. SNR divides by `Var ℳ`, and ℳ rises with modelled
wealth; so the metric rewards density *quietness* while the wealth law rewards
*density proximity*. Worse, all 100 rows of the canonical top-100 share a single
noise value — the floor — so the ordering there is a monotone transform of `S`,
the hash-structure statistic, which has no relationship to wealth by
construction.

**So PCI does not claim to be the highest-fidelity measure of structural
relevance. It claims to be the most precise available statement of where that
fidelity ends.** Under the measured sign the rank is held **inert** — excluded
from the product rather than inverted or down-weighted, because inverting an
inverted proxy is still a rescue. The canonical cohort therefore reports
`distinctPciValues: 1`.

That single value is not a degenerate output. **It is the finding**: the ranking
does not discriminate accumulation across those 100 stars, and PCI refuses to
manufacture a spread that the evidence does not contain.

---

## III · The Truth of the Boundary — how PCI carries its failure modes

The failures are not "handled" in the sense of solved. They are **carried**, and
each one is named on the artefact rather than in a footnote.

**PUL limits — a ceiling, never a multiplier.** Health is not a factor in the
product; it is a bound on it. `THRESHOLD_UNAVAILABLE`, `INSUFFICIENT_HISTORY`,
and `NO_BOUNDARY_MARGIN` pin PCI to **0.1** regardless of how strong the evidence
looks, and the condition is printed. A missing status is **refused** — it is not
read as healthy. A multiplier would let evidence argue its way past a closed
gate; a ceiling is a sentence that cannot be negotiated. The canonical session is
in `INSUFFICIENT_HISTORY`, so **every row of the canonical artifact reads 0.1** —
the brief's own directive, applied verbatim.

**SNR orthogonality — measured, then gated.** PCI does not repair SNR_Max. It
measures the bridge over the full population (never the survivorship-selected
top-K, which would report the survivors' bridge), and lets that measurement
choose the formula. A positive sign restores the brief's full form with no code
change; a non-positive sign holds the rank inert. **The decision is driven by the
measurement, not by a constant** — which is why the collapse in §II is a result
and not a parameter.

**What the boundary costs, stated plainly:**

> The system reports a weak answer where a flattering one was available.
> It reports one value where a ranked list was expected.
> It refuses three statuses it could have guessed at.

Those are the prices of not lying, and they are paid in the open.

---

## What we know, and what we are claiming

**We know:** every number in the artifact — that the bridge is −0.26, that the
top-100 is all foam, that each canonical star's evidence is 0.591046 before the gate
flattens the cohort to one value — because each is reproducible from stated
inputs, and the suite fails if any of it drifts. 3,907 assertions, including the
measurement that falsifies the original premise.

**We claim:** a bounded confidence in a model-internal claim, with a named cause
for its ceiling, computing only over scalars this system generated.

**We do not claim:** a balance, a holding, a probability that any address is
funded, a price, an expected return, or permission to move funds. Not because
those claims are disallowed, but because **the system has never had the data to
make them**, and PCI was built so that this fact could not be quietly forgotten.

---

> **The model cannot see the money. PCI is what we built instead of pretending
> it could — and a measure of ignorance, constructed precisely enough to be
> audited, is the only honest asset here.**
