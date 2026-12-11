// research-ui.js — renders the Research page from research.js logic.
import {
  HARDNESS, enumerateYears, exclusionBits,
  VULN_CLASSES, parseSignatures, auditNonces, sameNonceDemo
} from './research.js';
import { kangaroo, brainwallet, entropyCollapse } from './lab.js';

const $ = (s) => document.querySelector(s);

/* ---- number formatting ---- */
function sci(n) {
  if (!isFinite(n)) return '∞';
  if (n === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(n)));
  if (e >= -3 && e < 6) {
    return n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 })
                  : n.toPrecision(2);
  }
  const m = n / Math.pow(10, e);
  return m.toFixed(2) + '×10' + sup(e);
}
function sup(e) {
  const map = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  return String(e).split('').map(c => map[c] || c).join('');
}
function yearsLabel(yr) {
  const UNIV = 1.378e10;
  if (yr < 1 / 365) return sci(yr * 365 * 24) + ' h';
  if (yr < 1) return sci(yr * 365) + ' days';
  if (yr < 1e6) return sci(yr) + ' yr';
  return sci(yr / UNIV) + '× age of universe';
}

/* ---- 1. hardness tables ---- */
function renderHardness() {
  const at = $('#attackTable tbody');
  const H = HARDNESS;
  const rhoYears = H.rho.groupOps / H.rates.planetary / 3.156e7;
  const rows = [
    ['Brute force (full 2²⁵⁶)', 'nothing', '2²⁵⁶ ≈ ' + sci(2 ** 256) + ' keys', '<span class="tagwall">Never</span>'],
    ['Pollard\'s rho', 'nothing; constant memory', '2^' + H.rho.log2.toFixed(1) + ' ops · ' + yearsLabel(rhoYears) + ' @10¹⁸/s', '<span class="tagwall">Never</span>'],
    ['BSGS / MITM', '2¹²⁸ storage', '2¹²⁸ time AND ~' + sci(H.bsgs.memoryBytes) + ' B memory', '<span class="tagwall">No — 10¹⁷× too little storage</span>'],
    ['Kangaroo (known interval L)', 'a narrow interval from a defect', '≈2√L', '<span class="tagok">Yes, up to ~2⁸⁰</span>'],
    ['Nonce reuse / bias', 'leaked or repeated nonces', 'algebra / lattice — no search', '<span class="tagok">Yes (implementation bug)</span>'],
    ['Shor (quantum)', 'fault-tolerant QC (~millions of qubits)', 'polynomial', '<span class="tagwall">Not yet</span>']
  ];
  at.innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="num">${r[2]}</td><td>${r[3]}</td></tr>`).join('');

  const et = $('#enumTable tbody');
  et.innerHTML = H.enumerate.map(e => {
    const keys = 2 ** e.bits;
    return `<tr><td class="num">2${sup(e.bits)}</td><td class="num">${sci(keys)}</td>` +
      `<td class="num">${yearsLabel(enumerateYears(e.bits, H.rates.gpuFarm))}</td>` +
      `<td class="num">${yearsLabel(enumerateYears(e.bits, H.rates.planetary))}</td></tr>`;
  }).join('');

  const kt = $('#kangTable tbody');
  kt.innerHTML = H.kangaroo.map(k => {
    let scale;
    if (k.bits <= 50) scale = 'laptop';
    else if (k.bits <= 66) scale = 'laptop → small cluster';
    else if (k.bits <= 80) scale = 'cluster / GPU farm';
    else scale = 'infeasible';
    return `<tr><td class="num">2${sup(k.bits)}</td><td class="num">${sci(k.ops)} ops</td><td>${scale}</td></tr>`;
  }).join('');

  const it = $('#infoTable tbody');
  const exls = [
    ['key is above 2⁶⁴', 64],
    ['key is above 2⁷⁰ (real swept frontier)', 70],
    ['key is above 2¹²⁸ (strongest available)', 128]
  ];
  it.innerHTML = exls.map(([label, bits]) => {
    const bitsGained = exclusionBits(bits);
    const frac = 256 / bitsGained;
    return `<tr><td>${label}</td><td class="num">${sci(bitsGained)} bits</td><td class="num">1 part in ${sci(frac)}</td></tr>`;
  }).join('');

  $('#landauer').textContent =
    'Thermodynamic floor — one Pollard rho run at the Landauer limit: ' +
    sci(HARDNESS.landauer.energyJoules) + ' J ≈ ' +
    sci(HARDNESS.landauer.energyJoules / HARDNESS.landauer.worldEnergyPerYear) +
    ' years of total world energy output. No algorithm removes this — it is the cost of the operation count itself.';
}

/* ---- 2. vulnerability classes ---- */
function renderVulns() {
  $('#vulnList').innerHTML = VULN_CLASSES.map(v => `
    <div class="vuln">
      <h3>${v.name} <span class="year">· ${v.year}</span></h3>
      <dl>
        <dt>Root cause</dt><dd>${v.rootCause}</dd>
        <dt>Effective entropy</dt><dd>${v.effectiveEntropy}</dd>
        <dt>Impact</dt><dd>${v.impact}</dd>
        <dt>Lesson</dt><dd>${v.lesson}</dd>
        <dt>Curve broken?</dt><dd>${v.curveBroken ? 'yes' : 'no — the curve held; the implementation failed'}</dd>
      </dl>
    </div>`).join('');
}

/* ---- 3. nonce self-audit ---- */
function runAudit() {
  const out = $('#auditOut');
  out.classList.add('show');
  let sigs;
  try {
    sigs = parseSignatures($('#sigInput').value);
  } catch (e) {
    out.innerHTML = `<div class="verdict bad">Input error: ${escapeHtml(e.message)}</div>`;
    return;
  }
  let res;
  try {
    res = auditNonces(sigs, $('#pubInput').value.trim() || null);
  } catch (e) {
    out.innerHTML = `<div class="verdict bad">Audit error: ${escapeHtml(e.message)}</div>`;
    return;
  }
  const cls = res.verdictCode === 'CLEAN' ? 'good'
    : (res.verdictCode === 'LEAK-CONFIRMED' || res.verdictCode === 'LEAK' ? 'bad' : 'warn');
  let html = `<div class="verdict ${cls}">${escapeHtml(res.verdict)}</div>`;
  html += `<div class="kv"><span>Signatures checked</span><strong>${res.total}</strong></div>`;
  html += `<div class="kv"><span>Distinct nonces (r values)</span><strong>${res.distinctR}</strong></div>`;
  html += `<div class="kv"><span>Repeated nonces found</span><strong>${res.reusedCount}</strong></div>`;

  const KIND = {
    'recoverable': 'key recoverable',
    'unverified-recovery': 'candidate failed the check — input looks corrupt',
    'same-message': 'same message, no nonce information',
    'identical': 'same signature repeated (expected from a deterministic signer)'
  };
  for (const leak of res.leaks) {
    let detail = KIND[leak.kind] || leak.kind;
    if (leak.pair) detail += ' · lines ' + leak.pair.join(' & ');
    if (leak.occurrences > 2) detail += ' · ' + leak.occurrences + '×';
    if (leak.distinctZ > 1) detail += ' · ' + leak.distinctZ + ' distinct messages';
    html += `<div class="kv"><span>r = ${escapeHtml(leak.rHex.slice(0, 14))}…</span><strong>${escapeHtml(detail)}</strong></div>`;
  }

  if (res.claim.provided) {
    const verdictText = res.claim.error ? 'could not be read — ownership not checked'
      : (res.claim.matched === true ? 'MATCHES the recovered key'
        : (res.claim.matched === false ? 'does NOT match the recovered key'
          : 'nothing recovered to compare against'));
    html += `<div class="kv"><span>Your key (${escapeHtml(res.claim.mode || 'unreadable')})</span><strong>${escapeHtml(verdictText)}</strong></div>`;
  }
  for (const note of res.notes) {
    html += `<div class="note">${escapeHtml(note)}</div>`;
  }
  out.innerHTML = html;
}

/* ---- 4. same-nonce demo ---- */
function runDemo() {
  const out = $('#demoOut');
  out.classList.add('show');
  const d = sameNonceDemo();
  const ok = d.sharedR && d.recoveredMatches;
  out.innerHTML =
    `<div class="verdict ${ok ? 'bad' : 'warn'}">` +
    (ok ? 'Key fully recovered from two signatures. This is what a reused nonce costs.'
        : 'Demo ran but did not reach the recovery condition.') +
    `</div>` +
    `<div class="kv"><span>Two signatures share r (same nonce)</span><strong>${d.sharedR ? 'yes' : 'no'}</strong></div>` +
    `<div class="kv"><span>Original key (prefix)</span><strong>${d.dPrefix}</strong></div>` +
    `<div class="kv"><span>Recovered key (prefix)</span><strong>${d.recoveredPrefix || '—'}</strong></div>` +
    `<div class="kv"><span>Recovered == original</span><strong>${d.recoveredMatches ? 'yes' : 'no'}</strong></div>` +
    `<div class="note" style="margin-top:12px">The full key is withheld by design — the point is that two signatures were enough. The key was generated and discarded inside this function; nothing was stored.</div>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/* ---- lab: kangaroo ---- */
function runKangaroo() {
  const out = $('#kangOut');
  out.classList.add('show');
  const bits = parseInt($('#kangBits').value, 10);
  // optional own-scalar: plain number only, must be inside the interval
  let secret = null;
  const raw = ($('#kangScalar') ? $('#kangScalar').value : '').trim();
  if (raw) {
    if (!/^(0x[0-9a-fA-F]+|[0-9]+)$/.test(raw)) {
      out.classList.add('show');
      out.innerHTML = `<div class="verdict bad">Enter a plain number (decimal or 0x-hex) inside the interval — not an address or public key. This station only solves a scalar you choose, never an external target.</div>`;
      return;
    }
    try {
      secret = /^0x/i.test(raw) ? BigInt(raw) : BigInt(raw);
    } catch (_) {
      out.classList.add('show');
      out.innerHTML = `<div class="verdict bad">Could not parse that as a number.</div>`;
      return;
    }
    const W = 1n << BigInt(bits);
    // anything far beyond any allowed interval is an external target (address / pubkey), refused outright
    if (secret.toString(2).length > 48) {
      out.classList.add('show');
      out.innerHTML = `<div class="verdict bad">That is far too large to be a scalar in this interval — it looks like an address or public key. This station only solves a small scalar you choose; it will not be pointed at an external target, and kangaroo could not solve one anyway.</div>`;
      return;
    }
    if (secret < 1n || secret >= W) {
      out.classList.add('show');
      out.innerHTML = `<div class="verdict bad">Your scalar must be between 1 and 2^${bits}−1 (${(W - 1n).toLocaleString('en-US')}). ${secret >= W ? 'That value is above the chosen interval — pick a wider interval or a smaller number.' : ''}</div>`;
      return;
    }
  }
  out.innerHTML = `<div class="verdict warn">Running kangaroo on a 2<sup>${bits}</sup> interval${secret !== null ? ' for your chosen scalar' : ''}… the tab may pause for a moment.</div>`;
  const btn = $('#kangBtn'); btn.disabled = true;
  setTimeout(() => {
    try {
      const r = kangaroo(bits, secret !== null ? { secret } : {});
      const cls = r.correct ? 'good' : 'bad';
      out.innerHTML =
        `<div class="verdict ${cls}">${r.correct
          ? 'Secret recovered and verified — a key confined to this interval falls fast.'
          : 'Did not converge this run (rare) — try again or a smaller interval.'}</div>` +
        `<div class="kv"><span>Interval width</span><strong>2^${bits} = ${Number(r.intervalWidth).toLocaleString('en-US')}</strong></div>` +
        `<div class="kv"><span>Recovered secret</span><strong><span id="kangSecret" data-full="${escapeHtml(r.recoveredFull || r.secretFull)}" data-dec="${escapeHtml(r.secretDecimal)}">${escapeHtml(r.secretPrefix)}</span> <button id="kangEye" class="eyebtn" title="Reveal full secret" aria-label="Reveal full secret">👁</button></strong></div>` +
        `<div class="kv"><span>Measured group operations</span><strong>${r.groupOps.toLocaleString('en-US')}</strong></div>` +
        `<div class="kv"><span>Prediction (≈2√L)</span><strong>${r.predicted2SqrtL.toLocaleString('en-US')}</strong></div>` +
        `<div class="kv"><span>Wall-clock</span><strong>${r.ms} ms</strong></div>` +
        `<div class="note" style="margin-top:12px">Same order as the 2√L prediction. Now read it the other way: at 2^128 this same method needs ~2^64 operations — the wall. Kangaroo only works because the interval here is tiny and known. The full keyspace has no interval to hand it. (This secret was generated in-page for the demo and belongs to no real wallet — safe to reveal.)</div>`;
      const eye = $('#kangEye'), span = $('#kangSecret');
      if (eye && span) {
        let shown = false;
        const prefix = span.textContent;
        eye.addEventListener('click', () => {
          shown = !shown;
          span.textContent = shown
            ? span.getAttribute('data-full') + '  (' + span.getAttribute('data-dec') + ')'
            : prefix;
          eye.textContent = shown ? '🙈' : '👁';
          eye.title = shown ? 'Hide secret' : 'Reveal full secret';
        });
      }
    } catch (e) {
      out.innerHTML = `<div class="verdict bad">${escapeHtml(e.message)}</div>`;
    } finally { btn.disabled = false; }
  }, 30);
}

/* ---- lab: brainwallet ---- */
function runBrain() {
  const out = $('#bwOut');
  out.classList.add('show');
  let r;
  try { r = brainwallet($('#bwInput').value); }
  catch (e) { out.innerHTML = `<div class="verdict bad">${escapeHtml(e.message)}</div>`; return; }
  const cls = r.verdict === 'strong' ? 'good' : (r.verdict === 'moderate' ? 'warn' : 'bad');
  let html = `<div class="verdict ${cls}">Verdict: ${r.verdict.toUpperCase()} — ${r.verdict === 'strong'
    ? 'but a CSPRNG key is still safer than any phrase.'
    : 'this phrase is guessable. Never fund a key derived from it.'}</div>`;
  html += `<div class="kv"><span>Charset entropy</span><strong>${r.entropyBits} bits</strong></div>`;
  if (r.eth) html += `<div class="kv"><span>Derived ETH address</span><strong style="font-size:11px">${escapeHtml(r.eth)}</strong></div>`;
  if (r.btc) html += `<div class="kv"><span>Derived BTC address</span><strong style="font-size:11px">${escapeHtml(r.btc)}</strong></div>`;
  for (const f of (r.findings || [])) {
    html += `<div class="kv"><span>${f.level}</span><strong style="font-size:11px;color:${f.level === 'critical' ? '#ff8a7a' : '#ffd58a'}">${escapeHtml(f.message)}</strong></div>`;
  }
  out.innerHTML = html;
}

/* ---- lab: entropy collapse ---- */
async function runCollapse() {
  const out = $('#ecOut');
  out.classList.add('show');
  const bits = parseInt($('#ecBits').value, 10);
  out.innerHTML = `<div class="verdict warn">Deriving sample keys…</div>`;
  try {
    const r = await entropyCollapse(bits);
    let html = `<div class="verdict bad">A 2<sup>${bits}</sup> seed space means 2<sup>${bits}</sup> possible keys — the whole set is enumerable.</div>`;
    html += `<div class="kv"><span>Possible keys</span><strong>${r.spaceSize.toLocaleString('en-US')}</strong></div>`;
    html += `<div class="kv"><span>Collapse vs 2²⁵⁶</span><strong>2^${bits} instead of 2^256 (−${r.collapseFactorLog2} bits)</strong></div>`;
    html += `<div class="kv"><span>Enumerate at 10⁷ keys/s</span><strong>${r.enumerateSeconds < 1 ? (r.enumerateSeconds * 1000).toFixed(0) + ' ms' : r.enumerateSeconds.toFixed(1) + ' s'}</strong></div>`;
    html += `<div class="kv"><span>Same seed → same key</span><strong>${r.deterministic ? 'yes (deterministic)' : 'no'}</strong></div>`;
    for (const s of r.samples) {
      html += `<div class="kv"><span>seed ${s.seed}</span><strong style="font-size:11px">${s.keyPrefix}</strong></div>`;
    }
    html += `<div class="note" style="margin-top:12px">${escapeHtml(r.note)}</div>`;
    out.innerHTML = html;
  } catch (e) {
    out.innerHTML = `<div class="verdict bad">${escapeHtml(e.message)}</div>`;
  }
}

/* ---- boot ---- */
try {
  renderHardness();
  renderVulns();
  $('#auditBtn').addEventListener('click', runAudit);
  $('#demoBtn').addEventListener('click', runDemo);
  $('#kangBtn').addEventListener('click', runKangaroo);
  $('#bwBtn').addEventListener('click', runBrain);
  $('#ecBtn').addEventListener('click', runCollapse);
  window.__scalarverseResearchBooted = true;
} catch (e) {
  const w = document.querySelector('.wrap');
  if (w) {
    const div = document.createElement('div');
    div.className = 'disc';
    div.style.borderColor = '#7a3a22';
    div.style.color = '#ff8a7a';
    div.textContent = 'Research page failed to initialize: ' + (e && e.message || e);
    w.prepend(div);
  }
}
