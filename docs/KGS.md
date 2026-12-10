# KGS — Knowledge Graph Schema

**Status:** implemented. `src/kgs.js` (schema `scalarverse.kgs/1`), CLI `--kgs`.
Artefacts: [`examples/kgs-minimal.jsonld`](../examples/kgs-minimal.jsonld) (14
nodes), [`examples/kgs-live.jsonld`](../examples/kgs-live.jsonld) (38 nodes,
built from the live modules).

---

## 1. The design rule

A graph that links only **values** is a dashboard in a different syntax. The
edge that matters here is `boundedBy` — from an output to the register entry
that says what the output **cannot mean**.

That edge is what makes the graph auditable rather than merely searchable. A
query can ask *"which outputs are downstream of a critical limitation?"* and get
an answer, instead of asking a human to remember. Every output node therefore
carries at least one bounding edge, and `verifyKGS()` rejects a graph where one
does not:

> *an output with no bounding constraint is a dashboard value*

---

## 2. The five levels

| Level | Type | What it holds |
|---|---|---|
| **L0** signal | `tsf:SignalState` | μ, CI₉₅, Ψ, volatility state, direction consistency |
| **L1** constraint | `err:Limitation`, `mc:Article` | the register and the covenant, each with `constrains` edges |
| **L2** status | `cah:AuditResult`, `ovr:OverrideEntry` | the audit score and its rule; every deviation attempt |
| **L3** output | `tsw:ScalarTargetWindow`, `vpc:ValueRange` | the window, the currency range, and their declared non-use |
| **L4** vocabulary | `his:Term` | the four terms, each anchored to covenant articles |

Plus two structural types: `kg:Module` (so `generatedBy` edges resolve) and
`kg:Boundary` (the schema's own prohibition).

---

## 3. The four required mappings

### 3.1 Signal state → `tsf:SignalState`

```json
"tsf:mu": 0.43459,
"tsf:ci95": { "lower": 0.141964, "upper": 0.760255 },
"tsf:volatility": { "psi": 0.7114, "threshold": 1.0 },
"tsf:volatilityState": "ESTIMATE",
"tsf:estimandNote": "mu is E[|TSF|], a MAGNITUDE of composite residual signal over
                     aggregate stream profiles. It is not a probability and not a
                     distribution over key locations."
```

The estimand note travels **with the number**, not with this document, because a
consumer querying `tsf:mu` will not read a spec.

### 3.2 Governing constraints → `err:Limitation` and `mc:Article`

All fourteen register entries become nodes carrying their severity, control kind,
residual, and — the load-bearing field — **`constrains`**: which output types
this limitation bounds. The table lives in `OUTPUT_CONSTRAINTS`:

| Entry | Constrains |
|---|---|
| E01 frozen topology | the window |
| E02 DCQ ceiling | the signal estimate and the value range |
| E03 HPA optimism | the value range |
| E08 aggregate-only | the window, the value range, the scale |
| … | … |

DCQ state rides on the audit node (`cah:components`, `cah:tScore`) because it is
an outcome of the audit, not a free-standing quantity.

### 3.3 Operational status → `cah:AuditResult` and `ovr:OverrideEntry`

The audit node carries the score **and** `cah:rule` (*"a conjunction, not an
average"*) and `cah:recompute`, so an auditor querying the graph sees the
arithmetic without trusting the number.

Override entries appear with `ovr:effective`, and a **refused structural attempt
is bounded by the very constraint it tried to override**:

```json
{
  "id": "urn:scalarverse:ovr:…:0",
  "type": "ovr:OverrideEntry",
  "ovr:status": "REFUSED_STRUCTURAL",
  "ovr:effective": false,
  "boundedBy": ["urn:scalarverse:err:E08"]
}
```

That edge is the graph stating its own thesis: the override is *in the graph*
and *bounded by what it tried to suspend*.

### 3.4 Actionable output → `tsw:ScalarTargetWindow`

```json
"tsw:driverId": "zScale",
"tsw:optimizedFnr": 0.18,
"tsw:fnrThreshold": 0.0833,
"tsw:scalarRange": { "lower": "0x16d521e7…", "upper": "0xea115790…", "sampleShare": 0.82 },
"tsw:scopeNotOver": "the keyspace — this range is a slice of the sample…",
"tsw:nonUse": { "notFor": "deriving real keys in order to locate existing funds", … }
```

---

## 4. `ProxySignal` is an omission node, not a missing key

A query for an absent key returns nothing, and **nothing is indistinguishable
from an oversight**. So the absence is a first-class node:

```json
{
  "id": "urn:scalarverse:omission:ProxySignal",
  "type": "kg:Omission",
  "kg:absentTerm": "ProxySignal",
  "kg:proposedFormula": "TSW × (Confidence_S / Variance_TSF)",
  "kg:implemented": false,
  "kg:k": 2.7846,
  "kg:kIsConstantWithinRun": true,
  "kg:reason": "Not a new measurement: Confidence_S and Variance_TSF are run-level
                scalars, so their ratio k is a positive constant and
                ProxySignal = k × TSW — a monotone rescaling …",
  "kg:secondReason": "Dividing by variance makes the quantity unbounded …",
  "boundedBy": ["urn:scalarverse:mc:M12", "urn:scalarverse:mc:M07"]
}
```

`k = 2.7846` is recorded because it is **measured** (Confidence_S 0.8609 /
Variance_TSF 0.3092), not invented for illustration. `verifyKGS()` rejects any
omission without a reason.

---

## 5. The schema's own boundary

`kg:Boundary` states a prohibition on the schema itself:

> *No node in this graph may carry an address, a private key, a balance, or a
> holder identity. A schema extension that adds such a field is a schema
> **violation**, not an addition.*

`verifyKGS()` enforces this on the **raw JSON**, at any depth, before any
integrity check — a graph that resolves but leaks an address is worse than one
that fails to load.

### Precision matters in both directions

The first version used `/0x[0-9a-f]{40}/`, which matches the **first 40
characters of any 256-bit scalar** — flagging every legitimate TSW bound as a
leak. A check that cries wolf on valid data teaches the reader to ignore it, so
the rule is now: a `0x` run is an address only when it is **exactly** 40 hex
characters. Tested both ways:

- a 64-hex window bound → **not** flagged
- a real 40-hex address → flagged
- a nested `balance` field → flagged

---

## 6. Instantiation proof

### Minimal (14 nodes, [`examples/kgs-minimal.jsonld`](../examples/kgs-minimal.jsonld))

```
tsf:SignalState ──boundedBy──▶ err:E02, err:E04
      ▲                              │ constrains
      │ derivedFrom                  ▼
tsw:ScalarTargetWindow ──boundedBy──▶ err:E08, mc:M06
      │ boundedBy ──▶ err:E08, err:E01, err:E09, err:E06
      │
kg:Omission[ProxySignal] (k = 2.7846) ──boundedBy──▶ mc:M12
cah:AuditResult (TRUSTED, with rule + recompute)
```

Demonstrating the linkage the brief asked for: the output is reachable from the
signal **by id**, the signal is *bounded* by named limitations that point back at
it via `constrains`, and the audit node carries its arithmetic so a reader can
recompute the score by hand (CAH contract).

The instance carries the seven register entries, three covenant articles and the
audit result those edges resolve against — a minimal graph that verifies is one
whose every citation lands, and a twelve-node graph with a dangling edge would
demonstrate the opposite of what it is for.

### Live (38 nodes, [`examples/kgs-live.jsonld`](../examples/kgs-live.jsonld))

Built from the running modules: 14 register entries, 12 covenant articles, 4
lexicon terms, 3 module nodes, the estimate, the window, the audit and the
boundary. **Reproducible from its inputs** — the same model and sample produce an
identical graph modulo timestamps, which the tests assert.

---

## 7. CLI

```bash
node src/atf-cli.js --kgs                     # summary + verification
node src/atf-cli.js --kgs --minimal           # the symbolic instance
node src/atf-cli.js --kgs --write > g.jsonld  # JSON-LD only, no banner
node src/atf-cli.js --kgs --write --scales s.json
```

`--kgs --write` short-circuits **before the banner** and exits non-zero if the
graph fails verification — a machine-readable artefact must not contain a
banner, and must not be emitted at all if it is invalid.

---

## 8. Files

| File | Role |
|---|---|
| `src/kgs.js` | `buildKGS()`, `minimalInstance()`, `verifyKGS()`, `OUTPUT_CONSTRAINTS`, `FORBIDDEN_FIELDS` |
| `examples/kgs-minimal.jsonld` | the symbolic instance, verified |
| `examples/kgs-live.jsonld` | a live snapshot, verified |
| `tests/run.mjs` | linkage, boundary enforcement, precision of the leak check, reproducibility, override nodes |
