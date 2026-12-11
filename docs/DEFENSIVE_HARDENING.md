# Defensive Hardening — Weak-Key Risk Classes (for key-holders)

**Audience and scope.** This brief exists to help people who hold keys stay
safe. It describes, at the class level, which kinds of keys get compromised
in practice and how to avoid them. It deliberately contains **no target
lists, no ranked candidates, and no crack-budget tables** — those belong to
attack operations, and Scalarverse does not produce them.

## 1. The risk model

An attacker who obtains your public address cannot derive your private key
(the EC discrete-log problem holds). What attackers actually do is exploit
**guessable keys**: they enumerate candidate private keys and check whether
the corresponding address holds value. Your defense is simply to hold a key
that no enumeration will ever reach.

## 2. Weak-key classes that get swept in practice

| class | why it fails | typical exposure |
|---|---|---|
| **Small scalars** (e.g. below 2³²) | enumerated exhaustively by well-resourced parties; the long-running public "puzzle" transactions are the visible example | minutes to hours |
| **Brain wallets** (memorable phrases hashed into a key) | attackers enumerate dictionaries, quotes, song lyrics, and combinations — the phrase *space*, not the character space | seconds to hours after funding |
| **Patterned keys** (repeats, keyboard walks, sequential runs, dates) | every guess list starts with these | seconds |
| **Reused / published keys** | once a key appears anywhere (repo, screenshot, backup leak) it is assumed compromised | immediate |
| **ASCII-derived keys** ("typed by hand") | human choice is far more predictable than a CSPRNG draw | fast |

The common thread: **real crack cost follows the guesser's dictionary, not
your string's length.** `correct horse battery staple` is ~28 characters and
still among the first candidates any attacker tries.

## 3. Mitigations

1. **Use a CSPRNG-generated key** — 256 uniform random bits (what this
   engine's generated wallets are). Nothing memorable, nothing meaningful.
2. **Never use brain wallets** for anything you intend to fund. If you have,
   treat any funded derived address as already compromised and move the
   funds.
3. **Audit before you fund** — Scalarverse's defensive audit
   (`src/audit.js`) checks a key or phrase for every class in §2 and explains
   each finding in plain language.
4. **Prefer offline/hardware signing** for anything of value; keep key
   material out of screenshots, exports you share, and cloud backups.
5. **Don't reuse** keys across contexts; don't derive "test" and "real" keys
   from the same phrase.

## 4. How the Scalarverse audit maps to this brief

| audit code | risk class (§2) |
|---|---|
| `PUZZLE_RANGE` / `SMALL_SCALAR` | small scalars |
| `COMMON_WORD` / `LOW_CHARSET_ENTROPY` / `WEAK_PHRASE` | brain wallets |
| `PATTERNED_NIBBLES` / `PATTERNED_REPEAT` / `SEQUENTIAL_RUN` / `KEYBOARD_WALK` / `REPEATED_TOKEN` / `DATE_LIKE` | patterned keys |
| `ASCII_DERIVED` | ASCII/hand-typed keys |
| `OUT_OF_RANGE` / `UNPARSEABLE` | invalid input |

`scorePhrase` adds phrase-strength metering (length, charset entropy,
dictionary content) so a phrase can be judged **before** it is ever hashed
into a key.

### 4.1 Scanning this session's own sample

**Scan this universe for weak keys** runs the same audit over every scalar the
session generated, and lists only the rows that carry a finding. On the
canonical 200,000-key sample at 256 bits that is 255 rows (0.13%), all
`warn`-level: 250 `SEQUENTIAL_RUN` (a run of six ascending hex digits, e.g.
`…1121234c…`), 4 `ASCII_DERIVED`, 1 `REPEATED_TOKEN`. Zero `critical`.

That rate is the point. A uniformly random draw **should** be almost entirely
clean, so a scan that flags a fifth of the sample is a broken scanner, not a
weak sample — which is exactly what it did before the placeholder bug was
fixed (§6). Two downloads come out of the scan:

| file | contents |
|---|---|
| `Scalarverse_WeakKeys_<n>.txt` | `<address> <scalar>`, one line per flagged key — the same two-field shape as the main address export |
| `Scalarverse_WeakKeyReport_<n>.json` | the full report: what was scanned, the per-code tally, and every flagged key **with its findings** |

The findings travel with the keys because a list of weak keys without the
reason is not actionable: the reader needs to know whether to discard the key
or merely be careful with it.

**Nothing here is a search.** The scan audits scalars the session already
generated; it does not enumerate the keyspace, rank candidates, or look at
anyone else's keys. It reports which of *its own* random draws happen to carry
a pattern — the §5 boundary is unchanged.

## 4.2 The nonce self-audit — auditing the holder, not the keyspace

Sections 1–4 ask *"is this key weak?"* That question is inherently about a
space: to answer it for a key you do not hold, you would have to search.
**The nonce self-audit inverts the direction.** It accepts material only the
*owner* can supply — their own past signatures — and answers *"is your signer
leaking?"* No enumeration is involved, no address is targeted, and the output
is useful only to the person who pasted the input. That is the transition this
project is making: from a **risk ranker** that grades keys in the abstract, to
a **personal security consultant** that diagnoses a specific holder's signer.

### Why this is the honest form of the same knowledge

Nonce reuse is the single most lethal ECDSA defect, and it is also the rare one
that is *purely defender-side*: detection requires only the victim's own
signatures, and the "attack" is arithmetic that the victim can run on
themselves to learn whether they are exposed. Handing a holder that arithmetic
is a net subtraction from attacker capability — a key caught leaking gets
rotated, and a signer caught reusing gets fixed.

The covenant in §5 is unchanged, and the module is written to enforce it in
code, not just in prose:

- **No keyspace, no ranking.** The audit imports only the curve. A test asserts
  the import list and calls no scanning function.
- **No key material out.** A successful recovery yields the private key
  internally, and it is discarded. The result object carries a *verdict*, the
  offending line numbers, and a boolean — never `d`, never `k`. Tests assert
  the recovered scalar appears nowhere in the serialized result.
- **No third party.** Signatures are read from the paste box and audited in the
  browser. There is no fetch, no upload, and no server to send them to.

### What it can and cannot tell you

| finding | meaning | action |
|---|---|---|
| `LEAK` / `LEAK-CONFIRMED` | two signatures share a nonce; the key is recoverable | rotate, move funds, fix the signer |
| `LEAK-CLAIM-MISMATCH` | a key is recoverable, but not the one you supplied | your signatures are not all from one key |
| `INCONSISTENT` | repeated `r`, but the recovered candidate does not verify | the input is corrupt or fabricated — not a compromise |
| `SUSPECT` | repeated `r` with the same message hash, but the rows differ and no nonce is recoverable | treat the signer as defective |
| `REPEATED-IDENTICAL` | the same signature pasted twice, or its `+s/-s` twin | expected from a deterministic signer; not a bug |
| `CLEAN` | no repeated `r` **in this set** | *no reuse found* — not a guarantee of safety |

The last row is the one that matters. **Absence of reuse is not absence of
leakage.** A nonce that is biased, short, or predictable leaves no trace
whatsoever in `(r, s, z)`; extracting a key from that requires lattice
analysis over many signatures, which this tool does not do. The old verdict
said "no reuse-based leak in this set", which a reader hears as "you are
fine". The verdict now says in as many words that it is *not* a clean bill of
health and names the attack it cannot see.

### Ownership proof uses the public key

Earlier the tool invited the user to paste their **private key** to "confirm
the match". That taught the worst habit in this entire document. The recovered
scalar is enough to *derive* the public key, so the comparison can be done with
the public key alone: compressed `02/03…`, uncompressed `04…`, and raw `x||y`
are all accepted. A bare scalar still works so old pastes do not break, but the
copy now says plainly: never paste a private key into a web page, including
this one.

## 4.3 Three defects found while hardening the self-audit (fixed)

All three made the auditor give a confidently **wrong** answer — the same
failure class as §6.

**The ownership check was decorative.** `auditNonces` parsed the user's key,
built the point, and then never compared it to anything; the "verified" flag
only asked whether `d·G` existed, which is true for every recovered `d`. A
**wrong** key therefore reported `verifiedSelfConsistent: true`. The check is
now a real one — the recovered scalar must reproduce the claimed public key —
and a mismatch is reported as `LEAK-CLAIM-MISMATCH` instead of a confirmation.

**The ±s retry was dead code.** `recoverFromPair` returned the first candidate
landing in `[1, n)`, and a wrong-sign candidate is also almost always in range,
so the `-s` branch effectively never ran. Signatures normalised to low-s then
failed to verify. The function now returns *all* candidates and the caller
selects the one that reproduces the signatures.

**Malformed input invented a signature.** The parser reduced `r` and `s` mod n,
so `r = n + 5` silently became `r = 5`. Feeding that alongside an honest
signature with `r = 5` produced a **false LEAK alarm** — the tool would tell
someone to move funds because of a typo. Out-of-range values are now refused
with the line number.

A fourth issue was in the classification rather than the math: an unverified
candidate (which cannot arise from genuine signatures) was being reported as a
leak. It is now `INCONSISTENT`, and the tool says the *input* is suspect
rather than asserting the key is broken.

## 5. What this tool is not

The audit exists to protect key-holders. It is not a keyspace scanner, not a
candidate ranker, and not a "return on effort" calculator — those turn a
defensive instrument into an attack plan, and Scalarverse will not do that.

## 6. Two defects found while building the scan (fixed)

Both were in `src/audit.js`, and both made the auditor give a wrong answer —
the worst failure mode a defensive tool has.

**The parser guessed hex.** Any string of 8+ characters that happened to be
digit-only was read as hex. Every hex character is also a decimal digit, so
this was wrong in both directions:

- `auditScalar(validKey)` — every BigInt stringifies to digits — read a
  77-digit decimal as a **307-bit hex** value and declared *every generated
  key* `OUT_OF_RANGE`. A 200,000-key sample audited 200,000 for 200,000.
- A pasted weak decimal key such as `2305843009213693951` (2^61−1) was read as
  hex and came back **without** its `SMALL_SCALAR` warning.

The rule is now unambiguous: `0x` means hex, `0b` binary, anything else
decimal; bare hex is accepted only when it contains a letter a–f. The same key
given as BigInt, `0x`-hex and decimal again audits identically, and the suite
pins all three.

**The placeholder counted as repetition.** In the ASCII rendering `.` stands
for a non-printable byte. The repeated-token check matched `"...."` — four
consecutive placeholders — which on uniform random bytes occurs about 18% of
the time. It flagged **18.5%** of a purely random sample as weak, burying the
real findings under noise. Excluding placeholder tokens brings that to
**0.13%**; a test pins the rate below 2% so the regression cannot come back
silently, and a mutation check confirms the guard is what holds it there.
