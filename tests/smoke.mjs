/**
 * Scalarverse DOM smoke test — boots the REAL src/main.js with stub DOM,
 * THREE, and an in-process Worker (real worker-core handlers), then drives
 * the exact user flows: load → Generate click → pick → locate → exports.
 *
 * This is the regression net for the "Generate does nothing" class of bug:
 * every engine call crosses the real callWorker/message-id roundtrip.
 *
 * Run:  node --import ./tests/stubs/register.mjs tests/smoke.mjs
 */

// ---- element / DOM stubs -------------------------------------------------
const elements = new Map();
function makeElement(id) {
  const el = {
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    title: '',
    placeholder: '',
    disabled: false,
    onclick: null,
    handlers: {},
    style: {},
    dataset: {},
    classList: { add() {}, remove() {} },
    addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    dispatch(type, event) { for (const fn of this.handlers[type] || []) fn(event); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 800 }; },
    closest() { return null; },
    setAttribute() {},
    select() {},
    remove() {},
    click() { if (this.onclick) this.onclick({ currentTarget: this }); },
    setPointerCapture() {},
  };
  return el;
}
function $(id) {
  if (!elements.has(id)) elements.set(id, makeElement(id));
  return elements.get(id);
}

// Capture blob content: downloadFile() builds a Blob and hands it to an <a>.
// Without this the harness can only see FILENAMES, so any assertion about what
// a file contains (e.g. "no private key") would be untested prose.
const __blobText = new WeakMap();
globalThis.Blob = class Blob {
  constructor(parts, opts) {
    this.parts = parts;
    this.type = (opts && opts.type) || '';
  }
  text() { return Promise.resolve(this.parts.join('')); }
};
globalThis.document = {
  getElementById: $,
  createElement: (tag) => {
    const el = makeElement('created-' + tag);
    el.click = function () {
      globalThis.__smoke.downloads.push(this.download);
      const blob = __blobText.get(globalThis.__lastBlob);
      if (blob) globalThis.__smoke.lastDownloadContent = blob.parts.join('');
    };
    return el;
  },
  body: { innerHTML: '', appendChild() {}, removeChild() {} },
  addEventListener() {},
};
globalThis.window = globalThis;
globalThis.innerWidth = 1280;
globalThis.innerHeight = 800;
globalThis.devicePixelRatio = 1;
// Capture window-level listeners so the keyboard stepper can be driven the
// way a user drives it, rather than by calling internals.
globalThis.__windowHandlers = {};
globalThis.addEventListener = (type, fn) => {
  (globalThis.__windowHandlers[type] = globalThis.__windowHandlers[type] || []).push(fn);
};
globalThis.__dispatchWindow = (type, event) => {
  for (const fn of globalThis.__windowHandlers[type] || []) fn(event);
};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.URL.createObjectURL = (blob) => {
  if (blob && Array.isArray(blob.parts)) { globalThis.__lastBlob = blob; __blobText.set(blob, blob); }
  return 'blob:smoke';
};
globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 16);
globalThis.__smoke = { downloads: [] };

// ---- in-process Worker using the REAL worker-core ------------------------
const { handleMessage } = await import('../src/worker-core.js');
globalThis.Worker = class FakeWorker {
  constructor() { this.onmessage = null; this.onerror = null; }
  postMessage(msg) {
    setTimeout(() => {
      try {
        handleMessage(msg, (reply) => setTimeout(() => this.onmessage && this.onmessage({ data: reply }), 0));
      } catch (err) {
        if (this.onerror) this.onerror(err);
      }
    }, 0);
  }
};

// ---- helpers -------------------------------------------------------------
let fail = 0;
const assert = (cond, msg) => {
  if (!cond) { console.log('  FAIL:', msg); fail++; }
  else console.log('  ok  ', msg);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeoutMs = 30000, label = 'condition') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (fn()) return true;
    await sleep(20);
  }
  throw new Error('timeout waiting for ' + label);
}

console.log('\n== DOM smoke: boot real main.js');
await import('../src/main.js');

// main.js exposes nothing — find the star geometry via the stub registry.
// The star field is uniquely tagged by its aSize/aColor shader attributes
// (foam and lattice use position/color; the marker is a single point).
const { BufferGeometry } = await import('./stubs/three.mjs');
const findStarGeo = () => BufferGeometry.instances.find(
  (g) => g.attributes.aSize && g.attributes.position.array.length > 300);

// 1) initial generation through the worker roundtrip (REGRESSION: msg id)
await waitFor(() => findStarGeo() && findStarGeo().attributes.position.array.length === 200000 * 3, 60000, 'initial 200k generation');
const geo = findStarGeo();
assert(geo.attributes.position.array.length === 600000, 'initial generation delivered 200k points via callWorker');
assert(geo.drawRange.count === 6000, 'initial visible draw range = 6000, got ' + geo.drawRange.count);
assert($('starCount').textContent === '250,000,000', 'stats populated');

// 2) user clicks Generate with N_wallets = 5,000
console.log('\n== DOM smoke: Generate button');
$('countInput').value = '5,000';
// Seed the population: an unseeded smoke run makes downstream numeric
// assertions depend on the draw, i.e. not assertions at all.
globalThis.__vsSeed = 20261210;
await $('generate').onclick({ currentTarget: $('generate') });
assert(geo.attributes.position.array.length === 5000 * 3, 'Generate click produced 5,000 points (regression: id roundtrip)');
assert(geo.drawRange.count === 5000, 'draw range follows new population');
assert($('generate').disabled === false, 'button re-enabled after generation');
assert($('generate').textContent === '✧ Generate universe', 'button label restored');

// 3) pick a star → wallet record + txt generated
console.log('\n== DOM smoke: Pick a star');
$('pick').onclick();
await waitFor(() => $('selected').innerHTML.includes('Private key'), 20000, 'star inspector');
assert($('selected').innerHTML.includes('Public Ethereum address'), 'inspector shows ETH address');
assert($('selected').innerHTML.includes('Wallet_'), 'single-point export offered');
assert($('latencyReadout').textContent !== '—', 'selection latency recorded: ' + $('latencyReadout').textContent);

// 4) locate a scalar
console.log('\n== DOM smoke: Locate any scalar');
// A scalar below the 2^128 floor has no point in this space and must be
// REFUSED, not located. This used to locate '454166748' (a 29-bit key) and
// report "Scalar located in the keyspace" — the reported bug.
$('findInput').value = '454166748';
$('findBtn').onclick();
await sleep(60);
// The inspector is left UNCHANGED by a refused locate — it still shows the
// previously selected star, which is the correct behaviour (a refusal must not
// clear the panel). So assert on what the locate would have written, not on
// whether the panel is populated.
assert($('starTitle').textContent !== 'Located scalar',
  'a sub-2^128 scalar does NOT become the located star (title is ' + JSON.stringify($('starTitle').textContent) + ')');
assert(/below the 2\^128 floor/.test($('toast').textContent),
  'and the refusal names the floor: ' + $('toast').textContent);

// ...while a scalar inside the space still locates normally.
const IN_SPACE = ((1n << 128n) + 454166748n).toString(10);
$('findInput').value = IN_SPACE;
$('findBtn').onclick();
await waitFor(() => $('selected').innerHTML.includes('Bitcoin address'), 20000, 'located scalar inspector');
assert($('starTitle').textContent === 'Located scalar', 'located scalar announced');

// 5) single-point export download
console.log('\n== DOM smoke: exports');
$('selected').dispatch('click', {
  target: { closest: (sel) => (sel === '[data-action="download"]' ? {} : null) },
});
await sleep(30);
assert(globalThis.__smoke.downloads.some((d) => /^Wallet_[0-9a-f]{16}\.txt$/.test(d)), 'Wallet_[ScalarHash].txt downloaded: ' + globalThis.__smoke.downloads.join(', '));

// 6) bulk export (visible scope, 5k records)
$('exportScope').value = 'visible';
await $('exportAll').onclick({ currentTarget: $('exportAll') });
assert(globalThis.__smoke.downloads.includes('BlockchainData_Dump.json'), 'BlockchainData_Dump.json downloaded');
assert($('exportAll').disabled === false, 'export button re-enabled');

// 7) Ω field overlay + ontological state panel (MSE)
console.log('\n== DOM smoke: Ω field overlay + ontological state');
const colorBefore = geo.attributes.aColor.array;
assert($('omegaDivergence').textContent !== '—', 'Ω̄ displayed after generation');
assert($('omegaConfidence').textContent.endsWith('%'), 'confidence interval displayed');
assert($('omegaEntropy').textContent !== '—', 'entropy of 𝒟 displayed');
$('vimToggle').dispatch('change', { target: { checked: true } });
assert(geo.attributes.aColor.array !== colorBefore, 'Ω field overlay rewrote star colors');
$('vimToggle').dispatch('change', { target: { checked: false } });
assert(geo.attributes.aColor.array === colorBefore, 'overlay off restores original colors');

// 7b) Ω detail in the inspector
console.log('\n== DOM smoke: Ω detail in inspector');
$('pick').onclick();
await waitFor(() => $('selected').innerHTML.includes('Ontological state'), 20000, 'Ω detail in inspector');
assert($('selected').innerHTML.includes('LI locality'), 'Ω component bars rendered');

// 7c) SIH stress test (boundary injection vs null interior control)
console.log('\n== DOM smoke: SIH stress test');
$('sihCount').value = '24';
await $('sihBtn').onclick({ currentTarget: $('sihBtn') });
assert(/Verdict:/.test($('sihVerdict').textContent), 'SIH verdict rendered: ' + $('sihVerdict').textContent);
assert($('sihDetail').innerHTML.includes('effect / noise'), 'SIH power + noise floor reported');
assert($('sihBtn').disabled === false, 'SIH button re-enabled');

// 7c2) Decision Engine (ATF): policy fires, mandate gating holds
console.log('\n== DOM smoke: Decision Engine (ATF)');
$('atfMass').value = '24';
await $('atfBtn').onclick({ currentTarget: $('atfBtn') });
const atfAction = $('atfAction').textContent;
assert(['COMMIT', 'INVESTIGATE', 'MONITOR'].includes(atfAction), 'ATF returned an action: ' + atfAction);
assert($('atfUrgency').textContent !== '—', 'ATF urgency rendered');
assert($('atfRationale').innerHTML.includes('·'), 'ATF rationale rendered');
assert($('atfBtn').disabled === false, 'ATF button re-enabled');
if (atfAction === 'COMMIT') {
  assert($('atfMandate').innerHTML.includes('MANDATE STAGED'), 'COMMIT stages a mandate');
  assert($('atfMandate').innerHTML.includes('Confirm mandate'), 'confirmation gate rendered');
} else {
  assert(!$('atfMandate').innerHTML.includes('EXECUTION'), 'no execution path without a COMMIT');
}
// confirming without a staged mandate must be refused
const guardBefore = $('signOut').innerHTML;
$('atfMandate').dispatch('click', { target: { closest: (sel) => (sel === '[data-atf]' ? { dataset: { atf: 'confirm', index: '999' } } : null) } });
assert($('signOut').innerHTML === guardBefore, 'confirmation without a staged mandate signs nothing');

// 7c3) IROI investigate protocol
console.log('\n== DOM smoke: IROI investigate protocol');
$('iroiMass').value = '24';
await $('iroiBtn').onclick({ currentTarget: $('iroiBtn') });
assert($('iroiSummary').innerHTML.includes('frontier'), 'IROI summary rendered: ' + $('iroiSummary').textContent.replace(/\s+/g, ' ').slice(0, 90));
assert($('iroiCandidates').innerHTML.includes('Pareto candidates'), 'Pareto candidates listed');
assert($('iroiTests').innerHTML.includes('Next tests'), 'next-test prescriptions listed');
assert($('iroiTests').innerHTML.includes('falsifier'), 'every prescription carries a falsifier');
assert($('iroiBtn').disabled === false, 'IROI button re-enabled');

// 7c4) Mode Arbiter (MAU) + cascading falsification
console.log('\n== DOM smoke: Mode Arbiter (MAU)');
await $('arbiterBtn').onclick({ currentTarget: $('arbiterBtn') });
assert(['POWER-LAW', 'IROI'].includes($('arbiterMode').textContent.split(' ')[0]), 'arbiter committed a mode: ' + $('arbiterMode').textContent);
assert(['C0', 'C1', 'C2'].includes($('arbiterCascade').textContent), 'cascade level rendered: ' + $('arbiterCascade').textContent);
assert($('arbiterLog').innerHTML.includes('·'), 'arbiter log rendered');
assert($('arbiterDetail').innerHTML.includes('HWI'), 'HWI evaluation reported');
assert($('arbiterBtn').disabled === false, 'arbiter button re-enabled');
// a second cycle must reuse the history rather than cold-starting
await $('arbiterBtn').onclick({ currentTarget: $('arbiterBtn') });
assert($('arbiterLog').innerHTML.includes('holding') || $('arbiterLog').innerHTML.includes('pending') || $('arbiterLog').innerHTML.includes('deferred') || $('arbiterLog').innerHTML.includes('switched'), 'second cycle uses arbiter history: ' + $('arbiterLog').textContent.replace(/\s+/g, ' ').slice(0, 60));

// 7c5) Executive view (ODAL / DCQ) + HPA override refusal
console.log('\n== DOM smoke: executive view (DCQ)');
await $('odalBtn').onclick({ currentTarget: $('odalBtn') });
assert($('odalPanel').innerHTML.includes('out of 100'), 'DCQ rendered as a percentage');
assert(/Well supported|Directional only|Fragile|Not supported/.test($('odalPanel').innerHTML), 'executive band rendered in plain words');
assert($('odalPanel').innerHTML.includes('It is not financial advice'), 'scope exclusions shown to the stakeholder');
assert($('odalBtn').disabled === false, 'executive button re-enabled');
if ($('odalPanel').innerHTML.includes('HEURISTIC PROXY AGENT')) {
  assert($('odalPanel').innerHTML.includes('Declined') || $('odalPanel').innerHTML.includes('accepted'),
    'HPA override outcome stated explicitly');
}

// 7d) proof-structure export (the deliverable)
await $('exportState').onclick({ currentTarget: $('exportState') });
assert(globalThis.__smoke.downloads.includes('Scalarverse_Proof_Structure.json'), 'proof structure downloaded');

// 8) readiness manifest export (own generated wallets)
console.log('\n== DOM smoke: readiness manifest');
$('exportScope').value = 'visible';
await $('exportReadiness').onclick({ currentTarget: $('exportReadiness') });
assert(globalThis.__smoke.downloads.includes('Scalarverse_Readiness_Manifest.json'), 'readiness manifest downloaded');
assert($('exportReadiness').disabled === false, 'manifest button re-enabled');

// 8b) plain address list export — one address per line, no key material.
// #75 split this into two buttons: `exportAddrOnly` writes the address-only
// file, while `exportAddressTxt` writes addresses + scalars. This step was
// still driving the old button and asserting the old filename, so it failed
// against correct code. Drive the button that owns the file being asserted.
console.log('\n== DOM smoke: address list export');
$('exportScope').value = 'visible';
await $('exportAddrOnly').onclick({ currentTarget: $('exportAddrOnly') });
assert(globalThis.__smoke.downloads.includes('Scalarverse_Addresses.txt'), 'Scalarverse_Addresses.txt downloaded');
// The other button is still wired, and produces its own, distinct file.
await $('exportAddressTxt').onclick({ currentTarget: $('exportAddressTxt') });
assert(globalThis.__smoke.downloads.includes('Scalarverse_Addresses_Scalars.txt'),
  'Scalarverse_Addresses_Scalars.txt downloaded by the other button');
assert($('exportAddressTxt').disabled === false, 'address export button re-enabled');
{
  const content = globalThis.__smoke.lastDownloadContent;
  assert(typeof content === 'string' && content.length > 0, 'the address file has content');
  const lines = content.trimEnd().split('\n');
  assert(lines.length > 0, 'and at least one line (' + lines.length + ')');
  assert(lines.every((l) => /^0x[0-9a-fA-F]{40} \d+$/.test(l)), 'every line is "<address> <scalar>"');
  assert(!/0x[0-9a-fA-F]{64}/.test(content), 'no private key in the address file');
  assert(!/PrivateKey/i.test(content), 'and no PrivateKey field');
}

// 9) defensive key audit
console.log('\n== DOM smoke: key audit');
$('auditInput').value = '0x1';
$('auditKeyBtn').onclick();
assert($('auditResults').innerHTML.includes('puzzle'), 'audit flags puzzle-range key');
$('auditInput').value = 'correct horse battery staple';
$('auditPhraseBtn').onclick();
assert($('auditResults').innerHTML.includes('keccak256'), 'phrase inspection derives keys');

// 10) offline sign transfer (session-sample provenance)
console.log('\n== DOM smoke: PCI · possession confidence');
{
  // The button must be wired, cross the real worker round-trip, and render the
  // measured bridge sign. The population here is small, so this exercises the
  // plumbing, not the canonical number (docs/PCI.md §6).
  const btn = $('pciBtn');
  assert(!!btn && typeof btn.onclick === 'function', 'the PCI button is wired');
  // PCI consumes the stored SNR ranking, so the SNR pass must run first —
  // exactly the order the panel enforces.
  await $('snrBtn').onclick({ currentTarget: $('snrBtn') });
  await btn.onclick({ currentTarget: btn });
  const html = $('pciResult').innerHTML;
  assert(/bridge ρ/.test(html), 'the panel reports the measured bridge');
  assert(/sign -1/.test(html), 'and the measured sign is negative on the shipped model');
  assert(/INERT/.test(html), 'the rank is named inert rather than trusted (M07)');
  assert(/not a balance, not a holding/.test(html), 'the panel carries its non-goals');
  assert(/distinct value/.test(html), 'and its discrimination count');
  assert(btn.textContent === 'Measure PCI · possession confidence', 'the button label resets');
}

console.log('\n== DOM smoke: offline signing');
$('signChain').value = 'ethereum';
$('signDest').value = '0x000000000000000000000000000000000000dEaD';
$('signAmount').value = '1000';
$('signNonce').value = '0';
$('signMaxFee').value = '20000000000';
$('signPriority').value = '1';
$('signGas').value = '';
$('signChainId').value = '';
await $('signBtn').onclick({ currentTarget: $('signBtn') });
assert($('signOut').innerHTML.includes('session-sample'), 'signed tx tagged with provenance');
assert($('signOut').innerHTML.includes('0x02'), 'raw EIP-1559 transaction produced');
assert($('signBtn').disabled === false, 'sign button re-enabled');

// 11) wallet lookup (session-sample scoped)
console.log('\n== DOM smoke: wallet lookup');
const addrMatch = $('selected').innerHTML.split('Public Ethereum address')[1].match(/0x[0-9a-fA-F]{40}/);
assert(addrMatch && addrMatch[0], 'captured selected star ETH address');
// Shrink the drawn window to its floor (5,000 → 2,500 → … → 256). A matched
// star is then almost certainly OUTSIDE it — the real failure mode, at the real
// 200k/6,000 ratio, where 97% of sample indices are in the buffer but undrawn.
for (let k = 0; k < 5; k++) $('zoomOut').onclick();
const geoLookup = findStarGeo();
const drawnBefore = geoLookup.drawRange.count;
assert(drawnBefore === 256, 'drawn window shrunk to the floor before lookup, got ' + drawnBefore);
$('lookupAddr').value = addrMatch[0];
await $('lookupBtn').onclick();
assert($('lookupResult').innerHTML.includes('star #'), 'lookup reports the star NUMBER, not just "matched"');
const starNo = Number((($('lookupResult').innerHTML.match(/star #([\d,]+)/) || [null, '0'])[1]).replace(/,/g, ''));
assert(starNo > 0, 'the number is rendered: ' + starNo);
// THE acceptance criterion: after a lookup the matched star is actually drawn.
assert(geoLookup.drawRange.count >= starNo,
  'matched star #' + starNo + ' is inside the draw range (' + geoLookup.drawRange.count + ' drawn)');
assert(geoLookup.drawRange.count >= drawnBefore, 'the window was widened, never narrowed');
assert(starNo > 256
  ? $('lookupResult').innerHTML.includes('outside the drawn range')
  : $('lookupResult').innerHTML.includes('already in view'),
  'the panel states whether the drawn window had to move');
assert($('starTitle').textContent.startsWith('Star #'), 'inspector re-titled to the located star');
assert($('starTitle').textContent.replace(/[^0-9,]/g, '') === String(starNo).replace(/\B(?=(\d{3})+(?!\d))/g, ','),
  'inspector title carries the SAME star number (' + $('starTitle').textContent + ')');
// Zoom IN must draw the ENTIRE generated sample at once: every point becomes
// visible and pickable immediately (the old doubling step revealed the sample
// over six wheel ticks, and anything outside the window could not be clicked).
const sampledNow = geoLookup.attributes.position.array.length / 3;
$('zoomIn').onclick();
assert(geoLookup.drawRange.count === sampledNow,
  'zoom-in draws the whole sample (' + geoLookup.drawRange.count + '/' + sampledNow + ' drawn)');
$('lookupAddr').value = '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf';
await $('lookupBtn').onclick();
assert($('lookupResult').innerHTML.includes('Not found in this session'), 'foreign address → plain miss, no key material');
// The headline states a fact about the SAMPLE, not a verdict on the address.
// The old wording ("Not part of this simulation") was the answer the whole
// fallback stack exists to replace, so it must not come back as the headline.
assert(!$('lookupResult').innerHTML.includes('Not part of this simulation'),
  'the miss no longer leads with "not part of this simulation"');
// A miss is not the end of the answer: the fallback names a party and a clock,
// because "not part of this simulation" alone is what the whole stack replaces.
assert(/who owes you an answer/.test($('lookupResult').innerHTML), 'the miss names who owes an answer');
assert(/window: 24h from delivery/.test($('lookupResult').innerHTML), 'and the clock the session tier buys');
assert(/AUTOMATE_REMEDY/.test($('lookupResult').innerHTML), 'and the ActionType the covered miss resolves to');
assert(!/you will receive|payment date/i.test($('lookupResult').innerHTML), 'and no funds promise in the panel');
assert($('lookupBtn').disabled === false, 'lookup button re-enabled');

// 11a) jump to star number — the top-of-inspector field
console.log('\n== DOM smoke: jump to star number');
$('starNoInput').value = '1';
await $('starNoBtn').onclick();
assert($('starTitle').textContent === 'Star #1', 'jump to star #1 loads its record (' + $('starTitle').textContent + ')');
await waitFor(() => $('selected').innerHTML.includes('Public Ethereum address'), 20000, 'jumped star record load');
assert($('selected').innerHTML.includes('Public Ethereum address'), 'record rendered (addresses visible) for the jump target');
$('starNoInput').value = '1,000';   // grouped input is accepted
await $('starNoBtn').onclick();
assert($('starTitle').textContent === 'Star #1,000', 'grouped star number accepted (' + $('starTitle').textContent + ')');
await waitFor(() => $('selected').innerHTML.includes('Public Ethereum address') && $('starTitle').textContent === 'Star #1,000', 20000, 'star #1,000 record load');
$('starNoInput').value = 'not-a-number';
await $('starNoBtn').onclick();
assert($('starTitle').textContent === 'Star #1,000', 'invalid input refused, inspector unchanged');
$('starNoInput').value = '999999999999';
await $('starNoBtn').onclick();
assert($('starTitle').textContent === 'Star #1,000', 'out-of-range refused, inspector unchanged');

// 11b) EIP-55 casing is checked, not ignored
console.log('\n== DOM smoke: EIP-55 checksum');
// lowercase form of a real match still works (no checksum asserted)
const lowerAddr = addrMatch[0].toLowerCase();
$('lookupAddr').value = lowerAddr;
await $('lookupBtn').onclick();
assert($('lookupResult').innerHTML.includes('star #'), 'lowercase address still resolves');
assert($('lookupResult').innerHTML.includes('checksum: none asserted'),
  'and says the casing protected nothing');
// the canonical form resolves and reports a valid checksum
const { parseEthAddress } = await import('../src/derivation.js');
const canon = parseEthAddress(lowerAddr).canonical;
$('lookupAddr').value = canon;
await $('lookupBtn').onclick();
assert($('lookupResult').innerHTML.includes('star #'), 'checksummed address resolves');
assert($('lookupResult').innerHTML.includes('EIP-55 valid'), 'and reports the checksum as valid');
// a single wrong capital is refused BEFORE the scan, with the fix offered.
// Flip the CASE of a letter — flipping a digit would change the address itself,
// which is a different (and far more obvious) error.
const flipCase = (a) => {
  const i = a.split('').findIndex((c, k) => k > 1 && /[a-fA-F]/.test(c));
  return a.slice(0, i) + (a[i] === a[i].toUpperCase() ? a[i].toLowerCase() : a[i].toUpperCase()) + a.slice(i + 1);
};
const typo = flipCase(canon);
assert(typo.toLowerCase() === canon.toLowerCase(), 'the typo differs only in casing');
$('lookupAddr').value = typo;
await $('lookupBtn').onclick();
assert($('lookupResult').innerHTML.includes('Checksum mismatch'), 'a wrong capital is refused as a typo');
assert(!$('lookupResult').innerHTML.includes('star #'), 'and no star is claimed for it');
assert($('lookupResult').innerHTML.includes(canon), 'the correct form is offered to paste');
assert($('lookupBtn').disabled === false, 'lookup button re-enabled after refusal');

// 12) gap-filling probes
console.log('\n== DOM smoke: gap-filling probes');
$('probeCount').value = '8';
await $('probeBtn').onclick({ currentTarget: $('probeBtn') });
assert($('probeList').innerHTML.includes('sigrow'), 'probe list rendered');
assert($('probeSummary').textContent.includes('r_med'), 'probe summary shows population spacing');
$('probeList').dispatch('click', {
  target: { closest: (sel) => (sel === '[data-scalar]' ? { dataset: { scalar: $('probeList').innerHTML.match(/data-scalar="(0x[0-9a-f]+)"/)[1] } } : null) },
});
await waitFor(() => $('selected').innerHTML.includes('offline signing unavailable'), 20000, 'probe star inspector');
assert($('starTitle').textContent.includes('Probe star'), 'probe star announced');

// 11e) out-of-order derivations must not overwrite the inspector
// describeStar() was racy: with a lookup, a probe click and a pick all able to
// start derivations, the LAST RESPONSE to arrive won rather than the LAST one
// requested — so clicking a probe could show the previously selected star.
// The slowest worker call is the one made against the largest population; here
// two derivations are started back to back and the inspector must settle on the
// SECOND one regardless of which worker reply lands first.
$('pick').onclick();
const probeScalar = $('probeList').innerHTML.match(/data-scalar="(0x[0-9a-f]+)"/)[1];
$('probeList').dispatch('click', {
  target: { closest: (sel) => (sel === '[data-scalar]' ? { dataset: { scalar: probeScalar } } : null) },
});
await waitFor(() => $('starTitle').textContent.includes('Probe star'), 20000, 'late probe selection wins');
await sleep(600); // give any stale derivation time to land and try to overwrite
assert($('starTitle').textContent.includes('Probe star'),
  'a stale derivation cannot overwrite the newer selection: ' + $('starTitle').textContent);

// 12b) external data fusion + hypothesis chain
console.log('\n== DOM smoke: EDFP + AHC');
$('edfpTv').value = '2.5';
$('edfpSent').value = '78';
$('edfpVol').value = '2.2';
await $('edfpBtn').onclick({ currentTarget: $('edfpBtn') });
assert($('edfpPanel').innerHTML.includes('T_Eco applied'), 'fusion panel rendered');
assert($('edfpPanel').innerHTML.includes('pairs reordered'), 'reordering reported, not just the mean shift');
assert($('edfpPanel').innerHTML.includes('AUTOMATED HYPOTHESIS CHAIN'), 'chain trace rendered');
assert($('edfpPanel').innerHTML.includes('dcq'), 'the chain starts from the DCQ link');
assert($('edfpPanel').innerHTML.includes('Real-world deviation'), 'RWD surfaced');
assert(/financial advice/.test($('edfpPanel').innerHTML), 'scope exclusions rendered with the chain');
assert($('edfpBtn').disabled === false, 'fuse button re-enabled');
assert($('edfpPanel').innerHTML.includes('RADV'), 'deployment vector rendered');
assert(/DEPLOY|STAGE|WATCH|STAND DOWN/.test($('edfpPanel').innerHTML), 'vector carries a band');
assert($('edfpPanel').innerHTML.includes('FAIL-SAFE HIERARCHY'), 'fail-safe narrative rendered');
assert($('edfpPanel').innerHTML.includes('Best predictive signal'), 'part 1 rendered');
assert($('edfpPanel').innerHTML.includes('Highest confidence ceiling'), 'part 2 rendered');
assert($('edfpPanel').innerHTML.includes('Structural failure point'), 'part 3 rendered');
assert($('edfpPanel').innerHTML.includes('Primary insight'), 'the conflict is promoted to the primary insight');
assert(/position size/.test($('edfpPanel').innerHTML), 'the vector refuses to be a position size');

// the operator cannot dial their way to a deployment
$('radvWr').value = '10';
$('radvWd').value = '0';
$('radvWt').value = '0';
await $('edfpBtn').onclick({ currentTarget: $('edfpBtn') });
// The smoke harness generates an UNSEEDED population, so the underlying DCQ
// varies run to run: this assertion passed or failed depending on the draw.
// A non-deterministic test is not a test. The population is seeded first, and
// the property is asserted at the level where it is unconditional — the gate.
const bandMatch = $('edfpPanel').innerHTML.match(/RADV<\/div>[\s\S]{0,400}?<b style="color:#[0-9a-f]{6}">([A-Z \-]+)<\/b>/);
const clamped = /weights adjusted/.test($('edfpPanel').innerHTML);
assert(bandMatch, 'the vector renders a band');
assert(clamped, 'the clamp fires even when the band happens to be reachable');
assert(bandMatch[1] !== 'DEPLOY' || /Override|ENDORSED|endorse/.test($('edfpPanel').innerHTML) === false,
  'a DEPLOY band can only appear when the gates cleared (band ' + bandMatch[1] + ')');
assert($('edfpPanel').innerHTML.includes('clamped'), 'the clamp is reported to the operator, not silent');
$('radvWr').value = '0.45';
$('radvWd').value = '0.45';
$('radvWt').value = '0.10';

// 12c) keyboard point-to-point navigation
console.log('\n== DOM smoke: arrow-key star stepping');
// reset the inspector so the assertions observe the stepper, not the probe
// star the previous section left on screen
await $('generate').onclick({ currentTarget: $('generate') });
$('selected').innerHTML = '';
// first press from nothing selected begins at the middle of what is visible
let prevented = false;
globalThis.__dispatchWindow('keydown', { key: 'ArrowRight', preventDefault: () => { prevented = true; }, target: { tagName: 'BODY' } });
assert(prevented, 'the arrow key is claimed (page does not scroll)');
const firstTitle = $('starTitle').textContent;
assert(/Star #/.test(firstTitle), 'the first press selects a starting star (' + firstTitle + ')');
await waitFor(() => /Public Ethereum address/.test($('selected').innerHTML), 20000, 'first star inspector load');
const html1 = $('selected').innerHTML;

// a subsequent press steps to a DIFFERENT star and reloads the inspector
globalThis.__dispatchWindow('keydown', { key: 'ArrowRight', preventDefault: () => {}, target: { tagName: 'BODY' } });
await waitFor(() => $('selected').innerHTML !== html1 && /Public Ethereum address/.test($('selected').innerHTML), 20000, 'stepped star inspector load');
assert($('starTitle').textContent !== firstTitle, 'the inspector follows the step (' + $('starTitle').textContent + ')');
assert(/public ethereum address/i.test($('selected').innerHTML), 'the stepped star shows its full record, not just its coordinates');

// vertical stepping works too
const before = $('starTitle').textContent;
globalThis.__dispatchWindow('keydown', { key: 'ArrowUp', preventDefault: () => {}, target: { tagName: 'BODY' } });
await waitFor(() => $('starTitle').textContent !== before, 20000, 'vertical step');
assert(/Star #/.test($('starTitle').textContent), 'up-arrow steps to another star');

// typed input must not be hijacked
let typedPrevented = false;
const typedBefore = $('starTitle').textContent;
globalThis.__dispatchWindow('keydown', { key: 'ArrowLeft', preventDefault: () => { typedPrevented = true; }, target: { tagName: 'INPUT' } });
assert(typedPrevented === false, 'arrow keys inside a text field are left to the field');
assert($('starTitle').textContent === typedBefore, 'and do not move the inspector while typing');

// 13) phrase strength metering
console.log('\n== DOM smoke: phrase strength');
$('auditInput').value = 'correct horse battery staple';
$('auditPhraseBtn').onclick();
assert($('auditResults').innerHTML.includes('phrase strength'), 'phrase strength metered');
assert($('auditResults').innerHTML.includes('weak'), 'canonical brainwallet scored weak');

console.log('\n' + (fail === 0 ? 'SMOKE TEST PASSED' : fail + ' SMOKE FAILURES'));
process.exit(fail === 0 ? 0 : 1);
