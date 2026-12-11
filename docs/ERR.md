# ERR — Epistemic Risk Register

Status: implemented (`src/err.js`, `--err` CLI flag). Companion:
[`FIP.md`](FIP.md) (the portability protocol that consumes it),
[`EDFP.md`](EDFP.md), [`RADV.md`](RADV.md), [`ODAL.md`](ODAL.md),
[`ARBITER.md`](ARBITER.md), [`IROI.md`](IROI.md).

Every limitation this project found, in one table, with the control that exists
and the trade-off the control costs. This is the operator's playbook and the
honest answer to "what does this thing not do".

---

## 1. Schema

```jsonc
{
  "id": "E01",
  "limitation": "...",          // what it is
  "manifestation": "...",       // how it shows up in the output
  "control": "...",             // the system fix
  "controlKind": "hard-gate | cap | disclosure | structural",
  "residual": "...",            // what the control does NOT fix
  "operationalImpact": "...",   // the business trade-off
  "severity": "critical | high | medium | low",
  "evidence": "file.js:mechanism, docs/X.md §N",
  "detectedBy": "field or verdict the operator can check"
}
```

Three design rules, enforced by `validateEntry()`:

1. **A limitation without a control is not an entry, it is a complaint.**
2. **A control without a residual is a sales pitch.** Every control states what
   it does not fix.
3. **A residual without an operational impact cannot be ranked.**

`controlKind` is not decoration — it says how the control behaves when reached:

| kind | behaviour | count |
|---|---|---|
| `hard-gate` | refuses to produce output | 6 |
| `cap` | bounds a number | 2 |
| `disclosure` | labels output but does not stop it | 4 |
| `structural` | the design removes the failure | 3 |

**Disclosure-only controls are the ones to watch.** They are live limitations
where the operator *is* the control, and the register says so in its standing
note rather than implying every risk is handled.

---

## 2. The register

Ranked by severity, then id.

### E01 · Frozen topology (LI constraint) — **critical**

- **Manifestation** — external data re-weights a fixed family of cluster shapes
  but cannot create new structure in it. RWD is therefore always a
  re-weighting: "the world weights the interior differently", never "there is a
  new boundary here".
- **Control** (`disclosure`) — T_Eco re-exponentiation: signals enter as
  `LI^(1+γ(J−½))` rather than as a multiplier, so they can reorder points
  instead of only rescaling them. Reordering is measured and reported per run.
- **Residual** — reordering the interior is not discovering structure. Cluster
  centers stay anchored in `adapter.js:applyAggregates`.
- **Impact** — *triage speed vs. authority*: fast ranking, no discovery.
- **Detected by** — `fusion.scalars.reordered`; failure mode `FROZEN_TOPOLOGY`.

### E02 · DCQ arithmetic ceiling — **critical**

- **Manifestation** — the faithful DCQ is structurally low: typical terms 0.50 /
  0.03–0.07 / 0.99 / 0.70 → geometric mean 0.30–0.55. It cannot reach the top
  band on a genuine sample.
- **Control** (`cap`) — geometric mean instead of a raw product (0.024, a brick),
  plus explicit disqualifying caps.
- **Residual** — still dominated by the power term, which is small by
  construction on uniform draws.
- **Impact** — the dashboard is honest at the cost of almost never reading "go".

### E08 · Aggregate-only boundary — **critical**

- **Manifestation** — the system cannot see individual wallets, balances or
  holders. This is not a measurement limit; it is a design contract.
- **Control** (`hard-gate`) — payload fields named `address`/`wallet`/`balance`/
  `privateKey` are refused at the boundary with a message; every narrative says
  no address is identified.
- **Residual** — structure below the aggregate scale is invisible, and the
  framework cannot claim to have seen it.
- **Impact** — defensible, and blind by construction to individual-level
  phenomena.

### E03 · HPA optimism — **high**

- **Manifestation** — the optimistic proxy reads the CI, which is high at any
  workable sample size (0.98–0.995 on every run).
- **Control** (`hard-gate`) — computed and shown, but may not set the headline;
  the override is declined when the rigorous band disagrees, and the *gap* is
  promoted to the executive signal.
- **Residual** — the gap becomes a number an operator can chase.
- **Impact** — removes a class of false confidence, at the cost of explaining
  every time why the impressive number is not the important one.

### E04 · Residual statistic degeneracy — **high**

- **Manifestation** — the mean per-point residual is ~1e-4 by construction while
  its naive SE reports p < 1e-6.
- **Control** (`structural`) — a permutation-anchored z-score whose null
  re-anchors the same kernel at random points.
- **Residual** — the null tests *location*, not mechanism; a spuriously
  correlated signal reads as significant.
- **Impact** — needs 200 null draws per run; harder to explain than a formula.

### E05 · Direction sign inversion — **high**

- **Manifestation** — as specified, RADV maximizes *alignment* — the least
  informative direction the fusion reports.
- **Control** (`disclosure`) — the convention is declared on every vector, and
  `rwdSign:"information"` flips it.
- **Residual** — the default still points at confirmation; an operator who does
  not read `signNote` gets the wrong sign for the project's own thesis.
- **Impact** — fidelity to the specification, at the cost of a default that
  contradicts the stated purpose.

### E06 · Weight dialing as a licence — **high**

- **Manifestation** — adjustable weights on a linear sum let one term swallow
  the others.
- **Control** (`hard-gate`) — shares of one unit, 70% cap by water-filling, and
  gates: no weighting yields DEPLOY on an unendorsed run.
- **Residual** — weights still change ordering within the allowed range, so two
  operators rank the same run differently. Legitimately.
- **Impact** — the operator cannot override the evidence, and cannot fully
  control the headline either.

### E12 · Executive-layer over-simplification — **high**

- **Manifestation** — one number discards the four factors behind it; a reader
  who never opens the breakdown trusts an abstraction they cannot audit.
- **Control** (`disclosure`) — every summary carries its terms, caps, band and
  four scope exclusions, across the worker boundary and into the UI.
- **Residual** — disclosure is not comprehension; the exclusions can be
  scrolled past.
- **Impact** — usable by a decision-maker who will not read Ω; misleading to
  one who reads only the first line.

### E07 · Unobserved is not calm — **medium**

- **Manifestation** — a missing stream treated as zero reads as a quiet market.
- **Control** (`hard-gate`) — below 25% stream weight the fusion is declined
  with a reason; absent streams are reported as "absent, not zero".
- **Residual** — a fusion at exactly 25% proceeds on a third of the evidence
  with only a warning.
- **Impact** — prevents the most common silent failure in data pipelines, at the
  cost of refusing to run on thin feeds.

### E09 · Confidence is not actionability — **medium**

- **Manifestation** — a deviation can be real and too small, or real and uniform.
- **Control** (`hard-gate`) — actionability is significant ∧ material ∧
  reordered, conjoined with the DCQ band.
- **Residual** — the 0.01-LI materiality threshold is a judgement calibrated on
  this manifold, not a law.
- **Impact** — the measured run is 3σ, material, and still refused. Most runs
  end in "no".

### E10 · Mode oscillation — **medium**

- **Manifestation** — switching modes on small fluctuations makes the
  recommendation depend on when it was asked.
- **Control** (`cap`) — damped switching: two agreeing cycles, minimum dwell, and
  an oscillation detector (2 switches in 12 cycles) that locks and demands
  calibration.
- **Residual** — locking is a refusal to decide, not a decision.
- **Impact** — stability at the cost of responsiveness on genuine regime change.

### E11 · Power-law fit unsoundness — **medium**

- **Manifestation** — β can be estimated with the wrong sign on small or
  saturated sweeps, making the cost model prescribe the wrong test.
- **Control** (`hard-gate`) — the law gate: R² threshold plus a monotonicity
  check before POWER-LAW mode may be adopted.
- **Residual** — can reject a true law on a noisy sample, biasing toward IROI.
- **Impact** — fewer wrong prescriptions, occasionally ignoring a true scaling.

### E13 · Portability is not automatic — **medium**

- **Manifestation** — a new asset class needs a new projection, population and
  external transform; constants are not enough.
- **Control** (`structural`) — FIP: eight seams, a validation gate, a genericity
  report, and the falsification suite re-run on new constraints.
- **Residual** — 5 of 8 seams reuse; `project`, `sample` and `fusion` must be
  written.
- **Impact** — a port is a project, and the register says so before it starts.

### E14 · Register staleness — **low**

- **Manifestation** — a register that drifts from the code becomes a document of
  what was once true, and an operator trusts it.
- **Control** (`structural`) — every entry cites file and mechanism;
  `verifyRegister()` fails the suite if a citation no longer resolves.
- **Residual** — a citation check proves the file exists, not that the prose
  still describes it.
- **Impact** — the playbook cannot silently rot at the file level; semantics
  still need a human.

### E15 · Proxy inversion (SNR ranks against modelled wealth) — **high**

- **Manifestation** — the brief behind the Possession Confidence Index assumes
  SNR_Max rises with wealth. Measured on the shipped model it **falls**:
  ρ(SNR_Max, modelled wealth) = **−0.26** over the full sample (three seeds).
  SNR divides by Var ℳ and ℳ is monotone in modelled wealth, so the metric
  selects the *quietest* cells while the wealth law rewards the *densest* ones —
  the canonical top-100 is 100% retail foam. The inversion is carried entirely
  by `N` (ρ(N, wealth) = +0.26) while the hash-structure signal is orthogonal to
  wealth (ρ(S, wealth) = −0.01), and every top-100 row sits on the noise floor,
  so the ranking there is a monotone transform of `S`. A monotone increasing
  function of SNR_Max would be a decreasing function of the only wealth axis the
  model owns ([`PCI.md`](PCI.md) §2).
- **Control** (`disclosure`) — PCI **measures** the bridge and lets the measured
  sign change the formula: a positive sign admits the rank as a factor; a
  non-positive sign holds it **inert**, so PCI varies only with the population
  shape and the spatial mode. The inversion is named on every result (M07).
- **Residual** — making a metric honest about an inverted proxy does not repair
  the proxy. SNR_Max still ranks density quietness, not accumulation; any
  revision of its noise term is a separate, measured, ratified change
  ([`FLIP.md`](FLIP.md)).
- **Impact** — the index reports **one** PCI value for a cohort the ranking
  cannot discriminate (the canonical top-100 collapses to a single value)
  instead of manufacturing a spurious spread. It reads as a weak result and is
  a true one.

---

## 3. Summary

```
15 known limitations: 3 critical, 6 high, 5 medium, 1 low.
6 are hard gates that refuse to produce output;
4 are disclosures that label it without stopping it.
```

Standing note: **every entry carries a residual. Where a residual is
disclosure-only, the limitation is still live and the operator is the control.**

---

## 4. Verification matrix

| check | where |
|---|---|
| every entry fully specified; residual and impact non-empty | `tests/run.mjs` |
| severity ordering in ranked output | `tests/run.mjs` |
| duplicate ids rejected | `tests/run.mjs` |
| citation to a deleted file caught as stale | `tests/run.mjs` |
| limitation without a control rejected | `tests/run.mjs` |
| summary counts controls, not just risks | `tests/run.mjs` |
| frozen topology, DCQ ceiling, aggregate boundary all present | `tests/run.mjs` |
| proxy inversion measured, named, and gated (E15) | `--pci`; `tests/run.mjs` |
| full register renders from the CLI with citation check | `--err` |
