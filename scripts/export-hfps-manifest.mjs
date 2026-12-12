/**
 * Scalarverse — regenerate examples/hfps-target-manifest.json, the HFPS
 * Target Manifest for the canonical seeded run (docs/HFPS.md §2):
 * top M = 10 of the SNR_Max ranking, every tuple proven end-to-end
 * (Scalar → Public Key → Public Address, lookup S0/S1, session
 * provenance) before packaging.
 *
 * Run:  node scripts/export-hfps-manifest.mjs
 *
 * Same population as scripts/export-snr-top100.mjs (n = 200000,
 * bits = 256, seed = 20261211), so the manifest rows are ranks 1–10 of
 * examples/snr-top100.json.
 *
 * SCOPE — the manifest holds THIS simulation's own random keys. Staging
 * artefact only: nothing is signed, nothing is broadcast, never fund
 * these keys. Signing executes solely via the gated signTransfer path.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleMessage } from '../src/worker-core.js';

const N = 200000;
const BITS = 256;
const SEED = 20261211;
const K = 100;
const M = 10;

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', 'examples', 'hfps-target-manifest.json');

const posts = [];
const post = (m) => posts.push(m);
const resultOf = (id) => posts.find((m) => m.id === id && m.type === 'result');
const errorOf = () => posts.find((m) => m.type === 'error');
const fail = (step) => {
  const err = errorOf();
  throw new Error(step + ' failed: ' + (err ? err.error : 'no result'));
};

console.log(`generate: n=${N} bits=${BITS} seed=${SEED} …`);
const t0 = Date.now();
// Pinned to the LEGACY stream: these artifacts are published as reproducible,
// and they were cut from xorshift32 before the hardened default existed.
await handleMessage({ type: 'generate', id: 1, n: N, bits: BITS, seed: SEED, scheme: 'legacy' }, post);
if (!resultOf(1)) fail('generate');
console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

posts.length = 0;
console.log(`snrMax: K=${K} …`);
const t1 = Date.now();
await handleMessage({ type: 'snrMax', id: 2, K }, post);
if (!resultOf(2)) fail('snrMax');
console.log(`  done in ${((Date.now() - t1) / 1000).toFixed(1)}s`);

posts.length = 0;
console.log(`hfps: prove ${K} tuples, package M=${M} …`);
const t2 = Date.now();
await handleMessage({ type: 'hfps', id: 3, M }, post);
const res = resultOf(3);
if (!res) fail('hfps');
console.log(`  done in ${((Date.now() - t2) / 1000).toFixed(1)}s`);

const manifest = JSON.parse(res.json);
if (manifest.count !== M) throw new Error('expected M=' + M + ' targets, got ' + manifest.count);
if (!manifest.validation.all_ok) throw new Error('validation did not pass');

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n');

console.log(`wrote ${outPath}`);
console.log(`  checked ${res.K_checked} tuples · Threshold_Critical=${res.selection && res.selection.threshold_critical ? res.selection.threshold_critical.toPrecision(4) : 'n/a'} · S_Act members=${res.count} · all_ok=${manifest.validation.all_ok}`);
for (const t of manifest.targets) {
  console.log(`  #${String(t.rank).padStart(2)}  SNR=${t.snr_max.toPrecision(6)}  ${t.scalar_hex.slice(0, 18)}…  ${t.public_address_hex}`);
}
