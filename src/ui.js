/**
 * Scalarverse — DOM UI: panels, inspector, data export, find-a-scalar.
 */
import { formatGrouped, aggregatePerDot } from './keyspace.js';

export function initUI(handlers) {
  const $ = (id) => document.getElementById(id);

  const toastEl = $('toast');
  let toastTimer = 0;
  const toast = (message) => {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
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

  $('generate').onclick = async (e) => {
    const raw = $('countInput').value.replace(/[,_\s]/g, '');
    if (!/^\d+$/.test(raw) || BigInt(raw) < 1n) { toast('Enter a positive whole-number N_wallets'); return; }
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '✧ Generating…';
    try {
      await handlers.onGenerate(BigInt(raw));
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

  // --- data export -----------------------------------------------------
  $('exportAll').onclick = async (e) => {
    const scope = $('exportScope').value;
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await handlers.onExportAll(scope, (done, total) => {
        btn.textContent = '⟳ Exporting… ' + Math.round((done / Math.max(1, total)) * 100) + '%';
      });
    } catch (err) {
      console.error(err);
      toast('Export failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Download All Blockchain Details';
  };

  // --- live population sync ---------------------------------------------
  $('syncNow').onclick = () => handlers.onSyncNow();
  $('syncAuto').onclick = (e) => {
    const on = handlers.onSyncAutoToggle();
    e.currentTarget.textContent = 'Auto: ' + (on ? 'On' : 'Off');
  };
  $('syncChain').addEventListener('change', (e) => handlers.onSyncChain(e.target.value));
  $('syncEndpoint').addEventListener('change', (e) => handlers.onSyncEndpointChange(e.target.value));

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
    const dl = e.target.closest('[data-action="download"]');
    if (dl) { handlers.onDownloadWallet(); return; }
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
    getSyncChain() { return $('syncChain').value; },
    getSyncEndpoint() { return $('syncEndpoint').value; },
    setSyncEndpoint(url) { $('syncEndpoint').value = url || ''; },
    setSyncChainHint(chain) {
      $('syncEndpoint').placeholder = chain === 'bitcoin'
        ? 'https://your-btc-node:8332 (CORS-enabled RPC)'
        : 'https://mainnet.infura.io/v3/YOUR_PROJECT_ID';
    },
    setSyncStatus(s) {
      const el = $('syncStatus');
      const label = {
        live: 'live', syncing: 'syncing…', fallback: 'fallback · mock', idle: 'mock model',
      }[s.state] || s.state;
      el.textContent = label;
      el.title = s.detail || '';
      if (s.state === 'live') $('syncLast').textContent = 'synced ' + new Date().toLocaleTimeString();
      else if (s.state === 'fallback') $('syncLast').textContent = 'kept mock model';
    },
    setLatency(ms) {
      $('latencyReadout').textContent = (ms < 1000 ? ms.toFixed(0) + ' ms' : (ms / 1000).toFixed(2) + ' s') + ' · worker';
    },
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
      selectedEl.innerHTML = '<div class="hint">Deriving wallet in engine worker…</div>';
    },
    initSync(chain, endpoint) {
      $('syncChain').value = chain;
      $('syncEndpoint').value = endpoint || '';
      api.setSyncChainHint(chain);
    },
    showStar(info) {
      // info: {title, record, point, downloadName}
      const r = info.record, p = info.point;
      $('starTitle').textContent = info.title;
      copyPayload = {
        scalar: r.scalar_value,
        address: r.public_ethereum_address + '\n' + r.bitcoin_address,
        all: 'scalar=' + r.scalar_value + '\nprivate_key_hex=' + r.private_key_hex +
          '\nethereum=' + r.public_ethereum_address + '\nbitcoin=' + r.bitcoin_address,
      };
      const validNote = r.valid
        ? ''
        : '<div class="coord" style="color:#ffb86b">Key range warning: this scalar is outside secp256k1 [1, n-1].</div>';
      selectedEl.innerHTML = `
        <div class="eyebrow">Scalar value · decimal</div>
        <div class="value">${r.scalar_value}</div>
        <div class="eyebrow" style="margin-top:9px">Private key · hex</div>
        <div class="value">${r.private_key_hex}</div>
        <div class="eyebrow" style="margin-top:9px">Public Ethereum address</div>
        <div class="value">${r.public_ethereum_address}</div>
        <div class="eyebrow" style="margin-top:9px">Bitcoin address</div>
        <div class="value">${r.bitcoin_address}</div>
        ${validNote}
        <div class="coord">XYZ ${p.x.toFixed(4)}, ${p.y.toFixed(4)}, ${p.z.toFixed(4)} · ${p.family} · luminosity ${(p.wealth * 100).toFixed(1)}%</div>
        <div class="copyrow">
          <button class="copybtn" data-action="download">⬇ ${info.downloadName}</button>
          <button class="copybtn" data-copy="scalar">Copy scalar</button>
          <button class="copybtn" data-copy="all">Copy all</button>
        </div>`;
    },
    clearStar() {
      $('starTitle').textContent = 'Nothing selected';
      selectedEl.innerHTML = '<div class="hint">Click a star, choose “Pick a star”, or locate an exact scalar. Export is generated automatically on selection.</div>';
    },
  };
  return api;
}
