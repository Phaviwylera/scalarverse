/**
 * Scalarverse — HFPS TopK → flat CSV, verbose mode.
 *
 * Executes the canonical HFPS pipeline (docs/HFPS.md §2: n = 200000,
 * bits = 256, seed = 20261211, K = 100, M = 10) and serializes the
 * TopK dataset — every ranked tuple, strict descending SNR_Max — as a
 * four-field CSV. Per-tuple derivation integrity runs through the
 * module's own validateTuple; a failed tuple serializes as a single
 * ERROR_CODE field line instead of the four fields.
 *
 * stdout: the CSV stream only (header + one line per tuple).
 * stderr: the progress log (verbose mode).
 *
 * Run:  node scripts/export-hfps-csv.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleMessage } from '../src/worker-core.js';
import { validateTuple } from '../src/hfps.js';

const N = 200000;
const BITS = 256;
const SEED = 20261211;
const K = 100;
const M = 10;

const log = (...a) => console.error(...a);
const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', 'examples', 'hfps-topk.csv');

const posts = [];
const post = (m) => posts.push(m);
const resultOf = (id) => posts.find((m) => m.id === id && m.type === 'result');
const fail = (step) => {
  const err = posts.find((m) => m.type === 'error');
  throw new Error(step + ' failed: ' + (err ? err.error : 'no result'));
};

log(`[1/3] generate n=${N} bits=${BITS} seed=${SEED} …`);
let t0 = Date.now();
await handleMessage({ type: 'generate', id: 1, n: N, bits: BITS, seed: SEED }, post);
if (!resultOf(1)) fail('generate');
const gen = resultOf(1);
log(`      done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

posts.length = 0;
log(`[2/3] snrMax K=${K} …`);
t0 = Date.now();
await handleMessage({ type: 'snrMax', id: 2, K }, post);
const snr = resultOf(2);
if (!snr) fail('snrMax');
log(`      done in ${((Date.now() - t0) / 1000).toFixed(1)}s · K=${snr.K}`);

posts.length = 0;
log(`[3/3] hfps extract M=${M} …`);
t0 = Date.now();
await handleMessage({ type: 'hfps', id: 3, M }, post);
const hfps = resultOf(3);
if (!hfps) fail('hfps');
log(`      done in ${((Date.now() - t0) / 1000).toFixed(1)}s · K_checked=${hfps.K_checked} · S_Act=${hfps.count} · all_ok=${hfps.validation.all_ok}`);

// Session provenance for validateTuple: scalar at sample index, assembled
// from the generate result's words (the same little-endian order the
// worker's scalarFromWords uses).
const wc = gen.wordCount;
const words = gen.words;
const scalarAt = (i) => {
  if (!Number.isInteger(i) || i < 0 || i >= gen.n) throw new Error('index outside the session sample');
  let d = 0n;
  const off = i * wc;
  for (let k = 0; k < wc; k++) d = (d << 32n) | BigInt(words[off + k]);
  return d;
};

// Serialize the TopK dataset: strict descending snr_max, ties by index
// ascending (the module's own ordering). Four fields per line, nothing else.
const rows = [...snr.top].sort((a, b) => (b.snr_max - a.snr_max) || (a.index - b.index));
const lines = ['Scalarhex,Addresshex,PrivateKeyhex,SNRMax'];
let errorLines = 0;
for (const row of rows) {
  const v = validateTuple(row, { scalarAt });
  if (!v.ok) {
    lines.push(`ERROR_CODE|${row.scalar_hex}`);
    errorLines++;
    continue;
  }
  lines.push([
    row.scalar_hex,
    row.public_address_hex,
    v.private_key_hex,
    String(row.snr_max),
  ].join(','));
}
const csv = lines.join('\n') + '\n';

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, csv);
log(`serialized ${rows.length} tuple(s), ${errorLines} error line(s) → ${outPath}`);
process.stdout.write(csv);
