/**
 * Scalarverse — sequential range sweep: address + scalar, one per line.
 *
 *   node scripts/sweep-range.mjs --from 10000000 --count 1000000
 *   node scripts/sweep-range.mjs --from 10000000 --count 1000000 --out sweep.txt
 *   node scripts/sweep-range.mjs --from 10000000 --to 20000000
 *
 * Writes the SAME format as the in-app export, so the two are interchangeable:
 *
 *     <public_ethereum_address> <scalar_value>
 *
 * Two values, nothing else. No private key, no header, no blank lines.
 *
 * ── What this is, and what it is not ──────────────────────────────────────
 *
 * This is a SEQUENTIAL ENUMERATION of a range you explicitly choose. It is not
 * a search, and it does not find anything: it derives the address for every
 * scalar in [from, from+count), the way you would if you typed each number
 * into Locate.
 *
 * The scalar IS the private key for the address beside it. That is true of
 * every keypair ever generated, here and everywhere; this tool makes the
 * correspondence adjacent rather than scattered. Treat the output file as a
 * key store.
 *
 * ── The 2^128 floor, and why it is a refusal ────────────────────────────
 *
 * NOTHING below 2^128 is ever written. `--from` must be >= 2^128; a range
 * that dips under it is refused before a single key is derived. Two reasons,
 * and the second is the one that matters:
 *
 *   < 2^32     published puzzle ranges. These are swept continuously by third
 *              parties; a key there is effectively public the moment it exists.
 *   < 2^128    searchable. A GPU rig reaches 2^64 in days, and the trend does
 *              not stop there. A key that can be found by someone else is not
 *              a key, it is a coincidence. 2^128 is the first power of two
 *              that no existing compute reaches.
 *
 * A warning would have been enough for an operator who reads warnings. The
 * floor is enforced because the failure mode is silent: the file looks like
 * every other file, and nothing about it says "these are already found." The
 * only safe default for a range that cannot hold a safe key is to refuse it.
 *
 * The upper end is not enforced, because 2^256 is the secp256k1 key space and
 * every value below N is a legitimate draw. `--from 2^128 --count 1000000`
 * produces sequentially-derived keys in the valid range; they are still
 * sequential, and therefore still a pattern rather than a random draw, which
 * the banner says plainly.
 *
 * ── Cost ─────────────────────────────────────────────────────────────────
 *
 * Measured on this machine: ~1,215 key/s single-threaded (scripts and the test
 * benchmark use the same derivation path). A million rows is ~14 minutes and
 * ~52 MB of text. There is no parallel worker here on purpose: a sweep is a
 * deliberate, bounded act, and a "start it and forget it" button is exactly
 * what makes people sweep further than they meant to.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveWallet } from '../src/derivation.js';
import { auditScalar } from '../src/audit.js';
import { PUZZLE_RANGE, SMALL_RANGE } from '../src/audit.js';
import { N as SECP256K1_N } from '../src/secp256k1.js';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * The hard floor. 2^128 — the same boundary `src/population.js` draws from,
 * enforced here as a refusal rather than a warning. (`SMALL_RANGE` in the
 * audit module stays at 2^64: it grades the keys a user already holds, and
 * a 100-bit key really is only "small", not unsearchable.)
 */
export const MIN_SWEEP_SCALAR = 1n << 128n;

/**
 * The exclusivity of a sweep is in the file, so the check is too: no range may
 * begin below the floor, and no range may produce a scalar outside the
 * secp256k1 key range [1, N-1].
 */
export function assertSweepable(from, to) {
  if (from < MIN_SWEEP_SCALAR) {
    throw new Error('refusing: --from ' + from + ' is below 2^128 ('
      + MIN_SWEEP_SCALAR + '). Scalars below 2^128 are searchable and, below '
      + '2^32, are in published puzzle range. No key below 2^128 is written by this script.');
  }
  if (to > SECP256K1_N) {
    throw new Error('refusing: the range reaches ' + to + ', beyond the secp256k1 key '
      + 'range (N = ' + SECP256K1_N + '). Scalars at or above N are not valid keys.');
  }
}

/** Parse CLI flags into { from, count, to, out, limit }. */
export function parseArgs(argv) {
  const flags = { from: null, count: null, to: null, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(a + ' requires a value');
      return v;
    };
    if (a === '--from') flags.from = BigInt(next());
    else if (a === '--count') flags.count = BigInt(next());
    else if (a === '--to') flags.to = BigInt(next());
    else if (a === '--out') flags.out = next();
    else if (a === '--help' || a === '-h') flags.help = true;
    else throw new Error('unknown flag: ' + a);
  }
  return flags;
}

/**
 * The range a set of flags describes, validated.
 *
 * Returns { from, to, count } with `to` EXCLUSIVE. Refuses an empty or
 * reversed range rather than silently producing nothing.
 */
export function resolveRange(flags) {
  if (flags.from === null) throw new Error('--from is required');
  const from = flags.from;
  if (from < 0n) throw new Error('--from must be >= 0');
  let to;
  if (flags.to !== null && flags.count !== null) throw new Error('pass --to or --count, not both');
  if (flags.to !== null) {
    to = flags.to;
  } else if (flags.count !== null) {
    if (flags.count < 1n) throw new Error('--count must be >= 1');
    to = from + flags.count;
  } else {
    throw new Error('one of --to or --count is required');
  }
  if (to <= from) throw new Error('the range is empty: --to must exceed --from');
  const count = to - from;
  assertSweepable(from, to);
  return { from, to, count };
}

/**
 * Classify a range by the audit module's own thresholds, without deriving
 * anything. Used to warn before a sweep starts.
 */
export function classifyRange(from, to) {
  const classes = [];
  if (from < Number(PUZZLE_RANGE)) classes.push('PUZZLE_RANGE');
  else if (from < Number(SMALL_RANGE)) classes.push('SMALL_SCALAR');
  if (to > Number(SMALL_RANGE) && to > Number(PUZZLE_RANGE)) classes.push('spans above 2^64');
  return classes;
}

/** One line: "<address> <scalar>". Shared shape with buildAddressTxt(). */
export function sweepLine(scalar) {
  const rec = deriveWallet(scalar);
  if (!rec.valid) return null;
  return rec.public_ethereum_address + ' ' + rec.scalar_value;
}

/** Derive a range into a single text payload. Pure; used by tests. */
export function sweepRange({ from, count, onProgress = null }) {
  const lines = [];
  const checkpoints = [];
  for (let i = 0n; i < count; i++) {
    const scalar = from + i;
    const line = sweepLine(scalar);
    if (line) lines.push(line);
    // Record the audit classification of each row class exactly once, so the
    // output's provenance says which ranges it touched.
    if (i === 0n || i === count - 1n) {
      const a = auditScalar(scalar.toString());
      checkpoints.push({ scalar: scalar.toString(), findings: a.findings.map((f) => f.code) });
    }
    if (onProgress && (i % 5000n === 0n)) onProgress(i, count);
  }
  return { text: lines.length ? lines.join('\n') + '\n' : '', count: lines.length, checkpoints };
}

// ─────────────────────────────────────────────────────────────── CLI entry
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const log = (...a) => console.error(...a);
  try {
    const flags = parseArgs(process.argv.slice(2));
    if (flags.help) {
      log('usage: node scripts/sweep-range.mjs --from N (--count M | --to K) [--out FILE]');
      process.exit(0);
    }
    const { from, to, count } = resolveRange(flags);
    const classes = classifyRange(from, to);

    const perEntry = 52; // 32-byte scalar + 20-byte address, as text ~= 42 + digits
    const estBytes = Number(count) * perEntry;
    const rate = 1215;
    const estSec = Number(count) / rate;

    log('range      : [' + from + ', ' + to + ')  exclusive end');
    log('rows       : ' + count.toLocaleString('en-US'));
    log('floor      : 2^128 = ' + MIN_SWEEP_SCALAR + ' (enforced, not warned)');
    log('audit      : ' + (classes.length ? classes.join(', ') : 'above the floor'));
    // classifyRange can only return above-floor classes now that resolveRange
    // refuses below MIN_SWEEP_SCALAR; the check stays so a future caller that
    // skips resolveRange cannot quietly reintroduce the old behaviour.
    if (classes.includes('PUZZLE_RANGE') || classes.includes('SMALL_SCALAR')) {
      log('  WARNING  : this range is below the enforced floor. It should be unreachable');
      log('             through resolveRange(); refusing to proceed.');
      process.exit(1);
    }
    log('estimated  : ' + (estSec < 120 ? estSec.toFixed(0) + 's'
      : estSec < 7200 ? (estSec / 60).toFixed(1) + 'min'
      : (estSec / 3600).toFixed(1) + 'h')
      + ' at ' + rate + ' keys/s, ~' + (estBytes / 1e6).toFixed(1) + ' MB of text');
    log('note       : the scalar on each line IS the private key for the address beside it.');

    const outPath = flags.out
      ? resolve(process.cwd(), flags.out)
      : join(here, '..', 'examples', 'sweep-' + from + '-' + to + '.txt');

    const t0 = Date.now();
    let last = 0;
    const res = sweepRange({
      from, count,
      onProgress: (done, total) => {
        const pct = Math.floor((Number(done) / Number(total)) * 100);
        if (pct >= last + 5) { last = pct; log('  ' + pct + '%'); }
      },
    });
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, res.text);
    const secs = (Date.now() - t0) / 1000;
    log('wrote      : ' + outPath);
    log('rows       : ' + res.count.toLocaleString('en-US') + ' in ' + secs.toFixed(1) + 's ('
      + Math.round(res.count / secs) + ' keys/s)');
    log('audit @0   : ' + (res.checkpoints[0] && res.checkpoints[0].findings.join(', ') || 'clean'));
    log('audit @end : ' + (res.checkpoints[res.checkpoints.length - 1].findings.join(', ') || 'clean'));
  } catch (err) {
    log('sweep-range: ' + err.message);
    process.exit(1);
  }
}
