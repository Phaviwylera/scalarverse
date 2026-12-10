# TCA — Trust Contract Abstraction

**Status:** implemented. `src/tca.js` (schema `scalarverse.tca/1`), CLI `--tca`.
Artefact: [`examples/tca.json`](../examples/tca.json).
Depends on: [`docs/DAM.md`](DAM.md) (the debt being sold), [`docs/VSL.md`](VSL.md) (the claims the contract rests on).

---

## 1. The question, answered honestly

The brief asks: **"How do you quantify the cost of accountability?"**

Not in money. A price is a negotiation, and a price list inside a schema would be
fiction the moment a client asked for a discount. What this module quantifies is
the **shape** of the obligation — and it is real, checkable, and the same shape
the audit already reads:

| Quantified | Where it comes from |
|---|---|
| the duty owed | `AUTHORITY_TIERS[].owedBack` (DAM) |
| the clock | `responseWindowHours` — 24h / 72h / 720h |
| the instrument | the same ledger and artefacts the audit reads |
| the breach | computed from corpus artefacts, never self-reported |
| the remedy | an **audit remedy**: a report, a re-run, a withdrawal |

And one thing deliberately not quantified: **money**. The stated reason is in the
artefact:

> A refund would make unverified work profitable to sell.

That is the sharpest economic claim in the repository. If a missed bound can be
credited, then selling an unbounded output is a financing decision rather than a
failure — and the one breach that *voids* the guarantee (`BOUND_ABSENT`) would
become the most profitable event in the contract.

---

## 2. The three service tiers

Each tier sells a different **kind** of accountability. Keyed on the FTX classes,
as the brief asks — and the mapping is the same argument the DAM makes.

### S1 — Standard Monitoring (D1/D2, `duty-analyst`, 24h)

> *The instrument's account of its own limits.*

- A verified KGS graph per run, **including every bounding edge**
- A directive set with each mandate's provenance
- A dated acknowledgement record per alert cycle

**On breach:** `ANNOTATION` — outputs re-issued with a breach annotation naming the
missed acknowledgement; the omission enters the audit surface as a finding against
**the operator, not the model**.

**Excluded:** judgments. A D3/D4 directive under S1 is reported and **unowned**:
the client receives the finding and no disposition, and the absence of a
disposition is itself recorded.

> The cheapest tier is not the least honest one: every bound is still attached.
> What is not bought is anyone's judgment.

### S2 — Active Remediation (D3/D4, owning specialist, 72h)

> *A named specialist's disposition on every inference and decision finding.*

- Everything in S1
- A disposition per D3/D4 directive — accepted, declined, re-scoped — in the override ledger
- A re-engagement memo where a HOLD was refused, stating what evidence would lift it

**On breach:** `RE-RUN AND RE-DISPOSE` — re-issued to a named alternate; the missed
window is recorded as a **declined directive**, which is itself a reportable
event rather than a lapse explained later.

**Excluded:** the rules. A specialist may dispose of a directive and may not
revise the parameter that produced it. That is S3, and it cannot be bought here —
the same line the register draws at E06.

### S3 — Governed Recalibration (D5, `oversight-body`, 720h)

> *A body above the operating unit that must ratify every governance finding and
> every change to a generative parameter.*

- Everything in S1 and S2
- A dated ratification per D5 finding — accept, close, or amend; never an open-ended deferral
- A revision record per parameter change: bounded, replayed, versioned, naming what it supersedes
- A quarterly attestation of which parameters moved and what the replay showed

**On breach:** `ESCALATION TO THE READING PARTY` — the unresolved finding is
published **unattended** in the artefact the client already receives, until a
ratification exists. The system does not silently wait for a committee.

**Excluded:** outcomes. **No tier covers outcomes.** Promising a finding about
real funds would be selling the one thing this system refused at E08.

---

## 3. The rule that keeps the tiers from being a price list for honesty

> **A live Tier-3 finding suspends Tier-1 automation on the same object, in every
> service tier. A service tier changes who answers and how fast; it never changes
> what the system will do.**

If governance were purchasable, the tiers would price honesty, and the cheapest
client would receive the least bounded output. The bound is not for sale. The test
for this is behavioural, not documentary: a graph carrying a live `ESCALATE` is
routed and the resulting matrix has **zero** Tier-1 actions — under every tier.

The verifier also rejects any tier whose text claims to change a verdict
(`faster verdict`, `priority verdict`).

---

## 4. Breach kinds

| Kind | Detects | Severity | Remedy |
|---|---|---|---|
| `ACKNOWLEDGEMENT_MISSED` | an alert cycle closed with no acknowledgement | procedural | annotation + audit finding against the operator |
| `DISPOSITION_MISSED` | a D3/D4 directive past its window | procedural | re-issued to an alternate; original recorded declined |
| `RATIFICATION_MISSED` | a D5 finding with no ratification and no dated deferral | governance | published unattended, signatory named |
| `BOUND_ABSENT` | an output in a delivered artefact with no bounding edge | **contractual** | **the artefact is withdrawn, not annotated** |

`BOUND_ABSENT` is the only breach that **voids** rather than degrades. An
unbounded output is a schema violation, and delivering one is the only way to
breach the guarantee rather than the service.

---

## 5. Assessment

`assessContract({serviceTier, corpus})` computes the status from artefacts:

- **MET** — every delivered artefact carries what the tier promises
- **BREACHED** — a procedural or governance breach; the guarantee degrades
- **VOID** — a contractual breach; the guarantee does not apply
- **INVALID** — an unrecognised tier, refused rather than assumed cheapest

Nothing is self-reported. The CLI assesses the repository's own shipped artefacts
against all three tiers, which is the only way a contract stops being a brochure.

---

## 6. Verification

| Check | Failure it prevents |
|---|---|
| exactly three tiers, one per authority | two prices for one authority |
| tier focus == the authority's own deficits | selling authority it does not hold |
| `whoAnswers` is the DAM's role (or its prefix) | a contract that invents accountability |
| response window present | a duty with no clock is a courtesy |
| acknowledgement required | a contract with no record of receipt is unenforceable |
| exclusion ≥ 12 words | an SLA with no exclusion is an unpriced liability |
| remedy contains no refund/credit/rebate | a refund would make unverified work profitable to sell |
| lower tiers' deliverables carried | tiers must nest |
| structural rule present and exact | the bound is not for sale |
| `BOUND_ABSENT` exists | the one breach that voids must be named |
| cost model not in money | a schema cannot hold a negotiated price |

---

## 7. CLI

```bash
node src/atf-cli.js --tca            # the tiers, the exclusions, and the artefacts assessed
node src/atf-cli.js --tca --write > tca.json   # exit 3 on verification failure
```

```
  S1  MET        All 1 delivered artefact(s) carry what S1 promises...
  S2  MET        ...
  S3  MET        ...
  A live Tier-3 finding suspends Tier-1 automation ... in every service tier.
```

---

## 8. Files

| File | Role |
|---|---|
| `src/tca.js` | `SERVICE_TIERS`, `BREACH_KINDS`, `TCA_STRUCTURAL_RULE`, `assessContract()`, `verifyTCA()`, `contractBrief()` |
| `src/dam.js` | the duties and clocks the contract sells |
| `examples/tca.json` | the verified contract layer |
| `tests/run.mjs` | tier mapping, duties, exclusions, remedies, the structural rule (behaviourally), and delivery assessment |
