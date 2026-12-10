/**
 * Scalarverse — secp256k1 public-key derivation.
 *
 * Minimal BigInt implementation of scalar multiplication on secp256k1
 * (the curve used by Bitcoin and Ethereum), in Jacobian coordinates with
 * Solinas fast reduction (P = 2^256 - 2^32 - 977) and a cached 4-bit
 * window table for the generator.
 *
 * This module DERIVES PUBLIC KEYS FROM SCALARS ONLY: it never signs,
 * never touches existing wallets, and performs no network access.
 *
 *   y^2 = x^3 + 7  over  Fp
 *
 * Validated in tests/ against published test vectors and consistency
 * checks (curve equation, group order boundaries, serialization).
 */

export const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
export const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
export const GX = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
export const GY = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;

const MASK256 = (1n << 256n) - 1n;
const C = 0x1000003d1n; // 2^256 mod P

/** Fast reduction mod P (Solinas): replaces BigInt division in the hot path. */
function red(x) {
  if (x < 0n) {
    const r = red(-x);
    return r === 0n ? 0n : P - r;
  }
  while (x >> 256n) x = (x & MASK256) + (x >> 256n) * C;
  while (x >= P) x -= P;
  return x;
}

function modInv(a) {
  a = red(a);
  if (a === 0n) throw new Error('inverse of 0');
  let [old_r, r] = [a, P];
  let [old_s, s] = [1n, 0n];
  while (r !== 0n) {
    const q = old_r / r;
    [old_r, r] = [r, old_r - q * r];
    [old_s, s] = [s, old_s - q * s];
  }
  return red(old_s);
}

/** Jacobian point: affine x = X/Z^2, y = Y/Z^3. Infinity = Z 0. */
const INF = () => ({ X: 0n, Y: 1n, Z: 0n });

function doubleJ(p) {
  if (p.Z === 0n || p.Y === 0n) return INF();
  const A = red(p.X * p.X);
  const B = red(p.Y * p.Y);
  const C4 = red(B * B);
  const D = red(4n * red(p.X * B)); // 4*X*Y^2
  const M = red(3n * A);
  const X3 = red(M * M - 2n * D);
  const Y3 = red(M * (D - X3) - 8n * C4);
  const Z3 = red(2n * p.Y * p.Z);
  return { X: X3, Y: Y3, Z: Z3 };
}

function addJ(p, q) {
  if (p.Z === 0n) return q;
  if (q.Z === 0n) return p;
  const Z1Z1 = red(p.Z * p.Z);
  const Z2Z2 = red(q.Z * q.Z);
  const U1 = red(p.X * Z2Z2);
  const U2 = red(q.X * Z1Z1);
  const S1 = red(red(p.Y * q.Z) * Z2Z2);
  const S2 = red(red(q.Y * p.Z) * Z1Z1);
  const H = red(U2 - U1);
  const R = red(S2 - S1);
  if (H === 0n) {
    if (R === 0n) return doubleJ(p);
    return INF();
  }
  const HH = red(H * H);
  const HHH = red(HH * H);
  const V = red(U1 * HH);
  const X3 = red(R * R - HHH - 2n * V);
  const Y3 = red(R * (V - X3) - S1 * HHH);
  const Z3 = red(red(H * p.Z) * q.Z);
  return { X: X3, Y: Y3, Z: Z3 };
}

function toAffine(p) {
  if (p.Z === 0n) return null;
  const zInv = modInv(p.Z);
  const zInv2 = red(zInv * zInv);
  const zInv3 = red(zInv2 * zInv);
  return { x: red(p.X * zInv2), y: red(p.Y * zInv3) };
}

// cached window table T[i] = i*G (Jacobian), built once
let TABLE = null;
function table() {
  if (TABLE) return TABLE;
  const T = [INF(), { X: GX, Y: GY, Z: 1n }];
  for (let i = 2; i < 16; i++) T.push(addJ(T[i - 1], T[1]));
  TABLE = T;
  return T;
}

/** k * G in Jacobian coordinates (4-bit fixed window). */
function scalarMulBase(k) {
  k = ((k % N) + N) % N;
  if (k === 0n) return INF();
  const T = table();
  let acc = INF();
  const nib = k.toString(16); // hex digits, MSB first
  for (let i = 0; i < nib.length; i++) {
    acc = doubleJ(acc);
    acc = doubleJ(acc);
    acc = doubleJ(acc);
    acc = doubleJ(acc);
    const d = parseInt(nib[i], 16);
    if (d) acc = addJ(acc, T[d]);
  }
  return acc;
}

/** A scalar is a valid secp256k1 key iff 1 <= k < N. */
export function isWithinKeyRange(k) {
  return typeof k === 'bigint' && k >= 1n && k < N;
}

/** Affine public-key point {x, y} for a scalar, or null if out of range. */
export function publicKeyPoint(k) {
  if (!isWithinKeyRange(k)) return null;
  return toAffine(scalarMulBase(k));
}

function bytes32(v) {
  const out = new Uint8Array(32);
  let x = v;
  for (let i = 31; i >= 0; i--) { out[i] = Number(x & 0xffn); x >>= 8n; }
  return out;
}

/**
 * Serialized public key.
 * compressed: 33 bytes (0x02/0x03 || x) — used for Bitcoin addresses.
 * uncompressed: 65 bytes (0x04 || x || y) — used for Ethereum addresses.
 */
export function getPublicKey(k, compressed = true) {
  const pt = publicKeyPoint(k);
  if (!pt) return null;
  const x = bytes32(pt.x);
  if (compressed) {
    const out = new Uint8Array(33);
    out[0] = (pt.y & 1n) === 1n ? 0x03 : 0x02;
    out.set(x, 1);
    return out;
  }
  const out = new Uint8Array(65);
  out[0] = 0x04;
  out.set(x, 1);
  out.set(bytes32(pt.y), 33);
  return out;
}

/** Curve membership check y^2 = x^3 + 7 (mod p) — used in tests. */
export function isOnCurve(x, y) {
  return red(y * y) === red(red(x * x) * x + 7n);
}
