/**
 * Scalarverse — regenerate examples/snr-top100.json, the SNR_Max
 * deliverable: the top K = 100 tuples (scalar_hex, public_address_hex)
 * of the seeded sample, ordered strictly by SNR_Max (docs/SNR.md §5).
 *
 * Run:  node scripts/export-snr-top100.mjs
 *
 * Reproducible by construction: seeded population (n, bits, seed below),
 * aggregate-conditioned null, deterministic ranking. Re-running yields the
 * same `ranked` rows (only `generated_at` moves).
 *
 * SIMULATION SCOPE — the ranked scalars are draws of this simulation's
 * own generator. Nothing is queried, nothing is signed, never fund them.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleMessage } from '../src/worker-core.js';
import { buildSnrDocument } from '../src/snr.js';

const N = 200000;
const BITS = 256;
const SEED = 20261211;
const K = 100;

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', 'examples', 'snr-top100.json');

const posts = [];
const post = (m) => posts.push(m);

console.log(`generate: n=${N} bits=${BITS} seed=${SEED} …`);
const t0 = Date.now();
// Pinned to the LEGACY stream: these artifacts are published as reproducible,
// and they were cut from xorshift32 before the hardened default existed.
await handleMessage({ type: 'generate', id: 1, n: N, bits: BITS, seed: SEED, scheme: 'legacy' }, post);
const gen = posts.find((m) => m.id === 1 && m.type === 'result');
if (!gen) {
  const err = posts.find((m) => m.type === 'error');
  throw new Error('generate failed: ' + (err ? err.error : 'no result'));
}
console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

posts.length = 0;
console.log(`snrMax: K=${K} …`);
const t1 = Date.now();
await handleMessage({ type: 'snrMax', id: 2, K }, post);
const res = posts.find((m) => m.id === 2 && m.type === 'result');
if (!res) {
  const err = posts.find((m) => m.type === 'error');
  throw new Error('snrMax failed: ' + (err ? err.error : 'no result'));
}
console.log(`  done in ${((Date.now() - t1) / 1000).toFixed(1)}s`);

const doc = buildSnrDocument({
  top: res.top,
  params: res.params,
  condition: res.nullCondition,
  population: {
    n: res.n,
    bits: res.bits,
    seed: SEED,
    generator: 'randomScalars(n, bits, seed) — session sample',
  },
  stats: { signal: res.signal, noise: res.noise },
});

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(doc, null, 2) + '\n');

console.log(`wrote ${outPath}`);
console.log(`  count=${doc.count} · ordering: ${doc.ordering}`);
for (const t of res.top.slice(0, 5)) {
  console.log(`  #${String(t.rank).padStart(3)}  SNR=${t.snr_max.toPrecision(6)}  S=${t.signal.toPrecision(4)}  N=${t.noise.toExponential(2)}  ${t.scalar_hex.slice(0, 18)}…  ${t.public_address_hex}`);
}
