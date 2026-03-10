/**
 * Transaction Broadcaster — broadcasts signed transactions with retry and gas monitoring.
 *
 * Accepts signed payloads from WDK SDK and dispatches to the correct chain provider.
 * Integrates with the ledger for immutable logging and security module for nonce management.
 */

const { getProvider } = require('./chains');
const { withRetry, CircuitBreaker } = require('../agent/error-recovery');
const { logAction } = require('../agent/audit-logger');

/** Per-chain circuit breakers to avoid hammering failing RPCs. */
const _breakers = new Map();

function getBreaker(chainKey) {
  if (!_breakers.has(chainKey)) {
    _breakers.set(chainKey, new CircuitBreaker(`broadcast:${chainKey}`, {
      failureThreshold: 3,
      resetTimeoutMs: 30_000,
    }));
  }
  return _breakers.get(chainKey);
}

/**
 * Broadcast a signed transaction to the specified chain.
 *
 * @param {object} opts
 * @param {string} opts.chainKey        - Target chain (e.g. 'ethereum', 'solana', 'tron', 'ton')
 * @param {string|Uint8Array|object} opts.signedTx - Signed transaction payload from WDK SDK
 * @param {string} [opts.label]         - Human-readable label for audit trail
 * @param {number} [opts.maxRetries=3]  - Maximum broadcast attempts
 * @returns {Promise<{ok: boolean, txHash: string|null, timestamp: number|null, chain: string, error: string|null, attempts: number}>}
 */
async function broadcast({ chainKey, signedTx, label, maxRetries = 3 }) {
  const chain = chainKey.toLowerCase();
  const breaker = getBreaker(chain);

  if (!breaker.canExecute()) {
    const msg = `Circuit breaker open for ${chain} — skipping broadcast`;
    logAction({
      action: 'broadcast',
      params: { chain, label },
      result: null,
      success: false,
      error: msg,
    });
    return { ok: false, txHash: null, timestamp: null, chain, error: msg, attempts: 0 };
  }

  const result = await withRetry(`broadcast:${chain}`, async (attempt) => {
    const provider = await getProvider(chain);

    // Estimate fees before broadcasting (for monitoring/logging)
    let feeEstimate = null;
    try {
      feeEstimate = await provider.estimateFees({});
    } catch {
      // Non-fatal — fee estimation is informational
    }

    const { txHash, timestamp } = await provider.broadcastTransaction(signedTx);

    return { txHash, timestamp, feeEstimate, attempt };
  }, {
    maxRetries,
    onRetry: (attempt, err) => {
      console.warn(`[Broadcaster] ${chain} attempt ${attempt} failed: ${err.message}`);
    },
  });

  if (result.success) {
    breaker.recordSuccess();
    const { txHash, timestamp, feeEstimate } = result.result;

    logAction({
      action: 'broadcast',
      params: { chain, label },
      result: { txHash, timestamp, feeEstimate },
      success: true,
      txHash,
    });

    return {
      ok: true,
      txHash,
      timestamp,
      chain,
      feeEstimate,
      error: null,
      attempts: result.attempts,
    };
  }

  breaker.recordFailure();
  logAction({
    action: 'broadcast',
    params: { chain, label },
    result: null,
    success: false,
    error: result.error,
  });

  return {
    ok: false,
    txHash: null,
    timestamp: null,
    chain,
    error: result.error,
    attempts: result.attempts,
  };
}

/**
 * Broadcast multiple transactions sequentially (for nonce-dependent chains).
 *
 * @param {Array<{chainKey: string, signedTx: any, label?: string}>} txList
 * @returns {Promise<Array>} Results for each transaction
 */
async function broadcastBatch(txList) {
  const results = [];
  for (const tx of txList) {
    const result = await broadcast(tx);
    results.push(result);
    // Stop batch if a transaction fails (subsequent nonces would be invalid)
    if (!result.ok) break;
  }
  return results;
}

module.exports = { broadcast, broadcastBatch };
