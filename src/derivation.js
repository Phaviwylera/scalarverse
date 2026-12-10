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

/** Short deterministic filename hash for a scalar: keccak256(scalar)[0:8] hex. */
export function scalarHash16(scalar) {
  return toHex(keccak_256(scalarToBytes32(scalar)).slice(0, 8));
}

export function scalarHex(scalar, width = 64) {
  return '0x' + scalar.toString(16).padStart(width, '0');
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
