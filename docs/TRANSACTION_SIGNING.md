# Offline Transaction Signing — Provenance-Gated (`src/txsign.js`)

Signs value transfers **from wallets this system generated** to a
user-specified destination, entirely offline. This document is the normative
spec of the mechanism, its provenance gate, and its deliberate limits.

## 1. Provenance gate (the defining constraint)

The signing key is **never an input** of the message contract. The
`signTransfer` engine message carries a **sample index**; the worker
re-derives the scalar from its own population state
(`state.words[index …]`):

```
signTransfer { index, chain, destination, amount, funding details … }
  → d = scalarFromWords(state.words, index)   // worker-internal only
  → sign(d, …)
```

Consequences (by design):

- Only stars from the **session-generated sample** can sign. Keys obtained
  elsewhere — pasted, imported, or derived via "Locate any scalar" — cannot
  enter the signer.
- Indices outside `[0, state.n)` are rejected with an explicit
  `provenance gate` error.
- The private key never crosses the worker boundary and is never displayed
  by this feature.

This is the scope of the readiness-manifest idea: self-custody over keys the
system itself created. A signer for arbitrary imported keys is deliberately
out of scope.

## 2. Offline semantics (no network, by construction)

Like an air-gapped signer, the module performs **no lookups**:

- **No broadcasting** — output is the signed raw transaction as hex; you
  broadcast it with any wallet or public broadcaster.
- **No balance / nonce / UTXO queries** — funding details are user-supplied
  (`nonce`, `maxFeePerGas`, `maxPriorityFeePerGas`, `gasLimit` for Ethereum;
  `prevouts = txid:vout:valueSats` lines and `feeSats` for Bitcoin). This
  also preserves the LIVE_SYNC §7 no-per-wallet-queries boundary in full.

## 3. Cryptographic construction

| piece | implementation |
|---|---|
| curve | secp256k1 (`src/secp256k1.js`) |
| scheme | ECDSA, RFC 6979 deterministic nonces (HMAC-SHA256, `src/hashes.js`) |
| normalization | low-s (`s ≤ n/2`), recovery id tracks the negation |
| verification | `ecdsaVerify` + pubkey recovery (`recoverPublicKey`) |

Tested against published vectors: RFC 4231 HMAC-SHA256 TC1/TC2, base58check
addresses of private keys 1 and 2, and full round-trips
(sign → verify → recover) across keys 1..5.

## 4. Ethereum — EIP-1559 typed transaction (type 0x02)

```
signingHash = keccak256( 0x02 ‖ RLP([chainId, nonce, maxPriorityFeePerGas,
                 maxFeePerGas, gasLimit, to, value, data, accessList]) )
rawTx       = 0x02 ‖ RLP([… same 9 fields …, yParity, r, s])
txid        = keccak256(rawTx)
```

Sender address = `EIP-55(keccak256(x32 ‖ y32))` (64-byte pubkey, no `0x04`
prefix). `recoverEip1559Sender` re-derives the sender from any raw tx of
this form — the test suite asserts it equals the published key-1 address
`0x7E5F4552…395Bdf` for a transaction signed with key 1.

## 5. Bitcoin — P2PKH spend (SIGHASH_ALL)

- Spend model: **sweep** — all supplied prevouts belong to the generated
  wallet; output to the destination, change back to the same wallet.
- Sub-dust change (< 546 sats) is folded into the fee (reported).
- Preimage per input: version 1, that input's scriptSig replaced by the
  prev output's `scriptPubKey` (`OP_DUP OP_HASH160 <h160> OP_EQUALVERIFY
  OP_CHECKSIG`), others empty; outputs as final; locktime 0; `0x01000000`
  appended; double-SHA256.
- scriptSig = `push(DER(r,s) ‖ 0x01) push(compressed_pubkey)`.
- Destination must be a **mainnet P2PKH** address (`1…`, base58check
  verified). Addresses of generated wallets derive via the same path as the
  export protocol (published vectors for keys 1–2 asserted in tests).

## 6. Message contract

```
→ { type:'signTransfer', index, chain,
    ethereum: { destination, amountWei, nonce, maxFeePerGas,
                maxPriorityFeePerGas, gasLimit?, chainId? }
    bitcoin:  { destination, amountSats, feeSats,
                prevouts:[{ txid, vout, valueSats }] } }
← { type:'result', provenance:'session-sample', index, signed:true,
    rawTx, txid, … , broadcast:'not attempted' }
```

## 7. Limits (deliberate)

1. No arbitrary-key signing (see §1). This is the line between self-custody
   and a generic-purpose transfer tool; it is enforced structurally, not by
   policy text.
2. No broadcasting, no chain queries of any kind.
3. Single-key sweep model for Bitcoin (all prevouts are the generated
   wallet's own outputs).
4. Value transfers only — no contract interaction (`data` is empty; the UI
   exposes no calldata input).
