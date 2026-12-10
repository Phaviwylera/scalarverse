/**
 * Scalarverse — hash primitives.
 * Thin wrapper over the vendored, audited @noble/hashes library (MIT):
 * sha256 (FIPS 180), keccak_256 (Ethereum), ripemd160 (Bitcoin hash160).
 */

export { sha256 } from '../vendor/noble/hashes/sha2.js';
export { keccak_256 } from '../vendor/noble/hashes/sha3.js';
export { ripemd160 } from '../vendor/noble/hashes/legacy.js';

export function toHex(bytes) {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

export function fromHex(hex) {
  const h = hex.startsWith('0x') ? hex.slice(2) : hex;
  const out = new Uint8Array(h.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
  return out;
}

export function concatBytes(...arrays) {
  let len = 0;
  for (const a of arrays) len += a.length;
  const out = new Uint8Array(len);
  let at = 0;
  for (const a of arrays) { out.set(a, at); at += a.length; }
  return out;
}

/** Big-endian 32-byte encoding of a BigInt scalar. */
export function scalarToBytes32(s) {
  let h = s.toString(16).padStart(64, '0');
  return fromHex(h);
}
