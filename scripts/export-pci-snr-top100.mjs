/**
 * Scalarverse — regenerate examples/pci-snr-top100.json: the PCI readings for
 * the canonical SNR_Max top-100 (docs/PCI.md §6), with the SNR↔wealth bridge
 * MEASURED over the full population rather than assumed.
 *
 * Run:  node scripts/export-pci-snr-top100.mjs
 *
 * Reproducible by construction: seeded population (n, bits, seed below), the
 * deterministic snrMax ranking, and a pure composite. Re-running yields the
 * same rows (only `generated_at` moves).
 *
 * SIMULATION SCOPE — every scalar is a draw of this simulation's own
 * generator. PCI is a confidence in a model claim, not a balance, not a
 * holding, and not a probability that any address is funded.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleMessage } from '../src/worker-core.js';
import { defaultModel, pointFromScalar } from '../src/keyspace.js';
import { randomScalars } from '../src/population.js';
import { computeSnrMax } from '../src/snr.js';
import {
  measurePopulationBridge, pciForRanking, PCI_SCHEMA_ID,
  PCI_FLOOR, PCI_CEILING, distributionScale, ALPHA_RANGE,
} from '../src/pci.js';

const N = 200000;
const BITS = 256;
const SEED = 20261211;
const K = 100;
const PUL_STATUS_USED = 'INSUFFICIENT_HISTORY';

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', 'examples', 'pci-snr-top100.json');

// ── 1. the canonical population and its SNR_Max ranking ──────────────────
console.log(`generate: n=${N} bits=${BITS} seed=${SEED} …`);
const t0 = Date.now();
const posts = [];
const post = (m) => posts.push(m);
// Pinned to the LEGACY stream: these artifacts are published as reproducible,
// and they were cut from xorshift32 before the hardened default existed.
await handleMessage({ type: 'generate', id: 1, n: N, bits: BITS, seed: SEED, scheme: 'legacy' }, post);
const gen = posts.find((m) => m.id === 1 && m.type === 'result');
if (!gen) {
  const err = posts.find((m) => m.type === 'error');
  throw new Error('generate failed: ' + (err ? err.error : 'no result'));
}
console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

const model = defaultModel();
const scalars = randomScalars(N, BITS, SEED, { scheme: 'legacy' });
const positions = new Float32Array(N * 3);
const wealth = new Float64Array(N);
for (let i = 0; i < N; i++) {
  const p = pointFromScalar(scalars[i], BITS, model);
  positions[i * 3] = p.x;
  positions[i * 3 + 1] = p.y;
  positions[i * 3 + 2] = p.z;
  wealth[i] = p.wealth;
}

console.log('snrMax over the full sample (for the bridge measurement) …');
const full = await computeSnrMax({
  scalars, positions, model, K: N, bits: BITS, nullSize: 8192,
});
console.log(`  done in ${(full.elapsedMs / 1000).toFixed(1)}s`);

// ── 2. MEASURE the bridge over the whole population ──────────────────────
const bridge = measurePopulationBridge(full.snr, wealth);
console.log(`bridge: rho = ${bridge.rho.toFixed(4)} → sign ${bridge.sign}`);

// ── 3. PCI for the canonical top-100 ────────────────────────────────────
const top = full.top.slice(0, K).map((t) => {
  const p = pointFromScalar(scalars[t.index], BITS, model);
  return {
    rank: t.rank, index: t.index, snr_max: t.snr_max,
    family: p.family, cluster: p.cluster,
  };
});
const pci = pciForRanking(
  { top, n: N },
  {
    model,
    familyOf: (i) => {
      const p = pointFromScalar(scalars[i], BITS, model);
      return { family: p.family, cluster: p.cluster };
    },
    pulStatus: PUL_STATUS_USED,
    bridgeSign: bridge.sign,
    bridgeRho: bridge.rho,
  },
);

// ── 4. the artifact ──────────────────────────────────────────────────────
const doc = {
  schema: PCI_SCHEMA_ID,
  generated_at: new Date().toISOString(),
  metric: 'PCI',
  name: 'Possession Confidence Index — readings for the canonical SNR_Max top-100',
  simulation_notice:
    'SIMULATED SAMPLE ONLY — every star is a scalar this simulation generated. PCI is a '
    + 'confidence in a MODEL claim about accumulation inside the model. It is not a balance, '
    + 'not a holding, not a probability that any address is funded, and not permission to move '
    + 'funds. Never fund these keys.',
  refuses:
    'The brief’s inference "SNR ∝ Balance ⇒ PCI ∝ Balance" is REFUSED: this system holds no '
    + 'Balance column (docs/LIVE_SYNC.md §7). PCI is the narrowest honest scalar the validated '
    + 'inputs support — see docs/PCI.md §1.',
  formula:
    'bridgeSign > 0 → PCI = min(PCI_CEILING, max(PCI_FLOOR, (S_α·G_α·A)^(1/3))) gated by PUL; '
    + 'bridgeSign ≤ 0 → PCI = min(PCI_CEILING, max(PCI_FLOOR, (S_α·A)^(1/2))) gated by PUL, '
    + 'with the rank reported but INERT (docs/PCI.md §3)',
  population: {
    n: N, bits: BITS, seed: SEED,
    generator: 'randomScalars(n, bits, seed) — session sample',
    wealth_law: 'wealth = (1−rank)^2.8, boosted for hub clusters (keyspace.js)',
  },
  aggregate_conditioning: full.nullDist.condition,
  wealth_alpha: model.wealthAlpha ?? ALPHA_RANGE.reference,
  distribution_scale: Number(distributionScale(model.wealthAlpha ?? ALPHA_RANGE.reference, N).toFixed(6)),
  bridge: {
    measured_over: 'the full sampled population',
    statistic: 'Spearman rank correlation between SNR_Max and modelled wealth',
    rho: Number(bridge.rho.toFixed(6)),
    sign: bridge.sign,
    n: bridge.n,
    verdict: bridge.verdict,
    consequence: bridge.sign > 0
      ? 'the rank is admitted as a factor'
      : 'the rank is INERT: with the measured negative bridge the ranking supplies no accumulation evidence, so the top-100 collapses to the PCI of its spatial mode(s) — see summary.distinctPciValues',
  },
  pul: {
    status: PUL_STATUS_USED,
    why: 'the canonical session has no V1@95% Threshold_Failure and no MES history, which is exactly the state predict.js reports as INSUFFICIENT_HISTORY (docs/PCI.md §5)',
    consequence: 'PCI is CEILED at PCI_FLOOR — the brief’s directive applied verbatim',
  },
  floor: PCI_FLOOR,
  ceiling: PCI_CEILING,
  count: pci.rows.length,
  summary: pci.summary,
  rows: pci.rows,
  limitations: pci.limitations,
  notAMeasureOf: pci.notAMeasureOf,
};

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(doc, null, 2) + '\n');

console.log(`\nwrote ${outPath}`);
console.log(`  bridge rho = ${doc.bridge.rho} (sign ${doc.bridge.sign})`);
console.log(`  PUL = ${PUL_STATUS_USED} → PCI ceiling = ${PCI_FLOOR}`);
console.log(`  distinct PCI values in the top-100: ${pci.summary.distinctPciValues}`);
console.log(`  PCI = ${pci.summary.pciMin} … ${pci.summary.pciMax}`);
