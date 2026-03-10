/**
 * Structured response formatter for agent consumption.
 * All MCP functions return responses through this module for consistent
 * logging, frontend display, and agent decision-making.
 */

function success(action, data, meta = {}) {
  return {
    ok: true,
    action,
    timestamp: new Date().toISOString(),
    data,
    meta,
  };
}

function failure(action, error, meta = {}) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    ok: false,
    action,
    timestamp: new Date().toISOString(),
    error: message,
    meta,
  };
}

function txReceipt(action, receipt, chain) {
  return success(action, {
    txHash: receipt.hash,
    blockNumber: receipt.blockNumber ?? null,
    gasUsed: receipt.gasUsed?.toString() ?? null,
    status: receipt.status ?? 'pending',
    chain,
  });
}

module.exports = { success, failure, txReceipt };
