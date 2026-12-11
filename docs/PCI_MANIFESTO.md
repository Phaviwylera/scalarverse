# The PCI Manifesto

**The final product.** Short, because a claim that needs length to survive is
being defended, not stated.

---

## Pillar I · The Core Truth — what PCI is

**PCI is a confidence, and its subject is the model.**

Not a wealth estimate. Not an oracle. A number on `[0.1, 0.95]` answering
exactly one question:

> *How far does this system's own evidence support the claim that this star
> accumulates value inside its own model?*

It cannot answer the question you actually have — *does this address hold
funds?* — because the pipeline has never read a balance. That is not a gap in
coverage. It is the design contract E08, and no override has ever made a balance
visible to an instrument that was never given one.

**The number is built so it can be wrong in only one direction.** It can
under-claim, because the model cannot see everything. It cannot over-claim,
because the ceiling is 0.95 and it binds — maximum inputs evaluate to 0.9549 and
are clipped. An instrument whose only failure mode is modesty is one a risk
function can actually hold.

And PCI does not pretend the structure it ranks maps onto wealth. We measured
that mapping: **ρ = −0.26**, inverted, structural, reproducible across seeds.
PCI's response is not to repair the metric but to refuse to use a broken one —
the rank is held **inert**, and the cohort collapses to a single value.

**That collapse is the product.** It says: *these 100 stars are not
distinguishable by the evidence available.* A lesser instrument would have
manufactured a ranking.

---

## Pillar II · The Guardrail Principle — why it is worth anything

**The system's value is not that it produces numbers. It is that it audits its
own.**

Every composite here is a geometric mean beneath explicit caps, so no strong
factor can rescue a weak one. Every limitation ships with the control that
bounds it and the residual the control leaves. Every article of the Covenant
names the mechanism that enforces it, and **the build fails if the citation
stops resolving.**

Fifteen failure modes are catalogued. One of them — E15 — is this project's own
central premise being falsified by its own measurement, published rather than
buried. That is the asset. Not a model that is right; **a model that cannot
quietly be wrong.**

> A value oracle tells you what to believe. This tells you what it is entitled
> to claim, and names the reason for the rest.

That is the whole difference, and it is the only part that does not decay. Models
rot. Boundaries hold.

---

## Pillar III · The Operational Imperative — the one thing that matters now

There is one action that moves beyond PCI, and everything else is decoration.

**Revise SNR_Max's noise term so that it stops rewarding density quietness — and
measure the result against the same bridge before anyone is allowed to trust it.**

The blocker is not the absence of a balance feed. It is that our primary
selection criterion is pointed the wrong way: it divides by `Var ℳ`, and `ℳ`
rises with modelled wealth, so it systematically ranks the *quietest* cells
highest. Until that is fixed, no amount of external data can be believed,
because the ranking consuming it is inverted.

And note precisely why this cannot be done by decree: the SNR noise term is in
**neither** the calibratable registry **nor** the non-calibratable list. It is not
a dial to turn. It is a metric revision, and metric revisions go through FLIP —
propose, replay against past decisions, ratify by role, version. Not because
process is sacred, but because a system that will let its primary metric be
redefined by the last person to ask has no primary metric, and every downstream
artifact would still certify it as intact.

**Success is defined before the work starts:** re-measure ρ(SNR, modelled wealth)
over the full population, and require the sign to be positive and the magnitude
to survive a seeded re-run. If it does not, the revision failed and is reported
as failed. If it does, PCI's rank term wakes up with no code change — because
the formula was always driven by the measurement, never by a constant.

---

## The statement

> **We set out to find possession. We found that our instrument pointed the
> wrong way, proved it with our own numbers, and published the proof.**
>
> **PCI is the receipt for that discipline: a confidence bounded at 0.95, floored
> at "no claim," gated by health it cannot negotiate with, and honest enough to
> say one value where a ranking was expected.**
>
> **The project's value is not a model that sees the money. It is a model that
> cannot lie about not seeing it — and that is rarer, and worth more, than any
> number it could have produced.**

---

*Reproduce every figure in this document from `examples/pci-snr-top100.json` and
`src/pci.js`. If one of them drifts, the suite fails — including the assertion
that prevents this manifesto from relabelling PCI as a balance proxy.*
