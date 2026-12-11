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
