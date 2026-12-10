# DAM — Decision Authority Matrix

**Status:** implemented. `src/dam.js` (schema `scalarverse.dam/1`), CLI `--dam`.
Artefact: [`examples/dam.json`](../examples/dam.json).
Depends on: [`docs/DTE.md`](DTE.md) (the directives), [`docs/FTX.md`](FTX.md) (the classes).

---

## 1. The question the DTE leaves open

The DTE issues mandates with provenance and a bounding sentence. It does not say
**who may act**, and it does not say **what happens if nobody does**. A directive
that belongs to nobody is a notification; a directive that belongs to everybody
is a rumour.

The DAM maps each directive's FTX class to a tier of authority. The mapping is
not a preference table — it follows from what the deficit is a deficit *in*:

| Tier | Deficits | Why this authority |
|---|---|---|
| **T1 Informational** | D1, D2 — instrument, arithmetic | The instrument can detect its own limits. Alerting is sufficient, because the finding is about what was measured or how it was composed, not about a judgment. |
| **T2 Procedural** | D3, D4 — inference, decision | The trouble is in a judgment, and a judgment needs a judge. A named specialist. |
| **T3 Existential** | D5 — governance | The apparatus is questioning itself. Only a body above the apparatus can answer. |

```
D1/D2 ──► T1 Informational ──► duty-analyst        · monitoring / alerting
D3/D4 ──► T2 Procedural    ──► owning specialist  · manual review / re-engagement
D5    ──► T3 Existential   ──► oversight-body      · recalibration / charter review
```

`TIER_BY_DEFICIT` is **derived** from the tiers, not written twice, and
`verifyDAM()` rejects a deficit class with no home and a tier claiming a class the
taxonomy does not define.

---

## 2. What each tier owes back

A tier that can act and owes nothing is how a governed system becomes an
ungoverned one. So each tier carries `owedBack`, and it is the load-bearing field
of the whole module:

| Tier | Owes | Which is recorded in |
|---|---|---|
| T1 | **ACKNOWLEDGEMENT** — that the alert was seen, and the bounded output is labelled wherever it is quoted | the register, as a dated acknowledgement |
| T2 | **DISPOSITION** — accepted, declined, or re-scoped, with the reason and the deficit class it was decided under | the override ledger, as a scoped entry |
| T3 | **RATIFICATION** — a formal resolution: accept, close, or amend the charter, **never a deferral without a date** | the FLIP ledger ([`docs/FLIP.md`](FLIP.md)) |

T3's debt is the input to FLIP. That is the seam: the oversight body does not
merely *acknowledge* a D5 finding, it **ratifies a change to the generative
parameters**, and the revision that follows is what closes the loop.

Each tier also declares `cannotDispatch` — what its authority does not reach:

- T1 may not change a strictness setting, a threshold, or a weight.
- T2 may not change a generative parameter; re-engagement is not recalibration.
- T3 may not change a measurement; the charter governs what may be **claimed**,
  not what has been **observed**.

---

## 3. Dispositions, and the deadlock they prevent

Every tier declares a disposition for **every** grade — `ACT`, `CONDITION`,
`HOLD`, `ESCALATE` — not a whitelist of the grades it likes.

This is not tidiness. Grade and deficit class are **orthogonal**: an arithmetic
deficit (D2) can produce a statement of fact, an instrument deficit (D1) can
produce a `HOLD`, and a governance deficit (D5) can produce a `CONDITION` that
turns out to have no charter consequence. The first version of this module
whitelisted grades per tier, and the minimal graph immediately produced a
`HOLD` routed to a tier that only "allowed" `CONDITION` — the mandate **vanished
from the report**. A matrix that silently discards what it cannot route reads as
complete, which is exactly the failure mode this project keeps returning to.

So: an undisposable grade is a **deadlock**, it is listed in `unassigned` with
the reason, and the verifier rejects a tier that lacks any disposition.

---

## 4. The veto

> **An object under existential review is not a healthy object.**

When a Tier-3 finding is live on the same graph, Tier-1 automation may not
act on it. The veto applies to the **set**, not merely to the line that fired
it, and it is recorded:

```json
{
  "mandateId": "RISK:R1", "tier": "T1",
  "vetoedBy": ["INTEGRITY:I1"],
  "reason": "an object under existential review is not a healthy object:
             Tier-1 automation may not act while a Tier-3 finding is live"
}
```

Three properties, each verified:

1. **Only Tier-1 may be vetoed.** A veto over a specialist's judgment is a
   different instrument (an instruction), and conflating the two is how an
   oversight body becomes an operator.
2. **Only a routed `ESCALATE` arms the veto.** An unrouted row is a deadlock,
   reported by `unassigned`; silently arming a veto from a row nobody can act on
   would be a hidden escalation.
3. **A veto is not a freeze.** The specialist keeps acting. The veto suspends
   automation, not governance.

---

## 5. Verification

`verifyDAM(dam, {dte})` rejects:

| Check | Why |
|---|---|
| a tier with no `owedBack` | a tier that acts and owes nothing is how governance erodes |
| a deficit class with no tier | the matrix has a hole |
| a tier claiming an undefined class | the matrix is describing something that does not exist |
| a grade with no disposition | a grade it can receive but cannot dispose of is a deadlock |
| a directive that disappears | an unrouted directive is a finding, not a gap |
| a veto with no cause | an unattributable suspension |
| a veto from a non-existential row | a different instrument wearing a veto's clothes |
| a Tier-1 action surviving a live escalate | the veto rule was not applied |
| matrix class ≠ directive class | the matrix and the translation have drifted |
| T3 `owedBack` permitting an open-ended deferral | a deferral is not a resolution |

---

## 6. CLI

```bash
node src/atf-cli.js --dam --minimal
node src/atf-cli.js --dam --graph examples/kgs-live.jsonld
node src/atf-cli.js --dam --write > dam.json     # matrix + assignment, exit 3 on failure
```

```
  T1  Informational  — duty-analyst
      deficits D1/D2 · action monitoring / alerting · window 24h
      owes back: ACKNOWLEDGEMENT — that the alert was seen, and that the
                 bounded output is labelled wherever it is quoted
      · OPPORTUNITY:O3  [HOLD]  D1
      · RISK:R1  [CONDITION]  D1
      ...

  tiers  T1:5  ·  T2:3  ·  T3:2
```

---

## 7. What this module does not do

It does not decide **who the people are**. Roles are declared identifiers
(`duty-analyst`, `oversight-body`); the DAM says which role a mandate belongs to
and what that role owes when it takes it. An authority matrix that invented a
headcount would be fiction, and fiction in a governance artefact is worse than a
gap.

---

## 8. Files

| File | Role |
|---|---|
| `src/dam.js` | `AUTHORITY_TIERS`, `TIER_BY_DEFICIT`, `assignAuthority()`, `verifyDAM()`, `authorityBrief()` |
| `src/dte.js` | the directives being routed |
| `src/ftx.js` | the classes the tiers are keyed on |
| `examples/dam.json` | the verified matrix and its assignment |
| `tests/run.mjs` | tier mapping, owed-back duties, dispositions for every grade, the veto, and ten ways the matrix can read as complete while being broken |
