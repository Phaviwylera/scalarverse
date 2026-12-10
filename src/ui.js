/**
 * Scalarverse — DOM UI: panels, inspector, find-a-scalar, toasts.
 */
import { formatGrouped, scalarHex, aggregatePerDot } from './keyspace.js';

export function initUI(handlers) {
  const $ = (id) => document.getElementById(id);

  const toastEl = $('toast');
  let toastTimer = 0;
  const toast = (message) => {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1600);
  };

  // --- top bar ---------------------------------------------------------
  $('zoomIn').onclick = () => handlers.onZoomButton(0.65);
  $('zoomOut').onclick = () => handlers.onZoomButton(1 / 0.65);
  $('resetView').onclick = () => handlers.onReset();
  $('rotateBtn').onclick = (e) => {
    const on = handlers.onRotateToggle();
    e.currentTarget.textContent = '⟳ Auto rotate: ' + (on ? 'On' : 'Off');
  };

  // --- left panel ------------------------------------------------------
  $('spaceSize').addEventListener('change', (e) => {
    const b = Number(e.target.value);
    $('spaceReadout').innerHTML = '2<sup>' + b + '</sup> values';
    $('mappingReadout').textContent = b + '-bit → XYZ';
    handlers.onSpaceBits(b);
  });

  const readCount = () => {
    const raw = $('countInput').value.replace(/[,_\s]/g, '');
    if (!/^\d+$/.test(raw) || BigInt(raw) < 1n) return null;
    return BigInt(raw);
  };

  $('generate').onclick = async (e) => {
    const total = readCount();
    if (total === null) { toast('Enter a positive whole-number N_wallets'); return; }
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '✧ Generating…';
    try {
      await handlers.onGenerate(total);
    } catch (err) {
      console.error(err);
      toast('Generation failed');
    }
    btn.disabled = false;
    btn.textContent = '✧ Generate universe';
  };
  $('pick').onclick = () => handlers.onPick();

  for (const name of ['nebula', 'foam', 'lattice', 'twinkle']) {
    $(name + 'Toggle').addEventListener('change', (e) => handlers.onToggle(name, e.target.checked));
  }

  // --- right panel: find a scalar -------------------------------------
  const doFind = () => {
    const raw = $('findInput').value.trim();
    if (!raw) return;
    let s;
    try {
      s = raw.toLowerCase().startsWith('0x') ? BigInt(raw) : BigInt(raw.replace(/[,_\s]/g, ''));
    } catch (_) {
      toast('Enter a decimal or 0x-hex scalar');
      return;
    }
    if (s < 0n) { toast('Scalar must be non-negative'); return; }
    handlers.onFind(s);
  };
  $('findBtn').onclick = doFind;
  $('findInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doFind(); });

  // --- inspector -------------------------------------------------------
  const selectedEl = $('selected');
  let copyPayload = {};

  selectedEl.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    const text = copyPayload[b.dataset.copy];
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied');
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast('Copied'); } catch (__) { toast('Copy failed'); }
      ta.remove();
    }
  });

  const api = {
    toast,
    setBusy(b) { $('generate').disabled = b; },
    setRotateLabel(on) { $('rotateBtn').textContent = '⟳ Auto rotate: ' + (on ? 'On' : 'Off'); },
    setStats({ total, sampled, visible, bits }) {
      $('starCount').textContent = formatGrouped(total);
      $('sampleCount').textContent = formatGrouped(BigInt(sampled));
      $('renderedCount').textContent = formatGrouped(BigInt(visible));
      $('aggregateCount').textContent = aggregatePerDot(total, visible);
      $('spaceReadout').innerHTML = '2<sup>' + bits + '</sup> values';
      $('mappingReadout').textContent = bits + '-bit → XYZ';
      $('spaceSize').value = String(bits);
    },
    showStarLoading(title) {
      $('starTitle').textContent = title;
      selectedEl.innerHTML = '<div class="hint">Deriving mock address labels…</div>';
    },
    showStar(info) {
      // info: {title, scalarDec, bits, btc, eth, x, y, z, family, wealthPct, located}
      $('starTitle').textContent = info.title;
      copyPayload = {
        scalar: info.scalarDec,
        address: info.btc + '\n' + info.eth,
        all: 'scalar=' + info.scalarDec + '\nbtc=' + info.btc + '\neth=' + info.eth,
      };
      selectedEl.innerHTML = `
        <div class="eyebrow">Mock scalar · decimal</div>
        <div class="value">${info.scalarDec}</div>
        <div class="eyebrow" style="margin-top:9px">Mock scalar · hex</div>
        <div class="value">${info.scalarHex}</div>
        <div class="eyebrow" style="margin-top:9px">Mock address labels</div>
        <div class="value">${info.btc}</div>
        <div class="value" style="margin-top:4px">${info.eth}</div>
        <div class="coord">XYZ ${info.x}, ${info.y}, ${info.z} · ${info.family} · luminosity ${info.wealthPct}%</div>
        <div class="copyrow">
          <button class="copybtn" data-copy="scalar">Copy scalar</button>
          <button class="copybtn" data-copy="address">Copy addresses</button>
          <button class="copybtn" data-copy="all">Copy all</button>
        </div>`;
    },
    clearStar() {
      $('starTitle').textContent = 'Nothing selected';
      selectedEl.innerHTML = '<div class="hint">Click a star in the universe, choose “Pick a star”, or locate an exact scalar.</div>';
    },
  };
  return api;
}
