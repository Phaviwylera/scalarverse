/**
 * Scalarverse — sync collectors (minimum viable blockchain endpoints).
 *
 * Each collector performs ACTIVE, INDEXED QUERIES against a JSON-RPC
 * endpoint and returns a raw OBSERVATION. Observations are untrusted
 * network data: they must pass through normalize.js and the aggregate
 * schema validator before touching the population model.
 *
 * SCOPE BOUNDARY (normative, see docs/LIVE_SYNC.md §7):
 *   - aggregate / block-level statistics only
 *   - transaction FLOW counting against a known public hub watchlist
 *   - NO per-wallet balance queries, NO key material, NO sweeping
 *
 * fetchImpl is injectable so tests never touch the network.
 */

/** Known public hub contracts used for flow-share observation (Ethereum). */
export const HUB_WATCHLIST_ETH = [
  { label: 'uniswap-v2-router', address: '0x7a250d5630b4cf539739df2c5dacb4c659f2488d' },
  { label: 'weth', address: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2' },
  { label: 'usdt', address: '0xdac17f958d2ee523a2206206994597c13d831ec7' },
  { label: 'usdc', address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' },
];

export class SyncError extends Error {
  constructor(code, message, retryAfterS) {
    super(message);
    this.code = code; // SCHEMA_MISMATCH | UPSTREAM_UNAVAILABLE | UNAUTHORIZED | STALE_DATA
    this.retry_after_s = retryAfterS;
  }
}

/** One JSON-RPC call. Throws SyncError on transport/protocol failure. */
export async function rpcCall(url, method, params, { fetchImpl = globalThis.fetch, timeoutMs = 15000, id = 1 } = {}) {
  if (!fetchImpl) throw new SyncError('UPSTREAM_UNAVAILABLE', 'fetch is unavailable');
  let res;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
  } catch (err) {
    throw new SyncError('UPSTREAM_UNAVAILABLE', 'rpc transport error: ' + (err && err.message || err), 30);
  }
  if (res.status === 401 || res.status === 403) {
    throw new SyncError('UNAUTHORIZED', 'rpc endpoint rejected credentials (HTTP ' + res.status + ')');
  }
  if (!res.ok) throw new SyncError('UPSTREAM_UNAVAILABLE', 'rpc HTTP ' + res.status, 30);
  let body;
  try { body = await res.json(); } catch (err) {
    throw new SyncError('SCHEMA_MISMATCH', 'rpc response is not JSON');
  }
  if (body && body.error) {
    const msg = String(body.error.message || 'rpc error');
    if (/unauthor|key|project id/i.test(msg)) throw new SyncError('UNAUTHORIZED', msg);
    throw new SyncError('UPSTREAM_UNAVAILABLE', 'rpc error: ' + msg, 30);
  }
  if (!body || body.result === undefined) throw new SyncError('SCHEMA_MISMATCH', 'rpc response missing result');
  return body.result;
}

// ---------------------------------------------------------------- ethereum

/**
 * Ethereum collector: samples the most recent `windowBlocks` blocks with
 * full transaction lists and aggregates observable distribution metrics.
 */
export function EthRpcCollector({ url, fetchImpl, windowBlocks = 24, watchlist = HUB_WATCHLIST_ETH }) {
  const hubSet = new Map(watchlist.map((h) => [h.address.toLowerCase(), h.label]));
  return {
    kind: 'eth',
    async observe() {
      const headHex = await rpcCall(url, 'eth_blockNumber', [], { fetchImpl });
      const head = parseInt(headHex, 16);
      if (!Number.isFinite(head) || head < 1) throw new SyncError('SCHEMA_MISMATCH', 'bad block number');
      const window = Math.min(windowBlocks, 64);
      let txCount = 0, contractCreations = 0, gasUsedSum = 0, gasLimitSum = 0, baseFeeSum = 0, baseFeeN = 0;
      const addresses = new Set();
      const hubHits = {};
      for (const h of watchlist) hubHits[h.label] = 0;
      for (let i = 0; i < window; i++) {
        const num = '0x' + (head - i).toString(16);
        const block = await rpcCall(url, 'eth_getBlockByNumber', [num, true], { fetchImpl, id: 100 + i });
        if (!block) continue;
        txCount += (block.transactions || []).length;
        gasUsedSum += parseInt(block.gasUsed || '0x0', 16);
        gasLimitSum += parseInt(block.gasLimit || '0x0', 16);
        if (block.baseFeePerGas) { baseFeeSum += parseInt(block.baseFeePerGas, 16); baseFeeN++; }
        for (const tx of block.transactions || []) {
          if (tx.from) addresses.add(tx.from.toLowerCase());
          if (tx.to) {
            const to = tx.to.toLowerCase();
            addresses.add(to);
            const label = hubSet.get(to);
            if (label) hubHits[label]++;
          } else {
            contractCreations++;
          }
        }
      }
      return {
        kind: 'eth-observation',
        source: 'eth-rpc:' + safeHost(url),
        windowBlocks: window,
        windowSeconds: window * 12,
        headBlock: head,
        txCount,
        uniqueAddresses: addresses.size,
        contractCreations,
        hubHits,
        gasUtilization: gasLimitSum > 0 ? gasUsedSum / gasLimitSum : 0,
        avgBaseFeeWei: baseFeeN > 0 ? Math.round(baseFeeSum / baseFeeN) : 0,
      };
    },
  };
}

// ------------------------------------------------------------------ bitcoin

/**
 * Bitcoin collector: chain-level and mempool aggregates via raw RPC.
 * Expects a JSON-RPC endpoint with CORS enabled (own node or provider).
 */
export function BtcRpcCollector({ url, fetchImpl }) {
  return {
    kind: 'btc',
    async observe() {
      const [chainInfo, mempool, hashrate] = await Promise.all([
        rpcCall(url, 'getblockchaininfo', [], { fetchImpl }),
        rpcCall(url, 'getmempoolinfo', [], { fetchImpl }).catch(() => null),
        rpcCall(url, 'getnetworkhashps', [], { fetchImpl }).catch(() => 0),
      ]);
      if (!chainInfo || typeof chainInfo.blocks !== 'number') {
        throw new SyncError('SCHEMA_MISMATCH', 'getblockchaininfo missing blocks');
      }
      let utxo = null;
      try { utxo = await rpcCall(url, 'gettxoutsetinfo', [], { fetchImpl }); } catch (_) { /* optional */ }
      let feeRate = 0;
      try {
        const fee = await rpcCall(url, 'estimatesmartfee', [1], { fetchImpl });
        // BTC/kvB → sat/vB
        if (fee && typeof fee.feerate === 'number') feeRate = Math.round(fee.feerate * 1e5); // BTC/kvB → sat/vB
      } catch (_) { /* optional */ }
      return {
        kind: 'btc-observation',
        source: 'btc-rpc:' + safeHost(url),
        height: chainInfo.blocks,
        utxoCount: utxo && typeof utxo.txouts === 'number' ? utxo.txouts : null,
        utxoTotalBtc: utxo && typeof utxo.total_amount === 'number' ? utxo.total_amount : null,
        mempoolTx: mempool && typeof mempool.size === 'number' ? mempool.size : 0,
        mempoolBytes: mempool && typeof mempool.bytes === 'number' ? mempool.bytes : 0,
        difficulty: chainInfo.difficulty || 0,
        networkHashPs: typeof hashrate === 'number' ? hashrate : 0,
        feeRateSatvb: feeRate,
      };
    },
  };
}

// ------------------------------------------------------------------ fixture

/** Deterministic offline collector for tests, CI, and demo mode. */
export function FixtureCollector(observation) {
  return {
    kind: 'fixture',
    async observe() { return observation; },
  };
}

function safeHost(url) {
  try { return new URL(url).host; } catch (_) { return 'unknown-host'; }
}
