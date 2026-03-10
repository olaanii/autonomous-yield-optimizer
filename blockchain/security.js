/**
 * Security Utilities — nonce management and replay protection.
 *
 * Maintains a local nonce cache to prevent nonce reuse on EVM chains,
 * and provides replay protection checks for all chain types.
 */

const { getProvider } = require('./chains');
const { queryTransactions } = require('./ledger');

/**
 * In-memory nonce cache per (chain, address).
 * Tracks the last-used nonce to prevent gaps or overlaps.
 */
const _nonceCache = new Map();

function _nonceKey(chain, address) {
  return `${chain.toLowerCase()}:${address.toLowerCase()}`;
}

/**
 * Get the next usable nonce for an address on a chain.
 * Fetches from chain if no local cache, and increments locally
 * to allow rapid sequential transaction building.
 *
 * @param {string} chainKey
 * @param {string} address
 * @returns {Promise<number>}
 */
async function getNextNonce(chainKey, address) {
  const key = _nonceKey(chainKey, address);
  const provider = await getProvider(chainKey);

  // Fetch on-chain nonce (includes pending txs for EVM)
  const onChainNonce = await provider.getNonce(address);

  const cachedNonce = _nonceCache.get(key);
  // Use whichever is higher to avoid nonce collisions
  const nextNonce = (cachedNonce !== undefined && cachedNonce >= onChainNonce)
    ? cachedNonce + 1
    : onChainNonce;

  _nonceCache.set(key, nextNonce);
  return nextNonce;
}

/**
 * Confirm that a nonce was successfully used (after tx confirmation).
 * This prevents the cache from growing stale if a tx is dropped.
 *
 * @param {string} chainKey
 * @param {string} address
 * @param {number} usedNonce
 */
function confirmNonce(chainKey, address, usedNonce) {
  const key = _nonceKey(chainKey, address);
  const cached = _nonceCache.get(key);
  // Only update if the confirmed nonce is at or past the cached value
  if (cached === undefined || usedNonce >= cached) {
    _nonceCache.set(key, usedNonce);
  }
}

/**
 * Reset the nonce cache for a specific address or all addresses.
 * Useful after detecting stuck/dropped transactions.
 *
 * @param {string} [chainKey]
 * @param {string} [address]
 */
function resetNonceCache(chainKey, address) {
  if (chainKey && address) {
    _nonceCache.delete(_nonceKey(chainKey, address));
  } else if (chainKey) {
    const prefix = chainKey.toLowerCase() + ':';
    for (const key of _nonceCache.keys()) {
      if (key.startsWith(prefix)) _nonceCache.delete(key);
    }
  } else {
    _nonceCache.clear();
  }
}

/**
 * Check whether a transaction hash has already been processed (replay protection).
 * Queries the local ledger for any record of this tx hash on the same chain.
 *
 * @param {string} chainKey
 * @param {string} txHash
 * @returns {boolean} true if the transaction was already recorded
 */
function isReplayTransaction(chainKey, txHash) {
  const existing = queryTransactions({ txHash, chain: chainKey.toLowerCase() });
  return existing.length > 0;
}

/**
 * Validate that a transaction is safe to broadcast.
 * Checks for replay, nonce correctness, and basic sanity.
 *
 * @param {object} opts
 * @param {string} opts.chainKey
 * @param {string} opts.txHash     - Pre-computed tx hash (if available)
 * @param {string} [opts.from]     - Sender address
 * @param {number} [opts.nonce]    - Nonce in the transaction
 * @returns {Promise<{safe: boolean, warnings: string[]}>}
 */
async function validateTransaction({ chainKey, txHash, from, nonce }) {
  const warnings = [];

  // Replay check
  if (txHash && isReplayTransaction(chainKey, txHash)) {
    warnings.push(`Transaction ${txHash} already exists in ledger — possible replay`);
    return { safe: false, warnings };
  }

  // Nonce check (EVM chains)
  if (from && nonce !== undefined) {
    const key = _nonceKey(chainKey, from);
    const cached = _nonceCache.get(key);
    if (cached !== undefined && nonce <= cached) {
      warnings.push(`Nonce ${nonce} ≤ last used ${cached} — possible nonce reuse`);
    }

    try {
      const provider = await getProvider(chainKey);
      const onChainNonce = await provider.getNonce(from);
      if (nonce < onChainNonce) {
        warnings.push(`Nonce ${nonce} < on-chain pending ${onChainNonce} — transaction will fail`);
        return { safe: false, warnings };
      }
    } catch {
      warnings.push('Could not verify on-chain nonce — proceeding with caution');
    }
  }

  return { safe: warnings.length === 0, warnings };
}

module.exports = {
  getNextNonce,
  confirmNonce,
  resetNonceCache,
  isReplayTransaction,
  validateTransaction,
};
