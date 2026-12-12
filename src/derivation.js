/**
 * Scalarverse — wallet derivation layer.
 *
 * Given a scalar (mock private key), derives the standard public addresses:
 *   - Ethereum : keccak256(uncompressed pubkey)[12..32], EIP-55 checksummed
 *   - Bitcoin  : P2PKH — base58check(0x00 || ripemd160(sha256(compressed pubkey)))
 *
 * SIMULATION SCOPE. These are NEW random keys produced by the simulation's
 * scalar draws. This module does not read, scan, or touch existing wallets,
 * does not check balances, and performs no network access. Keys generated
 * here are for research / visualization — never fund them.
 */
import { sha256, keccak_256, ripemd160, toHex, fromHex, concatBytes, scalarToBytes32 } from './hashes.js';
import { getPublicKey, publicKeyPoint, isWithinKeyRange, N } from './secp256k1.js';

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58(bytes) {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  return '1'.repeat(zeros) + out;
}

export function base58check(payload) {
  const checksum = sha256(sha256(payload)).slice(0, 4);
  return base58(concatBytes(payload, checksum));
}

/** EIP-55 checksummed 0x-address from 20 raw bytes. */
export function toChecksumAddress(bytes20) {
  const lower = toHex(bytes20);
  const hash = toHex(keccak_256(new TextEncoder().encode(lower)));
  let out = '0x';
  for (let i = 0; i < lower.length; i++) {
    const c = lower[i];
    out += parseInt(hash[i], 16) >= 8 ? c.toUpperCase() : c;
  }
  return out;
}

/**
 * Parse and validate an Ethereum address, applying EIP-55.
 *
 * EIP-55 encoding carries a checksum in the CASING: keccak256 of the lowercase
 * hex decides which of the forty characters are capitalised. Mixed case is
 * therefore a 1-in-2^40 integrity check that costs nothing to evaluate — and
 * an address typed with a capital in the wrong place is almost certainly a
 * typo, not a stylistic choice.
 *
 * The three outcomes are distinct and must not be collapsed:
 *
 *   all-lower / all-upper  → VALID, but checksum-free. Accepted, and reported
 *                            as unchecked. This is the common case: wallets and
 *                            block explorers frequently paste lowercase.
 *   mixed case, correct    → VALID and checksummed.
 *   mixed case, wrong      → REFUSED. The casing asserts a checksum and that
 *                            assertion is false. Accepting it would silently
 *                            resolve a mistyped address to a different wallet.
 *
 * Returns { ok, errors, bytes, supplied, checksummed, status }.
 */
export function parseEthAddress(addr) {
  const raw = String(addr ?? '').trim();
  const errors = [];
  if (!/^0x[0-9a-fA-F]{40}$/.test(raw)) {
    return {
      ok: false,
      errors: ['address: expected 0x followed by exactly 40 hexadecimal characters'],
      status: 'malformed',
    };
  }
  const body = raw.slice(2);
  const bytes = fromHex(body);
  const canonical = toChecksumAddress(bytes);
  const isLower = body === body.toLowerCase();
  const isUpper = body === body.toUpperCase();

  if (isLower || isUpper) {
    // No checksum was asserted, so none can be contradicted.
    return {
      ok: true,
      errors,
      bytes,
      supplied: raw,
      canonical,
      checksummed: false,
      status: isUpper ? 'uppercase (no checksum asserted)' : 'lowercase (no checksum asserted)',
      reencoded: isLower ? null : 'canonical: ' + canonical,
    };
  }

  if (body === canonical.slice(2)) {
    return { ok: true, errors, bytes, supplied: raw, canonical, checksummed: true, status: 'EIP-55 checksum valid' };
  }

  // Mixed case that does not match: find the offending characters so the
  // message is actionable rather than a flat refusal.
  const want = canonical.slice(2);
  const wrong = [];
  for (let i = 0; i < 40 && wrong.length < 6; i++) {
    if (body[i] !== want[i] && body[i].toLowerCase() === want[i].toLowerCase()) {
      wrong.push({ position: i, supplied: body[i], expected: want[i] });
    }
  }
  errors.push(
    'checksum: mixed-case address does not match its EIP-55 checksum'
    + (wrong.length
      ? ` — position${wrong.length > 1 ? 's' : ''} ${wrong.map((w) => w.position + ' (' + w.supplied + '→' + w.expected + ')').join(', ')}`
      : '')
    + '. A mistyped address usually differs by one character; this is very likely one.',
  );
  return {
    ok: false,
    errors,
    bytes,
    supplied: raw,
    canonical,
    checksummed: false,
    status: 'mixed case with an invalid checksum',
    mismatches: wrong,
  };
}

/** Short deterministic filename hash for a scalar: keccak256(scalar)[0:8] hex. */
export function scalarHash16(scalar) {
  return toHex(keccak_256(scalarToBytes32(scalar)).slice(0, 8));
}

export function scalarHex(scalar, width = 64) {
  return '0x' + scalar.toString(16).padStart(width, '0');
}

/**
 * Ethereum address for a scalar, WITHOUT the Bitcoin branch.
 *
 * `deriveWallet` computes TWO secp256k1 scalar multiplications per wallet —
 * the uncompressed key for Ethereum and the compressed key for the P2PKH
 * address. That is correct when both addresses are wanted, and wasteful when
 * only the Ethereum address is: the extra multiplication is ~48% of the cost
 * (measured 1721 us/wallet vs 889 us/wallet for 1,000 wallets).
 *
 * Anything exporting a bulk Ethereum address list should use this instead.
 * The returned address is byte-identical to `deriveWallet(...).public_ethereum_address`;
 * that equivalence is asserted in the test suite, because two code paths that
 * are supposed to agree are exactly the kind that quietly stop agreeing.
 */
export function ethereumAddressOf(scalar) {
  if (!isWithinKeyRange(scalar)) return null;
  const pubUn = getPublicKey(scalar, false);
  return toChecksumAddress(keccak_256(pubUn.slice(1)).slice(12));
}

/**
 * Both addresses for a scalar from ONE secp256k1 multiplication.
 *
 * The two families need the two public-key encodings, and the old path called
 * `getPublicKey` twice — but the compressed key is not independent: it is the
 * x-coordinate of the same point plus a parity byte taken from y. So the
 * compressed key is a free slice of the uncompressed one:
 *
 *     compressed[0] = (y & 1) ? 0x03 : 0x02
 *     compressed[1..33] = uncompressed[1..33]
 *
 * Measured: 866 us/wallet for the two-multiplication path vs 363 us/wallet for
 * one. The lookup index derives both families for every sample point it
 * touches, so this is the difference between a 2.6 s scan and a 1.1 s one on a
 * 2,000-point population, and proportionally more at larger samples.
 *
 * Byte-identical to deriveWallet(...).public_ethereum_address / .bitcoin_address
 * — asserted in the suite, because two paths that must agree are exactly the
 * kind that quietly stop agreeing.
 */
export function addressPairOf(scalar) {
  if (!isWithinKeyRange(scalar)) return null;
  const pubUn = getPublicKey(scalar, false);
  const pubC = new Uint8Array(33);
  pubC[0] = (pubUn[64] & 1) ? 0x03 : 0x02;
  pubC.set(pubUn.subarray(1, 33), 1);
  const eth = toChecksumAddress(keccak_256(pubUn.slice(1)).slice(12));
  const btc = base58check(concatBytes(new Uint8Array([0x00]), ripemd160(sha256(pubC))));
  return { ethereum: eth, bitcoin: btc };
}

/**
 * Derive the full wallet record for a scalar.
 * Returns fields exactly as the export protocol names them.
 */
export function deriveWallet(scalar) {
  const hex = scalarHex(scalar);
  const hash16 = scalarHash16(scalar);
  if (!isWithinKeyRange(scalar)) {
    return {
      valid: false,
      scalar_value: scalar.toString(10),
      scalar_hex: hex,
      private_key_hex: hex,
      public_ethereum_address: 'INVALID: scalar outside secp256k1 key range [1, n-1]',
      bitcoin_address: 'INVALID: scalar outside secp256k1 key range [1, n-1]',
      scalar_hash: hash16,
    };
  }
  const pubUn = getPublicKey(scalar, false);
  const pubC = getPublicKey(scalar, true);
  const eth = toChecksumAddress(keccak_256(pubUn.slice(1)).slice(12));
  const hash160 = ripemd160(sha256(pubC));
  const btc = base58check(concatBytes(new Uint8Array([0x00]), hash160));
  return {
    valid: true,
    scalar_value: scalar.toString(10),
    scalar_hex: hex,
    private_key_hex: hex,
    public_ethereum_address: eth,
    bitcoin_address: btc,
    scalar_hash: hash16,
    public_key_uncompressed: '0x' + toHex(pubUn),
    public_key_compressed: '0x' + toHex(pubC),
  };
}

export { isWithinKeyRange, N, publicKeyPoint };
