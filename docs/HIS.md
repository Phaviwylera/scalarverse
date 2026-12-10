# HIS — Human Interface Specification: the mandatory lexicon

**Status:** normative. `src/his.js` (schema `scalarverse.his/1`), verified by
`verifyLexicon()`. CLI: `--his`, `--his --term "<name>"`.

---

## 1. Why a closed lexicon, and not a glossary

A system that reports *"confidence 0.62"* has told a non-expert **nothing**, and
the non-expert will resolve the ambiguity with their own intuition — which is
precisely the faculty the system was built to stop relying on.

So the lexicon is **closed**. Four terms exist, they are used in a mandatory
order, and synonyms are forbidden because every synonym reintroduces the exact
ambiguity the term was coined to remove.

Each term names a **phenomenon the numbers already measure**, in words that
survive being repeated by someone who has not read the specification — and each
is bound to the mechanism that produces it, so the glossary cannot drift from
the code (the same discipline as ERR `E14` and Covenant `M12`).

The lexicon is verified by `verifyLexicon()`, which rejects a term that has lost
its mechanism (*"folklore"*), has no covenant anchor (*"unanchored"*), cites a
register entry that does not exist, or fails to name the misreading it prevents.

---

## 2. The terms

### H01 · Triage Speed

> *How quickly the system can point you at a place worth looking, and how far
> short of "found" that falls.*

| | |
|---|---|
| **Definition** | The rate at which the system converts a ranked keyspace into a short list of points worth a human look. A property of the **ordering**, not of the search. |
| **Why it matters** | Fast triage is not fast discovery. The ordering is quick exactly where the model is already confident — and it cannot be trusted to have found anything new outside that region. |
| **❌ Misread** | Reading Triage Speed as **search coverage** — believing a fast ranking means the space was explored. |
| **✅ Read it as** | A fast ranking is a fast **restatement** of what the model already believes. Its speed is a function of how little it is claiming. |
| **Bounds** | Frozen topology (ERR E01): external data re-weights a fixed family of shapes and cannot create new structure. |
| **Use** | To decide how to spend the next hour of analyst attention. Never to decide that a search is complete. |

*Mechanism:* `src/iroi.js:selectParetoCandidates`, `src/atf.js` · *Covenant:* M06

---

### H02 · Authority Gap

> *The distance between what the system measured and what you are permitted to do
> about it.*

| | |
|---|---|
| **Definition** | The difference between confidence in an **estimate** and support for the **finding** behind it. Reported as a number on every executive view. |
| **Why it matters** | A tight interval feels like permission. The gap is what remains of that feeling once the finding has been audited. Precision is a statement about the measurement; significance is a statement about the divergence; only the second authorises anything. |
| **❌ Misread** | Treating a small gap as clearance, and a large gap as an anomaly to be explained away. |
| **✅ Read it as** | A **large** gap is the normal, healthy state on real data — it means the instrument is separating two things most tools merge. A gap near zero is the suspicious case: it suggests both readings came from the same construction. |
| **Bounds** | Difference between the optimistic proxy score and the rigorous DCQ. The optimistic score is computed but may never set the headline (ERR E03). |
| **Use** | Quote the gap, not the headline. When asked *"how confident are you"*, the answer is the gap and the cap that produced it. |

*Mechanism:* `src/odal.js:runHPA`, `src/odal.js:executiveSummary` · *Covenant:* M01, M03

---

### H03 · Capped Virtue

> *A strong result that the system deliberately refuses to headline, because a
> disqualifying condition outranks it.*

| | |
|---|---|
| **Definition** | Any component score that is genuinely high and still cannot raise the composite, because an independent condition has set a ceiling. The cap is a **sentence**, not a penalty: it names the condition that produced it. |
| **Why it matters** | This is the property that separates a trust instrument from a dashboard. Every competing tool lets its best number carry the headline; a capped virtue is the system declining to be flattered by its own strongest evidence. |
| **❌ Misread** | Treating a cap as a bug to be tuned, or a weighting scheme to be adjusted until the headline improves. |
| **✅ Read it as** | **The cap IS the output.** *"Capped at 35 by an assumption failure"* is a complete and actionable finding — it names the condition to repair, and no configuration will move the ceiling (ERR E06). |
| **Bounds** | Assumptions in question → **0.35** · null hypothesis → **0.30** · unstable mode → **0.45** · underpowered → **0.55** |
| **Use** | Report the cap and its condition as the finding. Never report the uncapped component as though the ceiling were not there. |

*Mechanism:* `src/odal.js:executiveSummary` (caps array, binding = min),
`src/radv.js` (gate conjunction) · *Covenant:* M02, M03, M11

---

### H04 · Zero-Sum Signal

> *A finding whose informational value is real while its economic value is
> exactly the negative of someone else's — and therefore not a finding about
> value at all.*

| | |
|---|---|
| **Definition** | A measured divergence that is genuine as information and neutral as economics. Any transfer it implies has a counterparty whose loss is the mirror of the gain, so the aggregate is unchanged. |
| **Why it matters** | Most apparent opportunities in a keyspace are zero-sum: one holder's discovery is another's exposure. A system that reported these as opportunities would be selling a redistribution and calling it a return. |
| **❌ Misread** | Reading a zero-sum signal as alpha, and sizing to it. |
| **✅ Read it as** | The system does not seek zero-sum signals; it resolves informational debt. The measurement of a divergence is the deliverable. **The process is the profit** — no value is moved, so no counterparty is created. |
| **Bounds** | This is why the system holds no prices, balances, holdings or fills, and why no output is a position size. The zero-sum framing is not merely disclaimed; it is **structurally unavailable**. |
| **Use** | When asked *"who pays for this"*, the answer is *"nobody — nothing was transferred."* A claim that someone does pay is a claim about a different system. |

*Mechanism:* `src/vpc.js:convertToRange`, `src/radv.js:deploymentBrief` ·
*Covenant:* M07, M08

---

## 3. The reading order is mandatory

| Order | Term | Over-use it and you… | Never notice it and you… |
|---|---|---|---|
| 1 | **Triage Speed** | over-search a space already covered | mistake coverage for discovery |
| 2 | **Authority Gap** | over-claim a measurement as a mandate | quote a confidence score as permission |
| 3 | **Capped Virtue** | over-tune a system that is working | hide the one condition worth repairing |
| 4 | **Zero-Sum Signal** | over-spend on a redistribution | sell a transfer as a return |

Misreading compounds in this order, which is why the order exists. A lexicon
readable in any order is a glossary.

---

## 4. Forbidden substitutes

| Do not say | Say | Why |
|---|---|---|
| "confidence" | **Authority Gap** | merges precision with support — the exact conflation H02 exists to separate |
| "guaranteed" | **Capped Virtue** | a guarantee needs an obligor; a cap needs only an arithmetic rule |
| "opportunity" | **Zero-Sum Signal** | implies a counterparty and a transfer; neither exists here |
| "signal strength" | **Triage Speed** | suggests a magnitude that scales with evidence; triage speed is a property of the ordering |
| "accuracy" | **Authority Gap** | accuracy is measured against a truth; this system reports its distance from one |

A ban without a reason invites a synonym, so every row carries one.

---

## 5. Files

| File | Role |
|---|---|
| `src/his.js` | `HIS_TERMS`, `HIS_READING_ORDER`, `HIS_FORBIDDEN_SUBSTITUTES`, `hisBrief()`, `defineTerm()`, `verifyLexicon()` |
| `tests/run.mjs` | every term verified against the mechanism it describes; the caps H03 quotes asserted to be the caps the code actually applies |
| `docs/CAH.md` | the external verification contract that these terms support |
