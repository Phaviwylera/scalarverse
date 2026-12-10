/**
 * Scalarverse test suite — run with:  node tests/run.mjs
 * Covers: hash vectors, secp256k1 derivation vectors, keyspace mapping,
 * export schemas, adapter mapping, and a derivation benchmark.
 */
import { sha256, keccak_256, ripemd160, toHex } from '../src/hashes.js';
import { getPublicKey, publicKeyPoint, isOnCurve, GX, GY, N, isWithinKeyRange } from '../src/secp256k1.js';
import { deriveWallet, scalarHash16, scalarHex } from '../src/derivation.js';
import { pointFromScalar, defaultModel, aggregatePerDot, weightSum } from '../src/keyspace.js';
import { buildWalletTxt, buildDumpJson, WALLET_TXT_FIELDS, DUMP_SCHEMA_ID } from '../src/export.js';
import { applyAggregates, AGGREGATE_SCHEMA_ID, makeFallbackPayload, validateAggregatePayload } from '../src/adapter.js';
import { EthRpcCollector, BtcRpcCollector, FixtureCollector, rpcCall } from '../src/sync/collectors.js';
import { normalizeEth, normalizeBtc, payloadFingerprint } from '../src/sync/normalize.js';
import { createSyncListener } from '../src/sync/listener.js';

let fail = 0, pass = 0;
const msgs = [];
const assert = (cond, msg) => {
  if (!cond) { console.log('  FAIL:', msg); fail++; }
  else { pass++; }
};
const section = (name) => console.log('\n== ' + name);

// ---------------------------------------------------------------- hashes
section('hash primitives (published vectors)');
assert(toHex(sha256(new Uint8Array(0))) === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'sha256("")');
assert(toHex(sha256(new TextEncoder().encode('abc'))) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'sha256("abc")');
assert(toHex(keccak_256(new Uint8Array(0))) === 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470', 'keccak256("")');
assert(toHex(ripemd160(new Uint8Array(0))) === '9c1185a5c5e9fc54612808977ee8f548b2258d31', 'ripemd160("")');
assert(toHex(ripemd160(new TextEncoder().encode('abc'))) === '8eb208f7e05d987a9b044a8e98c6b087f15a0bfc', 'ripemd160("abc")');

// ------------------------------------------------------------- secp256k1
section('secp256k1 derivation (published vectors)');
assert(isOnCurve(GX, GY), 'generator on curve');
assert(isWithinKeyRange(1n) && !isWithinKeyRange(0n) && !isWithinKeyRange(N), 'key range check');
const p1 = publicKeyPoint(1n);
assert(p1.x === GX && p1.y === GY, '1*G = G');
const p2 = publicKeyPoint(2n), p3 = publicKeyPoint(3n);
assert(p2 && isOnCurve(p2.x, p2.y), '2*G on curve');
assert(p3 && isOnCurve(p3.x, p3.y), '3*G on curve');
const c1 = getPublicKey(1n, true);
assert(c1.length === 33 && toHex(c1) === '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798', 'compressed G (even y -> 02)');
// random scalars: pubkey on curve + group order boundary
for (let i = 1; i <= 25; i++) {
  const k = (BigInt(i) * 0x9e3779b97f4a7c15n) % (N - 1n) + 1n;
  const pt = publicKeyPoint(k);
  assert(pt && isOnCurve(pt.x, pt.y), 'random pubkey on curve #' + i);
}
assert(publicKeyPoint(N - 1n) !== null && publicKeyPoint(N) === null, 'n-1 valid, n invalid');

// ------------------------------------------------------------- derivation
section('wallet derivation (published vectors)');
const w1 = deriveWallet(1n), w2 = deriveWallet(2n), w3 = deriveWallet(3n);
assert(w1.public_ethereum_address === '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf', 'ETH key 1 → ' + w1.public_ethereum_address);
assert(w2.public_ethereum_address === '0x2B5AD5c4795c026514f8317c7a215E218DcCD6cF', 'ETH key 2 → ' + w2.public_ethereum_address);
assert(w3.public_ethereum_address === '0x6813Eb9362372EEF6200f3b1dbC3f819671cBA69', 'ETH key 3 → ' + w3.public_ethereum_address);
assert(w1.bitcoin_address === '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH', 'BTC key 1 → ' + w1.bitcoin_address);
assert(w2.bitcoin_address === '1cMh228HTCiwS8ZsaakH8A8wze1JR5ZsP', 'BTC key 2 → ' + w2.bitcoin_address);
const w0 = deriveWallet(0n), wN = deriveWallet(N);
assert(!w0.valid && w0.public_ethereum_address.startsWith('INVALID'), 'scalar 0 → invalid');
assert(!wN.valid, 'scalar n → invalid');
assert(/^[0-9a-f]{16}$/.test(scalarHash16(12345n)), 'scalarHash16 format');
assert(deriveWallet(454166748n).public_ethereum_address === deriveWallet(454166748n).public_ethereum_address, 'deterministic');

// ---------------------------------------------------------------- keyspace
section('keyspace mapping (determinism + distribution)');
const model = defaultModel();
const a = pointFromScalar(454166748n, 256, model);
const b = pointFromScalar(454166748n, 256, model);
assert(a.x === b.x && a.y === b.y && a.z === b.z && a.wealth === b.wealth, 'deterministic mapping');
const families = new Set(), colors = new Set();
let maxW = 0;
for (let i = 0; i < 800; i++) {
  const s = (BigInt(i) * 0x2545f4914f6cdd1dn << 128n) | ((BigInt(i + 3) * 0x9e3779b97f4a7c15n) & ((1n << 128n) - 1n));
  const p = pointFromScalar(s, 256, model);
  assert(p.x >= -1 && p.x <= 1 && p.y >= -1 && p.y <= 1 && p.z >= -1 && p.z <= 1, 'in cube #' + i);
  families.add(p.family); colors.add(p.colorIdx); maxW = Math.max(maxW, p.wealth);
}
assert(families.has('hub core') && families.has('retail foam') && families.has('cluster member'), 'families present');
assert(colors.size === 8, 'colour diversity 8/8, got ' + colors.size);
assert(maxW > 0.9, 'bright stars exist');
assert(aggregatePerDot(250000000n, 6000) === '41,667', 'aggregate math');
assert(Math.abs(weightSum(model) - 0.65) < 1e-9, 'weights sum 0.65');

// ---------------------------------------------------------------- exports
section('export protocol (file formats)');
const rec = deriveWallet(454166748n);
const txt = buildWalletTxt(rec, a);
for (const field of WALLET_TXT_FIELDS) {
  assert(txt.includes(field + '='), 'txt has field ' + field);
}
assert(txt.split('\n').filter((l) => l.trim()).length >= WALLET_TXT_FIELDS.length, 'txt line-by-line');
assert(scalarHex(454166748n) === rec.private_key_hex, 'private_key_hex is scalar hex');
const dump = buildDumpJson({
  spaceBits: 256, requestedTotal: 250000000n, sampleCount: 200000,
  scope: 'visible', records: [{ ...rec, ...a, index: 0 }],
});
const parsed = JSON.parse(dump);
assert(parsed.schema === DUMP_SCHEMA_ID, 'dump schema id');
assert(Array.isArray(parsed.records) && parsed.records.length === 1, 'dump records');
const r0 = parsed.records[0];
for (const k of ['index', 'scalar_value', 'private_key_hex', 'public_ethereum_address', 'bitcoin_address', 'position', 'family']) {
  assert(k in r0, 'dump record has ' + k);
}
assert(typeof r0.scalar_value === 'string', 'bigint-safe scalar as string');
assert(parsed.derivation.curve === 'secp256k1', 'derivation metadata');

// ---------------------------------------------------------------- adapter
section('aggregate-stats adapter (mapping + fallback)');
const payload = {
  schema: AGGREGATE_SCHEMA_ID,
  generated_at: new Date().toISOString(),
  source: 'example-feed',
  chains: {
    ethereum: {
      active_wallets: 300000000,
      wealth: { zipf_alpha: 1.18, gini: 0.94 },
      clusters: [
        { label: 'exchange-hot-1', share: 0.21, concentration: 0.8 },
        { label: 'exchange-cold-1', share: 0.14, concentration: 0.55 },
        { label: 'defi-pools', share: 0.10, concentration: 0.4 },
      ],
      voids: [{ label: 'dormant-region', radius: 0.3 }],
    },
  },
};
const mapped = applyAggregates(defaultModel(), payload, 'ethereum');
assert(mapped.clusters.length === 3, 'clusters mapped');
assert(Math.abs(weightSum(mapped) - 0.45) < 1e-9, 'weights from shares');
assert(mapped.clusters[0].hub > mapped.clusters[2].hub, 'concentration → hub');
assert(mapped.voids.length === 1 && mapped.voids[0].radius === 0.3, 'voids mapped');
let threw = false;
try { applyAggregates(defaultModel(), { schema: 'wrong/9' }, 'ethereum'); } catch (e) { threw = true; }
assert(threw, 'schema mismatch throws');
assert(makeFallbackPayload('bitcoin').schema === AGGREGATE_SCHEMA_ID, 'fallback payload valid');

// ----------------------------------------------------------- worker protocol
section('worker protocol (message pipeline)');
globalThis.self = { postMessage: (m) => msgs.push(m), onmessage: null };
await import('../src/worker.js');
const wmsg = (data) => self.onmessage({ data });
wmsg({ type: 'generate', id: 101, n: 40, bits: 128 });
let wr = msgs.find((m) => m.id === 101 && m.type === 'result');
assert(wr && wr.n === 40 && wr.positions.length === 120 && wr.words.length === 160, 'worker generate');
wmsg({ type: 'deriveOne', id: 102, scalarHex: '0x1c56f8a', bits: 128 });
wr = msgs.find((m) => m.id === 102 && m.type === 'result');
assert(wr && /^Wallet_[0-9a-f]{16}\.txt$/.test(wr.filename), 'worker deriveOne filename: ' + wr.filename);
assert(wr.txt.includes('ScalarValue=' + BigInt('0x1c56f8a').toString(10)) && wr.txt.includes('PrivateKey_Hex=0x' + '1c56f8a'.padStart(64, '0')), 'worker txt content');
const gen = msgs.find((m) => m.id === 101 && m.type === 'result');
wmsg({
  type: 'deriveBatch', id: 103, words: gen.words, wordCount: 4, bits: 128,
  from: 0, to: 10, scope: 'visible', requestedTotal: '1000', sampleCount: 40,
});
wr = msgs.find((m) => m.id === 103 && m.type === 'result');
assert(wr && wr.count === 10, 'worker deriveBatch count');
const batch = JSON.parse(wr.json);
assert(batch.schema === DUMP_SCHEMA_ID && batch.records.length === 10 && batch.count === 10, 'worker dump json valid');
assert(msgs.some((m) => m.id === 103 && m.type === 'progress'), 'worker progress messages');
wmsg({ type: 'bogus', id: 104 });
assert(msgs.some((m) => m.id === 104 && m.type === 'error'), 'worker error contract');

// -------------------------------------------------------------- sync layer
section('sync collectors (mock fetch, no network)');
const rpcTx = (from, to) => ({ from, to });
const mockFetch = async (url, init) => {
  const req = JSON.parse(init.body);
  const table = {
    eth_blockNumber: '0x64',
    eth_getBlockByNumber: {
      number: req.params[0], gasUsed: '0x1c9c380', gasLimit: '0x1c9c380', baseFeePerGas: '0x3b9aca00',
      transactions: [
        rpcTx('0xaaa1', '0x7a250d5630b4cf539739df2c5dacb4c659f2488d'),
        rpcTx('0xaaa1', '0xbbb2'),
        rpcTx('0xccc3', '0xdac17f958d2ee523a2206206994597c13d831ec7'),
        rpcTx('0xddd4', null),
      ],
    },
    getblockchaininfo: { blocks: 850000, difficulty: 8.1e13 },
    getmempoolinfo: { size: 3000, bytes: 1000000 },
    getnetworkhashps: 5e20,
    gettxoutsetinfo: { txouts: 180000000, total_amount: 19700000 },
    estimatesmartfee: { feerate: 0.0002 },
  };
  return {
    ok: true, status: 200,
    json: async () => ({ jsonrpc: '2.0', id: req.id, result: table[req.method] }),
  };
};
const ethObs = await EthRpcCollector({ url: 'https://mainnet.infura.io/v3/TEST', fetchImpl: mockFetch, windowBlocks: 3 }).observe();
assert(ethObs.kind === 'eth-observation' && ethObs.txCount === 12 && ethObs.uniqueAddresses === 6, 'eth observation: ' + ethObs.txCount + ' tx / ' + ethObs.uniqueAddresses + ' addr');
assert(ethObs.hubHits['uniswap-v2-router'] === 3 && ethObs.hubHits['usdt'] === 3 && ethObs.hubHits['weth'] === 0, 'eth hub flow counts');
assert(ethObs.contractCreations === 3, 'eth contract creations');
const btcObs = await BtcRpcCollector({ url: 'https://btc.example/rpc', fetchImpl: mockFetch }).observe();
assert(btcObs.kind === 'btc-observation' && btcObs.utxoCount === 180000000 && btcObs.mempoolTx === 3000, 'btc observation');
assert(btcObs.feeRateSatvb === 20, 'btc fee sat/vB: ' + btcObs.feeRateSatvb);
let err = null;
await EthRpcCollector({ url: 'https://x', fetchImpl: async () => ({ ok: false, status: 401 }) }).observe().catch((e) => { err = e; });
assert(err && err.code === 'UNAUTHORIZED', '401 → UNAUTHORIZED contract');
err = null;
await EthRpcCollector({ url: 'https://x', fetchImpl: async () => { throw new Error('net down'); } }).observe().catch((e) => { err = e; });
assert(err && err.code === 'UPSTREAM_UNAVAILABLE', 'transport → UPSTREAM_UNAVAILABLE');

section('sync normalize → model overwrite');
const ethPayload = normalizeEth(ethObs, { now: () => '2026-01-01T00:00:00Z' });
assert(validateAggregatePayload(ethPayload).length === 0, 'eth payload schema-valid');
const ec = ethPayload.chains.ethereum;
assert(ec.active_wallets > 1000 && ec.active_wallets === Math.round(6 * (86400 * 30 / 36) * 3), 'active wallet extrapolation');
assert(ec.clusters.length === 2, 'two observed hubs');
assert(ec.clusters.every((c) => c.share <= 0.45), 'hub share caps');
const shareSum = ec.clusters.reduce((a, c) => a + c.share, 0);
assert(shareSum <= 0.6 + 1e-9, 'total cluster share capped: ' + shareSum.toFixed(3));
assert(ec.wealth.zipf_alpha >= 0.75 && ec.wealth.zipf_alpha <= 2.4, 'zipf alpha bounded');
const overwritten = applyAggregates({}, ethPayload, 'ethereum');
assert(weightSum(overwritten) === shareSum, 'model weights = observed shares');
assert(overwritten.clusters[0].hub > 0.3 && overwritten.clusters[0].sigma < 0.22, 'concentration → hub/sigma');
const btcPayload = normalizeBtc(btcObs, { now: () => '2026-01-01T00:00:00Z' });
assert(validateAggregatePayload(btcPayload).length === 0, 'btc payload schema-valid');
assert(btcPayload.chains.bitcoin.clusters[0].label === 'mempool-active', 'btc activity cluster');
const fpA = payloadFingerprint(ethPayload);
const fpB = payloadFingerprint(JSON.parse(JSON.stringify(ethPayload)));
assert(fpA === fpB, 'fingerprint stable');
const ethPayload2 = normalizeEth(ethObs, { now: () => '2026-02-02T00:00:00Z' });
assert(fpA === payloadFingerprint(ethPayload2), 'fingerprint ignores generated_at');

section('sync listener (dedupe, backoff, fallback)');
const applied = [], statuses = [];
const listener = createSyncListener({
  collector: FixtureCollector(ethObs),
  chain: 'ethereum',
  apply: (m, meta) => applied.push(meta.fingerprint),
  onStatus: (s) => statuses.push(s.state),
  minIntervalMs: 0,
  intervalMs: 999999,
});
const r1 = await listener.syncNow();
assert(applied.length === 1 && r1.model, 'listener applied overwrite');
const r2 = await listener.syncNow();
assert(applied.length === 1 && r2.skipped === 'duplicate', 'unchanged content not re-applied');
assert(statuses.includes('syncing') && statuses.includes('live'), 'status transitions');
const failApplied = [];
const failListener = createSyncListener({
  collector: { observe: async () => { throw new Error('rpc offline'); } },
  chain: 'ethereum',
  apply: (m) => failApplied.push(m),
  onStatus: (s) => statuses.push(s.state),
  minIntervalMs: 0,
});
const r3 = await failListener.syncNow();
assert(failApplied.length === 0 && r3.error && r3.error.error.code === 'UPSTREAM_UNAVAILABLE', 'failure → fallback contract, model kept');
assert(failListener.getState().failures === 1, 'failure counted for backoff');
const cooldown = createSyncListener({
  collector: FixtureCollector(ethObs), chain: 'ethereum',
  apply: () => {}, onStatus: () => {}, minIntervalMs: 999999,
});
await cooldown.syncNow();
const r4 = await cooldown.syncNow();
assert(r4.skipped === 'cooldown', 'cadence cooldown enforced');

// ---------------------------------------------------------------- benchmark
section('derivation benchmark');
const benchN = 2000;
const t0 = performance.now();
for (let i = 0; i < benchN; i++) deriveWallet(BigInt(i + 1) * 0x9e3779b97f4a7c15n % (N - 1n) + 1n);
const dt = performance.now() - t0;
const perSec = Math.round(benchN / dt * 1000);
console.log('  ' + benchN + ' wallets in ' + dt.toFixed(0) + 'ms → ' + perSec + ' keys/s (single thread)');
assert(perSec > 500, 'throughput > 500 keys/s (got ' + perSec + ')');

console.log('\n' + (fail === 0 ? 'ALL TESTS PASSED (' + pass + ' assertions)' : fail + ' FAILED / ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
