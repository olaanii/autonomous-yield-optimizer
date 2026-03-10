/**
 * Fund transfer operations — high-level wrappers around the blockchain interface.
 */

const blockchain = require('./index');
const { logAction } = require('../agent/audit-logger');

/**
 * Move funds to a target chain/protocol by broadcasting a pre-signed transaction.
 *
 * @param {object} target
 * @param {string} target.chain      - Destination chain key
 * @param {string} target.signedTx   - Signed transaction from WDK SDK
 * @param {string} [target.from]     - Sender address
 * @param {string} [target.to]       - Recipient address
 * @param {string} [target.value]    - Amount (human-readable)
 * @param {string} [target.label]    - Action label for the ledger
 * @param {boolean} [target.waitForConfirmation=true] - Wait for on-chain confirmation
 * @returns {Promise<{ok: boolean, txHash: string|null, confirmed: boolean, error: string|null}>}
 */
async function moveFunds(target) {
  const chain = (target.chain || 'ethereum').toLowerCase();
  console.log(`[Transfer] Moving funds on ${chain}`);

  // If no signed transaction is provided, this is a dry-run / legacy call
  if (!target.signedTx) {
    console.log(`[Transfer] No signedTx provided — dry run for chain: ${chain}`);
    logAction({
      action: 'transfer-dry-run',
      params: { chain, to: target.to, value: target.value },
      result: null,
      success: true,
    });
    return { ok: true, txHash: null, confirmed: false, error: null, dryRun: true };
  }

  const waitConfirm = target.waitForConfirmation !== false;

  if (waitConfirm) {
    return blockchain.sendAndConfirm({
      chainKey: chain,
      signedTx: target.signedTx,
      from: target.from,
      to: target.to,
      value: target.value,
      label: target.label || 'transfer',
    });
  }

  return blockchain.sendTransaction({
    chainKey: chain,
    signedTx: target.signedTx,
    from: target.from,
    to: target.to,
    value: target.value,
    label: target.label || 'transfer',
  });
}

/**
 * Check the status of a previously submitted transfer.
 *
 * @param {string} chainKey
 * @param {string} txHash
 */
async function checkTransferStatus(chainKey, txHash) {
  return blockchain.checkStatus(chainKey, txHash);
}

/**
 * Get the transfer history for a chain from the ledger.
 *
 * @param {string} chainKey
 * @param {number} [limit=50]
 */
function getTransferHistory(chainKey, limit = 50) {
  return blockchain.getChainTransactions(chainKey, limit);
}

module.exports = { moveFunds, checkTransferStatus, getTransferHistory };