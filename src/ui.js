/**
 * Scalarverse — DOM UI: panels, inspector, data export, find-a-scalar.
 */
import { formatGrouped, aggregatePerDot } from './keyspace.js';
import { MAX_REQUESTED_TOTAL } from './population.js';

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
    $('spaceReadout').innerHTML = '2<sup>128</sup> … 2<sup>' + b + '</sup>';
    $('mappingReadout').textContent = b + '-bit → XYZ';
    handlers.onSpaceBits(b);
  });

  $('generate').onclick = async (e) => {
    const raw = $('countInput').value.replace(/[,_\s]/g, '');
    if (!/^\d+$/.test(raw) || BigInt(raw) < 1n) { toast('Enter a positive whole-number N_wallets'); return; }
    // The requested total is an aggregate statement, not an allocation: at
    // 20,000,000,000 the engine materialises MAX_RENDER stars and each one
    // stands for ~10,000 scalars. The ceiling exists so the readout stays
    // meaningful, not because the geometry could hold it.
    if (BigInt(raw) > MAX_REQUESTED_TOTAL) {
      toast('N_wallets is capped at ' + MAX_REQUESTED_TOTAL.toLocaleString('en-US'));
      return;
    }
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

  // --- wallet lookup (session sample) ----------------------------------
  const doLookup = async () => {
    const btn = $('lookupBtn');
    btn.disabled = true;
    btn.textContent = '⟳ Looking up…';
    try {
      const res = await handlers.onLookupAddress($('lookupAddr').value);
      api.showLookupResult(res);
    } catch (err) {
      console.error(err);
      $('lookupResult').innerHTML = '<span style="color:#ff6b5e">lookup failed: ' + (err && err.message || err) + '</span>';
    }
    btn.disabled = false;
    btn.textContent = 'Find my wallet';
  };
  $('lookupBtn').onclick = doLookup;
  $('lookupAddr').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLookup(); });

  // --- jump to star number (1-based) -----------------------------------
  const jumpToStar = async () => {
    const btn = $('starNoBtn');
    btn.disabled = true;
    const label0 = btn.textContent;
    btn.textContent = '⟳ Locating…';
    try {
      await handlers.onLocateStarNumber($('starNoInput').value);
    } catch (err) {
      console.error(err);
      toast('Locate failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = label0;
  };
  $('starNoBtn').onclick = jumpToStar;
  $('starNoInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') jumpToStar(); });

  // --- inverse index (sample-wide address → star) ------------------------
  $('indexBuildBtn').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const label0 = 'Build inverse index · one pass';
    btn.textContent = '⟳ Indexing… 0%';
    try {
      const res = await handlers.onBuildAddressIndex((done, total) => {
        btn.textContent = '⟳ Indexing… ' + Math.round((done / Math.max(1, total)) * 100) + '%';
      });
      if (res) {
        $('indexStatus').innerHTML = 'inverse index: <b style="color:#7ee7ff">✓ built</b> · '
          + Number(res.distinctEth).toLocaleString() + ' ETH + '
          + Number(res.distinctBtc).toLocaleString() + ' BTC addresses · '
          + (res.collisions === 0 ? '<b style="color:#7ee7ff">0 collisions</b> (injective on this sample)' : '<b style="color:#ff6b5e">' + res.collisions + ' collisions</b>')
          + ' · ' + (res.elapsedMs / 1000).toFixed(1) + 's';
      }
    } catch (err) {
      console.error(err);
      $('indexStatus').innerHTML = '<span style="color:#ff6b5e">index failed: ' + String(err && err.message || err).replace(/</g, '&lt;') + '</span>';
    }
    btn.disabled = false;
    btn.textContent = label0;
  };

  // --- gap-filling probes ----------------------------------------------
  $('probeBtn').onclick = async (e) => {
    const raw = $('probeCount').value.replace(/[,_\s]/g, '');
    const count = /^\d+$/.test(raw) ? Math.max(1, Math.min(200, Number(raw))) : 24;
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Probing…';
    try {
      const res = await handlers.onGenerateProbes(count);
      if (res) api.showProbes(res);
    } catch (err) {
      console.error(err);
      toast('Probe generation failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Generate probes';
  };
  $('probeList').addEventListener('click', (e) => {
    const row = e.target.closest('[data-scalar]');
    if (row) handlers.onShowProbe(row.dataset.scalar);
  });

  // --- SNR_Max: signal-to-noise maximization (primary selection criterion) --
  let lastSNR = null;
  $('snrBtn').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Maximizing…';
    try {
      const kRaw = $('snrK') ? $('snrK').value : '';
      const k = kRaw === '' ? undefined : Math.max(1, Math.floor(Number(kRaw)) || 0);
      const res = await handlers.onRunSNRMax(k);
      if (res) { lastSNR = res; api.showSNRResult(res); }
    } catch (err) {
      console.error(err);
      $('snrResult').innerHTML = '<span style="color:#ff6b5e">SNR_Max failed: ' + String(err && err.message || err).replace(/</g, '&lt;') + '</span>';
    }
    btn.disabled = false;
    btn.textContent = 'Rank top-K by SNR_Max';
  };
  $('snrDownloadBtn').onclick = async () => {
    if (!lastSNR) { toast('Run SNR_Max first'); return; }
    const label = $('snrDownloadBtn').textContent;
    try {
      await handlers.onDownloadSNR(lastSNR);
    } catch (err) {
      console.error(err);
      toast('SNR download failed: ' + String(err && err.message || err));
    }
    api.setSnrDownloadDone(label);
  };
  $('pciBtn').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Measuring…';
    try {
      const res = await handlers.onRunPCI();
      if (res) api.showPCIResult(res);
    } catch (err) {
      console.error(err);
      $('pciResult').innerHTML = '<span style="color:#ff6b5e">PCI failed: ' + String(err && err.message || err).replace(/</g, '&lt;') + '</span>';
    }
    btn.disabled = false;
    btn.textContent = 'Measure PCI · possession confidence';
  };
  $('hfpsBtn').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = '⟳ Proving…';
    try {
      const res = await handlers.onGenerateTargetManifest();
      if (res) api.showHFPSResult(res);
    } catch (err) {
      console.error(err);
      $('hfpsResult').innerHTML = '<span style="color:#ff6b5e">HFPS failed: ' + String(err && err.message || err).replace(/</g, '&lt;') + '</span>';
    }
    btn.disabled = false;
    btn.textContent = label;
  };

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

  $('exportAddressTxt').onclick = async (e) => {
    const scope = $('exportScope').value;
    const btn = e.currentTarget;
    const label = btn.textContent;
    btn.disabled = true;
    try {
      await handlers.onExportAddressTxt(scope, (done, total) => {
        btn.textContent = '⟳ Addresses… ' + Math.round((done / Math.max(1, total)) * 100) + '%';
      });
    } catch (err) {
      console.error(err);
      toast('Address export failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = label;
  };

  if ($('exportAddrOnly')) $('exportAddrOnly').onclick = async (e) => {
    const scope = $('exportScope').value;
    const btn = e.currentTarget;
    const label = btn.textContent;
    btn.disabled = true;
    try {
      await handlers.onExportAddrOnly(scope, (done, total) => {
        btn.textContent = '⟳ Addresses… ' + Math.round((done / Math.max(1, total)) * 100) + '%';
      });
    } catch (err) {
      console.error(err);
      toast('Address export failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = label;
  };

  if ($('chooseFolder')) $('chooseFolder').onclick = async () => {
    const res = await handlers.onChooseFolder();
    const note = $('folderNote');
    if (res && res.ok && note) note.textContent = 'Saving downloads straight to: ' + res.name + ' (your browser may still confirm the first write).';
  };

  $('exportReadiness').onclick = async (e) => {
    const scope = $('exportScope').value;
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await handlers.onExportReadiness(scope, (done, total) => {
        btn.textContent = '⟳ Manifest… ' + Math.round((done / Math.max(1, total)) * 100) + '%';
      });
    } catch (err) {
      console.error(err);
      toast('Manifest failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Download Readiness Manifest';
  };

  // --- Ω field overlay + MSE controls ----------------------------------
  $('vimToggle').addEventListener('change', (e) => {
    const ok = handlers.onVimToggle(e.target.checked);
    if (!ok) {
      e.target.checked = false;
      toast('Generate a manifold first');
    }
  });
  $('omegaRecompute').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Enumerating…';
    try {
      await handlers.onOmegaRecompute();
    } catch (err) {
      console.error(err);
      toast('Ω recompute failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Recompute Ω';
  };
  $('sihBtn').onclick = async (e) => {
    const raw = $('sihCount').value.replace(/[,_\s]/g, '');
    const count = /^\d+$/.test(raw) ? Math.max(1, Math.min(2000, Number(raw))) : 200;
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Injecting…';
    $('sihVerdict').textContent = 'Injecting boundary mass and the interior null control, then re-enumerating Ω…';
    try {
      await handlers.onSihStressTest(count);
    } catch (err) {
      console.error(err);
      toast('SIH stress test failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Stress-test SIH';
  };

  // --- Decision Engine (ATF) -------------------------------------------
  $('atfBtn').onclick = async (e) => {
    const raw = $('atfMass').value.replace(/[,_\s]/g, '');
    const mass = /^\d+$/.test(raw) ? Math.max(1, Math.min(2000, Number(raw))) : 200;
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Deciding…';
    $('atfRationale').textContent = 'Stress-testing the hypothesis, then evaluating the trigger function…';
    try {
      const decision = await handlers.onAtf(mass, $('atfTargeting').value);
      if (decision) api.showDecision(decision);
    } catch (err) {
      console.error(err);
      toast('ATF failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Run ATF';
  };

  // The confirmation gate. Nothing signs without this click, and the button
  // only exists while a mandate is staged.
  $('atfMandate').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-atf]');
    if (!b) return;
    if (b.dataset.atf === 'confirm') {
      b.disabled = true;
      b.textContent = '⟳ Confirming…';
      try {
        await handlers.onAtfConfirm(Number(b.dataset.index));
      } catch (err) {
        console.error(err);
        toast('Confirmation failed: ' + (err && err.message || err));
      }
    } else if (b.dataset.atf === 'abort') {
      handlers.onAtfAbort();
    }
  });

  // --- External data fusion (EDFP / AHC) --------------------------------
  const num = (id, dflt) => {
    const v = Number(($(id) || {}).value);
    return Number.isFinite(v) && v > 0 ? v : dflt;
  };
  $('edfpBtn').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Fusing…';
    try {
      const res = await handlers.onEdfp({
        tv: num('edfpTv', 1), sentiment: num('edfpSent', 50), volatility: num('edfpVol', 1),
        wRwd: num('radvWr', 0.45), wDcq: num('radvWd', 0.45), wTopol: num('radvWt', 0.10),
        rwdSign: ($('radvSign') || {}).value || 'as-specified',
      });
      if (res) api.showFusion(res);
    } catch (err) {
      console.error(err);
      toast('Fusion failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Fuse external streams';
  };

  // --- Executive view (ODAL / DCQ) --------------------------------------
  $('odalBtn').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Summarizing…';
    try {
      const res = await handlers.onOdal();
      if (res) api.showExecutive(res);
    } catch (err) {
      console.error(err);
      toast('Executive view failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Refresh executive view';
  };

  // --- Mode Arbiter (MAU) + cascading falsification --------------------
  $('arbiterBtn').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Arbitrating…';
    $('arbiterLog').textContent = 'Measuring the resolution curve, selecting the frontier, arbitrating…';
    try {
      const res = await handlers.onArbiter();
      if (res) api.showArbiter(res);
    } catch (err) {
      console.error(err);
      toast('Arbiter failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Run arbiter cycle';
  };

  // --- IROI (investigate protocol) -------------------------------------
  $('iroiBtn').onclick = async (e) => {
    const raw = $('iroiMass').value.replace(/[,_\s]/g, '');
    const mass = /^\d+$/.test(raw) ? Math.max(1, Math.min(2000, Number(raw))) : 100;
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Optimizing…';
    $('iroiSummary').textContent = 'Selecting frontier, measuring the resolution ladder…';
    try {
      const res = await handlers.onIroi(mass);
      if (res) api.showIroi(res);
    } catch (err) {
      console.error(err);
      toast('IROI failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Maximize IROI';
  };

  // --- proof structure export ------------------------------------------
  $('exportState').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await handlers.onExportState();
    } catch (err) {
      console.error(err);
      toast('Proof export failed: ' + (err && err.message || err));
    }
    btn.disabled = false;
    btn.textContent = 'Export proof structure (Ω + SIH)';
  };

  // --- offline sign transfer -------------------------------------------
  $('signChain').addEventListener('change', (e) => {
    const eth = e.target.value === 'ethereum';
    $('signEthFields').style.display = eth ? '' : 'none';
    $('signBtcFields').style.display = eth ? 'none' : '';
    $('signAmount').placeholder = eth ? 'Amount in wei' : 'Amount in sats';
    $('signDest').placeholder = eth ? 'Destination address (0x…)' : 'Destination address (1…)';
  });
  $('signBtn').onclick = async (e) => {
    const chain = $('signChain').value;
    const num = (v) => /^\d+$/.test(v.trim());
    const form = { chain, destination: $('signDest').value.trim() };
    try {
      if (chain === 'ethereum') {
        if (!num($('signAmount').value) || !num($('signNonce').value) || !num($('signMaxFee').value) || !num($('signPriority').value)) {
          toast('Amount, nonce and fee fields must be whole numbers (wei)'); return;
        }
        form.amountWei = $('signAmount').value.trim();
        form.nonce = $('signNonce').value.trim();
        form.maxFeePerGas = $('signMaxFee').value.trim();
        form.maxPriorityFeePerGas = $('signPriority').value.trim();
        form.gasLimit = $('signGas').value.trim() || '21000';
        form.chainId = $('signChainId').value.trim() || '1';
      } else {
        if (!num($('signAmount').value) || !num($('signFeeSats').value)) {
          toast('Amount and fee must be whole numbers (sats)'); return;
        }
        form.amountSats = $('signAmount').value.trim();
        form.feeSats = $('signFeeSats').value.trim();
        form.prevouts = $('signPrevouts').value.trim().split(/\n+/).filter(Boolean).map((line) => {
          const [txid, vout, valueSats] = line.split(':');
          return { txid: (txid || '').trim(), vout: Number(vout), valueSats: (valueSats || '').trim() };
        });
        if (!form.prevouts.length || form.prevouts.some((p) => !/^[0-9a-fA-F]{64}$/.test(p.txid) || !num(String(p.valueSats)))) {
          toast('Prevouts must be lines of txid:vout:valueSats'); return;
        }
      }
    } catch (_) { toast('Invalid sign form'); return; }
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⟳ Signing…';
    try {
      const res = await handlers.onSignTransfer(form);
      if (res) api.showSigned(res);
    } catch (err) {
      $('signOut').style.display = 'block';
      $('signOut').innerHTML = '<b style="color:#ff6b5e">Signing failed:</b> ' + (err && err.message || err);
    }
    btn.disabled = false;
    btn.textContent = 'Sign transaction (offline)';
  };

  // --- defensive key audit ---------------------------------------------
  $('auditKeyBtn').onclick = () => {
    const raw = $('auditInput').value.trim();
    if (!raw) { toast('Enter a scalar (hex or decimal) to audit'); return; }
    api.showAudit(handlers.onAuditKey(raw));
  };
  $('auditPhraseBtn').onclick = () => {
    const raw = $('auditInput').value;
    if (!raw) { toast('Enter a phrase to inspect'); return; }
    api.showAuditPhrase(handlers.onAuditPhrase(raw));
  };

  // --- weak-key scan over the session's own sample ----------------------
  $('weakScanBtn').onclick = async () => {
    try {
      await handlers.onScanWeakKeys();
    } catch (err) {
      console.error(err);
      toast('Weak-key scan failed: ' + String(err && err.message || err));
    }
  };
  $('weakTxtBtn').onclick = () => handlers.onDownloadWeakTxt();
  $('weakJsonBtn').onclick = () => handlers.onDownloadWeakJson();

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
    setGenerationProgress(done, total) {
      const el = $('genProgress');
      if (!el) return;
      if (total > 0 && done < total) {
        el.style.display = 'block';
        el.textContent = 'Enumerating manifold… ' + Math.round((done / total) * 100) + '% · interactive requests are serviced between chunks';
      } else {
        el.style.display = 'none';
      }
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
      $('spaceReadout').innerHTML = '2<sup>128</sup> … 2<sup>' + bits + '</sup>';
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
      const omegaNote = info.omega ? `
        <div class="eyebrow" style="margin-top:9px">Ontological state Ω</div>
        <div class="value">${info.omega.omega.toFixed(5)} <span class="coord">· top ${(100 * (1 - info.omega.percentile)).toFixed(3)}% of the field</span></div>
        <div class="vimbars">
          <div class="vimbar"><span>H entropy</span><div class="bar"><div class="barfill" style="width:${(info.omega.components.entropy * 100).toFixed(1)}%"></div></div></div>
          <div class="vimbar"><span>V variance</span><div class="bar"><div class="barfill" style="width:${(info.omega.components.variance * 100).toFixed(1)}%"></div></div></div>
          <div class="vimbar"><span>LI locality</span><div class="bar"><div class="barfill" style="width:${(info.omega.components.locality * 100).toFixed(1)}%"></div></div></div>
        </div>` : '';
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
        ${info.canSign ? '<div class="coord" style="color:#7ee7ff">✓ offline signing available for this star (session sample)</div>' : '<div class="coord">offline signing unavailable — only session-generated sample stars can sign</div>'}
        ${omegaNote}
        <div class="copyrow">
          <button class="copybtn" data-action="download">⬇ ${info.downloadName}</button>
          <button class="copybtn" data-copy="scalar">Copy scalar</button>
          <button class="copybtn" data-copy="all">Copy all</button>
        </div>`;
    },
    showStarError(title, err) {
      $('starTitle').textContent = title;
      selectedEl.innerHTML = '<div class="hint" style="color:#ffb86b">Derivation failed in the engine worker: ' +
        String(err && err.message || err).replace(/</g, '&lt;') +
        '<br><br>Try Locate again, or regenerate the universe if the worker is still busy.</div>';
    },
    clearStar() {
      $('starTitle').textContent = 'Nothing selected';
      selectedEl.innerHTML = '<div class="hint">Click a star, choose “Pick a star”, or locate an exact scalar. Export is generated automatically on selection.</div>';
    },
    showOmega(scalar, params) {
      if (!scalar) return;
      $('omegaDivergence').textContent = scalar.divergence.toFixed(5);
      const ci = scalar.confidenceInterval;
      $('omegaConfidence').textContent = ci ? (100 * ci.confidence).toFixed(1) + '%' : '—';
      $('omegaEntropy').textContent = scalar.entropyGlobal.toFixed(4);
      $('omegaGradient').textContent = scalar.gradientDensity.toFixed(3) + ' /max ' + scalar.gradientMax.toFixed(2);
      const phi = params ? params.bins : scalar.gridBins;
      $('omegaFloor').textContent = 'B=' + phi + ' · n=' + formatGrouped(BigInt(scalar.n));
    },
    showSih(res) {
      const el = $('sihDetail');
      const verdictLabel = {
        supported: 'SUPPORTED — boundary mass separates from interior mass',
        null: 'NULL — no separation beyond the sensitivity floor',
        ambiguous: 'AMBIGUOUS — effect present but not resolved above noise',
        underpowered: 'UNDERPOWERED — increase injected mass or n',
      }[res.verdict] || res.verdict;
      $('sihVerdict').textContent = 'Verdict: ' + verdictLabel;
      const row = (k, v) => `<div class="statrow"><span>${k}</span><strong>${v}</strong></div>`;
      el.innerHTML =
        row('ΔΩ gap (boundary)', res.gapfill.delta.toExponential(3)) +
        row('ΔΩ null (interior)', res.nullControl.delta.toExponential(3)) +
        row('effect', res.effect.toExponential(3)) +
        row('effect / floor', res.ratio.toFixed(2) + '×') +
        row('effect / noise', res.resolution.toFixed(2) + 'σ') +
        row('power φ', (100 * res.power).toFixed(2) + '%') +
        row('boundary share not reproduced', (100 * res.nullFraction).toFixed(1) + '%') +
        `<div class="coord">Ω̄ baseline ${res.baseline.Omega.toFixed(5)} · injected ${res.gapfill.injected} probes (${res.gapfill.attempted} candidates) · ${res.baseline.subsampled ? 'subsampled to ' + formatGrouped(BigInt(res.baseline.samplePoints)) : formatGrouped(BigInt(res.baseline.samplePoints)) + ' points'} · seed ${res.seed}</div>`;
    },
    showExecutive(res) {
      const ex = res.executive, hpa = res.hpa;
      const colour = ex.band === 'supported' ? '#7ee7ff'
        : ex.band === 'directional' ? '#ffd58a'
          : ex.band === 'fragile' ? '#ffb86b' : '#ff6b5e';
      const parts = [];
      parts.push(`<div class="dcq"><div><div class="dcqnum" style="color:${colour}">${ex.dcqPercent}</div><div class="coord">out of 100</div></div>
        <div class="dcqband"><b style="color:${colour}">${ex.label}</b><br>${ex.whatThisMeans}</div></div>
        <div class="dcqbar"><div class="dcqfill" style="width:${ex.dcqPercent}%"></div></div>`);
      parts.push(`<div class="coord" style="margin-top:8px">${ex.plainLanguage.map((l) => '· ' + l).join('<br>')}</div>`);
      if (ex.divergence.flagged) {
        parts.push(`<div class="dcqwarn"><b>Read this before acting.</b> A simpler check would have scored this ${Math.round(ex.divergence.optimisticScore * 100)}/100, because it only looks at how precisely the numbers are measured — not at whether the finding holds up. The gap is ${ex.divergence.gap.toFixed(2)}.</div>`);
      }
      parts.push(`<div class="coord" style="margin-top:8px">${ex.whatThisDoesNotMean.map((l) => '✕ ' + l).join('<br>')}</div>`);
      parts.push(`<div class="coord" style="margin-top:8px">factors: ` +
        Object.entries(ex.terms).map(([k, v]) => `${k.replace('Factor', '')} ${v.value.toFixed(2)}`).join(' · ') +
        (ex.capped ? ` · capped by ${ex.caps.map((c) => c.cap).join(',')}` : '') + '</div>');
      if (hpa.fired) {
        parts.push(`<div class="signout" style="display:block;margin-top:8px"><b style="color:#ffd58a">HEURISTIC PROXY AGENT</b> — score ${hpa.steps[0].detail.replace('HPA score = ', '')}, above the 0.8 gate.`);
        parts.push(`<div class="coord" style="margin-top:5px">${hpa.override ? 'Override accepted: the rigorous reading agrees.' : 'Override <b>declined</b>. ' + hpa.declineReason}</div>`);
        if (hpa.targetList) {
          parts.push(`<div class="coord" style="margin-top:6px">Target Priority List (${hpa.targetList.ranking} — ${hpa.targetList.means}):</div>`);
          parts.push(hpa.targetList.points.map((p) => `<div class="sigrow" style="cursor:default"><span class="sigrank">#${p.rank}</span><span class="sigidx">idx ${formatGrouped(BigInt(p.index))}</span><span class="sigscore">LI ${p.locality.toFixed(3)}</span></div>`).join(''));
          parts.push(`<div class="coord" style="margin-top:5px;color:#ffb86b">${hpa.targetList.caveat}</div>`);
        }
        parts.push('</div>');
      }
      $('odalPanel').innerHTML = parts.join('');
    },
    showFusion(res) {
      const f = res.fusion || {}, r = res.rwd || {}, c = res.chain;
      const parts = [];
      if (!f.available) {
        parts.push(`<div class="dcqwarn"><b>Fusion declined.</b> ${f.reason || 'insufficient stream coverage'}</div>`);
      } else {
        const pct = (100 * (f.scalars?.shiftRelative || 0)).toFixed(1);
        parts.push(`<div class="dcq"><div><div class="dcqnum" style="color:#7ee7ff">${(100 * (f.scalars?.reorderFraction || 0)).toFixed(1)}<span style="font-size:14px">%</span></div><div class="coord">pairs reordered</div></div>
          <div class="dcqband"><b>T_Eco applied</b><br>LI moved ${pct}% · J mean ${f.scalars?.jMean} · availability ${(100 * (f.availability || 0)).toFixed(0)}%</div></div>`);
        parts.push(`<div class="coord" style="margin-top:8px">${f.verdict.text}</div>`);
        parts.push(`<div class="coord" style="margin-top:6px;color:#ffb86b">ceiling: ${f.verdict.ceiling}</div>`);
        for (const w of (f.warnings || [])) parts.push(`<div class="coord" style="margin-top:4px;color:#ffb86b">! ${w}</div>`);
      }
      if (r && r.rwd !== undefined && r.rwd !== null) {
        parts.push(`<div class="statrow" style="margin-top:8px"><span>Real-world deviation</span><strong class="${r.actionable ? 'accent' : ''}">${r.rwd} (${r.direction}) · p ${r.p}</strong></div>`);
        parts.push(`<div class="statrow"><span>mean |ΔLI|</span><strong>${r.meanAbsResidual}</strong></div>`);
        parts.push(`<div class="coord" style="margin-top:6px">${r.verdict}</div>`);
      }
      if (c && c.ran) {
        parts.push(`<div class="signout" style="display:block;margin-top:8px"><b style="color:#ffd58a">AUTOMATED HYPOTHESIS CHAIN</b> — ${c.chainId}`);
        for (const st of c.stages) {
          parts.push(`<div class="coord" style="margin-top:4px">${st.step}. <b>${st.link}</b> — ${st.detail}</div>`);
        }
        if (c.hypotheses && c.hypotheses.length) {
          parts.push(c.hypotheses.map((h) => `<div class="sigrow" style="cursor:default"><span class="sigrank">#${h.rank}</span><span class="sigidx">idx ${h.index}</span><span class="sigscore">LI ${h.localityKinematic} → ${h.localityHybrid}</span></div>`).join(''));
        }
        parts.push(`<div class="coord" style="margin-top:6px"><b>${c.insight.headline}</b><br>${c.insight.text}</div>`);
        parts.push('</div>');
      } else if (c) {
        parts.push(`<div class="coord" style="margin-top:8px;color:#ffb86b">${c.insight.text}</div>`);
      }
      if (c && c.insight) {
        parts.push(`<div class="coord" style="margin-top:8px">${c.insight.whatThisDoesNotMean.map((l) => '✕ ' + l).join('<br>')}</div>`);
      }
      // RADV + the three-part failure narrative
      const b = res.brief;
      if (b) {
        const v = b.vector, nar = b.narrative;
        const colour = v.band === 'DEPLOY' ? '#7ee7ff' : v.band === 'STAGE' ? '#ffd58a'
          : v.band === 'WATCH' ? '#ffb86b' : '#ff6b5e';
        parts.push(`<div class="divider"></div>`);
        parts.push(`<div class="dcq"><div><div class="dcqnum" style="color:${colour}">${v.radv.toFixed(2)}</div><div class="coord">RADV</div></div>
          <div class="dcqband"><b style="color:${colour}">${v.band}</b><br>${v.instruction}</div></div>`);
        parts.push(`<div class="coord" style="margin-top:8px">terms: rwd ${v.terms.rwd.contribution ?? '—'} (w ${v.weights.rwd}) · dcq ${v.terms.dcq.contribution} (w ${v.weights.dcq}) · topol ${v.terms.topol.contribution ?? '—'} (w ${v.weights.topol}) → raw ${v.rawSum}${v.capped ? ' · gated to ' + v.radv : ''}</div>`);
        if (v.capped) for (const cap of v.caps) parts.push(`<div class="coord" style="margin-top:4px;color:#ffb86b">gate ≤ ${cap.cap}: ${cap.reason}</div>`);
        if (v.weightResolution && v.weightResolution.adjusted) {
          for (const nt of v.weightResolution.notes) parts.push(`<div class="coord" style="margin-top:4px;color:#ffb86b">weights adjusted: ${nt}</div>`);
        }
        parts.push(`<div class="coord" style="margin-top:4px">sign: ${v.signConvention} — ${v.signNote}</div>`);
        parts.push(`<div class="signout" style="display:block;margin-top:9px"><b style="color:#ffd58a">FAIL-SAFE HIERARCHY</b> — ${nar.modeLabel}${nar.agree ? ' (no conflict)' : ''}`);
        nar.parts.forEach((pt, i) => {
          parts.push(`<div class="coord" style="margin-top:6px"><b>${i + 1}. ${pt.label} · ${pt.heading}${pt.value !== null && pt.value !== undefined ? ' = ' + pt.value : ''}</b><br>${pt.text}</div>`);
        });
        parts.push(`<div class="coord" style="margin-top:6px;color:#e8c98a"><b>Primary insight.</b> ${nar.parts[2].primaryInsight}</div>`);
        parts.push('</div>');
        parts.push(`<div class="coord" style="margin-top:8px">${b.whatThisDoesNotMean.map((l) => '✕ ' + l).join('<br>')}</div>`);
      }
      $('edfpPanel').innerHTML = parts.join('');
    },
    showArbiter(res) {
      const d = res.decision, cas = res.cascade;
      $('arbiterMode').textContent = d.mode + (d.turnover ? ' · switched' : '');
      $('arbiterProposed').textContent = d.proposed + (d.oscillating ? ' · oscillating' : '');
      $('arbiterCascade').textContent = cas.level;
      $('arbiterLog').innerHTML = d.log.map((l) => '· ' + l).join('<br>');
      const parts = [];
      if (d.deviation) {
        parts.push('<div class="coord" style="margin-top:7px;color:#ffb86b">Deviation from the predictive model logged: ' +
          d.deviation.reasons.map((r) => r.replace(/</g, '&lt;')).join('; ') + '</div>');
      }
      parts.push(`<div class="coord" style="margin-top:7px">HWI: <b>${res.hwi ? res.hwi.count : 0}</b> point(s) clear the operational threshold (infoYield ≥ ${res.hwi ? res.hwi.bars.infoYield.toFixed(2) : '—'}, coverage ≥ ${res.hwi ? res.hwi.bars.coverage.toFixed(2) : '—'})</div>`);
      if (res.deviation) {
        parts.push(`<div class="coord">C1 deviation test: adversarial excess <b>${res.deviation.excess.toFixed(2)}</b> CI widths (null ${res.deviation.nullControl.deltaWidths.toFixed(2)}) → ${res.deviation.fragile ? 'FRAGILE' : 'survives'}</div>`);
      }
      if (cas.brief) {
        parts.push('<div class="signout" style="display:block;margin-top:8px"><b style="color:#ffd58a">DEFENSIVE RISK BRIEF</b>');
        for (const a of cas.brief.assumptionsAtRisk) {
          parts.push(`<div style="margin-top:6px"><b>${a.assumption}</b><br>${a.atRisk}<br><span style="color:#7ee7ff">verify:</span> ${a.verify}</div>`);
        }
        parts.push(`<div class="coord" style="margin-top:7px;color:#ffb86b">Refused: ${cas.brief.refused.request}<br>${cas.brief.refused.reason}</div>`);
        parts.push(`<div class="coord" style="margin-top:6px">${cas.brief.disclaimer}</div></div>`);
      }
      $('arbiterDetail').innerHTML = parts.join('');
    },
    showIroi(res) {
      const sel = res.selection, pert = res.perturbations;
      $('iroiSummary').innerHTML =
        `frontier <b>${sel.counts.frontier}</b> of ${formatGrouped(BigInt(sel.counts.evaluated))} · selected ${sel.counts.selected}` +
        `<br>power law R²=${pert.powerLaw.r2.toFixed(3)} · m* = <b>${pert.powerLaw.minimalMass ?? 'withheld'}</b>` +
        (pert.powerLaw.reliable ? '' : ' <span style="color:#ffb86b">(non-monotone: calibration prescribed)</span>');
      $('iroiCandidates').innerHTML = '<div class="coord" style="margin-top:7px">Pareto candidates</div>' +
        sel.candidates.map((c) => `
          <div class="sigrow" style="cursor:default" data-index="${c.index}">
            <span class="sigrank">#${c.rank}</span>
            <span class="sigidx">idx ${formatGrouped(BigInt(c.index))}</span>
            <span class="sigscore">A ${c.objectives.A_infoYield.toFixed(1)} · B ${c.objectives.B_coverage.toFixed(2)}</span>
          </div>`).join('');
      $('iroiTests').innerHTML = '<div class="coord" style="margin-top:9px">Next tests · ranked by IROI</div>' +
        pert.prescriptions.map((p) => `
          <div class="auditrow" style="border-top:1px solid #152b47;padding-top:6px">
            <b style="color:#7ee7ff">#${p.rank} ${p.id}</b> <span class="coord">[${p.class}]</span>
            ${p.perturbation.param}: <code>${JSON.stringify(p.perturbation.from)}</code> → <code>${JSON.stringify(p.perturbation.to)}</code>
            <div class="coord">ΔCI ${p.deltaCI.toExponential(2)} · Δres ${p.deltaRes.toFixed(3)} · cost ${p.cost.relative}×${p.pareto ? ' · ★pareto' : ''}</div>
            <div class="coord">falsifier: ${p.falsifier}</div>
          </div>`).join('');
    },
    showDecision(decision) {
      const el = $('atfAction');
      el.textContent = decision.action;
      el.style.color = decision.action === 'COMMIT' ? '#ffd58a'
        : decision.action === 'INVESTIGATE' ? '#7ee7ff' : '#8fa4c2';
      $('atfUrgency').textContent = decision.urgency;
      $('atfRationale').innerHTML = decision.rationale
        .map((r) => '· ' + r).join('<br>');
      const d = decision.diagnostics;
      $('atfCandidates').innerHTML = decision.candidates.length
        ? '<div class="coord" style="margin-top:7px">' + decision.candidates.map((c) =>
          `<div class="sigrow" data-index="${c.index}" style="cursor:default">` +
          `<span class="sigrank">#${c.rank}</span>` +
          `<span class="sigidx">idx ${formatGrouped(BigInt(c.index))}</span>` +
          `<span class="sigscore">LI ${c.locality.toFixed(3)}</span></div>`).join('') + '</div>'
        : '';
      const m = decision.mandate;
      if (!m) {
        $('atfMandate').innerHTML = d.sihVerdict
          ? `<div class="coord" style="margin-top:7px">No mandate staged. ${d.sihVerdict === 'null' ? 'SIH is null at this power — passive monitoring only.' : ''}</div>`
          : '';
        return;
      }
      const gateRows = decision.action === 'COMMIT'
        ? `<div class="coord">effect ${d.effectSigma.toFixed(3)}σ · confidence ${(100 * d.confidenceLevel).toFixed(1)}% · shrinkage ${(100 * d.shrinkage).toFixed(1)}% · high-LI ${d.highLICount}</div>
           <div class="signout" style="display:block;margin-top:8px">
             <b style="color:#ffd58a">MANDATE STAGED — awaiting your confirmation.</b>
             <div style="margin-top:5px">sample index <code>${m.sample_index}</code> · provenance <code>${m.provenance}</code></div>
             <div style="margin-top:5px">key material: <code>${m.key_material}</code></div>
             <div style="margin-top:6px">Signing re-derives the key inside the engine worker from this index. No private key is ever an input — that is the provenance gate, and it stays intact.</div>
             <div class="copyrow">
               <button class="copybtn" data-atf="confirm" data-index="${m.sample_index}">Confirm mandate · stage signing</button>
               <button class="copybtn" data-atf="abort">Abort</button>
             </div>
             <div class="coord" style="margin-top:6px">The transfer is still unsigned and unbroadcast; funding fields are supplied by you.</div>
           </div>`
        : `<div class="coord" style="margin-top:7px">Acquisition plan: ${m.probe_count} ${m.target} probes — ${m.purpose}.</div>`;
      $('atfMandate').innerHTML = gateRows;
    },
    showProbes(res) {
      $('probeSummary').textContent =
        res.probes.length + ' probe' + (res.probes.length === 1 ? '' : 's') +
        ' after ' + res.attempts + ' candidates · population spacing r_med = ' + Number(res.r_med).toFixed(4);
      $('probeList').innerHTML = res.probes.map((p, j) => `
        <div class="sigrow" data-scalar="${p.scalar_hex}" title="click to fly to this probe">
          <span class="sigrank">P${j + 1}</span>
          <span class="sigidx">${p.target}</span>
          <span class="sigscore">r ${p.r_near.toFixed(3)}</span>
        </div>`).join('');
    },
    setSnrDownloadProgress(done, total) {
      const btn = $('snrDownloadBtn');
      if (!btn) return;
      btn.disabled = true;
      const pct = Math.min(100, Math.round((done / Math.max(1, total)) * 100));
      btn.textContent = '⟳ Deriving addresses… ' + pct + '% ('
        + formatGrouped(BigInt(done)) + '/' + formatGrouped(BigInt(total)) + ')';
    },
    setSnrDownloadDone(btnLabel) {
      const btn = $('snrDownloadBtn');
      if (!btn) return;
      btn.disabled = false;
      btn.textContent = btnLabel;
    },
    setLookupProgress(done, total) {
      const pct = Math.round((done / Math.max(1, total)) * 100);
      $('lookupBtn').textContent = '⟳ Scanning… ' + pct + '%';
    },
    showSNRResult(res) {
      const fmt = (v) => Number(v).toPrecision(4);
      const top = res.top || [];
      const head = top[0];
      const rows = top.slice(1, 8).map((t) =>
        `<div class="sigrow" title="SNR_Max ${fmt(t.snr_max)} · S ${fmt(t.signal)} · N ${Number(t.noise).toExponential(2)}">`
        + `<span class="sigrank">#${t.rank}</span>`
        + `<span class="sigidx">star ${formatGrouped(BigInt(t.index + 1))}</span>`
        + `<span class="sigscore">${fmt(t.snr_max)}</span></div>`).join('');
      $('snrResult').innerHTML =
        (head ? '<div class="value" style="color:#7ee7ff">★ rank #1 · star #' + formatGrouped(BigInt(head.index + 1)) + '</div>'
          + '<div class="coord">SNR_Max = ' + fmt(head.snr_max)
          + ' · S = ' + fmt(head.signal) + ' · N = ' + Number(head.noise).toExponential(2) + '</div>'
          : '')
        + rows
        + '<div class="coord">K = ' + res.K + ' of n = ' + formatGrouped(BigInt(res.n))
        + ' · S = ‖Δ hash structure‖ over ' + (res.params && res.params.featureCount) + ' features (null R = '
        + (res.params && res.params.nullSize) + ') · N = Var ℳ over 27-cell neighbourhood</div>'
        + '<div class="coord">ordered strictly by SNR_Max · all K = ' + formatGrouped(BigInt(res.K)) + ' ranked rows (with addresses) are included in the download</div>'
        + '<div class="coord" style="color:#ffb86b">ranks this sample’s own generated scalars by a statistic of its own field — it says nothing about any real key, address, or system</div>';
    },
    showPCIResult(res) {
      const fmt = (v) => Number(v).toPrecision(4);
      const b = res.bridge || {};
      const s = res.summary || {};
      const pct = (v) => (100 * Number(v)).toFixed(1) + '%';
      $('pciResult').innerHTML =
        '<div class="value" style="color:' + (b.sign > 0 ? '#7ee7ff' : '#ffb86b') + '">'
        + 'bridge ρ(SNR, modelled wealth) = ' + (b.rho == null ? '—' : fmt(b.rho))
        + ' · sign ' + (b.sign > 0 ? '+' : '') + b.sign + '</div>'
        + '<div class="coord">' + (b.sign > 0
          ? 'the ranking orders stars WITH modelled wealth — the rank is admitted as a factor'
          : 'the ranking orders stars AGAINST modelled wealth — the rank is INERT, never a lift (M07)') + '</div>'
        + '<div class="coord">PCI ' + pct(s.pciMin) + ' … ' + pct(s.pciMax)
        + ' over ' + s.count + ' ranked stars · ' + s.distinctPciValues + ' distinct value(s)'
        + (s.capped ? ' · ' + s.capped + ' at the PUL ceiling' : '') + '</div>'
        + (s.top ? '<div class="coord">rank #1 → PCI ' + pct(s.top.pci) + ' (' + s.top.band + ')</div>' : '')
        + '<div class="coord">PUL ' + (s.pulStatus || 'unknown') + ' · floor ' + pct(res.summary && 0.1)
        + ' · ceiling ' + pct(0.95) + ' · α ' + s.wealthAlpha + '</div>'
        + '<div class="coord" style="color:#ffb86b">PCI is a confidence in a model claim — not a balance, not a holding, not a probability that any address is funded. The model has no Balance column.</div>';
    },
    showHFPSResult(res) {
      const t = res.targets && res.targets[0];
      const v = res.validation || {};
      $('hfpsResult').innerHTML =
        '<div class="value" style="color:#7ee7ff">✔ manifest · ' + res.count + ' targets proven</div>'
        + (t ? '<div class="coord">#1 star ' + formatGrouped(BigInt(t.index + 1))
          + ' · SNR_Max ' + Number(t.snr_max).toPrecision(4)
          + ' · chain re-derived: pubkey → ' + String(t.public_address_hex).slice(0, 12) + '…</div>' : '')
        + '<div class="coord">validated ' + res.K_checked + ' tuples end-to-end (Scalar → Public Key → Address, lookup S0/S1'
        + (v.provenance_ok != null ? ', session provenance' : '')
        + (v.inverse_index && v.inverse_index.checked ? ', inverse index' : '')
        + ') · all ' + (v.all_ok ? '✓' : '✗') + '</div>'
        + '<div class="coord">Target Manifest downloaded — scalar, address, derived private key, SNR_Max per row</div>'
        + '<div class="coord" style="color:#ffb86b">staging artefact of this session’s own keys: unsigned templates only; execution stays behind the gated signTransfer path, nothing was signed or broadcast</div>';
    },
    setIndexStatus(stats) {
      const el = $('indexStatus');
      if (!el) return;
      if (!stats) {
        el.innerHTML = 'inverse index: not built — builds lazily during the first full lookup, or all at once via the button. Only this session’s sampled wallets are findable; the 2^256 space cannot be enumerated.';
        return;
      }
      const cov = Math.min(stats.covered ?? 0, stats.n ?? 0);
      const tail = stats.collisions === 0
        ? '· 0 collisions'
        : '· <b style="color:#ff6b5e">' + stats.collisions + ' collisions</b>';
      el.innerHTML = (stats.built
        ? 'inverse index: <b style="color:#7ee7ff">✓ built</b> · '
        : 'inverse index: <b style="color:#ffb86b">partial</b> · ' + Number(cov).toLocaleString() + ' / ' + Number(stats.n || 0).toLocaleString() + ' points · ')
        + Number(stats.distinctEth || 0).toLocaleString() + ' ETH + '
        + Number(stats.distinctBtc || 0).toLocaleString() + ' BTC keys '
        + (typeof stats.sampleDensity === 'number' && stats.sampleDensity > 0
            ? '· ' + stats.sampleDensity.toExponential(1) + ' of the keyspace'
            : '')
        + tail;
    },
    showLookupResult(res) {
      const el = $('lookupResult');
      if (res.invalid && res.status === 'mixed case with an invalid checksum') {
        // The casing is a checksum. A wrong one is a typo far more often than
        // a preference, so it is shown with the exact characters that disagree
        // and the canonical form to paste instead.
        el.innerHTML = '<span style="color:#ffb86b">Checksum mismatch — this is almost certainly a typo.</span>'
          + '<div class="coord">' + String((res.errors && res.errors[0]) || '').replace(/</g, '&lt;') + '</div>'
          + (res.canonical
            ? '<div class="eyebrow" style="margin-top:8px">Checksummed form of these 20 bytes</div>'
              + '<div class="value">' + res.canonical + '</div>'
              + '<div class="coord">Same address, correct EIP-55 casing. If you meant this one, paste it above.</div>'
            : '');
      } else if (res.invalid) {
        el.innerHTML = '<span style="color:#ffb86b">Enter a valid Ethereum (0x…) or Bitcoin (1…) address.</span>';
      } else if (res.found) {
        // Title first: the number is the answer, and a matched star outside the
        // drawn range had to widen the render window to be shown at all.
        el.innerHTML = '<div class="value" style="color:#7ee7ff">✓ star #' +
          formatGrouped(BigInt(res.index + 1)) + '</div>' +
          '<div class="coord">camera moved, inspector updated, marker placed</div>' +
          '<div class="coord">' + (res.cached
            ? 'served from the inverse index (O(1))'
            : 'one derivation pass — the inverse index now covers this prefix') + '</div>' +
          (res.coverage
            ? '<div class="coord">coverage: ' + formatGrouped(BigInt(res.coverage.n)) + ' / 2^' + res.coverage.bits
              + ' (' + (res.coverage.sampleDensity || 0).toExponential(1) + ' density) · 1 of '
              + formatGrouped(BigInt(res.coverage.kind === 'ethereum'
                  ? (res.coverage.distinctEth || 0) : (res.coverage.distinctBtc || 0)))
              + ' ' + (res.coverage.kind === 'ethereum' ? 'ETH' : 'BTC') + ' keys · index '
              + (res.coverage.indexBuilt ? 'complete'
                  : 'partial (' + Math.round(((res.coverage.covered || 0) / Math.max(1, res.coverage.n)) * 100) + '%)')
              + '</div>'
              + '<div class="coord">injectivity audit: ' + (res.coverage.collisions ?? '—') + ' collision'
              + (res.coverage.collisions === 1 ? '' : 's') + ' — deterministic mapping '
              + (res.coverage.collisions === 0 ? 'injective on this sample' : 'NOT injective — report this') + '</div>'
            : '')
          + (res.omegaHit
            ? '<div class="coord">Ω ' + Number(res.omegaHit.omega).toFixed(3) + ' · percentile '
              + (100 * res.omegaHit.percentile).toFixed(1) + '% — the matched star re-enters the audited Ω field; components in the inspector</div>'
            : '') +
          (res.locateSummary
            ? '<div class="coord">' + res.locateSummary.replace(/</g, '&lt;') + '</div>'
            : '') +
          (res.checksumNote
            ? '<div class="coord">' + res.checksumNote.replace(/</g, '&lt;') + '</div>'
            : '');
      } else {
        // A MISS carries the fallback (FES). "Not part of this simulation" on
        // its own is the answer the whole stack exists to replace, so the
        // headline states what was actually determined — a fact about the
        // sample — and the party, the clock and the remedy follow it.
        const cov = res.coverage || null;
        const coverageLine = cov
          ? '<div class="coord">coverage: this session derived ' + formatGrouped(BigInt(cov.n)) + ' of 2^' + cov.bits
            + ' scalars (' + (cov.sampleDensity || 0).toExponential(1) + ' density) — a miss means “not in this sample”, never “does not exist”</div>'
            + (cov.collisions !== null && cov.collisions !== undefined
              ? '<div class="coord">inverse index: ' + (cov.indexBuilt ? 'complete' : 'partial') + ' · '
                + cov.collisions + ' collision' + (cov.collisions === 1 ? '' : 's') + '</div>'
              : '')
          : '';
        const f = res.fallback || null;
        const who = f ? (f.whoOwes || (f.coverage && f.coverage.who) || 'nobody has been named') : null;
        const win = f && f.windowHours ? f.windowHours + 'h from delivery' : null;
        el.innerHTML = '<span style="color:#8fa4c2">Not found in this session\'s sample. This index covers only the wallets this session generated — it says nothing about the address itself. No key material was derived for it.</span>'
          + coverageLine
          + (res.fallback
            ? '<div class="eyebrow" style="margin-top:8px">fallback · safe failure</div>'
              + '<div class="coord">' + (who ? 'who owes you an answer: ' + String(who).replace(/</g, '&lt;') : 'nobody has been named') + '</div>'
              + (win ? '<div class="coord">window: ' + win + '</div>' : '<div class="coord">window: no clock is owed</div>')
              + (f.remedy ? '<div class="coord">remedy: ' + String(f.remedy).split(':')[0].replace(/</g, '&lt;') + '</div>' : '')
              + (f.automaticCorrectiveAction ? '<div class="coord">automatic: ' + String(f.automaticCorrectiveAction).replace(/</g, '&lt;') + '</div>' : '')
            : '')
          + (res.actionResolution
            ? '<div class="coord" style="margin-top:6px">action: <b>' + String(res.actionResolution.actionType) + '</b> — '
              + String(res.actionResolution.whoActs).replace(/</g, '&lt;') + '</div>'
              + '<div class="coord">' + String(res.actionResolution.verdictText).replace(/</g, '&lt;') + '</div>'
            : '');
      }
    },
    showSigned(res) {
      const el = $('signOut');
      el.style.display = 'block';
      const summary = res.chain === 'ethereum'
        ? `to <code>${res.to || $('signDest').value}</code> · value <code>${$('signAmount').value}</code> wei · nonce <code>${$('signNonce').value}</code>`
        : `to <code>${res.to}</code> · <code>${res.amountSats}</code> sats · fee <code>${res.feeSats}</code> sats · change <code>${res.changeSats}</code>`;
      el.innerHTML = `
        <div><b style="color:#7ee7ff">Signed offline — not broadcast.</b> provenance: <code>${res.provenance}</code> (star #${res.index + 1})</div>
        <div style="margin-top:5px">${summary}</div>
        ${res.txid ? `<div style="margin-top:5px">txid: <code>${res.txid}</code></div>` : ''}
        <div class="eyebrow" style="margin-top:8px">Raw transaction (broadcast-ready bytes)</div>
        <div class="value" id="signedRaw">${res.rawTx}</div>
        <div class="copyrow"><button class="copybtn" id="copySigned">Copy raw tx</button></div>
        <div class="coord" style="margin-top:6px">Broadcast it yourself with any wallet or public broadcaster. Funding details were supplied by you — this app never queries balances, nonces, or UTXOs.</div>`;
      const copy = document.getElementById('copySigned');
      if (copy) {
        copy.onclick = () => {
          navigator.clipboard && navigator.clipboard.writeText(res.rawTx);
          toast('Raw transaction copied');
        };
      }
    },
    setWeakScanBusy(busy) {
      const b = $('weakScanBtn');
      if (!b) return;
      b.disabled = !!busy;
      b.textContent = busy ? '⟳ Auditing every key…' : 'Scan this universe for weak keys';
    },
    showWeakScan(res) {
      const has = res.flagged > 0;
      $('weakTxtBtn').disabled = !has;
      $('weakJsonBtn').disabled = false;
      if (!has) {
        $('weakResults').innerHTML =
          '<div class="coord">scanned ' + formatGrouped(BigInt(res.scanned)) + ' keys · <b style="color:#7ee7ff">none flagged</b></div>'
          + '<div class="auditrow">Every key in this sample is <code>uniform</code> under the audit: no small-range key, '
          + 'no patterned nibbles, no repeated block, no ASCII run. That is the expected result when the draw is random '
          + 'and the floor is 2<sup>128</sup>.</div>';
        return;
      }
      const codes = Object.entries(res.byCode || {})
        .sort((a, b) => b[1] - a[1])
        .map(([c, k]) => '<span style="color:#ffb86b">' + c + '</span> ×' + k).join(' · ');
      const shown = res.rows.slice(0, 6).map((r) => {
        const why = r.findings.map((f) => f.code).join(', ');
        const dress = /^0x[0-9a-fA-F]{40}$/.test(r.public_address_hex) ? r.public_address_hex : '—';
        return '<div class="auditrow"><b style="color:#ffb86b">star</b> #' + formatGrouped(BigInt(r.star))
          + ' · <span class="value" style="display:inline">' + dress.slice(0, 12) + '…' + dress.slice(-8) + '</span>'
          + ' · ' + r.bit_length + ' bits<br><span style="color:#8fa4c2">' + why + '</span></div>';
      }).join('');
      const more = res.rows.length > 6
        ? '<div class="hint">+ ' + (res.rows.length - 6) + ' more in the download</div>' : '';
      $('weakResults').innerHTML =
        '<div class="coord">scanned ' + formatGrouped(BigInt(res.scanned)) + ' keys · '
        + '<b style="color:#ffb86b">' + res.flagged + ' flagged</b>'
        + (res.critical ? ' · <b style="color:#ff6b5e">' + res.critical + ' critical</b>' : ' · 0 critical')
        + ' · ' + res.elapsedMs + 'ms</div>'
        + '<div class="coord">' + codes + '</div>'
        + shown + more
        + '<div class="auditrow">A flag means a pattern survived the draw, not that the generator is unsound — '
        + 'the sample is random by construction. Nothing here was funded, queried, or is a claim about any real wallet.</div>';
    },
    showAudit(res) {
      const rows = res.findings.map((f) => {
        const color = f.level === 'critical' ? '#ff6b5e' : f.level === 'warn' ? '#ffb86b' : '#8fa4c2';
        return `<div class="auditrow"><b style="color:${color}">${f.level}</b> · ${f.message}</div>`;
      }).join('');
      $('auditResults').innerHTML = `
        <div class="coord">scalar: <span class="value" style="display:inline">${res.scalarHex || '—'}</span> · ${res.bitLength} bits · class: <b>${res.entropyClass}</b></div>
        ${rows}`;
    },
    showAuditPhrase(out) {
      const w = out.warnings.map((x) => `<div class="auditrow"><b style="color:#ffb86b">warn</b> · ${x}</div>`).join('');
      const row = (label, k) => k.error
        ? `<div class="auditrow">${label}: ${k.error}</div>`
        : `<div class="auditrow">${label}: <span class="value" style="display:inline">${k.private_key_hex}</span><br>→ ${k.public_ethereum_address} · ${k.bitcoin_address}</div>`;
      const sc = out.score ? `
        <div class="auditrow"><b style="color:${out.score.score === 'weak' ? '#ff6b5e' : out.score.score === 'moderate' ? '#ffb86b' : '#7ee7ff'}">phrase strength: ${out.score.score}</b> · ~${out.score.entropy_bits} est. bits · ${out.score.findings.map((f) => f.code).join(', ')}</div>` : '';
      $('auditResults').innerHTML = `
        <div class="coord">phrase length ${out.phrase_length} chars — derived keys shown so you can recognize and avoid them</div>
        ${sc}
        ${row('keccak256 → key', out.keccak256)}
        ${row('sha256 → key', out.sha256)}
        ${w}`;
    },
  };
  return api;
}
