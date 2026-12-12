# IP_Lookup — the injection protocol, the output schema, and the enforced fallback

**Status:** implemented. `src/lookup.js` (schema `scalarverse.lookup/1`), CLI
`--lookup`. Artefact: [`examples/lookup.json`](../examples/lookup.json).
Composes: [`UVG`](UVG.md) (the verdict), [`ExE`](ExE.md) (the vectors),
[`STL`](STL.md) (the modes), [`FTX`](FTX.md) (the classes), [`TCA`](TCA.md) (the
contract), and the provenance gate in `findAddress`.

The lookup was the simplest function in the product: an address in, a sample
index out. This layer keeps that function and hangs the whole interpretive stack
off it — without letting the stack change what the lookup **found**.

---

## 1. The protocol

```
address
  │
  ├─ S0  normalise   parseEthAddress() / Bitcoin shape · EIP-55 checksum
  ├─ S1  retrieve    sampleIndexOf() → HIT | MISS | INVALID
  ├─ S2  context     dominantDeficit() + vectorState() + the STL mode + DAM gates
  ├─ S3  verdict     buildUVG() — the cascade, contract first
  ├─ S4  resolve     resolveAction() → one of four ActionTypes
  └─ S5  fallback    fallbackDeclaration() when the lookup or the verdict cannot resolve
```

Retrieval is **step 1 of the pipeline and step 1 of nothing else**. A `MISS`
does not skip the interpretive layers; it runs them anyway and then triggers the
fallback, because "not part of this simulation" is a fact about the sample and
says nothing about who owes the user an answer.

### 1.1 What a HIT is

A `HIT` means *this address is one the current session's population derives*. It
is a **provenance fact**: the session generated that wallet and can re-derive it.
It is **not** a statement about funds, a balance, or a chain.

> `E08` is unchanged by a successful lookup. Finding the star is not finding the
> money. `RetrievalStatus` carries the HIT and `ActionResolution` still refuses
> the funds question — the two layers are different, and the output says so.

The matched scalar **is the private key**, so it never enters the result. The
output carries `scalarHash` (a keccak prefix) and nothing that reconstructs the
scalar: a lookup log is not a key store.

### 1.2 What a MISS is

A `MISS` is scoped to the sample and is **not** evidence about the address:

> the address is not in this session's population of N derived wallet(s) — a miss
> is scoped to the sample and is not a statement about the address

That sentence is the data, not a disclaimer laid over it.

### 1.3 The inverse index (sample-wide `address → star`)

Retrieval (S1) is served by a resumable inverse map over the **sampled
manifold only**. The pipeline has three stages, mirroring the request that
shaped it:

**Ingestion — one secp256k1 pass per point, resumable.**
One `publicKeyPoint(scalar)` per sampled point yields both key families
(ETH `keccak(uncompressed pubkey)[12:]` → 40-char lowercase hex; BTC
`base58check(hash160(compressed pubkey))`), so the whole inverse map costs
one derivation sweep, not two. The compressed key is derived from the
uncompressed one rather than by a second multiplication (§5.1); before that
change this sentence described an intention the code did not yet honour. Two entry points share the incremental,
contiguous prefix `covered`:

- `indexSample` (engine worker message, "Build inverse index · one pass" in
  the panel) — an explicit, chunked full pass: 300 points per chunk with
  yields between chunks (the engine's yieldToLoop in worker-core.js) (the engine stays responsive), progress
  events with `done/total`, and a result carrying throughput
  (`throughputPerSec`), per-family distinct counts and the collision audit.
  Resumable: an already-indexed prefix is never re-derived.
- `findAddress` — the same pass run lazily: 512-point chunks with yields; the
  first lookup pays one derivation sweep and every lookup after it is O(1).
  A full MISS scan also completes the index, so a miss is never charged for
  twice.

**Indexing — two native hash maps, measured.**
`addrIndex = { eth: Map<40-char lowercase hex, sample index>,
               btc: Map<base58check address, sample index>,
               covered, collisions }`

Candidates were benchmarked on a synthetic 200k-entry sample (isolated from
the secp256k1 cost, Node 22):

| layout | build 200k ×2 | hit (from address string) | hit (pre-parsed key) |
|---|---|---|---|
| `Map<string 'family:0x'+hex>` | 271 ms | ~1.22 µs | — |
| `Map<string hex40>` ×2 maps (chosen) | 243 ms | **~188 ns** | **~66 ns** |
| `Map<bigint address>` ×2 | 126 ms | ~483 ns | ~99 ns |
| `Map<bigint tagged>` ×1 | 187 ms | ~496 ns | — |

Engine `Map` is a native hash table; equality is exact, retrieval is expected
O(1), and there is no ordering to exploit — an ordered structure (B-tree /
layered intervals) would only add depth for zero gain on equality lookups, so
it was rejected. `bigint` keys are compact but pay a 160-bit parse per query
and lose on end-to-end latency; the two plain string maps win on both build
and hit cost and keep BTC keys in their already-canonical base58 form.

**Reporting — the coverage metric rides on every answer.**
Every `findAddress` result (HIT **and** MISS) and `indexStatus` carry:

- `covered / n` — indexed fraction of the sampled manifold;
- `distinctEth / distinctBtc` — distinct keys per family (map sizes);
- `collisions` — keys that mapped to two different sample indices: the
  injectivity audit of the deterministic mapping on the sample. The expected
  value is 0 (a collision implies a hash or implementation failure); a
  non-zero value is an integrity finding, not a tuning knob;
- `sampleDensity` — `n / 2^bits` as a float (~1.7e-72 at 2^256): the fraction
  of the keyspace the index can speak about at all.

On a HIT the panel additionally resolves the matched star's Ω components and
percentile (the same `omegaDetail` the inspector renders): the hit re-enters
the audited Ω field rather than standing alone as a raw match. This is the
tie to the Ω validation stack — a successful lookup is a *provenance event
inside the modeled field*, and its report says exactly how much of the space
the field covers.

**Scope, stated once and load-bearing:** the index covers exactly the
session's sampled population — at most 200,000 of 2^256 scalars (~1.7e-72 of
the space). It cannot be extended into the space; enumerating the space is
not an engineering problem. A MISS from a built index is an exact statement
about the sample and nothing about the address. In seeded mode the population
is reproducible, so the index is reproducible too — that is the model
verification property this feature exists for.

### 1.3b Why the index cannot cover the keyspace, and what to do about it

A MISS is the single most common source of confusion in this product, so the
numbers belong in the spec rather than in a conversation.

The forward map is available for every scalar: `scalar → hash → position` is a
pure function, which is why **Locate** answers for any of the 2^256 values.
The reverse map is not available at all, because the forward chain is one-way:

```
scalar ──secp256k1──► point ──keccak256──► address
```

keccak256 cannot be inverted, so "which scalar produced this address?" has
exactly one mechanical answer: derive every candidate and compare. That is
what the inverse index does — over the sample.

| Coverage | Entries | Bytes | Time to build |
|---|---|---|---|
| default sample | 200,000 | ~10 MB | ~2.7 min |
| raised cap | 2,000,000 | ~104 MB | ~27 min |
| whole keyspace | 1.16 × 10^77 | ~3.7 × 10^78 B | ~3.0 × 10^66 years |

The keyspace row is not a performance problem, it is a physics one: at 10^12
bits/gram the table would weigh ~1.5 × 10^34 solar masses. **No system
anywhere holds a complete `address → scalar` table**, and the fact that none
exists is what makes a private key worth anything.

**The practical answer is scoped enumeration, not exhaustive storage.** If you
control a small range, you can enumerate it yourself:

```
node scripts/sweep-range.mjs --from 340282366920938463463374607431768211456 --count 1000000 --out sweep.txt
```

That writes the same two-value format as the in-app export
(`<address> <scalar>`, one per line, no key material beyond the scalar itself —
which *is* the private key).

**The floor is 2^128 and it is a refusal, not a warning.** `--from` must be
≥ 2^128 — the constant is defined in `scripts/sweep-range.mjs`; a range that
begins below it is rejected before a single key is derived, exits 1, and writes
no file. The generator enforces the same floor from the other side: it draws
from `[2^128, 2^bits)`, never `[0, 2^bits)`, so no scalar below 2^128 can be
produced at all — the floor is a property of the distribution, not a filter
applied to its output. The reason the floor is
enforced rather than merely printed:

| Range | Status | Why |
|---|---|---|
| `< 2^32` | **refused** | published puzzle ranges, swept continuously by third parties |
| `< 2^64` | **refused** | brute-forceable; a GPU rig walks it in days |
| `< 2^128` | **refused** | still searchable; the first power of two no existing compute reaches |
| `2^128 … N-1` | allowed | the valid secp256k1 key space |

**The floor moved from 2^64 to 2^128.** 2^64 was never actually out of reach —
a GPU rig covers it in days, so the old floor excluded only what was *already*
trivially found. 2^128 is the first power of two that no existing compute
walks, so the floor now excludes everything that is searchable rather than
everything that has been searched.

**The space selector names the TOP, not the bottom.** Choosing `2^192` draws
from `[2^128, 2^192)`, not `[0, 2^192)`. The bottom is always 2^128, and the
smallest scalar any setting produces is 2^128. For every rung below 2^256 the
maximum is `2^bits − 1`.

**The 2^256 rung is capped at the curve order.** Because `2^255 < N < 2^256`,
that rung is the only one where `2^256` would exceed the key space: a scalar in
`[N, 2^256)` has no point on the curve and is not a private key. The generator
therefore draws `[2^128, N)` and the largest scalar it can produce is `N − 1`,
the largest valid secp256k1 key. The rungs at or below 2^224 are unaffected,
because `2^224 < N`. The difference between the two bounds is about
2^-127.7 of the space — far too small to observe in any sample, which is
exactly why it is excluded by construction rather than left to chance.

The 2^160 rung is the narrowest offered. The 2^96 and 2^128 rungs were
withdrawn when the floor moved, because their whole space lies at or below it —
offering them would have meant offering a setting that can produce nothing.

**The floor binds input, not only generation.** The locate box and the
`deriveOne` message both refuse a scalar below 2^128. This was a real gap: the
generator and the sweep enforced the floor, but `locateScalar` had no lower
check — it clamped only *above* `2^bits` — so typing `454166748` mapped a
29-bit value onto a star and reported "Scalar located in the keyspace". That
answer was about a point that does not exist in this space. The guard lives in
[`../src/population.js`](../src/population.js), alongside the floor constant;
the upper bound is the curve order, for the same reason the draw caps there.

A warning suffices only for an operator who reads warnings. The failure here is
silent: the output file looks like any other, and nothing in it says "these are
already found." The only safe default for a range that cannot hold a safe key
is to refuse it. The upper bound is the curve order `N`, so a range reaching
past `secp256k1 N - 1` is refused too.

Keys derived this way are **sequential**, and sequential is still a pattern
rather than a random draw — the banner says so before it starts, and it is why
the in-app generator draws the full 256-bit space instead.

For scale: a sweep to `2^128` would need 1.77 × 10^31 times the entries a 1 GB
budget holds (that budget is ~19.2 million rows).

Sequential keys are never the output of this system's generator, which draws
the full 256-bit space by design. The sweep exists so the enumeration is
honest and labelled, not so it can be mistaken for the generator.

### 1.4 The stage trace

Every stage is recorded with its status — `OK`, `DEGRADED` (ran with less input),
`SKIPPED` (with a reason). A skipped stage is written down rather than omitted,
because a missing stage reads as a stage that passed. `verifyLookup()` fails an
output whose trace is not exactly `S0,S1,S2,S3,S4`.

---

## 2. The output schema

Three mandatory blocks, one per layer:

| Block | Source | Contents |
|---|---|---|
| `retrievalStatus` | the lookup | `status` (`HIT`/`MISS`/`INVALID`), `hit`, `miss`, `starNumber`, `starIndex`, `sampleSize`, `seed`, `reason` |
| `contextualOverlay` | FTX / ExE / STL | `dominantRiskDomain` (`deficitClass` `D1`–`D5`, `domain`, `members`, `userAction`), `dominantVectorState` (`state`, `slope`, `shear`, `momentum`, `turbulence`, `mode`), `riskQuotient`, `interpretation` |
| `actionResolution` | UVG | `verdictId`, `verdictRank`, `verdictText`, `enforceable`, `mandateFrom`, `mandateSteps`, `actionType`, `whoActs`, `actionWhy`, `reverses` |

Plus `fallback` (when the state cannot resolve), `address` (canonical form,
`derivable`, `scalarHash`), `trace`, `refuses`, `bound`, `admissible`, `errors`.

The JSON Schema is `LOOKUP_SCHEMA` in `src/lookup.js` and is emitted by
`lookupSchema()`; the doc does not restate it, because a restated schema is a
second schema.

### 2.1 The four ActionTypes — derived, never chosen

| ActionType | Who acts | Produced when |
|---|---|---|
| `MONITOR_IDLE` | the system | `LICENSED_ACT` under Mode A — the plan stands, nothing is asked of anyone |
| `AUTOMATE_REMEDY` | the system, inside the named remedy | `COVERED_BREACH`, a covered `MISS`, or `COVERED_UNKNOWN` inside a covered window |
| `MANUAL_INVESTIGATE` | a named person | `GATED_ACT` or `LICENSED_PREPARE` — the evidence licenses action the authority withholds |
| `HALT_OVERSEER` | a body above the operating unit | a fired detector, Mode C, `UNLICENSED`, or an **uncovered** `MISS` |

These are not a menu. `expectedAction()` is the rule table, and `verifyLookup()`
fails any output whose ActionType disagrees with the verdict that produced it.

**A MISS resolves through the contract, never through the sample's trajectory.**
The miss branch runs first: letting a `GATED_ACT` verdict decide what a miss does
would read the sample's risk onto an address it never held.

---

## 3. The Fallback Enforcement Script (FES)

### 3.1 The covered miss — the hard-coded declaration

```
schema                    scalarverse.fm/1
trigger                   lookup:miss
tier                      S2                    (default; read from SERVICE_TIERS)
whoOwes                   owning specialist
windowHours               72
windowStarts              when this output was delivered
remedy                    RE-RUN AND RE-DISPOSE: the directive is re-issued to a
                          named alternate specialist, and the missed window is
                          recorded as a declined directive
automaticCorrectiveAction re-issue the lookup scope and route it to an alternate
                          specialist for a disposition inside the window
entitlement               the user does not have to establish entitlement: the
                          clock started when the output was delivered, and this
                          record is the evidence
mayNotProceedSilently     the fallback delivers a remedy, not a permission
```

`S2` is the default because it is the tier that buys a **disposition**. `S1` is a
weaker and still honest answer — the disclosure is bought and nobody's judgment
is — and the corrective action differs accordingly:

| Tier | Who owes | Clock | Automatic corrective action |
|---|---|---|---|
| `S1` | duty-analyst | 24h | re-issue the output with the miss labelled out-of-sample; record the acknowledgement |
| `S2` | owning specialist | 72h | re-issue the lookup scope and route it to an alternate specialist for a disposition |
| `S3` | oversight-body | 720h | publish the miss as a governed finding and table the population parameters for ratification |

### 3.2 The uncovered miss — the statement that has to be hard-coded

With no service tier there is no clock, no remedy and no named party, and the
output says exactly that:

```
tier                      none
whoOwes                   nobody has been named
windowHours               null
remedy                    none is owed, because no service tier covers this delivery
automaticCorrectiveAction none — no corrective action is automatic without a named tier
entitlement               NOT COVERED — the absence of a named party is the finding
actionType                HALT_OVERSEER
```

**The default responsible party is the sample's producer, never the address's
owner.** A miss is a fact about the sample this session generated, so the party
that owes the answer is the party that produced the sample. Attributing it to the
address would be inventing a holder, which is `N5` and `E08` in one step.

### 3.3 What the fallback may not do

> A `MISS` does not license a strategy, and it does not license a search for the
> address: the corrective action is on the delivery, and the address itself is
> not pursued.

That is the provenance gate that predates this layer, restated where a lookup
would be most tempted to break it.

---

## 4. Verification

| Check | Failure it prevents |
|---|---|
| the trace is exactly `S0…S4` | a stage that silently did not run |
| a `HIT` carries a star number, a `MISS` never does | the two layers disagreeing about what happened |
| a `MISS` carries a fallback with a party, a clock and a remedy | "not part of this simulation" as an answer |
| an uncovered fallback names no party **and says so** | a covered-looking shrug |
| every ActionType equals `expectedAction()` | an enumerator picked rather than derived |
| a `MISS` never resolves to a trajectory step | the sample's risk read onto a foreign address |
| the verdict text passes `refusesFundsQuestion()` | a HIT read as a balance |
| a dominant deficit class carries a risk domain | a class the user cannot act on |
| the vector state is one of five, never a bare null | `REFUSED` collapsed into `CALM` |

---

## 5. CLI

```bash
node src/atf-cli.js --lookup --hit-index 5 --population 16 --seed 7 --tca S2
node src/atf-cli.js --lookup --address 0x1111…1111 --tca S2        # a covered MISS
node src/atf-cli.js --lookup --address 0x1111…1111                 # an uncovered MISS
node src/atf-cli.js --lookup --hit-index 5 --series 0.402,…,0.451  # HIT with the trajectory
node src/atf-cli.js --lookup --hit-index 5 --write > lookup.json   # exit 3 if inadmissible
```

`--hit-index N` looks up star N of the **seeded** sample, so a HIT is
demonstrable without knowing an address in advance and the run is replayable
from its parameters. `--population` and `--seed` are the sample; `--tca`,
`--corpus`, `--state-mu` and `--graph` are forwarded to the layers above.

---

### 5.1 What a first lookup costs

The map layout above is about the *container*. The cost that dominates a first
lookup is the *derivation*: the engine derives an address for every sample
point it walks, and that is a secp256k1 scalar multiplication.

`deriveWallet` computes **two** multiplications — one for the uncompressed key
(the Ethereum address) and one for the compressed key (the Bitcoin P2PKH
address). But the compressed key is not independent information: it is the
x-coordinate of the same point plus the parity byte of y.

```
compressed[0]       = (y & 1) ? 0x03 : 0x02
compressed[1..33]   = uncompressed[1..33]
```

So the second multiplication was pure waste. `addressPairOf(scalar)` derives
both addresses from one multiplication and returns
`{ ethereum, bitcoin }` — byte-identical to `deriveWallet`, asserted in the
suite on 300 scalars because two paths that must agree are exactly the kind
that quietly stop agreeing.

| path | per point | 2,000-point index build |
|---|---|---|
| `deriveWallet` (2 × mul) | 1,272 µs | 2,609 ms |
| `addressPairOf` (1 × mul) | 602 µs | **1,309 ms** |

A worst-case first lookup (target at the end of a 2,000-point population) went
from **2,594 ms to 1,520 ms**. Measured profile of what remains: deleting the
hash-and-serialise work entirely and keeping only the point multiplication
leaves 97% of the time, so there is no further saving available above the
curve — the scan is now one multiplication per point and nothing else.

There is deliberately **no algebraic shortcut** from an address to a sample
index: the index is keyed on a hash of the point, and the sample has no
ordering to exploit (tested — the address list is not correlated with sample
order). Building the map is the only way to invert the mapping, which is why
the incremental, resumable build and the model-independence of addresses (the
index survives `setModel`, only a regeneration invalidates it) are what keep
lookups cheap after the first one.

## 6. Files

| File | Role |
|---|---|
| `src/lookup.js` | `lookup()`, `sampleIndexOf()`, `buildPopulation()`, `dominantDeficit()`, `vectorState()`, `resolveAction()`, `fallbackDeclaration()`, `expectedAction()`, `verifyLookup()`, `lookupBrief()`, `lookupSchema()`, `ACTION_TYPES` |
| `examples/lookup.json` | three protocols over one seeded sample: a covered HIT, a covered MISS, an uncovered MISS |
| `tests/run.mjs` | the protocol order, the HIT/MISS split, all four ActionTypes, the FES in both forms, and the five ways the layers could disagree |
