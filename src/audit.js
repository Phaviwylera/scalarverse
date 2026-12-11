/**
 * Scalarverse — defensive key audit.
 *
 * LOCAL-ONLY auditing of key material the USER ALREADY HOLDS (their own
 * generated or imported scalars / brain-wallet phrases). Flags known weak-key
 * patterns that third-party scanners probe (small scalars, public puzzle
 * ranges, patterned entropy, ASCII-derived bytes) so the user can avoid or
 * migrate them. No network access, no balance checks, nothing transmitted.
 */
import { sha256, keccak_256, toHex, fromHex, scalarToBytes32 } from './hashes.js';
import { deriveWallet } from './derivation.js';
import { N as SECP256K1_N, isWithinKeyRange } from './secp256k1.js';

export const PUZZLE_RANGE = 1n << 32n;   // published puzzle transactions live below 2^32
export const SMALL_RANGE = 1n << 64n;

function hammingWeight256(s) {
  let w = 0;
  let x = s;
  while (x > 0n) {
    if (x & 1n) w++;
    x >>= 1n;
  }
  return w;
}

function hexOf(scalar) {
  return scalar.toString(16).padStart(64, '0');
}

/**
 * Audit a scalar (hex `0x…`/plain hex, or decimal string / BigInt).
 * Returns { scalarHex, bitLength, entropyClass, findings: [{level, code, message}] }.
 * levels: 'critical' (do not use) | 'warn' (migrate if funded) | 'info'.
 */
export function auditScalar(input) {
  const findings = [];
  let s;
  try {
    const raw = String(input).trim();
    if (!raw) throw new Error('empty');
    // Parse STRICTLY. This used to treat any 8+ digit-only string as hex, which
    // is wrong in two directions that both matter:
    //
    //   1. Every hex character is also a decimal digit, so a weak decimal key
    //      such as 2305843009213693951 (2^61−1) parsed as HEX and came back
    //      without its SMALL_SCALAR / low-entropy findings. A key auditor that
    //      silently misreads the key is worse than none.
    //   2. Any BigInt stringifies to digits, so `auditScalar(someValidKey)`
    //      read a 77-digit decimal as a 307-bit HEX value and declared every
    //      generated key OUT_OF_RANGE.
    //
    // The rule is now unambiguous: `0x` means hex, `0b` means binary, and
    // anything else is decimal. Bare hex without a prefix is no longer
    // guessed at — a digit-only string has exactly one safe reading.
    if (typeof input === 'bigint') {
      s = input;
    } else if (/^0x[0-9a-fA-F]+$/i.test(raw)) {
      s = BigInt(raw);
    } else if (/^0b[01]+$/i.test(raw)) {
      s = BigInt(raw);
    } else if (/^[0-9]+$/.test(raw)) {
      s = BigInt(raw);
    } else if (/^[0-9a-fA-F]+$/.test(raw)) {
      // Letters a-f present and no prefix: unmistakably hex, not decimal.
      s = BigInt('0x' + raw);
    } else {
      throw new Error('unparseable');
    }
  } catch (_) {
    return {
      scalarHex: null,
      bitLength: 0,
      entropyClass: 'unparseable',
      findings: [{ level: 'critical', code: 'UNPARSEABLE', message: 'Input is not a valid hex or decimal scalar.' }],
    };
  }

  const bitLength = s === 0n ? 0 : s.toString(2).length;

  if (s <= 0n || s >= SECP256K1_N) {
    findings.push({
      level: 'critical',
      code: 'OUT_OF_RANGE',
      message: 'Scalar is outside the secp256k1 key range [1, n-1] — not a valid key.',
    });
    return { scalarHex: hexOf(s), bitLength, entropyClass: 'invalid', findings };
  }

  if (s < PUZZLE_RANGE) {
    findings.push({
      level: 'critical',
      code: 'PUZZLE_RANGE',
      message: 'Key lies in the published puzzle/small-key range (below 2^32). These are scanned continuously by third parties — any funds on such a key are effectively public.',
    });
  } else if (s < SMALL_RANGE) {
    findings.push({
      level: 'warn',
      code: 'SMALL_SCALAR',
      message: 'Key is below 2^64 — far smaller than a random 256-bit draw. Treat as brute-forceable.',
    });
  }

  const weight = hammingWeight256(s);
  if (weight < 8) {
    findings.push({
      level: 'warn',
      code: 'LOW_BIT_ENTROPY',
      message: 'Key has only ' + weight + ' set bits in 256 — patterned/low entropy, unlikely to come from a secure RNG.',
    });
  }

  const hx = hexOf(s);
  const nibble = hx[0];
  if (hx.split('').every((c) => c === nibble)) {
    findings.push({
      level: 'warn',
      code: 'PATTERNED_NIBBLES',
      message: 'Key is a single repeated nibble (' + nibble + '×64) — trivially guessable.',
    });
  } else if (hx.length >= 16) {
    const period = hx.length % 8 === 0 ? 8 : 4;
    const block = hx.slice(0, period);
    let periodic = true;
    for (let i = period; i < hx.length; i += period) {
      if (hx.slice(i, i + period) !== block) { periodic = false; break; }
    }
    if (periodic) {
      findings.push({
        level: 'warn',
        code: 'PATTERNED_REPEAT',
        message: 'Key repeats a ' + period + '-nibble block across all 64 hex digits — guessable.',
      });
    }
  }

  const bytes = fromHex(hx);
  let printable = 0;
  for (const b of bytes) if (b >= 0x20 && b <= 0x7e) printable++;
  if (printable >= 24) {
    findings.push({
      level: 'warn',
      code: 'ASCII_DERIVED',
      message: 'Key bytes are mostly printable ASCII — likely derived from a phrase or typed by hand rather than a CSPRNG.',
    });
  }

  // pattern recognition — aimed at the defender: flags guessable structure
  findings.push(...findTextPatterns(hx, bytes, printable));

  if (!findings.length) {
    findings.push({
      level: 'info',
      code: 'UNIFORM',
      message: 'No known weak-key patterns. Bit length ' + bitLength + ', Hamming weight ' + weight + '.',
    });
  }

  return {
    scalarHex: hx,
    bitLength,
    entropyClass: findings.some((f) => f.level === 'critical') ? 'invalid'
      : findings.some((f) => f.level === 'warn') ? 'weak' : 'uniform',
    findings,
  };
}

// --- pattern recognition (defensive: flags guessable structure) ----------

const KEYBOARD_WALKS = [
  'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890', '0987654321',
  'poiuytrewq', 'lkjhgfdsa', 'mnbvcxz', 'qwerty', 'asdfgh', 'zxcvbn',
  'qazwsx', 'qweasd', 'asdzxc', '1q2w3e4r', '123456', '654321', 'abcdef',
];

/** Detect guessable structure in a key's hex / ASCII rendering. */
function findTextPatterns(hx, bytes, printable) {
  const findings = [];
  const seen = new Set();

  // sequential hex runs (ascending/descending, length ≥ 6)
  let run = 1;
  for (let i = 1; i < hx.length; i++) {
    const prev = parseInt(hx[i - 1], 16), cur = parseInt(hx[i], 16);
    const asc = prev !== 0xf && prev + 1 === cur;
    const desc = prev !== 0x0 && prev - 1 === cur;
    if (asc || desc) {
      run++;
      if (run === 6 && !seen.has('SEQUENTIAL_RUN')) {
        seen.add('SEQUENTIAL_RUN');
        findings.push({
          level: 'warn',
          code: 'SEQUENTIAL_RUN',
          message: 'Key contains a run of 6+ consecutive hex digits — ordered structure a guesser would try early.',
        });
      }
    } else {
      run = 1;
    }
  }

  // keyboard walks and repeated tokens in the ASCII rendering
  if (printable >= 12) {
    let text = '';
    for (const b of bytes) text += (b >= 0x20 && b <= 0x7e) ? String.fromCharCode(b) : '.';
    const lower = text.toLowerCase();
    for (const w of KEYBOARD_WALKS) {
      if (lower.includes(w) && !seen.has('KEYBOARD_WALK')) {
        seen.add('KEYBOARD_WALK');
        findings.push({
          level: 'warn',
          code: 'KEYBOARD_WALK',
          message: 'Key contains a keyboard walk ("' + w + '") — among the first patterns brute-force tools try.',
        });
      }
    }
    if (/(?:19|20)\d{2}/.test(text) && !seen.has('DATE_LIKE')) {
      seen.add('DATE_LIKE');
      findings.push({
        level: 'warn',
        code: 'DATE_LIKE',
        message: 'Key contains a date-like fragment (19xx/20xx) — dates are heavily enumerated in guess lists.',
      });
    }
    // Repetition only means something for tokens that are ACTUALLY text.
    // `.` stands in for every non-printable byte, so a token like "...." is not
    // repetition — it is the placeholder, and on uniformly random bytes it
    // occurs four or more times about 18% of the time. Matching it flagged
    // one generated key in five as weak, which buries the real findings.
    const isPlaceholder = (t) => /^\.+$/.test(t);
    for (let len = 4; len <= 8; len++) {
      const counts = new Map();
      for (let i = 0; i + len <= lower.length; i++) {
        const tok = lower.slice(i, i + len);
        if (isPlaceholder(tok)) continue;
        counts.set(tok, (counts.get(tok) || 0) + 1);
      }
      let worst = 0, worstTok = '';
      for (const [tok, c] of counts) if (c > worst) { worst = c; worstTok = tok; }
      if (worst >= 4 && !seen.has('REPEATED_TOKEN')) {
        seen.add('REPEATED_TOKEN');
        findings.push({
          level: 'warn',
          code: 'REPEATED_TOKEN',
          message: 'Key repeats the token "' + worstTok + '" ' + worst + ' times — repetition collapses the real search space.',
        });
        break;
      }
    }
  }

  // repeated hex blocks short of full periodicity (e.g. "ab12" × many)
  if (!seen.has('REPEATED_TOKEN')) {
    for (const len of [4, 6, 8]) {
      const counts = new Map();
      for (let i = 0; i + len <= hx.length; i += len) {
        const tok = hx.slice(i, i + len);
        counts.set(tok, (counts.get(tok) || 0) + 1);
      }
      for (const [tok, c] of counts) {
        if (c >= 6) {
          findings.push({
            level: 'warn',
            code: 'REPEATED_TOKEN',
            message: 'Key repeats the hex block "' + tok + '" ' + c + ' times — repetition collapses the real search space.',
          });
          return findings;
        }
      }
    }
  }
  return findings;
}

const COMMON_PHRASE_WORDS = [
  'password', '123456', 'qwerty', 'monkey', 'dragon', 'master', 'secret',
  'admin', 'letmein', 'welcome', 'login', 'iloveyou', 'football', 'sunshine',
  'princess', 'starwars', 'bitcoin', 'crypto', 'wallet', 'private', 'secure',
  'correct', 'horse', 'battery', 'staple', 'love', 'money', 'hello', 'world',
  'pass', 'abcd', 'test', 'god', 'name', 'sun', 'moon', 'shadow', 'ninja',
];

/**
 * Phrase strength metering (defensive): estimates guessability of a
 * user-supplied phrase BEFORE it is ever used as a brain wallet.
 * String-level entropy is reported, but dictionary content is flagged
 * because real crack cost follows the dictionary, not the string.
 */
export function scorePhrase(phrase) {
  const t = String(phrase ?? '');
  const findings = [];
  let charset = 0;
  if (/[a-z]/.test(t)) charset += 26;
  if (/[A-Z]/.test(t)) charset += 26;
  if (/\d/.test(t)) charset += 10;
  if (/[^a-zA-Z0-9]/.test(t)) charset += 33;
  const entropyBits = t.length ? t.length * Math.log2(Math.max(charset, 1)) : 0;

  if (t.length < 12) {
    findings.push({
      level: 'critical',
      code: 'WEAK_PHRASE',
      message: 'Phrase is under 12 characters — treat any derived key as compromised.',
    });
  }
  const words = t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const hits = words.filter((w) => COMMON_PHRASE_WORDS.includes(w));
  if (hits.length) {
    findings.push({
      level: 'warn',
      code: 'COMMON_WORD',
      message: 'Contains common password/brainwallet words (' + hits.join(', ') + ') — real entropy follows the dictionary size, not the string length.',
    });
  }
  if (entropyBits < 40) {
    findings.push({
      level: 'critical',
      code: 'LOW_CHARSET_ENTROPY',
      message: 'Estimated charset entropy is ' + Math.round(entropyBits) + ' bits (< 40) — enumerable by brute force.',
    });
  } else if (entropyBits < 60 && !hits.length) {
    findings.push({
      level: 'warn',
      code: 'LOW_CHARSET_ENTROPY',
      message: 'Estimated charset entropy is ' + Math.round(entropyBits) + ' bits (< 60) — below the safe margin for offline guessing.',
    });
  }
  if (!findings.length) {
    findings.push({
      level: 'info',
      code: 'PHRASE_OK',
      message: 'No obvious guessability patterns. Still: prefer a CSPRNG key over any human-chosen phrase.',
    });
  }
  const score = entropyBits >= 80 && !hits.length && t.length >= 16 ? 'strong'
    : hits.length ? 'weak' // dictionary content dominates real guessability
      : entropyBits >= 60 && !findings.some((f) => f.level === 'critical') ? 'moderate' : 'weak';
  return {
    length: t.length,
    charset,
    entropy_bits: Number(entropyBits.toFixed(1)),
    score,
    findings,
  };
}

const PHRASE_WARNINGS = [
  'Brain-wallet phrases (even long ones) are brute-forced offline at massive scale by third parties.',
  'Treat any address ever funded from a memorable phrase as compromised, no matter how obscure the phrase.',
  'Use keys from a real CSPRNG — this tool exists so you can SEE what a phrase maps to and why it is unsafe.',
];

/**
 * Defensive brain-wallet inspection: show what a user's OWN phrase maps to
 * under the two classical derivations (keccak256 → Ethereum-style key,
 * sha256 → Bitcoin-style key) so they can recognize and avoid/migrate it.
 */
export function derivePhraseKeys(phrase) {
  const enc = new TextEncoder().encode(String(phrase ?? ''));
  const kec = keccak_256(enc);
  const sh = sha256(enc);
  const out = { warnings: PHRASE_WARNINGS, phrase_length: String(phrase ?? '').length };
  out.keccak256 = walletFromKeyBytes(kec);
  out.sha256 = walletFromKeyBytes(sh);
  return out;
}

function walletFromKeyBytes(bytes) {
  const hex = toHex(bytes);
  const scalar = BigInt('0x' + hex);
  if (!isWithinKeyRange(scalar)) {
    return { private_key_hex: hex, error: 'derived scalar out of secp256k1 range' };
  }
  const rec = deriveWallet(scalar);
  return {
    private_key_hex: rec.private_key_hex,
    public_ethereum_address: rec.public_ethereum_address,
    bitcoin_address: rec.bitcoin_address,
    scalar_hash: rec.scalar_hash,
  };
}

/**
 * Audit every key a caller holds and return only the ones that carry a
 * finding. Used by the in-app "scan this session" path and its download.
 *
 * `rows` is [{ index, scalar }] — index is the caller's own label (the star
 * number), scalar a BigInt. Anything already known-valid may be passed; the
 * range checks still run because a caller can hand us anything.
 *
 * An entry is reported when its audit carries at least one finding above
 * 'info'. `uniform` entries are not weak and are never listed — a scan whose
 * output is 200,000 lines of "fine" is a scan nobody reads.
 *
 * Deliberately does NOT derive addresses. The audit is a property of the
 * scalar; adding a secp256k1 derivation per row would make a 200,000-row scan
 * a four-minute job for information the caller did not ask for. The download
 * joins addresses in only for the rows that survive, which is a few hundred at
 * most.
 */
export function scanWeakKeys(rows) {
  if (!Array.isArray(rows)) throw new TypeError('scanWeakKeys: rows must be an array');
  const weak = [];
  const byCode = {};
  for (const row of rows) {
    if (!row || row.scalar === undefined || row.scalar === null) continue;
    const res = auditScalar(row.scalar);
    const findings = res.findings.filter((f) => f.level !== 'info');
    if (!findings.length) continue;
    weak.push({
      index: row.index,
      scalar_hex: res.scalarHex,
      scalar_decimal: typeof row.scalar === 'bigint' ? row.scalar.toString(10) : String(row.scalar),
      bit_length: res.bitLength,
      entropy_class: res.entropyClass,
      findings: findings.map((f) => ({ level: f.level, code: f.code, message: f.message })),
    });
    for (const f of findings) byCode[f.code] = (byCode[f.code] || 0) + 1;
  }
  const critical = weak.filter((w) => w.findings.some((f) => f.level === 'critical')).length;
  return {
    scanned: rows.length,
    flagged: weak.length,
    critical,
    byCode,
    rows: weak,
  };
}

export { deriveWallet, scalarToBytes32 };
