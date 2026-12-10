# CAH — Compliance and Auditing Hook

**Status:** implemented. `src/cah.js` (schema `scalarverse.cah/1`),
`src/cah-server.js` (the HTTP endpoint), `tests/cah-endpoint.mjs` (contract
suite), CLI `--cah`. Companion specs: [`COVENANT.md`](COVENANT.md) (what is
being audited), [`ERR.md`](ERR.md) (the ledger), [`DCL.md`](DCL.md) (the gate).

---

## 1. The question this answers

An investor, an auditor or a regulator will not read `keccak256`, a Bayesian
credible interval, or fourteen register entries. They should not have to. But
they must be able to answer **one** question with evidence rather than trust:

> *Is this thing still the thing you told me it was?*

That question decomposes into three facts that can be established
independently, and conflating them is how an audit gets passed without anything
being checked:

| Component | Question | Failure it catches |
|---|---|---|
| **Audit(ERR)** | Is the liability ledger complete, and does it still describe code that exists? | A register that has become a document of what was once true |
| **Consistency(MVN)** | Is the pitch still *bound* to the covenant that backs it? | A narrative that drifted while the mechanism stayed put |
| **ProcessState(codebase)** | Is the deployment actually gated — has a human accepted these liabilities in writing? | A well-documented system nobody has taken responsibility for |

---

## 2. The trust rule

```
T_score = min( score of each in-scope component )
```

**Not an average.** This is the single most important design decision in the
hook, and it is the same anti-rescue rule as DCQ (Covenant M02), applied to
governance:

- A perfect ledger on an **ungated** deployment is a well-documented liability,
  not a trustworthy system. An average would let 1.0 hide 0.0.
- A gated deployment whose narrative has **drifted** is quoting something the
  code no longer supports. An average would report 0.67 and call it a pass.

Because T is a conjunction, **it can only be as high as the weakest thing you
can check** — which is what makes it safe to read without understanding it.

### Bands

| Band | Condition |
|---|---|
| `TRUSTED` | `T ≥ 0.95` — every in-scope component fully met |
| `DEGRADED` | `0.34 ≤ T < 0.95` — governed, but something is short |
| `REFUSE` | `T < 0.34` — the hook declines to certify |
| `DRIFT_EXCEEDED` | the fall from the caller's own baseline exceeds tolerance |
| `REJECTED` | the query was malformed — no score is returned at all |

---

## 3. The three components

### 3.1 Audit(ERR)

```
score = ( citation · shape · surfacing )^(1/3)
```

| Factor | Passes when |
|---|---|
| `citation` | every register entry cites a file that still exists |
| `shape` | every entry declares a control **and** a residual |
| `surfacing` | every **critical** limitation reaches the operator through the advice a consumer receives |

Geometric, so a ledger that cites nothing current is not rescued by having the
right number of fields.

**On `surfacing`.** An earlier draft scored a critical limitation as *unbound*
unless it carried a hard gate or a cap — which penalised **E01 (frozen
topology)**, whose only possible control is disclosure, because the constraint
is structural. That was wrong twice over: it scored honesty as a defect, and it
created pressure to **relabel disclosures as gates** — a worse register that
reads better. The check is therefore whether a critical limitation actually
*reaches* the operator. Disclosure counts; silence does not.

### 3.2 Consistency(MVN)

Runs the Covenant's own drift test (`verifyCovenant`) and scores the fraction of
its five check classes that pass: enforcement · citation · tension-rule ·
narrative-coverage · vocabulary. The number moves when the narrative drifts, not
when a comment is edited.

### 3.3 ProcessState(codebase)

The fraction of the [deployment checklist](DCL.md) that clears. Satisfied by
**named human attestation**, not by configuration — which is why an unsigned
deployment scores 0.5 and reads `NO-GO` even though the register and the
covenant both audit clean. That is the hook reporting the truth: the system is
documented and self-consistent, and nobody has accepted it yet.

---

## 4. Drift

Drift is the **fall from the caller's own recorded baseline**, not the distance
from a perfect system.

```
fall = baseline.tScore − current.tScore
exceeded = fall > driftTolerance
```

A deployment that has always scored 0.80 and still scores 0.80 has not drifted.
Measuring against perfection instead would flag it every time and train the
operator to ignore the flag — the failure mode of every alerting system that
cries wolf.

Two deliberate behaviours:

- **An improvement is not treated as evidence of correctness.** The reading
  says so explicitly: *"check that the baseline was not itself recorded during a
  degradation."*
- **A malformed baseline is ignored, not trusted.** A `baseline` without a
  numeric `tScore` produces `"ignored rather than trusted"`.

---

## 5. The HTTP contract

```bash
node src/cah-server.js --port 8787 --host 0.0.0.0
```

### `POST /audit`

```jsonc
{
  "querySet":       { "scope": "all" },   // optional; all|governance|register|narrative|deployment
  "driftTolerance": 0.15,                  // optional; [0,1]
  "baseline":       { "tScore": 0.82 }     // optional; a previously recorded T_score
}
```

Returns `200` with the CAH object, or `400` for a malformed query.

Unknown fields are **refused, not ignored**:

> `body: unknown field(s) auditEverything — refused rather than ignored, because a dropped constraint looks satisfied`

That rule exists because a caller who sends a constraint the server silently
discards will believe they restricted the audit when they did not.

### `GET /schema` · `GET /health`

`/schema` returns the request contract and the limits, so a consumer needs no
other document. `/health` returns liveness only — no system state.

---

## 6. Why an auditor can verify this without understanding the math

Every response carries a `verify` block:

```json
{
  "rule": "T_score = min(score of each in-scope component) — a conjunction, not an average",
  "inScope": [ { "component": "Audit(ERR)", "score": 1 }, … ],
  "recompute": "min(1, 1, 0.5) = 0.5",
  "passAt": 0.95,
  "bands": { … },
  "independentlyCheckable": [
    "Audit(ERR): open any cited file in the response — each register entry names its evidence path",
    "Consistency(MVN): re-run verifyCovenant() — the response lists every failing check",
    "ProcessState: the failed checklist items are enumerated with reasons, each traceable to a person or an artifact"
  ]
}
```

A third party with a calculator and the response body can confirm the score was
**derived and not asserted**. That is the entire design goal: the audit result
is checkable by someone who does not trust the auditor.

---

## 7. What T_score is not

- **Not a probability**, a security rating, a valuation, or a certification.
- **Not evidence that the system is correct** — only that it is still governed,
  documented, and self-consistent.
- **A system can score 1.0 here while measuring nothing at all.** That failure
  is bounded by the register and priced by the DCQ; it is not the CAH's
  jurisdiction, and the response says so in `doesNotMean`.

---

## 8. Security boundary — stated, not implied

- **Read-only.** The hook cannot mutate the system it audits. An audited party
  that can be altered by the audit is not being audited.
- **No authentication is implemented here, deliberately.** Deployment must sit
  behind the operator's own auth proxy. A compliance endpoint with a toy token
  scheme would be worse than one that states plainly where its boundary is —
  the server prints this on startup.
- **No individual-level data can appear.** No address, key, balance or holder
  data reaches this process (ERR E08), and the contract suite asserts that no
  audit response contains one.

---

## 9. Files

| File | Role |
|---|---|
| `src/cah.js` | `audit()`, `auditRegister()`, `consistencyNarrative()`, `processState()`, `cahSummary()` |
| `src/cah-server.js` | the HTTP endpoint (`/audit`, `/schema`, `/health`) |
| `tests/cah-endpoint.mjs` | boots the real server and drives the contract over HTTP |
| `tests/run.mjs` | the trust rule, scope selection, drift semantics, refusal paths, and the surfacing rule |
