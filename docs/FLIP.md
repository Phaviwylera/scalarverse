# FLIP — Feedback Loop Integrity Protocol

**Status:** implemented. `src/flip.js` (schema `scalarverse.flip/1`), CLI `--flip`.
Artefact: [`examples/flip.json`](../examples/flip.json).
Depends on: [`docs/DAM.md`](DAM.md) (who owes the ratification), [`docs/DTE.md`](DTE.md) (what is re-translated).

---

## 1. Why changing the rules needs its own apparatus

The override ledger records deviations **within** a run. It cannot record a
change to the **rules**, because a ledger of deviations presupposes the rule it
deviates from. If the rules can also be edited through that ledger, then *"what
was the rule on the day this decision was made"* stops having an answer, and
every past artefact becomes unauditable in retrospect.

So a FLIP revision is not a setting change. It is a **dated, attributed,
bounded, replayed, ratified event** with a scope, and its history is a chain:
every revision names the one it supersedes.

---

## 2. The loop

```
DTE directive ─► DAM tier ─► disposition ─► FLIP proposal ─► bound check
     ▲              │                              │         ▼
     │              └─ owedBack ◄─── revision ◄── ratification ◄─ replay
     └─────────────────── re-translation with the new parameters
```

The loop is closed by `applyRevision()`, which is a **computation, not a claim**:
the revision changes a parameter, the parameter re-translates the *same*
artefacts, and the directives that move are reported. That difference is the
answer to *"did the feedback do anything?"*

---

## 3. The four gates

| Gate | Rule | Refused because |
|---|---|---|
| **1 Bound** | a parameter may move only inside its declared `range` | unbounded calibration is a governance deficit wearing a consent form |
| **2 Ratify** | only `oversight-body` may revise a generative parameter | a specialist disposes of a directive, not of the rule that produced it — that is E06 with better paperwork |
| **3 Replay** | the proposal is evaluated against the artefact ledger and its effect reported | *"this makes us more accurate"* is a hypothesis; *"2 of 6 recorded dispositions move"* is a measurement |
| **4 Revise** | the result is versioned, dated, and carries the ratification that produced it | ratification without a revision is a meeting |

### The registry

Every calibratable parameter declares: the live module and export it shadows, a
closed range, which deficit class justifies touching it, which **layer** it lives
in, and — the field that keeps this honest — what moving it to either end costs.

| Parameter | Current | Range | Class | Layer |
|---|---|---|---|---|
| `odal.bands.supported` | 0.80 | [0.70, 0.90] | D2 | graph |
| `odal.bands.directional` | 0.50 | [0.40, 0.60] | D2 | graph |
| `tsw.optimizedFnr` | 0.60 | [0.50, 0.75] | D2 | graph |
| `tsw.minBandShare` | 1e-4 | [5e-5, 5e-4] | D1 | graph |
| `edfp.minAvailability` | 0.25 | [0.20, 0.40] | D1 | graph |
| `tsf.volatilityThreshold` | 1.00 | [0.75, 1.25] | D3 | graph |
| `cah.passAt` | 0.95 | [0.90, 0.99] | D5 | graph |
| `dtw.maxCiWidthForAction` | 0.65 | [0.50, 0.80] | D3 | dte |

For example, `tsw.minBandShare` is the floor below which a window claims a
resolution the aggregate cannot support (E08). It is the boundary expressed as a
number, and the range confines it to one order of magnitude — lowering it lets a
window claim resolution finer than the sample supports; raising it stops the
tightening loop early and reports a window it could have improved.

### The layer, and the silent zero

A **graph-layer** parameter is already baked into the nodes when the KGS is
built. Re-translating an old graph with a new graph-layer value produces
`"no dispositions changed"` — which reads exactly like evidence of safety while
measuring nothing.

An earlier version of this module did precisely that and reported a tightening of
the action ceiling as harmless. Now a graph-layer replay **requires** a rebuild
function, and its absence is a `NOT_REPLAYABLE` refusal that names the failure:

> *a false negative that reads as evidence of safety.*

DTE-layer parameters re-derive internally, because their thresholds are arguments
rather than state — no caller hook to pass the wrong key to.

---

## 4. The refusal surface — parameters that are not policy

`NON_CALIBRABLE` lists what no tier may reach. A parameter is non-calibrable when
changing it would change what the system **measured** rather than what it
**concluded**:

| Parameter | Refused because |
|---|---|
| `edfp.aggregateOnly` (E08) | changing it does not tune a strictness, it claims an observation that was never made |
| `tsw.checkIntent()` | a revision produces a number that resembles this system's output without having been computed by it |
| the permutation null (E04) | re-tuning the null changes the finding, not the threshold |
| the CAH conjunction (E02) | this is the difference between an audit and a score, and it is not a parameter |
| `kg:Boundary` (E08, M08) | a revision that relaxes it is a schema violation with a signature attached |

A proposal against any of these returns `REFUSED_NON_CALIBRABLE` with its basis.
It is **recorded**, because a refused recalibration is a governance event, not an
error.

---

## 5. The chain

`verifyRevisions()` checks the history is a history:

| Check | Failure it prevents |
|---|---|
| **ORDER** — a revision cannot precede the one it supersedes | backdated authority |
| **CHAIN** — every `supersedes` resolves, and `from` equals the predecessor's `to` | a gap in the record that looks continuous |
| **BOUND** — every value lies inside the registry range | a revision that escaped its own limits |
| **ROLE** — every ratification names a ratifying body | an unsigned rule change |
| **EVIDENCE** — every revision carries its replay | a decision with no measurement behind it |

---

## 6. The worked cycle

`node src/atf-cli.js --flip --minimal` runs the whole loop on the symbolic graph:

```
PROPOSED                dtw.maxCiWidthForAction  0.65 → 0.5
  1 of 1 recorded dispositions would have been different at 0.5 instead of
  0.65. The affected mandates are listed; a ratification that has not read
  them is a deferral in other words.
REFUSED_NON_CALIBRABLE  edfp.aggregateOnly
  refused: changing it does not tune a strictness, it claims an observation
  that was never made

applied  urn:scalarverse:flip:dtw-maxCiWidthForAction:329badf674b6
  dtw.maxCiWidthForAction is now 0.5 (was 0.65) from 2026-12-10T14:54:37Z, on
  oversight-body's ratification.
```

Two proposals, on purpose: the loop closes, **and** the adjacent refusal is
visible in the same artefact. A record that showed only the successful
recalibration would demonstrate a capability; showing both demonstrates a
governed one.

---

## 7. CLI

```bash
node src/atf-cli.js --flip --minimal
node src/atf-cli.js --flip --graph examples/kgs-live.jsonld
node src/atf-cli.js --flip --parameter cah.passAt --to 0.97 --deficit D5
node src/atf-cli.js --flip --write > flip.json   # the record only, exit 3 on failure
```

`--flip --write` follows the same rule as every other artefact emitter: no
banner, nothing emitted when verification fails.

---

## 8. What this does and does not turn the system into

It **does** turn a disposition into a rule change with a paper trail, and a
ratification into a dated, bounded, replayed revision. The generative parameters
are now editable by governance, within declared limits, with the evidence of the
change computed rather than asserted.

It **does not** make the system learn. No parameter is fitted to data here, no
objective is optimised, and no revision changes what was measured. The loop is
governed, not autonomous: what changes is the estate's *strictness*, chosen by an
accountable body on a measured replay — which is the only kind of "learning" a
system that refuses to claim more than it observed can honestly do.

---

## 9. Files

| File | Role |
|---|---|
| `src/flip.js` | `PARAMETER_REGISTRY`, `NON_CALIBRABLE`, `propose()`, `replay()`, `ratify()`, `applyRevision()`, `verifyRevisions()`, `verifyFLIP()`, `flipBrief()` |
| `src/dam.js` | the T3 `owedBack: RATIFICATION` that feeds this protocol |
| `examples/flip.json` | the verified record, including the refused proposal |
| `tests/run.mjs` | the bounds, the four gates, the silent-zero replay, the refusal surface, and the chain |
