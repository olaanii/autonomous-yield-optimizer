/**
 * Blockchain Interface — unified facade for on-chain settlement and verification.
 *
 * This is the single entry point for all blockchain operations consumed by
 * the MCP toolkit and agent logic. It orchestrates:
 *   - Multi-chain provider management
 *   - Transaction broadcasting (with retry & circuit breaker)
 *   - Confirmation tracking (with reorg detection)
 *   - Immutable ledger maintenance
 *   - Nonce management & replay protection
 *
 * Usage:
 *   const blockchain = require('./blockchain');
 *   const result = await blockchain.sendTransaction({ chainKey: 'ethereum', signedTx, from, label: 'swap' });
 *   const confirmation = await blockchain.waitForConfirmation({ chainKey: 'ethereum', txHash: result.txHash });
 */

const chains = require('./chains');
const { broadcast, broadcastBatch } = require('./broadcaster');
const { waitForConfirmation, checkStatus, waitForAll } = require('./confirmation-tracker');
const ledger = require('./ledger');
const security = require('./security');

/**
 * Send a signed transaction: validate → broadcast → record in ledger.
 *
 * @param {object} opts
 * @param {string} opts.chainKey         - Target chain
 * @param {string|Uint8Array|object} opts.signedTx - Signed tx payload from WDK SDK
 * @param {string} [opts.from]           - Sender address (for nonce tracking)
 * @param {string} [opts.to]             - Recipient address
 * @param {string} [opts.value]          - Value transferred
 * @param {string} [opts.label]          - Action label (e.g. 'swap', 'lend', 'bridge')
 * @param {number} [opts.nonce]          - Tx nonce (for EVM validation)
 * @param {string} [opts.txHash]         - Pre-computed tx hash (for replay check)
 * @param {number} [opts.maxRetries=3]
 * @returns {Promise<{ok: boolean, txHash: string|null, chain: string, error: string|null}>}
 */
async function sendTransaction(opts) {
  const { chainKey, signedTx, from, to, value, label, nonce, txHash: preHash, maxRetries } = opts;
  const chain = chainKey.toLowerCase();

  // 1. Security validation
  const validation = await security.validateTransaction({
    chainKey: chain,
    txHash: preHash,
    from,
    nonce,
  });
  if (!validation.safe) {
    return {
      ok: false,
      txHash: null,
      chain,
      error: `Security check failed: ${validation.warnings.join('; ')}`,
      warnings: validation.warnings,
    };
  }

  // 2. Broadcast
  const result = await broadcast({ chainKey: chain, signedTx, label, maxRetries });

  // 3. Record in ledger
  if (result.ok) {
    const provider = await chains.getProvider(chain);
    ledger.recordTransaction({
      txHash: result.txHash,
      chain,
      chainId: provider.chainId,
      status: 'broadcast',
      from,
      to,
      value,
      fees: result.feeEstimate || null,
      label,
    });

    // Update nonce cache
    if (from && nonce !== undefined) {
      security.confirmNonce(chain, from, nonce);
    }
  }

  return {
    ok: result.ok,
    txHash: result.txHash,
    timestamp: result.timestamp,
    chain,
    error: result.error,
    attempts: result.attempts,
    warnings: validation.warnings,
  };
}

/**
 * Send and wait — broadcast then poll until confirmed.
 *
 * @param {object} opts - Same as sendTransaction
 * @param {Function} [opts.onProgress] - Progress callback
 * @returns {Promise<{ok: boolean, txHash: string|null, confirmed: boolean, chain: string, blockNumber: number|null, error: string|null}>}
 */
async function sendAndConfirm(opts) {
  const sendResult = await sendTransaction(opts);
  if (!sendResult.ok) {
    return { ...sendResult, confirmed: false, blockNumber: null };
  }

  const confirmation = await waitForConfirmation({
    chainKey: opts.chainKey,
    txHash: sendResult.txHash,
    onProgress: opts.onProgress,
  });

  // Update ledger with confirmation status
  const newStatus = confirmation.confirmed ? 'confirmed' : 'failed';
  ledger.updateTransactionStatus(sendResult.txHash, opts.chainKey.toLowerCase(), newStatus, {
    blockNumber: confirmation.blockNumber,
    confirmations: confirmation.confirmations,
    meta: confirmation.reorgDetected ? { reorgDetected: true } : null,
  });

  return {
    ok: confirmation.confirmed,
    txHash: sendResult.txHash,
    confirmed: confirmation.confirmed,
    chain: opts.chainKey.toLowerCase(),
    blockNumber: confirmation.blockNumber,
    confirmations: confirmation.confirmations,
    reorgDetected: confirmation.reorgDetected,
    error: confirmation.error,
  };
}

/**
 * Get balance for an address on a chain.
 */
async function getBalance(chainKey, address) {
  const provider = await chains.getProvider(chainKey);
  return provider.getBalance(address);
}

/**
 * Estimate fees for a transaction.
 */
async function estimateFees(chainKey, txParams) {
  const provider = await chains.getProvider(chainKey);
  return provider.estimateFees(txParams);
}

/**
 * Get the next nonce for an address.
 */
async function getNextNonce(chainKey, address) {
  return security.getNextNonce(chainKey, address);
}

// Re-export sub-modules for direct access when needed
module.exports = {
  // High-level API
  sendTransaction,
  sendAndConfirm,
  getBalance,
  estimateFees,
  getNextNonce,

  // Chain management
  getProvider: chains.getProvider,
  disconnectAll: chains.disconnectAll,
  listSupported: chains.listSupported,
  listConnected: chains.listConnected,

  // Transaction tracking
  checkStatus,
  waitForConfirmation,
  waitForAll,

  // Ledger queries
  queryTransactions: ledger.queryTransactions,
  getLatestStatus: ledger.getLatestStatus,
  getChainTransactions: ledger.getChainTransactions,
  getTransactionStats: ledger.getTransactionStats,

  // Security
  validateTransaction: security.validateTransaction,
  isReplayTransaction: security.isReplayTransaction,
  resetNonceCache: security.resetNonceCache,

  // Low-level
  broadcast,
  broadcastBatch,
  recordTransaction: ledger.recordTransaction,
};
