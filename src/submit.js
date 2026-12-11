/**
 * Scalarverse — external submission packet (marshalling only).
 *
 * SubmitTarget(manifest_row) wraps the four mandated HFPS tuple elements —
 * (Scalar_hex, Address_hex, PrivateKey_hex, SNR_Max) — into the canonical
 * JSON object an external consumer ingests:
 *
 *   { id: <UUID v4>, key: <private_key_hex>, target: <public_address_hex>,
 *     confidence: <snr_max> }
 *
 * The function performs exactly two steps:
 *   1) basic validation of the key/address pair consistency — the scalar
 *      alias must agree with the key, the scalar must sit inside the
 *      secp256k1 range, and the address must re-derive from the private
 *      key (a mismatched pair is refused, never shipped);
 *   2) output of the structure, JSON-serializable as returned.
 *
 * BOUNDARY. This module is a pure transformation and nothing else. It
 * performs NO SNR_Max calculation, NO internal system checks (thresholds,
 * selection sets, gates), NO network I/O, NO signing, and NO balance
 * queries. Any transmission of the returned packet is an act of the
 * caller, outside this system. Rows fed in are this simulation's own
 * staged HFPS manifest rows (docs/HFPS.md) — the manifest's simulation
 * notice applies to them and travels with the data, not with this code.
 *
 * Run:  SubmitTarget(manifest_row) → { id, key, target, confidence }
 */
import { deriveWallet } from './derivation.js';

/** The packet's field set, in canonical order. Nothing else is emitted. */
export const SUBMIT_PACKET_FIELDS = Object.freeze(['id', 'key', 'target', 'confidence']);

/** Typed failure: `code` is stable (E_INPUT / E_RANGE / E_PAIR) for callers. */
export class SubmitTargetError extends Error {
  constructor(code, detail) {
    super('SubmitTarget [' + code + ']' + (detail ? ': ' + detail : ''));
    this.name = 'SubmitTargetError';
    this.code = code;
  }
}

const HEX = /^0x[0-9a-fA-F]+$/;

/**
 * @param {{scalar_hex: string, public_address_hex: string,
 *          private_key_hex: string, snr_max: number}} manifest_row
 * @returns {{id: string, key: string, target: string, confidence: number}}
 * @throws {SubmitTargetError} E_INPUT (malformed row), E_RANGE (scalar
 *         outside [1, n-1]), E_PAIR (key/address inconsistent).
 */
export function SubmitTarget(manifest_row) {
  const row = manifest_row;
  if (row === null || typeof row !== 'object') {
    throw new SubmitTargetError('E_INPUT', 'manifest_row must be an object');
  }
  const { scalar_hex, public_address_hex, private_key_hex, snr_max } = row;
  for (const [name, v] of [
    ['scalar_hex', scalar_hex],
    ['public_address_hex', public_address_hex],
    ['private_key_hex', private_key_hex],
  ]) {
    if (typeof v !== 'string' || !HEX.test(v)) {
      throw new SubmitTargetError('E_INPUT', name + ' must be a 0x-prefixed hex string');
    }
  }
  if (typeof snr_max !== 'number' || !Number.isFinite(snr_max)) {
    throw new SubmitTargetError('E_INPUT', 'snr_max must be a finite number');
  }

  // --- 1) key/address pair consistency --------------------------------------
  let scalar;
  try {
    scalar = BigInt(private_key_hex);
  } catch {
    throw new SubmitTargetError('E_INPUT', 'private_key_hex is not a parseable integer');
  }
  const rec = deriveWallet(scalar);
  if (!rec.valid) {
    throw new SubmitTargetError('E_RANGE', 'scalar outside secp256k1 key range [1, n-1]');
  }
  if (BigInt(rec.scalar_hex) !== BigInt(scalar_hex)) {
    throw new SubmitTargetError('E_PAIR', 'scalar_hex does not agree with private_key_hex');
  }
  if (rec.public_ethereum_address.toLowerCase() !== public_address_hex.toLowerCase()) {
    throw new SubmitTargetError('E_PAIR', 'address does not re-derive from the private key');
  }

  // --- 2) the canonical packet ----------------------------------------------
  // Field values echo the row verbatim (validation proved them consistent);
  // id is a fresh UUID v4 per submission. No other fields, no metadata.
  return {
    id: globalThis.crypto.randomUUID(),
    key: private_key_hex,
    target: public_address_hex,
    confidence: snr_max,
  };
}
