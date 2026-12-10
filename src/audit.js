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
    s = /^0x[0-9a-fA-F]+$/.test(raw) || /^[0-9a-fA-F]{8,}$/.test(raw)
      ? BigInt('0x' + raw.replace(/^0x/i, ''))
      : BigInt(raw);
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

export { deriveWallet, scalarToBytes32 };
