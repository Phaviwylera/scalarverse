/**
 * Scalarverse — module worker entry (thin transport).
 * The logic lives in worker-core.js so the same handlers can run as a
 * main-thread fallback when Worker construction fails.
 */
import { handleMessage } from './worker-core.js';

self.onmessage = (e) => handleMessage(e.data, (m) => self.postMessage(m));
