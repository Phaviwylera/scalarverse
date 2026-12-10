# FTX — Failure Taxonomy

**Status:** implemented. `src/ftx.js` (schema `scalarverse.ftx/1`), CLI `--ftx`.
Artefact: [`examples/ftx.json`](../examples/ftx.json).
Derived from: `ERR_ENTRIES` in [`src/err.js`](../src/err.js) — see [`docs/ERR.md`](ERR.md).

---

## 1. Why a hierarchy at all

The register is a **list**: fourteen entries, each with a control, a residual and
a citation. A list answers *"what is on the books"*. It does not answer *"what
kind of thing keeps going wrong"* — and an operator triaging a situation they
have not seen before needs the second question answered.

The taxonomy is not a second register. It is a **classification of the first
one**, with every field read from `ERR_ENTRIES` at build time:

```js
const src = ERR_ENTRIES.find((e) => e.id === m.id);
m.residual === src.residual   // asserted in the suite
m.evidence === src.evidence   // asserted in the suite
m.severity === src.severity   // asserted in the suite
```

A class cannot drift from the entry it describes, because nothing about the
entry is retyped. The one table a human edits is `DEFICIT_MEMBERSHIP`, a map of
entry id → class id; everything else is derivation.

---

## 2. What "Structural Deficit" means here

A **Structural Deficit** is a gap between what the system *computes* and what it
may *lawfully claim*, which is:

1. **introduced by the method itself** — not by a bug, not by a missing input;
2. **permanent** — no additional sample, tuning, or override closes it; and
3. **already mitigated as far as the design permits**, with a stated residual.

Point 3 is what makes this a taxonomy rather than a complaint. Every member
already carries a control. **The deficit is what remains after the control, and
the residual is its measured size.** That is also why an empty class is rejected:
a stage with no known deficit is not a clean stage, it is an unexamined one.

---

## 3. The five classes

Ordered by **pipeline stage**, not alphabetically, because that is the direction
the ceiling travels.

```
measure ──► compute ──► infer ──► decide ──► certify
   D1          D2         D3        D4         D5
```

| | Class | Stage | Members | Cannot claim |
|---|---|---|---|---|
| **D1** | Instrument Deficit | measure | E01, E07, E08 | that the system observed something it has no instrument for |
| **D2** | Arithmetic Deficit | compute | E02, E04, E11 | that the statistic reached a band the arithmetic forbids |
| **D3** | Inference Deficit | infer | E03, E05, E09, E10 | that a precise estimate is a finding |
| **D4** | Decision Deficit | decide | E06, E12 | that the operator chose the reading and not the reverse |
| **D5** | Governance Deficit | certify | E13, E14 | that the apparatus is current, portable, or self-certifying |

### D1 — Instrument
The measurement cannot reach the phenomenon. The deficit sits in the projection,
the sampling frame or the observation schema, before any statistic exists.
*Irremediable because:* no quantity of data repairs an instrument that does not
see the phenomenon — more rows from the same projection are more rows of the
same projection. **Ceiling travels downstream**: bounds every output computed
from it.

### D2 — Arithmetic
The statistic cannot reach the claim even on perfect data: a geometric mean, a
null distribution, a fit on a saturated sweep. *Irremediable because:* a better
sample improves precision, not the position of the ceiling. It is a property of
the estimator. Ceiling travels downstream.

### D3 — Inference
Where a true number becomes a false conclusion: significance read as
materiality, a precise interval read as a discovery, a sign convention read
backwards. *Irremediable because:* every inference rule encodes an assumption
about what a number means; making it explicit makes it checkable, not absent.
Ceiling travels **sideways** — bounds the interpretation, not the arithmetic.

### D4 — Decision
Where an operator can legally move the answer: weights, headline selection, the
summary that discards the four terms behind it. *Irremediable because:* a
decision layer exists to compress, and compression that keeps every term is not
compression. The choice is made by someone; the design can only make it visible.
Ceiling travels **inward** — bounds the operator.

### D5 — Governance
Whether the system still *is* what it says it is: a register can go stale, a
profile can fail to port, a citation can outlive its code. *Irremediable
because:* a check proves a file exists, not that the prose still describes it.
Certification is a dated act. Ceiling travels inward — bounds the trust placed
in the apparatus.

---

## 4. What each class imposes

Every class declares the mandate kinds it forces onto any directive that cites
it ([`docs/DTE.md`](DTE.md) §3):

| Class | Imposes |
|---|---|
| D1 | `STOP_CLAIM`, `SCOPE` |
| D2 | `SCOPE`, `DOCUMENT` |
| D3 | `SCOPE`, `DOCUMENT` |
| D4 | `DOCUMENT`, `AUDIT` |
| D5 | `AUDIT`, `ESCALATE` |

---

## 5. Verification

`verifyFTX()` proves the classification is **total and one-to-one**. Each check
exists because its failure mode reads as a good result:

| Check | Why |
|---|---|
| every entry classified | a taxonomy that drops an entry reads as exhaustive, which is worse than a list |
| no entry classified twice | a deficit has one home, or "which class" has no answer |
| no phantom members | a class naming an entry the register lacks is describing something that does not exist |
| every member carries a residual | the deficit has no measured size |
| every member carries a citation | ERR E14: the entry can rot silently |
| no empty class | an empty class is an unexamined stage, not a clean one |
| classes in pipeline order | a class out of order teaches the reader the ceiling travels the wrong way |

---

## 6. CLI

```bash
node src/atf-cli.js --ftx            # the hierarchy, with coverage and verification
node src/atf-cli.js --ftx --write > ftx.json   # the taxonomy only, exit 3 on failure
```

```
D1  Instrument Deficit  (measure, 3 members, 2 critical)
    cannot claim: that the system observed something it has no instrument for.
    members: E01, E07, E08
...
coverage  14/14 classified  ·  complete
```

---

## 7. Files

| File | Role |
|---|---|
| `src/ftx.js` | `DEFICIT_CLASSES`, `DEFICIT_MEMBERSHIP`, `buildTaxonomy()`, `verifyFTX()`, `taxonomyBrief()` |
| `src/err.js` | the register it classifies (unchanged) |
| `examples/ftx.json` | the verified taxonomy |
| `tests/run.mjs` | totality, one-to-one membership, derivation from the register, degenerate-taxonomy rejection |
