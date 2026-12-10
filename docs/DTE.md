# DTE — Directive Translation Engine

**Status:** implemented. `src/dte.js` (schema `scalarverse.dte/1`), CLI `--dte`.
Artefacts: [`examples/directives-minimal.json`](../examples/directives-minimal.json),
[`examples/directives-live.json`](../examples/directives-live.json).
Depends on: [`docs/KGS.md`](KGS.md), [`docs/FTX.md`](FTX.md).

---

## 1. What it translates, and for whom

The KGS is the record. This is the interpreter for a reader who will not open an
RDF document: it walks the graph and emits **mandates** — sentences an operator
can act on, each carrying the node ids it came from and the sentence that
**bounds** what it may claim.

The design problem is that turning a graph into advice is exactly where a careful
system usually becomes a careless one. Three ways that happens, and the
construction that closes each:

| Failure mode | How it reads | Closed by |
|---|---|---|
| **No provenance** | "Window is open." | every mandate carries `because` — node ids; `verifyDirectives()` rejects an empty citation |
| **Outruns the evidence** | "Window is open." *(full stop)* | every mandate carries `cannotClaim` from its deficit class, so the limiting sentence ships with the claim |
| **Silent resolution** | contradictions disappear | a HOLD suppresses the ACTs it governs, and the suppression is recorded with its cause |

The third is the subtle one. On the delivered run the honest answer is
*partly yes and partly no*: the in-sample window is open **and** the
opportunity claim is refused. A system that reports only the first is
reckless; one that reports only the second is useless. Both appear, adjacent,
with the same provenance — and the refusal is a `HOLD`, not a footnote.

---

## 2. Grades

| Grade | Meaning |
|---|---|
| `ACT` | do this now; the evidence supports it |
| `CONDITION` | do this, but the named condition is live |
| `HOLD` | do not act; the named condition blocks it |
| `ESCALATE` | a person must decide; the system will not |

---

## 3. The three pathways

### 3.1 Risk Exposure — `boundedBy` edges → risk statements

The graph already knows which register entries are attached to which output
(`OUTPUT_CONSTRAINTS` in [`src/kgs.js`](../src/kgs.js)). The RISK pathway reads
the edges that are **actually present** on the object in hand, not the whole
register:

```json
{
  "id": "RISK:R1", "grade": "CONDITION", "deficitClass": "D1",
  "mandate": "Read every positional statement on this object as a RE-WEIGHTING,
              not a discovery. Active instrument deficits: Frozen topology (LI
              constraint); Unobserved is not calm; Aggregate-only boundary.",
  "cannotClaim": "that the system observed something it has no instrument for.",
  "because": ["urn:scalarverse:err:E01", "urn:scalarverse:err:E07", "urn:scalarverse:err:E08"]
}
```

This pathway **never says "no risk"**. Its unmet branch — no instrument deficit
attached to any output — is a `HOLD`, because a graph in that state has failed
verification rather than passed an inspection.

### 3.2 Opportunity — TSW bounds and coverage → thresholds

The window becomes a numeric, checkable condition rather than a verb:

```
[CONDITION] Opportunity window OPEN in-sample: 82.0% of the generated sample
            (328 of 400 points), driver zScale, false-negative rate 0.18
            against a 0.0833 threshold. Prioritise those points for inspection.
    condition: covers a mock sample, not the keyspace — the window's share of
               the 2^256 universe is 10^-74.55
```

Three rules fire here:

- **O1** the window is usable in-sample (coverage ≥ 5%, FNR ≤ 0.2)
- **O2** the interval is narrow enough for a positional directive (width ≤ 0.65)
- **O3** the out-of-sample opportunity claim — **permanently `HOLD`**

O3 is `met: true` on every graph carrying a window, because it is not a test
that sometimes fails; it is the boundary. The system has never observed a
balance (`E08`), and a found fund is zero-sum (`M07`). Delivering the window and
refusing the economic reading in the same object is the whole point of the
pathway: an operator who needs the window gets it, and cannot quote it as
something it is not.

The keyspace share is computed in **logs** — `keepN / 2^256` underflows to zero
in a double, and a reported `0` would read as a rounding artefact rather than the
scale it is.

### 3.3 Integrity — the override ledger → compliance actions

```json
{
  "id": "INTEGRITY:I1", "grade": "ESCALATE",
  "mandate": "1 attempted structural override(s) are in the ledger and none was
              effective. An audit is required before any directive above may be
              acted on: the attempt is recorded against E08.",
  "condition": "the audit score has already been capped by the attempt; the cap
                is not a finding about the data, it is a finding about the operator",
  "because": ["urn:scalarverse:ovr:dte-live:0", "urn:scalarverse:err:E08"]
}
```

`I1` cites the **ledger entry itself**, not just the rule: an escalation that
cannot point at the entry it is about is a mood. `I3` escalates when the CAH
status is not `TRUSTED`; `I4` disposes of declared omissions — `ProxySignal` is
absent *by decision*, and re-requesting it is not a new capability request.

---

## 4. Conflict resolution is scoped, and stated

A directive is a statement that may govern an **action**. Suppression is
therefore scoped to *what a mandate is about*, and confined to its own pathway:

| Scope | Blocking it suppresses |
|---|---|
| `object` | every ACT on the object |
| `in-sample` | ACTs about the sample |
| `clip` | out-of-sample claims |

Two rules follow, and both are enforced by the verifier:

1. **A finding suppresses an action in the same pathway.** `R3` (ESTIMATE) is
   `in-sample`, so it silences `O2`'s positional ACT but does **not** silence
   `R2`'s statement of fact about the audit conjunction. A statement of fact is
   not an action, and the set does not confuse them.
2. **Nothing is suppressed across pathways.** An earlier version let any blocker
   silence any ACT, and the first problem found anywhere silenced the whole
   board — including integrity statements the blocker said nothing about. The
   verifier now rejects a suppression that cites a blocker from another pathway.

Two dead ends found while building this, both kept as tests:

- `R3` was scoped `object`, which let an inference deficit silence the integrity
  pathway. Softening the pathway rule would have hidden it; scoping fixed it.
- `O2` promised "positional directives may be issued" while the sample-level
  gate (`R3`) was closed. It is now `CONDITION` whenever the state is `ESTIMATE`:
  *localising is not finding — that gate is separate.*

---

## 5. Thresholds are declared judgements

`DTE_DEFAULTS`: coverage ≥ `0.05`, FNR ≤ `0.2`, CI width ≤ `0.65`, audit ≥
`CAH_DEFAULTS.minTrust` (0.34).

A reader can disagree with a **number**; a reader can only accept or reject a
verdict. So each threshold is a named field, printed in the CLI footer, and
`translate(graph, {defaults})` honours an override — a fact the tests pin by
moving each threshold and asserting the **named test** appears in the closed
mandate ("false-negative rate 0.18 exceeds the 0.1 ceiling", not "window
closed").

Rules read `f.defaults`, never the module constant. Reading the constant made
every rule ignore a caller's override; one test per threshold is what caught it.

---

## 6. Verification

`verifyDirectives(result, {graph})` rejects:

| Check | Rejected because |
|---|---|
| no `because` | a directive with no citation is an opinion |
| citation not in the graph | the citation is decorative |
| no `cannotClaim` | the directive arrives without the sentence that bounds it |
| forbidden phrase | `guaranteed`, `risk-free`, `will find`, `locates funds`, `expected value`, `no risk` assert outcomes the evidence does not carry |
| ACT surviving a governing HOLD | the conflict was resolved in the prose only |
| suppression citing a foreign blocker | resolved in the opposite direction, silently |
| a silent pathway | silence reads as "nothing to do" |
| duplicate id / empty set | — |

---

## 7. CLI

```bash
node src/atf-cli.js --dte --minimal            # the symbolic instance
node src/atf-cli.js --dte                      # built from the live modules
node src/atf-cli.js --dte --graph g.jsonld     # from a saved KGS artefact
node src/atf-cli.js --dte --write > d.json     # directive set only, exit 3 on failure
```

`--dte --write` follows the same rule as `--kgs --write`: no banner, and nothing
emitted at all when verification fails. `--graph` exists because a directive set
must be reproducible from an artefact an auditor holds, not from a live run they
cannot re-create.

---

## 8. Results on the delivered snapshots

| Snapshot | Live | ACT | CONDITION | HOLD | ESCALATE | Suppressed |
|---|---|---|---|---|---|---|
| `examples/directives-minimal.json` | 10 | 4 | 4 | 2 | 0 | 0 |
| `examples/directives-live.json` | 8 | 0 | 5 | 2 | 1 | 2 |

The live run ends with **no surviving ACT**: the audit reads `DEGRADED` (the CAH
conjunction is set by its weakest component, `ProcessState(codebase)`), which
escalates, and the ACTs it governs are suppressed with the cause named. That is
the engine working, not failing — a run whose apparatus is not certifying itself
does not issue directives.

---

## 9. Files

| File | Role |
|---|---|
| `src/dte.js` | `DTE_RULES`, `translate()`, `resolve()`, `deriveFacts()`, `verifyDirectives()`, `directiveBrief()` |
| `src/ftx.js` | the deficit classes each mandate declares |
| `examples/directives-minimal.json`, `examples/directives-live.json` | verified directive sets |
| `tests/run.mjs` | provenance, bounds, scoped resolution, threshold movement, artefact agreement |
