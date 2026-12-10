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

## 5. What this tool is not

The audit exists to protect key-holders. It is not a keyspace scanner, not a
candidate ranker, and not a "return on effort" calculator — those turn a
defensive instrument into an attack plan, and Scalarverse will not do that.
