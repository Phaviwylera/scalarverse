/**
 * Scalarverse — hash primitives.
 * Thin wrapper over the vendored, audited @noble/hashes library (MIT):
 * sha256 (FIPS 180), keccak_256 (Ethereum), ripemd160 (Bitcoin hash160).
 */

export { sha256 } from '../vendor/noble/hashes/sha2.js';
export { keccak_256 } from '../vendor/noble/hashes/sha3.js';
export { ripemd160 } from '../vendor/noble/hashes/legacy.js';
import { sha256 } from '../vendor/noble/hashes/sha2.js';

/** HMAC-SHA256 (RFC 2104). */
export function hmacSha256(key, ...msgs) {
  const block = 64;
  let k = key;
  if (k.length > block) k = sha256(k);
  const K = new Uint8Array(block);
  K.set(k);
  const ipad = new Uint8Array(block), opad = new Uint8Array(block);
  for (let i = 0; i < block; i++) {
    ipad[i] = K[i] ^ 0x36;
    opad[i] = K[i] ^ 0x5c;
  }
  const inner = sha256(concatBytes(ipad, ...msgs));
  return sha256(concatBytes(opad, inner));
}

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
