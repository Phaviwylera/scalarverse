/**
 * Scalarverse — offline transaction signing (provenance-gated).
 *
 * Signs value transfers FROM wallets this system generated (the sampled
 * population whose scalars live in the engine worker state) TO a
 * user-specified destination. Offline-signing semantics:
 *
 *   - The private key is NEVER an input of this module's message contract —
 *     callers pass a sample INDEX and the worker re-derives the scalar from
 *     its own state (provenance gate). Keys obtained elsewhere cannot enter.
 *   - No broadcasting, no balance/UTXO/nonce lookups: funding details
 *     (nonce / prevouts / fees) are supplied by the user, like any air-gapped
 *     signer. Output is signed raw bytes for the user to broadcast anywhere.
 *
 * Implementations: ECDSA over secp256k1 with RFC 6979 deterministic nonces
 * and low-s normalization; EIP-1559 typed transactions (type 0x02) for
 * Ethereum; P2PKH (SIGHASH_ALL) spends for Bitcoin.
 */
import {
  sha256, keccak_256, ripemd160, hmacSha256,
  toHex, fromHex, concatBytes, scalarToBytes32,
} from './hashes.js';
import { N, P, GX, GY, publicKeyPoint, getPublicKey, isWithinKeyRange } from './secp256k1.js';

// --- modular arithmetic ---------------------------------------------------

function mod(a, m) { const r = a % m; return r >= 0n ? r : r + m; }

/** Modular inverse (extended Euclid). */
export function modInverse(a, m) {
  a = mod(a, m);
  if (a === 0n) throw new Error('inverse of 0');
  let oldR = a, r = m, oldS = 1n, s = 0n;
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  if (oldR !== 1n) throw new Error('not invertible');
  return mod(oldS, m);
}

function modPow(base, exp, m) {
  let result = 1n;
  base = mod(base, m);
  while (exp > 0n) {
    if (exp & 1n) result = mod(result * base, m);
    base = mod(base * base, m);
    exp >>= 1n;
  }
  return result;
}

// --- affine curve ops (verify / recover only; signing uses publicKeyPoint) -

function pointDouble(p) {
  if (!p) return null;
  const lam = mod(3n * p.x * p.x * modInverse(2n * p.y, P), P);
  const x = mod(lam * lam - 2n * p.x, P);
  return { x, y: mod(lam * (p.x - x) - p.y, P) };
}

function pointAdd(p, q) {
  if (!p) return q;
  if (!q) return p;
  if (p.x === q.x && mod(p.y + q.y, P) === 0n) return null;
  const lam = p.x === q.x
    ? mod(3n * p.x * p.x * modInverse(2n * p.y, P), P)
    : mod((q.y - p.y) * modInverse(q.x - p.x, P), P);
  const x = mod(lam * lam - p.x - q.x, P);
  return { x, y: mod(lam * (p.x - x) - p.y, P) };
}

function pointMul(k, p) {
  k = mod(k, N);
  let acc = null;
  let addend = p;
  while (k > 0n) {
    if (k & 1n) acc = pointAdd(acc, addend);
    addend = pointDouble(addend);
    k >>= 1n;
  }
  return acc;
}

const G = { x: GX, y: GY };

// --- RFC 6979 deterministic nonce ----------------------------------------

function bits2int(bytes) { return BigInt('0x' + toHex(bytes)); }
function int2octets(s) { return scalarToBytes32(mod(s, N)); }
function bits2octets(bytes) { return scalarToBytes32(mod(bits2int(bytes), N)); }

/** Successive RFC 6979 nonce candidates for (d, msgHash). */
function* rfc6979Candidates(d, msgHash) {
  let V = new Uint8Array(32).fill(1);
  let K = new Uint8Array(32).fill(0);
  const x = int2octets(d);
  const h = bits2octets(msgHash);
  K = hmacSha256(K, V, Uint8Array.of(0), x, h);
  V = hmacSha256(K, V);
  K = hmacSha256(K, V, Uint8Array.of(1), x, h);
  V = hmacSha256(K, V);
  for (;;) {
    V = hmacSha256(K, V);
    const k = bits2int(V);
    if (k >= 1n && k < N) yield k;
    K = hmacSha256(K, V, Uint8Array.of(0));
    V = hmacSha256(K, V);
  }
}

// --- ECDSA ---------------------------------------------------------------

/**
 * ECDSA sign with RFC 6979 nonce + low-s normalization.
 * Returns { r, s, recId } where recId ∈ 0..3 identifies the pubkey point
 * among the up-to-4 candidates (recId = yParity + 2·(x ≥ N)).
 */
export function ecdsaSign(msgHash, d) {
  if (!isWithinKeyRange(d)) throw new Error('signing key outside [1, n-1]');
  const z = mod(bits2int(msgHash), N);
  for (const k of rfc6979Candidates(d, msgHash)) {
    const R = publicKeyPoint(k);
    const r = mod(R.x, N);
    if (r === 0n) continue;
    let s = mod(modInverse(k, N) * (z + r * d), N);
    if (s === 0n) continue;
    let recId = Number(R.y & 1n) + (R.x >= N ? 2 : 0);
    if (s > (N >> 1n)) { s = N - s; recId ^= 1; }
    return { r, s, recId };
  }
  throw new Error('unreachable');
}

export function ecdsaVerify(msgHash, { r, s }, pubPoint) {
  if (r <= 0n || r >= N || s <= 0n || s >= N || !pubPoint) return false;
  const z = mod(bits2int(msgHash), N);
  const w = modInverse(s, N);
  const u1 = mod(z * w, N), u2 = mod(r * w, N);
  const Q = pointAdd(pointMul(u1, G), pointMul(u2, pubPoint));
  return Boolean(Q) && mod(Q.x, N) === r;
}

/** Public-key recovery (EIP-2 style). Returns { x, y } or null. */
export function recoverPublicKey(msgHash, { r, s }, recId) {
  if (r <= 0n || r >= N || s <= 0n || s >= N) return null;
  const x = r + BigInt(recId >> 1) * N;
  if (x >= P) return null;
  const y2 = mod(x * x * x + 7n, P);
  let y = modPow(y2, (P + 1n) / 4n, P);
  if (mod(y * y, P) !== y2) return null;
  if ((y & 1n) !== BigInt(recId & 1)) y = P - y;
  const R = { x, y };
  const z = mod(bits2int(msgHash), N);
  const rInv = modInverse(r, N);
  const sR = pointMul(s, R);
  const zG = pointMul(z, G);
  return pointMul(rInv, pointAdd(sR, { x: zG.x, y: mod(P - zG.y, P) }));
}

export function pubPointHex(pubPoint) {
  return toHex(scalarToBytes32(pubPoint.x)) + toHex(scalarToBytes32(pubPoint.y));
}

// --- RLP (Ethereum wire encoding) -----------------------------------------

function bytesToMinimal(x) {
  if (x === 0n) return new Uint8Array(0);
  let h = x.toString(16);
  if (h.length % 2) h = '0' + h;
  return fromHex(h);
}

function rlpLength(len, offset) {
  if (len < 56) return Uint8Array.of(offset + len);
  const be = bytesToMinimal(BigInt(len));
  return concatBytes(Uint8Array.of(offset + 55 + be.length), be);
}

/** RLP-encode a BigInt/number/Uint8Array/Array (recursive). */
export function rlpEncode(item) {
  if (typeof item === 'bigint' || typeof item === 'number') {
    item = bytesToMinimal(BigInt(item)); // integers encode as byte strings
  }
  if (item instanceof Uint8Array) {
    if (item.length === 1 && item[0] < 0x80) return item;
    return concatBytes(rlpLength(item.length, 0x80), item);
  }
  if (Array.isArray(item)) {
    const body = concatBytes(...item.map(rlpEncode));
    return concatBytes(rlpLength(body.length, 0xc0), body);
  }
  throw new Error('rlpEncode: unsupported type');
}

/** Minimal RLP decoder (tests + summaries). Returns [item, bytesConsumed]. */
export function rlpDecode(bytes, offset = 0) {
  const prefix = bytes[offset];
  if (prefix === undefined) throw new Error('rlpDecode: out of data');
  if (prefix < 0x80) return [bytes.slice(offset, offset + 1), 1];
  if (prefix <= 0xb7) {
    const len = prefix - 0x80;
    return [bytes.slice(offset + 1, offset + 1 + len), 1 + len];
  }
  if (prefix <= 0xbf) {
    const nLen = prefix - 0xb7;
    let len = 0;
    for (let i = 0; i < nLen; i++) len = len * 256 + bytes[offset + 1 + i];
    return [bytes.slice(offset + 1 + nLen, offset + 1 + nLen + len), 1 + nLen + len];
  }
  if (prefix <= 0xf7) {
    const len = prefix - 0xc0;
    return [decodeList(bytes, offset + 1, len), 1 + len];
  }
  const nLen = prefix - 0xf7;
  let len = 0;
  for (let i = 0; i < nLen; i++) len = len * 256 + bytes[offset + 1 + i];
  return [decodeList(bytes, offset + 1 + nLen, len), 1 + nLen + len];
}

function decodeList(bytes, start, len) {
  const out = [];
  let at = 0;
  while (at < len) {
    const [item, used] = rlpDecode(bytes, start + at);
    out.push(item);
    at += used;
  }
  return out;
}

// --- Ethereum: EIP-1559 typed transaction (type 0x02) --------------------

function hexToBytes20(addr) {
  const b = fromHex(addr);
  if (b.length !== 20) throw new Error('destination must be a 20-byte hex address');
  return b;
}

export function ethChecksumAddress(addr) {
  const lower = addr.toLowerCase().replace(/^0x/, '');
  const hash = toHex(keccak_256(new TextEncoder().encode(lower)));
  let out = '0x';
  for (let i = 0; i < 40; i++) {
    out += parseInt(hash[i], 16) >= 8 ? lower[i].toUpperCase() : lower[i];
  }
  return out;
}

export function isValidEthAddress(addr) {
  return /^0x[0-9a-fA-F]{40}$/.test(addr);
}

/**
 * Sign an EIP-1559 value transfer.
 * amounts in wei, fees in wei, gasLimit as integer; data is a Uint8Array.
 * Returns { rawTx, signingHash, txid, yParity, r, s }.
 */
export function signEip1559({ d, chainId, nonce, maxPriorityFeePerGas, maxFeePerGas, gasLimit, to, value, data = new Uint8Array(0), accessList = [] }) {
  if (!isValidEthAddress(to)) throw new Error('invalid destination address');
  const fields = [
    BigInt(chainId), BigInt(nonce),
    BigInt(maxPriorityFeePerGas), BigInt(maxFeePerGas), BigInt(gasLimit),
    hexToBytes20(to), BigInt(value), data, accessList,
  ];
  const signingBytes = concatBytes(Uint8Array.of(0x02), rlpEncode(fields));
  const signingHash = keccak_256(signingBytes);
  const { r, s, recId } = ecdsaSign(signingHash, d);
  const yParity = recId & 1;
  const raw = concatBytes(Uint8Array.of(0x02), rlpEncode([...fields, BigInt(yParity), r, s]));
  return {
    rawTx: '0x' + toHex(raw),
    signingHash: '0x' + toHex(signingHash),
    txid: '0x' + toHex(keccak_256(raw)),
    yParity,
    r: '0x' + r.toString(16),
    s: '0x' + s.toString(16),
  };
}

/** Recover the sender (address) from a raw EIP-1559 tx — verification aid. */
export function recoverEip1559Sender(rawTxHex) {
  const bytes = fromHex(rawTxHex);
  if (bytes[0] !== 0x02) throw new Error('not a type-0x02 transaction');
  const [fields] = rlpDecode(bytes, 1);
  if (!Array.isArray(fields) || fields.length !== 12) throw new Error('malformed EIP-1559 payload');
  const yParity = BigInt('0x' + (toHex(fields[9]) || '0'));
  const r = BigInt('0x' + toHex(fields[10])), s = BigInt('0x' + toHex(fields[11]));
  const signingBytes = concatBytes(Uint8Array.of(0x02), rlpEncode(fields.slice(0, 9)));
  const signingHash = keccak_256(signingBytes);
  const pub = recoverPublicKey(signingHash, { r, s }, Number(yParity));
  if (!pub) return null;
  // Ethereum address = keccak256(x32 || y32) — the 64-byte pubkey WITHOUT the 0x04 prefix
  const pubBytes = concatBytes(scalarToBytes32(pub.x), scalarToBytes32(pub.y));
  return ethChecksumAddress('0x' + toHex(keccak_256(pubBytes)).slice(-40));
}

// --- Bitcoin: P2PKH (SIGHASH_ALL) spend ----------------------------------

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Encode(bytes) {
  let n = BigInt('0x' + (toHex(bytes) || '0'));
  let out = '';
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) {
    if (b === 0) out = '1' + out;
    else break;
  }
  return out || '1';
}

export function base58Decode(str) {
  let n = 0n;
  for (const ch of str) {
    const idx = B58.indexOf(ch);
    if (idx < 0) throw new Error('base58: invalid character');
    n = n * 58n + BigInt(idx);
  }
  let hex = n === 0n ? '' : n.toString(16);
  if (hex.length % 2) hex = '0' + hex;
  let zeros = 0;
  for (const ch of str) {
    if (ch === '1') zeros++;
    else break;
  }
  return concatBytes(new Uint8Array(zeros), n === 0n ? new Uint8Array(0) : fromHex(hex));
}

export function base58checkEncode(payload) {
  const check = sha256(sha256(payload)).slice(0, 4);
  return base58Encode(concatBytes(payload, check));
}

export function base58checkDecode(str) {
  const full = base58Decode(str);
  const payload = full.slice(0, full.length - 4);
  const check = full.slice(full.length - 4);
  const expect = sha256(sha256(payload)).slice(0, 4);
  if (toHex(check) !== toHex(expect)) throw new Error('base58check: bad checksum');
  return payload;
}

export function p2pkhAddressFromPubkey(pub) {
  const h160 = ripemd160(sha256(pub));
  return base58checkEncode(concatBytes(Uint8Array.of(0x00), h160));
}

/** Decode a mainnet P2PKH address → hash160 bytes. */
export function p2pkhScriptFromAddress(addr) {
  const payload = base58checkDecode(addr);
  if (payload.length !== 21 || payload[0] !== 0x00) {
    throw new Error('destination must be a mainnet P2PKH address (1…)');
  }
  return concatBytes(
    Uint8Array.of(0x76, 0xa9, 0x14), payload.slice(1), Uint8Array.of(0x88, 0xac),
  );
}

function writeVarInt(n) {
  if (n < 0xfd) return Uint8Array.of(n);
  if (n <= 0xffff) return concatBytes(Uint8Array.of(0xfd), Uint8Array.of(n & 0xff, n >> 8));
  throw new Error('varint too large for this implementation');
}

function writeU32LE(n) {
  return Uint8Array.of(n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff);
}

function writeU64LE(n) {
  const out = new Uint8Array(8);
  let x = BigInt(n);
  for (let i = 0; i < 8; i++) { out[i] = Number(x & 0xffn); x >>= 8n; }
  return out;
}

function derInt(x) {
  let b = scalarToBytes32(x);
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  b = b.slice(i);
  if (b[0] & 0x80) b = concatBytes(Uint8Array.of(0), b);
  return concatBytes(Uint8Array.of(0x02, b.length), b);
}

export function derEncode(r, s) {
  const body = concatBytes(derInt(r), derInt(s));
  return concatBytes(Uint8Array.of(0x30, body.length), body);
}

function serializeTx({ version, inputs, outputs, locktime, forSighashIndex = -1, scriptCode = null }) {
  const parts = [writeU32LE(version), writeVarInt(inputs.length)];
  inputs.forEach((in_, i) => {
    const txid = fromHex(in_.txid);
    if (txid.length !== 32) throw new Error('prevout txid must be 32 bytes (64 hex)');
    const wireTxid = Uint8Array.from(txid).reverse(); // display hex is big-endian
    const script = forSighashIndex === i ? scriptCode : (in_.scriptSig || new Uint8Array(0));
    parts.push(wireTxid, writeU32LE(in_.vout), writeVarInt(script.length), script, writeU32LE(0xffffffff));
  });
  parts.push(writeVarInt(outputs.length));
  for (const o of outputs) {
    parts.push(writeU64LE(o.valueSats), writeVarInt(o.script.length), o.script);
  }
  parts.push(writeU32LE(locktime));
  return concatBytes(...parts);
}

const DUST_SATS = 546n;

/**
 * Sign a P2PKH sweep: spend user-supplied prevouts (the generated wallet's
 * funded outputs) to `destinationSats` at `destination`, change back to the
 * same generated wallet, fee explicit in sats. Returns raw tx + txid.
 */
export function signP2pkh({ d, prevouts, destinationSats, destination, feeSats }) {
  if (!Array.isArray(prevouts) || prevouts.length === 0) throw new Error('at least one prevout required (txid:vout:valueSats)');
  const pub = getPublicKey(d, true);
  const ownAddress = p2pkhAddressFromPubkey(pub);
  const destScript = p2pkhScriptFromAddress(destination);
  const changeScript = p2pkhScriptFromAddress(ownAddress);

  let totalIn = 0n;
  const inputs = prevouts.map((p) => {
    const value = BigInt(p.valueSats);
    totalIn += value;
    return { txid: p.txid, vout: Number(p.vout), valueSats: value };
  });
  const amount = BigInt(destinationSats);
  const fee = BigInt(feeSats);
  let change = totalIn - amount - fee;
  if (change < 0n) throw new Error('prevout inputs do not cover amount + fee');
  const outputs = [{ script: destScript, valueSats: amount }];
  if (change >= DUST_SATS) {
    outputs.push({ script: changeScript, valueSats: change });
  } else {
    change = 0n; // below dust: folded into the fee (documented)
  }

  const scriptSig = inputs.map((in_, i) => {
    const preimage = serializeTx({
      version: 1, inputs, outputs, locktime: 0,
      forSighashIndex: i, scriptCode: changeScript, // P2PKH: scriptCode = prev scriptPubKey
    });
    const sighash = sha256(sha256(concatBytes(preimage, writeU32LE(0x01)))); // SIGHASH_ALL
    const { r, s } = ecdsaSign(sighash, d);
    const sig = concatBytes(derEncode(r, s), Uint8Array.of(0x01));
    return concatBytes(
      Uint8Array.of(1 + sig.length), sig,
      Uint8Array.of(pub.length), pub,
    );
  });

  const signedInputs = inputs.map((in_, i) => ({ ...in_, scriptSig: scriptSig[i] }));
  const raw = serializeTx({ version: 1, inputs: signedInputs, outputs, locktime: 0 });
  const hash = sha256(sha256(raw));
  return {
    rawTx: '0x' + toHex(raw),
    txid: toHex(Uint8Array.from(hash).reverse()),
    from: ownAddress,
    to: destination,
    amountSats: amount.toString(10),
    feeSats: (totalIn - amount - change).toString(10), // effective fee incl. folded dust
    changeSats: change.toString(10),
  };
}
