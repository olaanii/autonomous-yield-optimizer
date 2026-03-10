/**
 * Confirmation Tracker — polls chains for transaction confirmations,
 * detects chain reorganizations, and emits status updates.
 *
 * Designed to be used as a long-running background task or polled on demand.
 */

const { getProvider } = require('./chains');
const { logAction, logError } = require('../agent/audit-logger');

/** Default poll settings per chain family. */
const POLL_CONFIG = {
  ethereum: { intervalMs: 12_000, timeoutMs: 600_000 }, // ~12s blocks, 10 min timeout
  polygon: { intervalMs: 3_000, timeoutMs: 300_000 },
  arbitrum: { intervalMs: 1_000, timeoutMs: 120_000 },
  optimism: { intervalMs: 2_000, timeoutMs: 120_000 },
  bsc: { intervalMs: 3_000, timeoutMs: 300_000 },
  avalanche: { intervalMs: 2_000, timeoutMs: 300_000 },
  base: { intervalMs: 2_000, timeoutMs: 120_000 },
  solana: { intervalMs: 2_000, timeoutMs: 120_000 },
  tron: { intervalMs: 3_000, timeoutMs: 300_000 },
  ton: { intervalMs: 5_000, timeoutMs: 120_000 },
};

/**
 * @typedef {object} ConfirmationResult
 * @property {boolean} confirmed - Whether the tx reached required confirmations
 * @property {boolean} reorgDetected - Whether a chain reorg was detected
 * @property {number}  confirmations - Number of confirmations at completion
 * @property {number|null} blockNumber - Block the tx was included in
 * @property {string|null} error - Error message if failed
 * @property {number} pollCount - Number of poll attempts made
 */

/**
 * Wait for a transaction to be confirmed on-chain.
 *
 * @param {object} opts
 * @param {string} opts.chainKey   - Chain identifier
 * @param {string} opts.txHash     - Transaction hash to track
 * @param {number} [opts.intervalMs] - Override poll interval
 * @param {number} [opts.timeoutMs]  - Override timeout
 * @param {Function} [opts.onProgress] - Callback: (status) => void
 * @returns {Promise<ConfirmationResult>}
 */
async function waitForConfirmation({ chainKey, txHash, intervalMs, timeoutMs, onProgress }) {
  const chain = chainKey.toLowerCase();
  const config = POLL_CONFIG[chain] || { intervalMs: 5_000, timeoutMs: 300_000 };
  const pollInterval = intervalMs || config.intervalMs;
  const timeout = timeoutMs || config.timeoutMs;

  let pollCount = 0;
  let lastBlockNumber = null;
  let reorgDetected = false;
  const startTime = Date.now();

  while (Date.now() - startTime < timeout) {
    pollCount++;

    try {
      const provider = await getProvider(chain);
      const status = await provider.getTransactionStatus(txHash);

      // Reorg detection: if the tx was previously in a block but now isn't,
      // or the block number changed, a reorg may have occurred.
      if (lastBlockNumber !== null && status.blockNumber !== null) {
        if (status.blockNumber !== lastBlockNumber) {
          reorgDetected = true;
          logError({
            source: `confirmation:${chain}`,
            message: `Possible reorg detected for ${txHash}: block ${lastBlockNumber} → ${status.blockNumber}`,
            recoveryAction: 'continue-polling',
            recovered: false,
          });
        }
      }

      if (status.blockNumber !== null) {
        lastBlockNumber = status.blockNumber;
      }

      // Notify caller of progress
      if (onProgress) {
        onProgress({
          txHash,
          chain,
          confirmed: status.confirmed,
          confirmations: status.confirmations,
          blockNumber: status.blockNumber,
          reorgDetected,
          pollCount,
        });
      }

      if (status.confirmed) {
        logAction({
          action: 'confirm',
          params: { chain, txHash },
          result: {
            confirmations: status.confirmations,
            blockNumber: status.blockNumber,
            reorgDetected,
          },
          success: true,
          txHash,
        });

        return {
          confirmed: true,
          reorgDetected,
          confirmations: status.confirmations,
          blockNumber: status.blockNumber,
          error: null,
          pollCount,
        };
      }
    } catch (err) {
      // Non-fatal poll error — log and continue
      logError({
        source: `confirmation:${chain}`,
        message: `Poll error for ${txHash}: ${err.message}`,
        recoveryAction: 'retry-poll',
        recovered: true,
      });
    }

    await sleep(pollInterval);
  }

  // Timed out
  const errMsg = `Confirmation timeout after ${timeout}ms (${pollCount} polls) for ${txHash} on ${chain}`;
  logError({
    source: `confirmation:${chain}`,
    message: errMsg,
    recoveryAction: 'manual-review',
    recovered: false,
  });

  return {
    confirmed: false,
    reorgDetected,
    confirmations: 0,
    blockNumber: lastBlockNumber,
    error: errMsg,
    pollCount,
  };
}

/**
 * Check the status of a transaction once (non-blocking).
 *
 * @param {string} chainKey
 * @param {string} txHash
 * @returns {Promise<{confirmed: boolean, confirmations: number, blockNumber: number|null}>}
 */
async function checkStatus(chainKey, txHash) {
  const provider = await getProvider(chainKey.toLowerCase());
  return provider.getTransactionStatus(txHash);
}

/**
 * Track multiple transactions in parallel.
 *
 * @param {Array<{chainKey: string, txHash: string}>} txList
 * @param {Function} [onProgress]
 * @returns {Promise<Array<ConfirmationResult>>}
 */
async function waitForAll(txList, onProgress) {
  return Promise.all(
    txList.map((tx) =>
      waitForConfirmation({
        chainKey: tx.chainKey,
        txHash: tx.txHash,
        onProgress,
      })
    )
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { waitForConfirmation, checkStatus, waitForAll, POLL_CONFIG };
