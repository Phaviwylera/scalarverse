# SVD — the informational-pressure diagnostic (simulation-internal)

> **Decommissioned (2026-12-11).** Superseded as the system's primary
> selection criterion by **[`SNR.md`](SNR.md)** (SNR_Max, engine message
> `snrMax`) — SVD was judged too structurally conservative: it correlated
> two derived fields inside the model but never measured a star against
> the aggregate-conditioned expectation of its own hash structure. The
> `svd` engine message has been removed; this document is retained for
> provenance. Its **non-goals (§3) remain binding** on the successor —
> see `docs/SNR.md` §6.

**Status:** implemented. Engine worker message `svd` (`src/worker-core.js`),
renderer-visible as "Locate structural-friction star · SVD". Shared field:
[`../src/density.js`](../src/density.js). Composes with [`MSE`](MSE.md)
(Ω field) — nothing here exists without the Ω entropy component.

**Name.** "System Vulnerability Density" is the operator-facing name of the
diagnostic; it is *not* Singular Value Decomposition, and it is not a
vulnerability assessment of anything real. See "Non-goals" below — they are
part of the spec, not a footnote.

---

## 1. What it computes

Per sampled star `i` (the manifold is the session's sample, never the raw
2^256 space):

1. **Field stress** `FS(i) = |∇ℳ(p_i)|` — the magnitude of the gradient of
   the analytic population-density field ℳ (the same weighted Gaussian-hub /
   void-mixture the sampler draws from and the nebula/foam/cage visualize),
   computed by central differences (`h = 1e-3`) of `densityAt`. The quantum
   foam in `field.js` is 14,000 seeded-random decorative particles carrying
   no per-star data, so it cannot serve as the stress term; the analytic
   field can, and it is the same field on both sides of the renderer/worker
   boundary because both import `density.js`.
2. **Entropy deviation** `ΔH(i) = entropy(i) − median(entropy)`, where
   `entropy` is the per-point Ω entropy component from `computeOmega`
   (normalized local Shannon entropy of 𝒟 over the Ω grid's 27-cell
   neighbourhood). Signed — the correlation needs co-movement, not magnitude.
3. **Local coupling** `r(i)` — the Pearson correlation between `FS` and `ΔH`
   over the 27-cell Ω-grid neighbourhood of `i` (bins `B = 16`, the same
   `buildGrid` the Ω field uses). Cells neighbourhood totals with fewer than
   12 stars (`MIN_NEIGHBOURS`) give `r(i) := 0`.
4. **The answer** — `argmax_i r(i)`: the star of maximum positive coupling.
   The result also carries `argmax |r(i)|` (`maxAbsIndex`) for polarity
   completeness and a sorted top-5.

Output: `{ index, correlation, maxAbsIndex, maxAbsCorrelation, stress,
entropyDeviation, entropy, density, neighbourhoodMin, gridBins,
medianEntropy, top[5], elapsedMs }`.
Deterministic for a given sample (seeded populations reproduce it exactly).

## 2. What it returns — and what it never returns

It returns the **index** of one sampled star and the diagnostic quantities
around it. The *inspector* then derives the star's identity through the
normal selection path (which is how every star in the app discloses its
record — this simulation's standing design). The `svd` message itself
carries **no key material and no addresses**: no `private_key_hex`, no
`bitcoin_address`, no `scalar_hex`. Nothing in this feature is wired to
`signTransfer` or to any ATF mandate; signing still requires the provenance
gate and an explicit user confirmation, unchanged.

## 3. Non-goals (load-bearing)

- **Not a vulnerability.** Every star is a uniformly random 256-bit scalar.
  "Structural friction" is a property of the model's density gradient and
  entropy field — it is not a measure of key strength, address hygiene,
  balance, or exploitability, and cannot be: those quantities do not exist
  in this system (balances are never queried; `Live Sync` ingests aggregate
  chain statistics only).
- **Not a selection rule for action.** The output is for inspection and
  analysis of the model's math. Any transfer flow that exists in the app
  (ATF mandates) uses its own gates — SIH support, CI, shrinkage, an
  explicit click — none of which this diagnostic feeds.
- **Not a density of the keyspace.** The sample is ≤ 200,000 of 2^256
  (~1.7e-72). `argmax` over the sample is not a prediction about anything
  outside it.
- **Not SVD the linear algebra.** The acronym is retained only as the
  user-facing name; no matrices, no decomposition.

## 4. Complexity and failure modes

O(n) point passes plus O(n · 27) neighbourhood accumulation; six
`densityAt` calls per point for the gradient (≈ 24M `exp` at n = 200k,
~0.3–0.5 s, chunked with yields). Deterministic: same sample → same
`r` field → same argmax. If Ω is absent the message throws before
computing; if a neighbourhood has < 12 stars, `r := 0` there rather than a
meaningless correlation of a handful of points.
