/**
 * Scalarverse — population sampling.
 * Draws mock scalar "wallets" and projects them into the universe via the
 * deterministic keyspace mapping. Rendering is capped at MAX_RENDER sample
 * points; the requested N_wallets is shown as an aggregate.
 */
import { pointFromScalar } from './keyspace.js';

export const MAX_RENDER = 200000;

/** Cryptographically random mock scalars of the given bit width. */
export function randomScalars(n, bits) {
  const words = Math.ceil(bits / 32);
  const raw = new Uint32Array(n * words);
  if (globalThis.crypto && crypto.getRandomValues) {
    for (let at = 0; at < raw.length; at += 16384) {
      crypto.getRandomValues(raw.subarray(at, Math.min(at + 16384, raw.length)));
    }
  } else {
    for (let j = 0; j < raw.length; j++) raw[j] = Math.floor(Math.random() * 4294967296);
  }
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let d = 0n;
    const off = i * words;
    for (let k = 0; k < words; k++) d = (d << 32n) | BigInt(raw[off + k]);
    out[i] = d;
  }
  return out;
}

/**
 * Project scalars[from..to) into preallocated geometry arrays.
 * Chunkable so the main thread stays responsive during generation.
 */
export function fillRange(arrays, scalars, from, to, bits, model) {
  const { positions, colors, sizes, phases } = arrays;
  const palette = model.palette;
  for (let i = from; i < to; i++) {
    const p = pointFromScalar(scalars[i], bits, model);
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    const c = palette[p.colorIdx];
    const g = 0.55 + 0.45 * p.wealth;
    colors[i * 3] = c[0] * g;
    colors[i * 3 + 1] = c[1] * g;
    colors[i * 3 + 2] = c[2] * g;
    sizes[i] = p.size;
    phases[i] = p.phase;
  }
}
