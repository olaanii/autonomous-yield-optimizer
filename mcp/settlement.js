/**
 * Settlement adapter for signed transactions produced by WDK SDK.
 *
 * This module routes already-signed payloads into the blockchain facade,
 * so MCP and the agent can execute and verify transactions consistently
 * across EVM, Solana, TRON, and TON.
 */

const blockchain = require('../blockchain');
const { success, failure } = require('./response');

/**
 * Execute a signed transaction and optionally wait for confirmation.
 *
 * @param {object} opts
 * @param {string} opts.chain
 * @param {string|Uint8Array|object} opts.signedTx
 * @param {string} [opts.from]
 * @param {string} [opts.to]
 * @param {string} [opts.value]
 * @param {string} [opts.label='settlement']
 * @param {number} [opts.nonce]
 * @param {string} [opts.txHash]
 * @param {number} [opts.maxRetries=3]
 * @param {boolean} [opts.waitForConfirmation=true]
 */
async function executeSignedSettlement(opts) {
  const chain = (opts.chain || 'ethereum').toLowerCase();

  if (!opts.signedTx) {
    return failure('settlement.execute', 'Missing required field: signedTx', { chain });
  }

  try {
    const payload = {
      chainKey: chain,
      signedTx: opts.signedTx,
      from: opts.from,
      to: opts.to,
      value: opts.value,
      label: opts.label || 'settlement',
      nonce: opts.nonce,
      txHash: opts.txHash,
      maxRetries: opts.maxRetries ?? 3,
    };

    const result = opts.waitForConfirmation === false
      ? await blockchain.sendTransaction(payload)
      : await blockchain.sendAndConfirm(payload);

    if (!result.ok) {
      return failure('settlement.execute', result.error || 'Settlement failed', {
        chain,
        txHash: result.txHash || null,
        confirmations: result.confirmations ?? null,
      });
    }

    return success('settlement.execute', {
      chain,
      txHash: result.txHash,
      confirmed: result.confirmed ?? false,
      confirmations: result.confirmations ?? null,
      blockNumber: result.blockNumber ?? null,
      reorgDetected: result.reorgDetected ?? false,
      attempts: result.attempts ?? null,
      warnings: result.warnings ?? [],
    });
  } catch (err) {
    return failure('settlement.execute', err, { chain });
  }
}

module.exports = { executeSignedSettlement };
