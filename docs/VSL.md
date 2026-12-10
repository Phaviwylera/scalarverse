# VSL — Value Statement Layer, and SNS — Sales Narrative Skeleton

**Status:** implemented. `src/vsl.js` (schemas `scalarverse.vsl/1`, `scalarverse.sns/1`), CLI `--vsl`.
Artefact: [`examples/vsl.json`](../examples/vsl.json).
Under audit: Covenant M12 (`docs/COVENANT.md`) — *every sentence of the narrative names the articles that back it, and a claim no article supports fails the suite.*

---

## 1. Why a value proposition needs a verifier

This is the layer where a rigorous system most often lies. The compression is the
point: three sentences cannot carry fourteen limitations, and the temptation is to
drop the limitations rather than the salesmanship.

So each claim carries **four** things beyond its headline, and `verifyVSL()`
requires all of them:

| Field | Question it answers |
|---|---|
| `because` | which modules and schema ids make this **true** |
| `demonstrate` | which command a sceptic can run before believing it |
| `falsifier` | which assertion in the suite would fail if the claim were **false** |
| `doesNotClaim` | the nearest thing a reader will infer, which is **not on offer** |

A buyer cannot audit a proof. They can ask *"what would break this?"* and get a
file, a function, and a line in the suite — which is the whole point of selling a
process rather than a result.

---

## 2. The three claims

### V1 — Opacity, answered by the KGS

> **Every number arrives with its provenance and its bound.**

> Each output carries the id of the measurement that produced it and the id of the
> limitation that bounds what it may mean, in one queryable graph. An output
> without a bounding edge is rejected before it is published.

- **Because:** `src/kgs.js:buildKGS`, `src/kgs.js:verifyKGS`, `scalarverse.kgs/1`
- **Demonstrate:** `node src/atf-cli.js --kgs --minimal`
- **Falsifier:** a graph whose output has no `boundedBy` edge is still accepted
- **Does not claim:** that the model is simple, or that a number with provenance is
  *correct*. Provenance makes a claim arguable; it does not make it true.

The argument is structural, not rhetorical: **opacity is a provenance problem, and
provenance is a graph.** A system that says "trust this number" and a system that
says "here is the node, walk backwards to the measurement and sideways to the
constraint" are different products.

### V2 — Instability, answered by FTX and DAM

> **The system cannot be talked up, and it cannot act outside its authority.**

> Fourteen limitations are classified by the stage that introduces them, and each
> directive is routed to a named authority that owes a stated duty —
> acknowledgement, disposition, or ratification — with a live governance finding
> suspending automation on the same object.

- **Because:** `src/ftx.js:buildTaxonomy`, `src/dam.js:assignAuthority`, `scalarverse.ftx/1`, `scalarverse.dam/1`
- **Demonstrate:** `node src/atf-cli.js --dam --minimal`
- **Falsifier:** a composite averaged instead of conjoined, or a directive reaching
  an authority whose duty is unstated
- **Does not claim:** that the answer is stable across different questions. The
  window depends on the sample it was cut from, and the system says which sample.

Instability has two sources here, and both are named: an **unclassified ceiling**
(FTX) and an **unowned decision** (DAM). Neither can drift anonymously, because
the first is a class with a stated residual and the second is a role with a clock.

### V3 — Hallucination, answered by FLIP

> **Nothing enters the record by fluency; a rule changes only by measurement.**

> Every derived value cites the generative constraint that produced it, every
> deliberate absence is a node carrying its reason, and a change to a threshold
> requires a bounded proposal, a replay against past decisions, and a dated
> ratification that names what it supersedes.

- **Because:** `src/kgs.js:minimalInstance`, `src/flip.js:replay`, `src/flip.js:verifyRevisions`
- **Demonstrate:** `node src/atf-cli.js --flip --minimal`
- **Falsifier:** a parameter revised without a replay, or outside its declared range
- **Does not claim:** that the system cannot be wrong. It can be wrong about
  placement, it reports the interval that would show it, and the aggregate
  boundary means it has never observed a balance at all.

**Hallucination is assertion without a generative constraint.** Three mechanisms
close it: every output cites its generator, every omission is a node (a missing
key returns nothing, and *nothing* is indistinguishable from an oversight), and
the only route into the record — a parameter change — is bounded, replayed and
signed.

---

## 3. The verb: a warranty, not a guarantee

The brief calls the product *"the guarantee of the process itself"*. The Covenant
forbids the stem (`FORBIDDEN_STEMS` in `src/mc.js`), and the reason is not
squeamishness:

> A guarantee is an unconditional promise with an obligor. This system's whole
> thesis is that its obligations are **conditional and stated**.

What is on offer is a **warranty**: bounded, dated, with a named remedy and a
stated exclusion. That is not a downgrade in the pitch — it is the pitch. It is
the same distinction as the one between a confidence score and an audit, and a
buyer who has been sold the former will recognise the latter.

---

## 4. SNS — two paragraphs, one refusal

```
Every AI system you have bought arrived with a number and an assurance; this one
arrives with the graph that produced the number, the limitation that bounds it,
and the name of the person who must act on it. That is the product: not a better
answer, an answer you can argue with, because each output is a node you can walk
backwards from to the measurement and sideways to the constraint that says what it
may not mean.

The claims are not ours to assert and yours to trust: every limitation is
classified, every decision is routed to an authority that owes a stated duty, and
every change to a rule is replayed against decisions already made — the audit
trail is the delivery mechanism, not a document about it. What we do not offer is
a promise about outcomes: the system resolves informational debt, and its warranty
covers the process rather than the result.
```

Four sentences, ~110 words, each citing the value claims it rests on. The
verifier enforces:

- exactly two paragraphs, ≤ 90 words each, ≤ 170 total
- **every sentence cites at least one value claim** — an uncited sentence is an unbacked claim
- **the refusal is inside the pitch**, not in an annex; remove it and the narrative is rejected
- no word from `FORBIDDEN_STEMS` or `FORBIDDEN_CLAIMS`
- every value claim appears somewhere in the pitch — the layer is being sold, not filed

The last sentence is the one that matters. A pitch that omitted the refusal would
be **shorter, easier, and would not survive the first technical question.**

---

## 5. Verification

| Check | Failure it prevents |
|---|---|
| exactly three claims | a fourth dilutes each of the first three |
| one claim per historical failure | an unanswered failure is the one a buyer asks about first |
| backing paths resolve | the oldest failure in marketing |
| falsifier names an assertion **inside** `assert(...)` | a decorative falsifier |
| `doesNotClaim` present and substantive | leaving the inference to the reader |
| headline ≤ 16 words, claim ≤ 60 | a claim that is an argument |
| no forbidden stem or phrase | promising something no obligor stands behind |
| articles exist in the Covenant | a pitch leaning on an article that is not there |
| SNS refusal present | the thing this repository exists to replace |

The falsifier check has three parsing traps worth recording, because two of them
made the check **lie**:

1. `{12,}` on a greedy class skips a short quoted term (`boundedBy`) and then
   matches from its closing backtick to the next one — the "phrase" spans half a
   sentence.
2. A backtick is also the CLI's flag prefix, so a falsifier naming a command
   yielded flag fragments that appear in the suite: the check **passed while
   verifying nothing**.
3. Searching the whole file for the phrase made the check unfalsifiable — a
   control phrase written *in a test* is itself in the file. It now requires the
   phrase to sit inside an `assert(...)` call, and the negative test assembles its
   ghost phrase at runtime for the same reason.

---

## 6. CLI

```bash
node src/atf-cli.js --vsl            # claims, falsifiers, and the narrative as read aloud
node src/atf-cli.js --vsl --write > vsl.json   # exit 3 on verification failure
```

---

## 7. Files

| File | Role |
|---|---|
| `src/vsl.js` | `FAILURES`, `VSL_CLAIMS`, `SNS`, `buildVSL()`, `verifyVSL()`, `verifySNS()`, `insideAssertion()`, `vslBrief()`, `snsBrief()`, `narrativeText()` |
| `src/mc.js` | the forbidden phrases and stems this layer inherits |
| `examples/vsl.json` | the verified layer |
| `tests/run.mjs` | backing, falsifiers, bounds, the narrative budget, and the refusal |
