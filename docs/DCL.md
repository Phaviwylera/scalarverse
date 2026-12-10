# DCL — Deployment Checklist

Status: implemented (`src/dcl.js`, `--dcl` CLI flag, template dumps).
Companion: [`INTEGRATION_MANIFESTO.md`](INTEGRATION_MANIFESTO.md) (the
executive case), [`FIP.md`](FIP.md), [`ERR.md`](ERR.md).

This is the production handover gate: twelve checks in five phases, executable,
failing closed.

```bash
node src/atf-cli.js --dcl
```

```
[NO-GO] 3 blocking check(s) uncleared: D10, D11, D12
```

Readiness is boolean. There is no score, no percentage, and no "mostly ready" —
a deployment that clears every item except one produces numbers nobody can
attribute, which is the failure this project spent six releases learning to
avoid.

---

## 1. The checklist

### Phase 1 — bootstrap

| # | item | blocking | what it verifies |
|---|---|---|---|
| **D01** | Population source is seeded | yes | two calls with the same seed agree. *This was a live bug until FIP check F1b found it: `randomScalars` drew from the CSPRNG, so no run was re-derivable.* |
| **D02** | FIP profile validates and its seams are declared | yes | the profile names what this deployment replaced. An undeclared seam is an unattributed assumption. |
| **D03** | Genericity is above the floor | yes | a profile that replaced everything shares a vocabulary with this framework, not its behaviour. |

### Phase 2 — configuration

| # | item | blocking | what it verifies |
|---|---|---|---|
| **D05** | Mode damping at or above reference | yes | `switchAfter ≥ 2`, `minDwell ≥ 3`, `oscillationLimit ≤ 2` within `≥ 12` cycles. Loosening these makes the lock unreachable. |
| **D06** | Stream contract enforced at the boundary | yes | a wallet-bearing payload is refused with a message, not dropped. |
| **D07** | Availability floor and caps at reference | yes | `minAvailability ≥ 0.25`, `0 < hpaGate < 1`, `deploy > stage`, `weightCap < 1`. A relaxed protection no longer means what the register says. |

### Phase 3 — verification

| # | item | blocking | what it verifies |
|---|---|---|---|
| **D04** | Falsification suite passes on this asset class | yes | nine checks against the deployment's own constraints. Skipping it inherits the claims without the tests. |
| **D08** | End-to-end run is reproducible | yes | two identical command lines produce identical output. Absence of a replay probe **also fails** — no evidence is not a pass. |

### Phase 4 — handover

| # | item | blocking | what it verifies |
|---|---|---|---|
| **D09** | Risk register citations resolve | yes | the register still describes code that exists. |
| **D10** | Manual ERR audit recorded | yes, **manual** | a named person acknowledged every critical entry. The check verifies that acknowledgement happened, **not that it was correct**. |
| **D11** | Shadow runs completed | yes, **manual** | three runs, each with a band predicted *before* the run. The check verifies the ordering, not the judgement. |

### Phase 5 — authorisation

| # | item | blocking | what it verifies |
|---|---|---|---|
| **D12** | No deployment authority is claimed | yes | the receiving team recorded, in writing, that this system is triage and not advice. |

---

## 2. Why two items are manual

D10 and D11 cannot be automated, and pretending otherwise would be the most
dangerous thing a checklist could do — a machine cannot verify that a human
understood a limitation.

What *can* be automated is whether the artifact exists, is attributable, and is
complete. So the checks require:

- an `auditor` field with a real name (an unnamed acknowledgement is nobody's);
- an `audited_at` that parses;
- every **critical** entry in `acknowledged` (missing one is a block);
- for shadow runs: at least three, each with **both** `expectedBand` and
  `observedBand`.

A non-critical entry left out of `residualsAccepted` does not block; it raises a
warning naming what was not explicitly accepted. The distinction is deliberate:
critical entries are liabilities that must be signed for, and the rest are
trade-offs an operator may accept by omission.

---

## 3. The handover procedure

```bash
# 1. produce the artifacts to be signed
node src/atf-cli.js --audit-template  > audit.json
node src/atf-cli.js --shadow-template > shadow.json

# 2. fill them in — this is where a human does the work
#    audit.json:  auditor, audited_at, acknowledged[], residualsAccepted[]
#    shadow.json: runs[] with expectedBand recorded BEFORE each run

# 3. run the gate
node src/atf-cli.js --dcl \
  --audit-file   audit.json \
  --shadow-file  shadow.json \
  --acceptance   "This system is a triage ordering over its own state; it is not financial advice and carries no deployment authority."
```

Expected on success:

```
GO — 12/12 checks cleared. The first RADV may be trusted as triage, not as authority.
```

The templates ship with visible placeholders (`«name or role…»`) so an
unfilled artifact cannot be mistaken for a completed one.

---

## 4. Failure modes of the checklist itself

A gate is only as good as its refusal behaviour, so:

- **A throwing check is a failed check.** The predicate is wrapped; an exception
  produces `pass: false` with `measured: "check threw: …"`. It never skips, and
  it never crashes the gate.
- **Absence is not a pass.** No replay probe, no audit file, no shadow record —
  each fails. The default state of an unconfigured deployment is NO-GO.
- **Templates are pre-listed, not pre-filled.** `auditTemplate()` pre-populates
  every critical ID and every residual ID so that omission is a deliberate act
  rather than an oversight, while the auditor name and notes stay visibly
  unfilled.
- **Blocks carry their measurement.** A block reports the reason *and* the
  measured detail (which entries, which values), so the maintenance team is not
  guessing at what to fix.

---

## 5. Verification matrix

| check | where |
|---|---|
| bare deployment is NO-GO on exactly the three manual items | `tests/run.mjs` |
| no partial-credit language in any verdict | `tests/run.mjs` |
| full artifact set reaches GO; GO still withholds authority | `tests/run.mjs` |
| every item reports a measurement | `tests/run.mjs` |
| unseeded sampler, invalid profile, rewrite-as-port each block | `tests/run.mjs` |
| acceptance statement claiming authority blocks | `tests/run.mjs` |
| incomplete audit blocks and names the missing entries | `tests/run.mjs` |
| unnamed auditor blocks | `tests/run.mjs` |
| shadow runs without pre-registration block; fewer than three block | `tests/run.mjs` |
| non-reproducible replay blocks; **absent replay blocks** | `tests/run.mjs` |
| stale register blocks the handover | `tests/run.mjs` |
| a throwing check fails rather than skipping | `tests/run.mjs` |
| phases partition the checklist exactly | `tests/run.mjs` |
| template dumps contain only JSON (safe to redirect) | CLI |

Totals: **1498 assertions**, **SMOKE TEST PASSED**.
