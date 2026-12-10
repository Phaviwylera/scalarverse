/**
 * CAH endpoint contract test — boots the REAL src/cah-server.js on a free port
 * and drives it over HTTP, because the value of an external verification API is
 * precisely that a third party can call it. Testing the handler in-process would
 * prove the function works, not that the contract does.
 *
 * Run:  node tests/cah-endpoint.mjs
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8791;
const BASE = `http://127.0.0.1:${PORT}`;

let fail = 0;
const assert = (cond, msg) => {
  if (!cond) { console.log('  FAIL:', msg); fail++; }
  else console.log('  ok  ', msg);
};

const child = spawn(process.execPath, [join(root, 'src/cah-server.js'), '--port', String(PORT), '--host', '127.0.0.1'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
const logs = [];
child.stdout.on('data', (d) => logs.push(String(d)));
child.stderr.on('data', (d) => logs.push(String(d)));

/** Wait for the server to accept connections. */
async function waitReady(ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(BASE + '/health');
      if (r.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 60));
  }
  return false;
}

const post = (body) => fetch(BASE + '/audit', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

try {
  console.log('\n== CAH endpoint contract');
  const up = await waitReady();
  assert(up, 'server boots and answers /health');
  if (!up) {
    console.log(logs.join(''));
    process.exit(1);
  }

  // --- routing -----------------------------------------------------------
  const health = await (await fetch(BASE + '/health')).json();
  assert(health.ok === true && health.schema === 'scalarverse.cah/1', 'health reports the schema, not just liveness');

  const schema = await (await fetch(BASE + '/schema')).json();
  assert(schema.endpoint === 'POST /audit', 'the schema endpoint states the contract');
  assert(Array.isArray(schema.limits) && schema.limits.length >= 3, 'and the limits, so a consumer needs no other document');

  assert((await fetch(BASE + '/nonexistent')).status === 404, 'an unknown route is 404');
  assert((await fetch(BASE + '/audit')).status === 405, 'GET /audit is 405 — the hook is not a read surface');

  // --- the happy path ----------------------------------------------------
  const r = await post({ querySet: { scope: 'all' }, driftTolerance: 0.15 });
  assert(r.status === 200, 'a valid query returns 200');
  const body = await r.json();
  assert(body.schema === 'scalarverse.cah/1', 'the response carries the schema');
  assert(typeof body.tScore === 'number', 'and a T_score');
  assert(body.verify && body.verify.rule && body.verify.recompute, 'and the rule and recompute string');
  assert(Array.isArray(body.verify.independentlyCheckable) && body.verify.independentlyCheckable.length === 3,
    'and instructions for checking each component independently');
  assert(Array.isArray(body.doesNotMean) && body.doesNotMean.length >= 3, 'and what the score does not mean');

  // T_score must be re-derivable from the body alone — the whole point.
  const m = body.verify.recompute.match(/min\(([^)]+)\) = ([\d.]+)/);
  assert(m, 'the recompute string is parseable without knowing the system');
  if (m) {
    const recomputed = Math.min(...m[1].split(',').map(Number));
    assert(Math.abs(recomputed - body.tScore) < 1e-9, 'and matches the reported T_score');
  }

  // --- refusals, all at the HTTP level -----------------------------------
  const badScope = await post({ querySet: { scope: 'everything' } });
  assert(badScope.status === 400, 'an unknown scope is 400, not a silent widening');
  const badScopeBody = await badScope.json();
  assert(badScopeBody.status === 'REJECTED' && badScopeBody.tScore === null, 'and returns no score at all');

  const badTol = await post({ driftTolerance: 5 });
  assert(badTol.status === 400, 'an out-of-range driftTolerance is 400');

  const unknownField = await post({ auditEverything: true });
  assert(unknownField.status === 400, 'an unknown field is refused, not ignored');
  const uf = await unknownField.json();
  assert(/looks satisfied/.test(uf.errors[0]), 'and says why ignoring it would be unsafe');

  assert((await post('{ not json')).status === 400, 'malformed JSON is 400');
  assert((await post([])).status === 400, 'an array body is 400');

  // --- drift over the wire -----------------------------------------------
  const drifted = await (await post({ baseline: { tScore: 0.95 }, driftTolerance: 0.1 })).json();
  assert(drifted.status === 'DRIFT_EXCEEDED', 'a baseline beyond tolerance reports drift: ' + drifted.status);
  assert(/DRIFT:/.test(drifted.drift.reading), 'with a quotable sentence');

  // --- scope selection ---------------------------------------------------
  const reg = await (await post({ querySet: { scope: 'register' } })).json();
  assert(reg.verify.inScope.length === 1, 'scope selects the components that participate in the minimum');
  assert(reg.tScore === reg.components.audit.score, 'and T is that component');

  // --- the aggregate-only boundary holds at the API surface -------------
  const raw = JSON.stringify(body);
  assert(!/0x[0-9a-fA-F]{40}/.test(raw), 'no address appears anywhere in an audit response');
  assert(!/private_key|balance|holder/i.test(raw), 'no key, balance or holder data appears');

  console.log('\n' + (fail ? fail + ' FAILED' : 'CAH CONTRACT PASSED'));
} finally {
  child.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 120));
  if (!child.killed) child.kill('SIGKILL');
}
process.exit(fail ? 1 : 0);
