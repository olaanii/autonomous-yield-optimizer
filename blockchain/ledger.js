/**
 * Transaction Ledger — immutable, append-only log of all on-chain transactions.
 *
 * Each entry records: txHash, chain, timestamp, status, blockNumber, and metadata.
 * Stored as JSONL for streaming reads and easy auditing.
 */

const fs = require('fs');
const path = require('path');

const LOG_DIR = path.join(__dirname, '..', 'logs');
const LEDGER_FILE = path.join(LOG_DIR, 'tx-ledger.jsonl');

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

/**
 * Append a transaction record to the immutable ledger.
 *
 * @param {object} entry
 * @param {string} entry.txHash      - Transaction hash
 * @param {string} entry.chain       - Chain identifier (e.g. 'ethereum')
 * @param {number} entry.chainId     - Numeric chain ID
 * @param {string} entry.status      - 'broadcast' | 'confirmed' | 'failed' | 'reorg'
 * @param {number|null} [entry.blockNumber]
 * @param {number|null} [entry.confirmations]
 * @param {string} [entry.from]      - Sender address
 * @param {string} [entry.to]        - Recipient/contract address
 * @param {string} [entry.value]     - Value transferred
 * @param {object} [entry.fees]      - Fee data
 * @param {string} [entry.label]     - Action label (e.g. 'swap', 'lend')
 * @param {object} [entry.meta]      - Additional metadata
 */
function recordTransaction(entry) {
  ensureLogDir();
  const record = {
    txHash: entry.txHash,
    chain: entry.chain,
    chainId: entry.chainId ?? null,
    status: entry.status,
    blockNumber: entry.blockNumber ?? null,
    confirmations: entry.confirmations ?? null,
    from: entry.from ?? null,
    to: entry.to ?? null,
    value: entry.value ?? null,
    fees: entry.fees ?? null,
    label: entry.label ?? null,
    meta: entry.meta ?? null,
    timestamp: new Date().toISOString(),
    ledgerVersion: 1,
  };
  const line = JSON.stringify(record) + '\n';
  fs.appendFileSync(LEDGER_FILE, line, 'utf-8');
  return record;
}

/**
 * Update the status of an existing transaction by appending a new record.
 * (The ledger is append-only — status changes create new entries.)
 *
 * @param {string} txHash
 * @param {string} chain
 * @param {string} newStatus - 'confirmed' | 'failed' | 'reorg'
 * @param {object} [extra]  - Additional fields to include
 */
function updateTransactionStatus(txHash, chain, newStatus, extra = {}) {
  return recordTransaction({
    txHash,
    chain,
    status: newStatus,
    ...extra,
  });
}

/**
 * Query the ledger for transactions matching a filter.
 *
 * @param {object} [filter]
 * @param {string} [filter.txHash]
 * @param {string} [filter.chain]
 * @param {string} [filter.status]
 * @param {string} [filter.label]
 * @param {number} [filter.limit=100]
 * @returns {Array<object>}
 */
function queryTransactions(filter = {}) {
  ensureLogDir();
  if (!fs.existsSync(LEDGER_FILE)) return [];

  const lines = fs.readFileSync(LEDGER_FILE, 'utf-8').trim().split('\n').filter(Boolean);
  let results = lines.map((line) => JSON.parse(line));

  if (filter.txHash) results = results.filter((r) => r.txHash === filter.txHash);
  if (filter.chain) results = results.filter((r) => r.chain === filter.chain);
  if (filter.status) results = results.filter((r) => r.status === filter.status);
  if (filter.label) results = results.filter((r) => r.label === filter.label);

  const limit = filter.limit ?? 100;
  return results.slice(-limit);
}

/**
 * Get the latest status for a specific transaction.
 *
 * @param {string} txHash
 * @returns {object|null}
 */
function getLatestStatus(txHash) {
  const entries = queryTransactions({ txHash });
  return entries.length ? entries[entries.length - 1] : null;
}

/**
 * Get all transactions for a specific chain.
 *
 * @param {string} chain
 * @param {number} [limit=50]
 * @returns {Array<object>}
 */
function getChainTransactions(chain, limit = 50) {
  return queryTransactions({ chain, limit });
}

/**
 * Get transaction counts by status for a chain (or all chains).
 *
 * @param {string} [chain]
 * @returns {{ broadcast: number, confirmed: number, failed: number, reorg: number, total: number }}
 */
function getTransactionStats(chain) {
  const txs = chain ? queryTransactions({ chain, limit: 10000 }) : queryTransactions({ limit: 10000 });
  const stats = { broadcast: 0, confirmed: 0, failed: 0, reorg: 0, total: txs.length };
  for (const tx of txs) {
    if (stats[tx.status] !== undefined) stats[tx.status]++;
  }
  return stats;
}

module.exports = {
  recordTransaction,
  updateTransactionStatus,
  queryTransactions,
  getLatestStatus,
  getChainTransactions,
  getTransactionStats,
};
