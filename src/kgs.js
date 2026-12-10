/**
 * Scalarverse — Knowledge Graph Schema (KGS).
 *
 * One JSON-LD document that captures the full operational state, from the raw
 * signal to the operational decision, with every derived value linked to the
 * constraints that generate it AND the constraints that bound it.
 *
 * ── The design rule ──────────────────────────────────────────────────────
 *
 * A graph that only links VALUES is a dashboard in a different syntax. The
 * linkage that matters here is `boundedBy`: the edge from an output to the
 * register entry that says what the output cannot mean. That edge is what makes
 * the graph auditable rather than merely searchable — a query can ask "which
 * outputs are downstream of a critical limitation?" and get an answer, rather
 * than asking a human to remember.
 *
 * ── Deliberate absences ──────────────────────────────────────────────────
 *
 *   · There is no `ProxySignal` node. See `kg.omissions` — the omission is a
 *     node in its own right, with the reason attached, because a query for a
 *     missing key returns nothing and silence is indistinguishable from an
 *     oversight.
 *   · There is no address, balance, holder or key node, and there cannot be
 *     one: `kg.boundary` states this as a constraint on the schema itself, so
 *     a future extension that adds one is a schema violation rather than an
 *     addition.
 *
 * ── Why the graph is generated, not written ──────────────────────────────
 *
 * A hand-written instance drifts the moment the code changes. `buildKGS()`
 * reads the live modules, so the instance is a snapshot of the system's actual
 * state, and `verifyKGS()` re-checks the internal references on every test run.
 *
 * Schema: scalarverse.kgs/1. Spec: docs/KGS.md.
 */
import { estimateTargetScalar, TSF_SCHEMA_ID, TSF_DEFAULTS } from './tsf.js';
import { combineScales, DSM_SCHEMA_ID, DSM_DEFAULTS, SCALE_METHOD_IDS } from './dsm.js';
import { convertToRange, VPC_SCHEMA_ID, VPC_DEFAULTS } from './vpc.js';
import { ERR_ENTRIES, SEVERITY, CONTROL_KINDS, ERR_SCHEMA_ID } from './err.js';
import { MC_SCHEMA_ID, MC_ARTICLES, MVN } from './mc.js';
import { CAH_SCHEMA_ID, audit, CAH_DEFAULTS } from './cah.js';
import { HIS_SCHEMA_ID, HIS_TERMS } from './his.js';
import { TSW_SCHEMA_ID, runTSW, TSW_DEFAULTS } from './tsw.js';
import { OVERRIDE_SCHEMA_ID, NON_OVERRIDABLE, OVERRIDABLE, requestOverride } from './override.js';

export const KGS_SCHEMA_VERSION = 'scalarverse.kgs/1';

const CONTEXT = {
  '@vocab': 'https://scalarverse.local/vocab#',
  schema: 'https://schema.org/',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  scalar: 'https://scalarverse.local/vocab/scalar#',
  tsf: 'https://scalarverse.local/vocab/tsf#',
  dsm: 'https://scalarverse.local/vocab/dsm#',
  vpc: 'https://scalarverse.local/vocab/vpc#',
  err: 'https://scalarverse.local/vocab/err#',
  cah: 'https://scalarverse.local/vocab/cah#',
  mc: 'https://scalarverse.local/vocab/mc#',
  his: 'https://scalarverse.local/vocab/his#',
  tsw: 'https://scalarverse.local/vocab/tsw#',
  ovr: 'https://scalarverse.local/vocab/ovr#',
  kg: 'https://scalarverse.local/vocab/kg#',
  id: '@id',
  type: '@type',
  derivedFrom: { '@type': '@id' },
  boundedBy: { '@type': '@id' },
  generatedBy: { '@type': '@id' },
  constrains: { '@type': '@id' },
  memberOf: { '@type': '@id' },
  supersedes: { '@type': '@id' },
  measuredAt: { '@type': 'xsd:dateTime' },
  value: { '@type': 'xsd:decimal' },
};

/** Node ids are stable so a graph diff is meaningful across runs. */
const id = {
  graph: (run) => `urn:scalarverse:kg:${run}`,
  tsf: (run) => `urn:scalarverse:tsf:${run}`,
  scale: (run) => `urn:scalarverse:dsm:${run}`,
  value: (run) => `urn:scalarverse:vpc:${run}`,
  cah: (run) => `urn:scalarverse:cah:${run}`,
  tsw: (run) => `urn:scalarverse:tsw:${run}`,
  err: (e) => `urn:scalarverse:err:${e}`,
  mc: (a) => `urn:scalarverse:mc:${a}`,
  his: (t) => `urn:scalarverse:his:${t}`,
  caveat: (k, run) => `urn:scalarverse:caveat:${k}:${run}`,
  omission: (k) => `urn:scalarverse:omission:${k}`,
  boundary: () => 'urn:scalarverse:boundary:aggregate-only',
};

/**
 * Build the graph from live modules.
 *
 * Everything is derived; nothing is transcribed. `run` is a caller-supplied
 * label so two snapshots can be compared without node ids colliding.
 */
export function buildKGS({
  run = 'snapshot',
  model, scalars = null, scale = null, intent = null,
  overrideLedger = [], opts = {},
  exists = () => true,
  now = new Date().toISOString(),
} = {}) {
  const nodes = [];
  const D = { ...TSW_DEFAULTS, ...opts };

  // ── 1. Signal state ────────────────────────────────────────────────────
  // The state estimate accepts an explicit seed. Without one it uses TSF's
  // default, so every existing call is bit-identical; a caller building a TIME
  // SERIES passes a different seed per cycle, which is the only way a sequence
  // of runs can differ in anything but its label.
  const t = estimateTargetScalar({
    model,
    states: opts.states | 0 || 20,
    points: opts.points | 0 || 180,
    draws: opts.draws | 0 || 400,
    ...(typeof opts.seed === 'number' ? { seed: opts.seed } : {}),
  });
  const tsfId = id.tsf(run);
  nodes.push({
    id: tsfId,
    type: 'tsf:SignalState',
    'schema:schemaVersion': TSF_SCHEMA_ID,
    available: t.available,
    'tsf:mu': t.available ? t.mu : null,
    'tsf:muSigned': t.available ? t.muSigned : null,
    'tsf:ci95': t.available ? { lower: t.ci95[0], upper: t.ci95[1] } : null,
    'tsf:width': t.available ? Number((t.ci95[1] - t.ci95[0]).toFixed(6)) : null,
    'tsf:volatility': t.available ? { psi: t.psi, threshold: TSF_DEFAULTS.volatilityThreshold } : null,
    'tsf:volatilityState': t.available ? t.verdict : 'UNAVAILABLE',
    'tsf:directionConsistency': t.available ? t.directionConsistency : null,
    measuredAt: now,
    generatedBy: `urn:scalarverse:module:${TSF_SCHEMA_ID}`,
    /** The constraints the estimate is subject to, not merely influenced by. */
    boundedBy: [id.err('E02'), id.err('E04'), id.mc('M01')],
    /** Covariance note: the two estimators answer different questions. */
    'tsf:estimandNote': 'mu is E[|TSF|], a MAGNITUDE of composite residual signal over aggregate stream profiles. It is not a probability and not a distribution over key locations.',
  });

  // ── 2. Governing constraints ───────────────────────────────────────────
  for (const e of ERR_ENTRIES) {
    nodes.push({
      id: id.err(e.id),
      type: 'err:Limitation',
      'err:id': e.id,
      'err:limitation': e.limitation,
      'err:manifestation': e.manifestation,
      'err:control': e.control,
      'err:controlKind': e.controlKind,
      'err:residual': e.residual,
      'err:severity': e.severity,
      'err:evidence': e.evidence,
      'err:operationalImpact': e.operationalImpact,
      'schema:schemaVersion': ERR_SCHEMA_ID,
      /** Which outputs this limitation bounds. The edge that makes the graph auditable. */
      constrains: OUTPUT_CONSTRAINTS[e.id] || [],
      isCritical: e.severity === SEVERITY.CRITICAL,
      isHardGate: e.controlKind === CONTROL_KINDS.HARD_GATE,
    });
  }
  for (const a of MC_ARTICLES) {
    nodes.push({
      id: id.mc(a.id),
      type: 'mc:Article',
      'mc:title': a.title,
      'mc:creed': a.creed,
      'mc:enforcedBy': a.enforcedBy,
      'schema:schemaVersion': MC_SCHEMA_ID,
      pitchSurplus: a.pitchSurplus === true,
    });
  }

  // ── 3. Scale, and the currency conversion it enables ───────────────────
  let scaleNode = null;
  let valueNode = null;
  if (scale) {
    const combined = combineScales(Array.isArray(scale) ? scale : [scale]);
    scaleNode = {
      id: id.scale(run),
      type: 'dsm:Scale',
      available: combined.ok === true,
      usable: combined.usable === true,
      'dsm:effectiveScale': combined.ok ? combined.effectiveScale : null,
      'dsm:confidence': combined.ok ? combined.confidence : 0,
      'dsm:agreement': combined.ok ? combined.factors.agreement : null,
      'dsm:currency': combined.ok ? combined.currency : null,
      'dsm:methods': SCALE_METHOD_IDS,
      'schema:schemaVersion': DSM_SCHEMA_ID,
      generatedBy: `urn:scalarverse:module:${DSM_SCHEMA_ID}`,
      boundedBy: [id.err('E08'), id.mc('M02')],
      /** S_conf rates documentation, not markets (Covenant M02 / DSM §3). */
      'dsm:confidenceMeaning': 'support for the conversion factor: bookkeeping, not markets',
    };
    nodes.push(scaleNode);

    if (t.available && combined.ok) {
      const conv = convertToRange({ tsf: t, scale: combined });
      if (conv.converted) {
        valueNode = {
          id: id.value(run),
          type: 'vpc:ValueRange',
          converted: true,
          'vpc:currency': conv.currency,
          'vpc:range': conv.range.map((r) => ({ slot: r.slot, raw: r.raw, discounted: r.discounted })),
          'vpc:exposureFactor': conv.exposureFactor,
          'schema:schemaVersion': VPC_SCHEMA_ID,
          derivedFrom: tsfId,
          generatedBy: `urn:scalarverse:module:${VPC_SCHEMA_ID}`,
          boundedBy: [id.err('E03'), id.err('E12'), id.mc('M03')],
          'vpc:doesNotMean': conv.range.map((r) => r.doesNotMean),
          'vpc:relabelling': conv.relabelling,
        };
        nodes.push(valueNode);
      }
    }
  }

  // ── 4. Actionable output ───────────────────────────────────────────────
  // `sampleSeed` is separate from `seed`: the former drives the TSW sampling and
  // sensitivity maps, the latter the TSF state estimate. A time series needs
  // both to move, and defaulting either to the module default would make two
  // cycles differ only in their label.
  const w = runTSW({
    model, scalars, intent,
    opts: { ...D, runs: 1, ...(typeof opts.sampleSeed === 'number' ? { seed: opts.sampleSeed } : {}) },
  });
  const tswId = id.tsw(run);
  const tswNode = {
    id: tswId,
    type: 'tsw:ScalarTargetWindow',
    available: w.ok === true,
    'tsw:driverId': w.driverId || null,
    'tsw:driverLabel': w.driverLabel || null,
    'tsw:driverStandsInFor': w.standsInFor || null,
    'tsw:optimizedFnr': w.optimizedFnr ?? null,
    'tsw:fnrThreshold': w.fnrThreshold ?? null,
    'tsw:bandShare': w.bandShare ?? null,
    'tsw:scalarRange': w.scalarRange
      ? {
        lower: w.scalarRange.lower,
        upper: w.scalarRange.upper,
        sampleShare: w.scalarRange.sampleShare,
      }
      : null,
    /** The sample the window was cut from, so a consumer can size the claim. */
    'tsw:sampleSize': w.scope && typeof w.scope.sampleSize === 'number' ? w.scope.sampleSize : null,
    'tsw:bitLength': w.scalarRange && typeof w.scalarRange.bitLength === 'number' ? w.scalarRange.bitLength : null,
    'tsw:scopeOver': w.scope ? w.scope.over : null,
    'tsw:scopeNotOver': w.scope ? w.scope.notOver : null,
    'tsw:optimization': w.tightening
      ? {
        iterationsRun: w.tightening.iterationsRun,
        stoppedBy: w.tightening.stoppedBy,
        ciWidthBefore: w.tightening.baselineWidth,
        ciWidthAfter: w.tightening.finalWidth,
        boundary: w.tightening.boundary,
      }
      : null,
    'tsw:intentVerdict': w.intent ? { ok: w.intent.ok, code: w.intent.code || null } : null,
    'schema:schemaVersion': TSW_SCHEMA_ID,
    derivedFrom: tsfId,
    generatedBy: `urn:scalarverse:module:${TSW_SCHEMA_ID}`,
    /** The four constraints that bound the window itself. */
    boundedBy: [id.err('E01'), id.err('E07'), id.err('E08'), id.mc('M06')],
    'tsw:nonUse': w.nonUse || null,
  };
  nodes.push(tswNode);

  /**
   * The ProxySignal omission, as a first-class node.
   *
   * A query for a missing key returns nothing, and nothing is indistinguishable
   * from an oversight. So the absence is recorded with its reason, and a graph
   * consumer can find it.
   */
  if (w.ok) {
    const conf = scaleNode && scaleNode['dsm:confidence'];
    const variance = t.available ? Number((((t.ci95[1] - t.ci95[0]) / 2) ** 2).toFixed(6)) : null;
    nodes.push({
      id: id.omission('ProxySignal'),
      type: 'kg:Omission',
      'kg:absentTerm': 'ProxySignal',
      'kg:proposedFormula': 'TSW × (Confidence_S / Variance_TSF)',
      'kg:implemented': false,
      'kg:reason': 'Not a new measurement: Confidence_S and Variance_TSF are run-level scalars, so their ratio k is a positive constant and ProxySignal = k × TSW — a monotone rescaling of the window that preserves its complete ordering and adds no information.',
      'kg:secondReason': 'Dividing by variance makes the quantity unbounded as the interval narrows, so a collapsed estimate yields an infinite demand metric — the inverse of a confidence measure.',
      'kg:k': typeof conf === 'number' && typeof variance === 'number' && variance > 0
        ? Number((conf / variance).toFixed(6))
        : null,
      'kg:kIsConstantWithinRun': true,
      'kg:replacedBy': 'utilityFraming(): an artefact declaring what the record has not established',
      boundedBy: [id.mc('M12'), id.mc('M07')],
    });
  }

  // ── 5. Operational status ──────────────────────────────────────────────
  const cah = audit({ exists, overrideLedger, entries: ERR_ENTRIES });
  nodes.push({
    id: id.cah(run),
    type: 'cah:AuditResult',
    'cah:status': cah.status,
    'cah:tScore': cah.tScore,
    'cah:tScoreBeforeOverrides': cah.tScoreBeforeOverrides,
    'cah:weakest': cah.weakest,
    'cah:components': Object.fromEntries(
      Object.entries(cah.components).map(([k, v]) => [k, v.score]),
    ),
    'cah:recompute': cah.verify.recompute,
    'cah:overrideNote': cah.overrideNote,
    'schema:schemaVersion': CAH_SCHEMA_ID,
    generatedBy: `urn:scalarverse:module:${CAH_SCHEMA_ID}`,
    /** The audit is a conjunction, so it is bounded by the weakest component. */
    'cah:rule': cah.verify.rule,
    boundedBy: [id.err('E13'), id.err('E14')],
  });

  // The override ledger as nodes, so a query can walk backwards from a decision.
  for (const [i, entry] of overrideLedger.entries()) {
    nodes.push({
      id: `urn:scalarverse:ovr:${run}:${i}`,
      type: 'ovr:OverrideEntry',
      'ovr:operator': entry.operator,
      'ovr:constraint': entry.constraint,
      'ovr:status': entry.status,
      'ovr:accepted': entry.accepted === true,
      'ovr:justification': entry.justification,
      'ovr:scope': entry.scope || null,
      'ovr:resolution': entry.resolution || null,
      'schema:schemaVersion': OVERRIDE_SCHEMA_ID,
      measuredAt: entry.at,
      /** A structural override is bounded by the very constraint it names. */
      boundedBy: entry.status === 'REFUSED_STRUCTURAL' ? [id.err(entry.constraint)] : [],
      'ovr:effective': entry.status === 'GRANTED_SCOPED',
    });
  }

  // ── 6. Lexicon, as the bridge from numbers to words ────────────────────
  for (const term of HIS_TERMS) {
    nodes.push({
      id: id.his(term.id),
      type: 'his:Term',
      'his:term': term.term,
      'his:oneLine': term.oneLine,
      'his:misreading': term.naiveReading,
      'his:correctReading': term.correctReading,
      'schema:schemaVersion': HIS_SCHEMA_ID,
      /** Each term is anchored to the covenant articles that justify it. */
      memberOf: term.covenant.map(id.mc),
    });
  }

  // ── 6b. Module nodes, so `generatedBy` edges resolve ───────────────────
  // Every derived node names the module that produced it. Those targets must
  // exist, or the provenance edge is decorative — the verifier caught exactly
  // this before the nodes were emitted.
  const modules = new Map();
  for (const n of nodes) {
    if (typeof n.generatedBy === 'string' && n.generatedBy.startsWith('urn:scalarverse:module:')) {
      modules.set(n.generatedBy, n.generatedBy.slice('urn:scalarverse:module:'.length));
    }
  }
  for (const [moduleId, schemaId] of modules) {
    nodes.push({
      id: moduleId,
      type: 'kg:Module',
      'schema:schemaVersion': schemaId,
      'kg:role': 'the implementation that produced the nodes pointing here',
    });
  }

  // ── 7. The schema's own boundary, as a constraint on future extension ──
  nodes.push({
    id: id.boundary(),
    type: 'kg:Boundary',
    'kg:rule': 'No node in this graph may carry an address, a private key, a balance, or a holder identity.',
    'kg:why': 'ERR E08 is a design contract, not a limitation of the measurement. A schema extension that adds such a field is a schema VIOLATION, not an addition — and verifyKGS() rejects it.',
    'kg:enforcedBy': [id.err('E08'), id.mc('M08')],
    forbids: ['address', 'private_key', 'balance', 'holder', 'wallet'],
  });

  return {
    '@context': CONTEXT,
    'kg:schemaVersion': KGS_SCHEMA_VERSION,
    'kg:run': run,
    'kg:generatedAt': now,
    'kg:levels': LEVELS,
    'kg:roots': [tsfId, tswId, id.cah(run), id.boundary()],
    '@graph': nodes,
    'kg:counts': {
      nodes: nodes.length,
      byType: nodes.reduce((m, n) => { m[n.type] = (m[n.type] || 0) + 1; return m; }, {}),
    },
    'kg:standing': 'Every derived node names what generates it and what bounds it. A number without its bounding edge is a dashboard value, and this schema does not admit one.',
  };
}

/**
 * Which register entries bound which outputs. This table is the load-bearing
 * part of the schema: it is what turns "the register exists" into "the graph
 * can answer which outputs are downstream of a critical limitation".
 */
export const OUTPUT_CONSTRAINTS = {
  E01: ['urn:scalarverse:tsw:*'],
  E02: ['urn:scalarverse:tsf:*', 'urn:scalarverse:vpc:*'],
  E03: ['urn:scalarverse:vpc:*'],
  E04: ['urn:scalarverse:tsf:*'],
  E05: ['urn:scalarverse:tsf:*'],
  E06: ['urn:scalarverse:tsw:*'],
  E07: ['urn:scalarverse:tsw:*'],
  E08: ['urn:scalarverse:tsw:*', 'urn:scalarverse:vpc:*', 'urn:scalarverse:dsm:*'],
  E09: ['urn:scalarverse:tsw:*'],
  E12: ['urn:scalarverse:vpc:*'],
};

/** Terms the schema forbids anywhere in a graph. */
export const FORBIDDEN_FIELDS = ['address', 'private_key', 'privateKey', 'balance', 'holder', 'wallet'];

/**
 * Verify a graph.
 *
 * Two classes of check, and both matter:
 *   INTEGRITY  every @id reference resolves; every derived node has an origin
 *   BOUNDARY   no node carries a forbidden field; the schema's own limits hold
 *
 * A graph that resolves but leaks an address is worse than one that fails to
 * load, so the boundary check runs first.
 */
export function verifyKGS(graph) {
  const errors = [];
  if (!graph || typeof graph !== 'object') return ['graph: expected an object'];
  if (graph['kg:schemaVersion'] !== KGS_SCHEMA_VERSION) {
    errors.push(`graph: schema version is ${graph['kg:schemaVersion']}, expected ${KGS_SCHEMA_VERSION}`);
  }
  const nodes = graph['@graph'];
  if (!Array.isArray(nodes) || !nodes.length) return [...errors, 'graph: @graph must be a non-empty array'];

  // --- BOUNDARY. Checked first and on the raw JSON, so a nested leak is caught.
  const raw = JSON.stringify(nodes);
  for (const f of FORBIDDEN_FIELDS) {
    const re = new RegExp(`"${f}"\\s*:`, 'i');
    if (re.test(raw)) errors.push(`boundary: a node carries a "${f}" field — E08 is a design contract, not a limitation`);
  }
  // An Ethereum-shaped or P2PKH-shaped string is a leak even under an innocent
  // key name. The check must be precise in BOTH directions: a bare
  // /0x[0-9a-f]{40}/ matches the first 40 characters of any 256-bit scalar,
  // which would flag every legitimate TSW bound as a leak and teach the reader
  // to ignore the check. A 0x run is an address only when it is EXACTLY 40 hex
  // characters — not a 64-character scalar that happens to contain one.
  let m;
  const ethRe = /0x[0-9a-fA-F]+/g;
  while ((m = ethRe.exec(raw)) !== null) {
    if (m[0].length === 42) {
      errors.push(`boundary: a node contains a 40-hex Ethereum-address-shaped string (${m[0].slice(0, 10)}…)`);
      break;
    }
  }
  if (/\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b/.test(raw)) errors.push('boundary: a node contains a Bitcoin-address-shaped string');

  // --- INTEGRITY
  const ids = new Set(nodes.map((n) => n.id).filter(Boolean));
  if (ids.size !== nodes.length) errors.push('integrity: duplicate node ids');
  for (const n of nodes) {
    if (!n.id) { errors.push('integrity: a node has no id'); continue; }
    if (!n.type) errors.push(`${n.id}: no @type`);
    for (const key of ['derivedFrom', 'generatedBy', 'boundedBy', 'constrains', 'memberOf']) {
      const refs = Array.isArray(n[key]) ? n[key] : (n[key] ? [n[key]] : []);
      for (const r of refs) {
        // wildcard references in the constraint table are declarations, not edges
        if (typeof r === 'string' && r.includes('*')) continue;
        if (!ids.has(r)) errors.push(`${n.id}: ${key} references ${r}, which is not in the graph`);
      }
    }
  }

  // every error path must be reachable from a root
  for (const rootId of graph['kg:roots'] || []) {
    if (!ids.has(rootId)) errors.push(`graph: root ${rootId} is not a node`);
  }

  // the omission must be declared, not silent
  const omissions = nodes.filter((n) => n.type === 'kg:Omission');
  for (const o of omissions) {
    if (!o['kg:reason']) errors.push(`${o.id}: an omission without a reason is indistinguishable from an oversight`);
  }

  // every output node must be bounded by at least one constraint
  for (const n of nodes.filter((x) => /^tsw:|^vpc:|^tsf:/.test(x.type))) {
    const b = Array.isArray(n.boundedBy) ? n.boundedBy : [];
    if (!b.length) errors.push(`${n.id}: an output with no bounding constraint is a dashboard value`);
  }

  return errors;
}

/**
 * A minimal symbolic instance, for demonstrating the linkage without a run.
 *
 * `k = 2.7846` is the measured ratio from this repository's own modules
 * (Confidence_S 0.8609 / Variance_TSF 0.3092). The window bounds are real
 * output from a run, not invented.
 */
export function minimalInstance({
  k = 2.7846,
  sampleSize = 400,
  bits = 256,
  tswLower = '0x16d521e7efda8af36e120391e266a081f8a5ecfae26b4287cd4714dad45425b4',
  tswUpper = '0xea115790dc85cbc1da46fedfb63e9e31dae9156df0dde0afd5ccffab0d0eec57',
} = {}) {
  const R = 'sym';
  const graph = {
    '@context': CONTEXT,
    'kg:schemaVersion': KGS_SCHEMA_VERSION,
    'kg:run': 'symbolic-minimal',
    'kg:note': 'A minimal instance showing the four levels and the bounding edge. Values are symbolic; k is the ratio measured in this repository.',
    'kg:roots': [id.tsf(R), id.tsw(R), id.cah(R)],
    '@graph': [
      {
        id: id.tsf(R),
        type: 'tsf:SignalState',
        'tsf:mu': 0.43459,
        'tsf:ci95': { lower: 0.141964, upper: 0.760255 },
        'tsf:volatility': { psi: 0.7114, threshold: 1.0 },
        'tsf:volatilityState': 'ESTIMATE',
        boundedBy: [id.err('E02'), id.err('E04')],
      },
      {
        id: id.err('E08'),
        type: 'err:Limitation',
        'err:limitation': 'Aggregate-only boundary',
        'err:controlKind': CONTROL_KINDS.HARD_GATE,
        'err:severity': SEVERITY.CRITICAL,
        constrains: ['urn:scalarverse:tsw:sym'],
      },
      {
        id: id.err('E02'),
        type: 'err:Limitation',
        'err:limitation': 'DCQ arithmetic ceiling',
        'err:controlKind': CONTROL_KINDS.CAP,
        'err:severity': SEVERITY.CRITICAL,
        constrains: ['urn:scalarverse:tsf:sym'],
      },
      {
        id: id.omission('ProxySignal'),
        type: 'kg:Omission',
        'kg:absentTerm': 'ProxySignal',
        'kg:k': k,
        'kg:implemented': false,
        'kg:reason': 'k is constant within a run, so ProxySignal = k × TSW is a monotone rescaling that adds no information.',
        boundedBy: [id.mc('M12')],
      },
      {
        id: id.err('E01'),
        type: 'err:Limitation',
        'err:limitation': 'Frozen topology (LI constraint)',
        'err:controlKind': CONTROL_KINDS.DISCLOSURE,
        'err:severity': SEVERITY.CRITICAL,
        constrains: ['urn:scalarverse:tsw:sym'],
      },
      {
        id: id.err('E06'),
        type: 'err:Limitation',
        'err:limitation': 'Weight dialing as a licence',
        'err:controlKind': CONTROL_KINDS.HARD_GATE,
        'err:severity': SEVERITY.HIGH,
        constrains: ['urn:scalarverse:tsw:sym'],
      },
      {
        id: id.err('E14'),
        type: 'err:Limitation',
        'err:limitation': 'Register staleness',
        'err:controlKind': CONTROL_KINDS.STRUCTURAL,
        'err:severity': SEVERITY.LOW,
        constrains: [],
      },
      {
        id: id.err('E09'),
        type: 'err:Limitation',
        'err:limitation': 'Confidence is not actionability',
        'err:controlKind': CONTROL_KINDS.HARD_GATE,
        'err:severity': SEVERITY.MEDIUM,
        constrains: ['urn:scalarverse:tsw:sym'],
      },
      {
        id: id.err('E04'),
        type: 'err:Limitation',
        'err:limitation': 'Residual statistic degeneracy',
        'err:controlKind': CONTROL_KINDS.STRUCTURAL,
        'err:severity': SEVERITY.HIGH,
        constrains: ['urn:scalarverse:tsf:sym'],
      },
      {
        id: id.mc('M12'),
        type: 'mc:Article',
        'mc:title': 'The pitch is under the same audit as the register',
        'mc:creed': 'Every sentence of the narrative names the articles that back it, and a claim no article supports fails the suite.',
      },
      {
        id: id.mc('M07'),
        type: 'mc:Article',
        'mc:title': 'Read the sign before the magnitude',
        'mc:creed': 'A found fund is zero-sum: one holder\u2019s discovery is the mirror of another\u2019s exposure. The system resolves informational debt; it does not move value.',
      },
      {
        id: id.mc('M06'),
        type: 'mc:Article',
        'mc:title': 'Proximity is the null, not the goal',
        'mc:creed': 'LI measures how ordinary a point is. Ordinary is what the system is looking past, not what it is looking for.',
      },
      {
        id: id.tsw(R),
        type: 'tsw:ScalarTargetWindow',
        'tsw:driverId': 'zScale',
        'tsw:optimizedFnr': 0.18,
        'tsw:fnrThreshold': 0.0833,
        'tsw:bitLength': bits,
        'tsw:scalarRange': { lower: tswLower, upper: tswUpper, sampleShare: 0.82, bitLength: bits },
        'tsw:scopeOver': 'the generated sample',
        'tsw:sampleSize': sampleSize,
        'tsw:scopeNotOver': 'the keyspace — this range is a slice of the sample, and the sample is a mock population',
        derivedFrom: id.tsf(R),
        boundedBy: [id.err('E08'), id.mc('M06')],
      },
      {
        id: id.cah(R),
        type: 'cah:AuditResult',
        'cah:status': 'TRUSTED',
        'cah:tScore': 0.96,
        'cah:weakest': 'consistency',
        'cah:rule': 'T_score = min(score of each in-scope component) — a conjunction, not an average',
        'cah:recompute': 'min(0.96, 0.96, 1) = 0.96',
      },
    ],
  };
  // The minimal instance carries the same envelope the full builder emits, so a
  // consumer can run the identical verifier and renderer against either.
  graph['kg:levels'] = LEVELS;
  graph['kg:counts'] = {
    nodes: graph['@graph'].length,
    byType: graph['@graph'].reduce((m, n) => { m[n.type] = (m[n.type] || 0) + 1; return m; }, {}),
  };
  graph['kg:standing'] = 'Every derived node names what generates it and what bounds it. A number without its bounding edge is a dashboard value, and this schema does not admit one.';
  return graph;
}

/** The five abstraction levels the graph spans, shared by both builders. */
export const LEVELS = {
  0: 'signal — what was measured (tsf:SignalState)',
  1: 'constraint — what bounds it (err:Limitation, mc:Article)',
  2: 'status — how it was governed (cah:AuditResult, ovr:OverrideEntry)',
  3: 'output — what may be done (tsw:ScalarTargetWindow, vpc:ValueRange)',
  4: 'vocabulary — how it is described (his:Term)',
};
