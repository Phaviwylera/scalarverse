#!/usr/bin/env node
/**
 * Scalarverse — CAH endpoint (the external compliance hook).
 *
 * The spec calls for a standardized external API, so this is a real HTTP
 * server rather than a function the auditor has to trust us to call. It
 * exposes only what the audit contract requires and nothing else.
 *
 *   POST /audit
 *     body: { "querySet": { "scope": "all" }, "driftTolerance": 0.15,
 *             "baseline": { "tScore": 0.82 } }
 *     200: the CAH response (schema scalarverse.cah/1)
 *     400: a malformed query — the hook refuses rather than guessing
 *
 *   GET /health   liveness only, no system state
 *   GET /schema   the request contract, so a consumer needs no documentation
 *
 * ── Design constraints, and why ───────────────────────────────────────────
 *
 *   · Read-only. The hook cannot mutate the system it audits; an audited party
 *     that can be altered by the audit is not being audited.
 *   · No authentication is implemented here, and that is stated rather than
 *     implied: deployment must sit behind the operator's own auth proxy. A
 *     compliance endpoint with a toy token scheme would be worse than one that
 *     says plainly where the boundary is.
 *   · No address, wallet, balance or holder data can be returned, because none
 *     reaches this process (ERR E08). The audit surface is the register, the
 *     covenant and the deployment gate.
 *
 * Usage: node src/cah-server.js [--port 8787] [--host 0.0.0.0]
 */
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { audit, CAH_SCHEMA_ID, CAH_QUERY_SCOPES, CAH_DEFAULTS, cahSummary } from './cah.js';
import { ERR_ENTRIES } from './err.js';

const argv = process.argv.slice(2);
const argOf = (name) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const PORT = Number(argOf('port') || process.env.CAH_PORT || 8787);
const HOST = argOf('host') || process.env.CAH_HOST || '0.0.0.0';
const MAX_BODY = 64 * 1024;

const CONTRACT = {
  schema: CAH_SCHEMA_ID,
  endpoint: 'POST /audit',
  request: {
    querySet: {
      type: 'object',
      optional: true,
      fields: {
        scope: { type: 'string', enum: CAH_QUERY_SCOPES, default: 'all' },
      },
    },
    driftTolerance: {
      type: 'number',
      optional: true,
      range: [0, 1],
      default: CAH_DEFAULTS.defaultDriftTolerance,
      meaning: 'the acceptable degradation of the process relative to the supplied baseline',
    },
    baseline: {
      type: 'object',
      optional: true,
      fields: { tScore: { type: 'number', range: [0, 1] } },
      meaning: 'a previously recorded T_score. Drift is measured against this, not against perfection.',
    },
  },
  response: {
    status: ['TRUSTED', 'DEGRADED', 'REFUSE', 'DRIFT_EXCEEDED', 'REJECTED'],
    tScore: 'min of the in-scope components — a conjunction, not an average',
    keys: ['schema', 'at', 'status', 'tScore', 'querySet', 'components', 'verify', 'doesNotMean'],
    note: 'The `verify` block contains every component value and a `recompute` string, so a third party can confirm the score with a calculator.',
  },
  limits: [
    'T_score is not a probability, a security rating, a valuation, or a certification.',
    'It reports governance, documentation and self-consistency — not correctness.',
    'This server exposes no address, wallet, balance or holder data, by construction.',
  ],
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('body exceeds ' + MAX_BODY + ' bytes')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function send(res, code, obj) {
  const body = JSON.stringify(obj, null, 2);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  });
  res.end(body);
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') { send(res, 204, {}); return; }

    if (req.method === 'GET' && req.url === '/health') {
      send(res, 200, { ok: true, schema: CAH_SCHEMA_ID, entries: ERR_ENTRIES.length });
      return;
    }
    if (req.method === 'GET' && req.url === '/schema') { send(res, 200, CONTRACT); return; }

    if (req.url !== '/audit') {
      send(res, 404, { error: 'not found', routes: ['POST /audit', 'GET /health', 'GET /schema'] });
      return;
    }
    if (req.method !== 'POST') {
      send(res, 405, { error: 'method not allowed', allow: 'POST' });
      return;
    }

    const raw = await readBody(req);
    let body = {};
    if (raw.trim()) {
      try { body = JSON.parse(raw); } catch (err) {
        send(res, 400, { schema: CAH_SCHEMA_ID, status: 'REJECTED', tScore: null, errors: ['body: not valid JSON — ' + err.message] });
        return;
      }
    }
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      send(res, 400, { schema: CAH_SCHEMA_ID, status: 'REJECTED', tScore: null, errors: ['body: expected a JSON object'] });
      return;
    }

    // Unknown fields are refused, not ignored: a silently dropped constraint
    // would let a caller believe they had restricted the audit when they had not.
    const allowed = new Set(['querySet', 'driftTolerance', 'baseline']);
    const unknown = Object.keys(body).filter((k) => !allowed.has(k));
    if (unknown.length) {
      send(res, 400, {
        schema: CAH_SCHEMA_ID, status: 'REJECTED', tScore: null,
        errors: [`body: unknown field(s) ${unknown.join(', ')} — refused rather than ignored, because a dropped constraint looks satisfied`],
        allowed: [...allowed],
      });
      return;
    }

    const result = audit({
      querySet: body.querySet,
      driftTolerance: body.driftTolerance,
      baseline: body.baseline,
      exists: (p) => existsSync(p),
      entries: ERR_ENTRIES,
    });

    const code = result.status === 'REJECTED' ? 400 : 200;
    console.log(`${new Date().toISOString()} ${code} ${cahSummary(result)}`);
    send(res, code, result);
  } catch (err) {
    console.error(err);
    send(res, 500, { schema: CAH_SCHEMA_ID, status: 'REJECTED', tScore: null, errors: [String(err && err.message || err)] });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`CAH endpoint on http://${HOST}:${PORT}`);
  console.log('  POST /audit   { querySet: { scope }, driftTolerance, baseline }');
  console.log('  GET  /schema  the request contract');
  console.log('  GET  /health  liveness');
  console.log('  No auth is implemented here by design — put this behind your own proxy.');
});
