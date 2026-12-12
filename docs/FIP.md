# FIP — Framework Instantiation Protocol

Status: implemented (`src/fip.js` protocol, `src/fip-crypto.js` reference
context, `--fip [--template]` CLI flag). Companion: [`ERR.md`](ERR.md) (the
risk register this protocol inherits), [`EDFP.md`](EDFP.md),
[`RADV.md`](RADV.md), [`ODAL.md`](ODAL.md), [`MSE.md`](MSE.md).

FIP is the seam list that makes the engine portable to another asset class —
and the audit that says how much of it you actually get to keep.

---

## 1. What FIP does not do

It does not "automatically update the mapping functions". No code can invent a
projection for a manifold nobody has defined. What is mechanized is the part
that is genuinely mechanical:

1. declare the seams a deployment must fill (`FIP_SEAMS`);
2. refuse to run until every seam is filled and shaped (`validateProfile`);
3. report, per seam, whether it was reused or replaced (`genericityReport`);
4. re-run the falsification suite against the **new asset class's own**
   constraints, so a port cannot silently inherit the old ones
   (`runFalsification`).

---

## 2. The eight seams

| seam | kind | shipped implementation | why |
|---|---|---|---|
| `project` | **REPLACE** | `keyspace.js:pointFromScalar` | every downstream quantity is a property of this geometry |
| `sample` | **REPLACE** | `population.js:randomScalars` | a different domain has a different support and a different notion of "random member" |
| `probe` | adapter | `probes.js:generateProbes` | the sparsity search is metric-only; the *acceptance test* encodes the density model |
| `fusion` | **REPLACE** | `edfp.js:fuseLocality` | the stream set is economic; the exponent form must be re-derived, not assumed |
| `field` | reuse | `mse.js:computeOmega` | domain-free: a density calculation over ℝ³ |
| `decision` | reuse | `arbiter.js:arbitrate` | thresholds are numeric and named; re-tuning is configuration |
| `aggregate` | reuse | `odal.js`, `radv.js` | pure arithmetic over the state — and every caveat ports with it |
| `falsify` | reuse | `fip.js:runFalsification` | "can this framework fail?" is domain-independent |

**Measured on the reference profile: 5 of 8 reuse, 3 replace (63%).** That
number is the honest answer to "minimal re-specification". A port that claims
less is claiming something the code contradicts.

`validateProfile()` enforces the non-obvious rule that makes the table real:

> A seam whose shipped implementation is domain-specific **cannot** be declared
> `reuse`. Marking `project` as reusable is refused with a message.

That is the claim a port is most tempted to make, because it is the one that
would make the work look small.

---

## 3. The template

`buildTemplate()` emits a complete, failing profile — failing on purpose, so it
cannot be mistaken for a finished port:

```jsonc
{
  "schema": "scalarverse.fip/1",
  "id": "new-asset",
  "name": "Unnamed asset class",
  "version": "0.1.0",
  "seams": {
    "project":  { "implement": "replace", "note": "" },   // must be filled
    "sample":   { "implement": "replace", "note": "" },   // must be filled
    "probe":    { "implement": "reuse",   "note": "src/probes.js:generateProbes" },
    "fusion":   { "implement": "replace", "note": "" },   // must be filled
    "field":    { "implement": "reuse",   "note": "src/mse.js:computeOmega" },
    "decision": { "implement": "reuse",   "note": "src/arbiter.js:arbitrate" },
    "aggregate":{ "implement": "reuse",   "note": "src/odal.js + src/radv.js" },
    "falsify":  { "implement": "reuse",   "note": "src/fip.js:runFalsification" }
  },
  "constraints": {
    "minN": 400,
    "maxN": 200000,
    "localityMean": [0.15, 0.75],
    "omegaRange": [0.05, 0.95],
    "resampleTolerance": 0.05,
    "injectionFraction": 0.03,
    "minEffectWidths": 1.0,
    "minCIRise": 0.01
  },
  "fusion": { "streams": [], "gamma": 0.5, "contrast": 1.2, "rationale": "" },
  "carriedRisks": []
}
```

Every constraint is **re-declared**, never inherited: a port that keeps the
crypto thresholds has not been tested, it has been decorated.

---

## 4. The falsification suite

Nine checks. None may be skipped by an applicability rule — a port that can
excuse a check has not been falsified.

| id | claim | severity |
|---|---|---|
| `F1-project-determinism` | `project(scalar)` returns the same point every call | critical |
| `F1b-sample-determinism` | same seed ⇒ same population | critical |
| `F2-locality-bounds` | LI ∈ (0,1], mean inside the declared window, no NaN | critical |
| `F3-omega-range` | Ω strictly inside its window and not a constant field | critical |
| `F4-resample-invariance` | two disjoint draws at the same N agree on Ω | critical |
| `F5-boundary-sensitivity` | boundary probes beat an equal-mass interior null by ≥1 CI width | critical |
| `F6-ci-monotonicity` | 4× the sample raises the CI level | high |
| `F7-fusion-neutral` | a neutral observation is a no-op | high |
| `F8-degenerate-refusal` | a sub-minimum population throws instead of scoring | high |

Each reports what it **measured**, not a boolean.

### What the suite caught on its own reference implementation

Running it against the shipped framework failed three checks. None was a
protocol bug; all three were real, and all three changed the code:

1. **`F1b` — the population source was unseeded.** `randomScalars(n, bits)`
   drew from the CSPRNG, so the same call twice produced different universes
   and no run could be re-derived from its parameters. A `seed` argument was
   added, and `sample(n, seed)` is now a function of its arguments.

   The scheme behind that argument was xorshift32, which was the wrong choice
   and has since been replaced. Xorshift32 is **linear over GF(2)**: 32
   consecutive outputs determine the state, and therefore every past and
   future draw, by solving a 32×32 linear system. It also coerced the seed
   with `>>> 0`, so the mock universe had at most **2^32** distinct
   instantiations and `seed 0` and `seed 4294967296` were literally the same
   universe. F1b only asked for *determinism*, so it passed a generator that
   was not cryptographically sound.

   Seeded runs now default to **HMAC-SHA256 counter mode** (`hmac-ctr-sha256`),
   the PRF construction HKDF-Expand uses, with a 32-bit block counter. It is
   non-linear (predicting output requires breaking HMAC) and absorbs the seed
   at full precision, so seeds differing only above bit 32 are distinct. The
   canon in `examples/` was cut from xorshift32 and is still reproduced — but
   only when a caller asks for `{ scheme: 'legacy' }` explicitly, which is what
   the export scripts and the canon pin now do. The default and the legacy
   stream are pinned apart by tests, so neither can change silently.
2. **`F5` — the interior null was an artefact.** It jittered existing points by
   1e-3, creating near-duplicates: `r_k` collapsed, locality saturated, entropy
   fell, and the "null" moved Ω by as much as the probes did for an unrelated
   reason. The null now draws fresh mass from the model's own distribution.
   The effect went from **−0.19 widths (wrong sign)** to **+1.85 widths**.
3. **`F4` — the check was measuring the wrong thing.** The first version
   asserted that adding interior filler leaves Ω unchanged; it failed by 0.13
   on the reference profile. Ω is not invariant to *N*. It was replaced with
   invariance to the *draw* at fixed N (measured |Δ| = 0.005), which is a
   property the field genuinely has.

A falsification suite that fails on its own reference implementation is either
broken or doing its job. In this case it found an unseeded RNG, an artefactual
null control, and one badly posed question.

### Also found: a void push-out degeneracy

`pointFromScalar`'s void push-out reused `u[1..3]` as its fallback direction
when a point landed within 1e-5 of a void centre. On the retail-foam branch
those uniforms *are* the coordinates, so a point poking outward along `+u`
received a direction parallel to its own offset, collapsing the direction to
zero and leaving it at the centre it was meant to be pushed out of. The
fallback now uses an unused independent lane. This is a 1-in-10¹⁰ path, which
is exactly why it survived four releases — and exactly the kind of thing a
portability audit is for.

---

## 5. Refusal semantics

```
validateProfile errors   → REFUSED at the seam check   (no suite runs)
any critical failure     → REFUSED: <ids>              (no instantiation)
high-severity failure    → CONDITIONAL
all pass, above floor    → INSTANTIATED
```

`instantiate()` never returns a partial run with a quiet warning. A throwing
context yields failed verdicts marked `threw: true` — never an escaping
exception, and never a silent skip.

---

## 6. Verification matrix

| check | where |
|---|---|
| reference profile validates; 8 seams; 3 domain-specific | `tests/run.mjs` |
| missing seam, missing note, inherited constraints, empty streams refused | `tests/run.mjs` |
| marking `project` reusable is refused | `tests/run.mjs` |
| template fails validation until filled | `tests/run.mjs` |
| 5/8 genericity, floor enforced, rewrite flagged | `tests/run.mjs` |
| sabotaged field refused and named | `tests/run.mjs` |
| unseeded sampler caught by F1b | `tests/run.mjs` |
| throwing context yields verdicts, not a crash | `tests/run.mjs` |
| tightening new constraints tightens the verdict | `tests/run.mjs` |
| reference profile instantiates end to end | `--fip` CLI |

Totals: **1462 assertions**.
