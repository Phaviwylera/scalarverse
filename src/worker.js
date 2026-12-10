/**
 * Scalarverse — module worker entry (thin transport).
 * The logic lives in worker-core.js so the same handlers can run as a
 * main-thread fallback when Worker construction fails.
 */
import { handleMessage } from './worker-core.js';

self.onmessage = (e) => {
  const msg = e.data;
  // returns the promise so tests can await the reply; the worker ignores it
  return Promise.resolve(handleMessage(msg, (m) => self.postMessage(m))).catch((err) => {
    self.postMessage({ type: 'error', id: msg && msg.id, error: String(err && err.message || err) });
  });
};
