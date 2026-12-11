# HFPS — High-Fidelity Proving Subsystem (simulation-internal)

**Status:** implemented. Engine worker message `hfps`
([`../src/worker-core.js`](../src/worker-core.js)), module
[`../src/hfps.js`](../src/hfps.js), renderer-visible as "Prove & package
top-10 · HFPS". Consumes the [`SNR_Max`](SNR.md) ranking; produces the
Target Manifest.

**What it is.** The extraction layer over the ranked top-K: it *proves*
every ranked tuple end-to-end, then packages the top M = 10 into an
operational artefact — the translation of an ontological finding into a
staged, validated record set. What it is **not** is load-bearing: see §7.

---

## 1. Sequence (over the top K)

For **each** ranked tuple `(index, scalar_hex, public_address_hex,
snr_max)` the complete derivation chain is re-executed and compared
field-by-field against the tuple:

```
Scalar ──► Public Key ──► Public Address
         (uncompressed + compressed, secp256k1)
         keccak256(pubUn[1..]) → EIP-55 address   (Ethereum)
         base58check(0x00 ‖ ripemd160(sha256(pubC))) (Bitcoin)
```

Checks per tuple (all must pass; the first failure aborts the extract — a
manifest of unproven rows is not a manifest):

| check | meaning |
|---|---|
| `scalar_parse`, `range` | hex parses; `1 ≤ k < secp256k1 n` |
| `provenance` | O(1): the session's word buffer derives this exact scalar at this index — no foreign key can enter |
| `derivation`, `scalar_roundtrip` | `deriveWallet` succeeds and reproduces `scalar_hex` |
| `address_match` | re-derived EIP-55 address equals the tuple's `public_address_hex` |
| `pubkey_shape` | 65-byte uncompressed (128 hex) + 33-byte compressed (66 hex) |
| `lookup_s0` | `lookup.js` S0: `parseEthAddress` normalises and EIP-55-validates the address |
| `lookup_s1` | `lookup.js` S1: `sampleIndexOf` retrieves it (HIT) from the population it belongs to |

When the worker's inverse index is built, an additional cross-check runs:
every manifest address must resolve in `addrIndex.eth` to the same sample
index, or the extract throws (`inverse-index integrity failure`).
Otherwise the manifest records `inverse_index: skipped`.

## 2. Selection — `S_Act` and `Threshold_Critical`

The packaging set is not "the top M" but the **activation set**

```
S_Act = { i : snr_max(i) > Threshold_Critical }   capped at M = 10
```

where `Threshold_Critical` is defined **empirically** as the average
`SNR_Max` of the Aggregate Chain Statistics baseline:

```
Threshold_Critical = mean(S over the aggregate-conditioned null ensemble)
                     ÷ mean(N over the session population)
```

The numerator is the baseline's own average signal — `hashes.js` output
randomized against the aggregates (§1's HMAC null); the denominator is
the noise floor derived from the aggregate-mapped density field ℳ. A
candidate must be strictly louder than that baseline to enter `S_Act`.
The threshold, its definition, and the baseline terms are recorded in
the manifest's `selection` block; if no candidate exceeds it, `S_Act` is
empty (`count: 0`) — never silently backfilled. For the canonical run
the threshold sits near 5×10³ while the top candidates are ≈5–7×10¹², so
all top-10 clear it by nine orders of magnitude.

## 3. Actionable metadata — the Target Manifest

For each member of `S_Act` (ordered strictly: `SNR_Max` descending, ties
by index ascending), one row in schema
`scalarverse.hfps-target-manifest/1` with the four mandated fields:

```
rank · index
scalar_hex            the primary input
public_address_hex    the derived address
private_key_hex       the derived output (≡ scalar_hex; present as its
                      own field because this is the field the signing
                      path consumes)
snr_max               the rationale
```

plus `signal` / `noise`, the full `validation` attestation (checks +
public keys + bitcoin address), a `signing_hook` descriptor (§4), and an
**unsigned** `simulated_transfer_template` (placeholder recipient/value,
`signed: false`, "Do not broadcast" — parity with the readiness
manifest). The document also carries `params` (K checked, M, SNR
estimator parameters), `aggregate_conditioning`, and the validation
summary.

Artefact: in-app **Prove & package top-10 · HFPS** downloads
`Scalarverse_Target_Manifest.json`; the canonical seeded run is
[`../examples/hfps-target-manifest.json`](../examples/hfps-target-manifest.json)
(regenerate: `node scripts/export-hfps-manifest.mjs`).

## 4. Integration — the lever, and where its hinge sits

`HFPS.extract(TopK)` is the module interface. The worker message `hfps`
feeds it the stored ranking (`state.snr`, written by `snrMax`,
invalidated by the next `generate`/`reproject`) with an O(1) `scalarAt`
provenance probe over the session's word buffer.

Each row's `signing_hook` names the **existing** execution path:

```
signing_hook = {
  worker_message: 'signTransfer',          // the ONLY signing entry point
  index,                                   // provenance key
  signers: { ethereum: 'txsign.signEip1559', bitcoin: 'txsign.signP2pkh' },
  requires: [ session-sample provenance, operator-supplied destination
              and value, explicit confirmation (ATF gates) ],
}
```

So the manifest is one hop from a signed transaction — and that one hop
is exactly the gate the system has always required: `signTransfer`
re-derives the key from the session sample (a pasted or foreign private
key can never enter), takes the destination and value from the operator,
and the transfer flows keep their own ATF gates (SIH support, CI,
shrinkage, explicit click). **HFPS does not add a signing path, does
not relax `signTransfer`, and never signs or broadcasts itself.**

## 5. Complexity and failure modes

O(K) derivations for validation (one point-multiply per tuple; K = 100 ≈
0.1 s), O(M) rows packaged. Deterministic for a given (ranking, sample):
same `snrMax` output → identical manifest rows. Failure modes: no
population → throws; no stored ranking → throws (`run snrMax first`);
any tuple failing any check → throws with the failing check names;
inverse-index mismatch → throws. Out-of-range scalars (expected count
≈ 0) fail `range` and abort rather than being silently dropped.

## 6. Scope

Every scalar was generated by this session's sampler; the system cannot
rank, prove, or stage a key it did not create. No balances are queried,
no third-party key material is accepted, nothing is broadcast. The
manifest's private keys are **the session's own random draws** — never
fund them, never treat the ranking as a statement about any address
outside the sample.

## 7. Non-goals (load-bearing)

- **Not an action trigger.** SNR_Max ranks; HFPS proves and packages;
  only the gated `signTransfer` + ATF flow executes. The manifest is a
  staging artefact — "prepare" means *validate and serialize*, not
  *deploy*.
- **Not external intervention.** There is no path from this subsystem to
  a key the session did not generate: `provenance` is checked for every
  tuple before packaging. The "external driver" hypothesis that motivates
  SNR_Max remains a hypothesis about the model, not a licence about the
  world (docs/SNR.md §6).
- **Not a balance claim.** A proven tuple means "this sample derives
  this address" — the same fact a `lookup` HIT reports, and no other
  (docs/LOOKUP.md: finding the star is not finding the money).
- **Not an ungated signer.** Any future change that would let the
  manifest sign without the provenance gate, the operator-supplied
  destination/value, or explicit confirmation is out of contract here.
