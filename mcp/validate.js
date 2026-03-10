/**
 * Transaction validation module.
 * Validates swap, lending, and bridge parameters before execution.
 */

const DEFAULT_MAX_SLIPPAGE_BPS = 100; // 1%
const DEFAULT_MAX_TX_VALUE_USD = 100_000;
const MIN_GAS_BUFFER_PERCENT = 10;

/**
 * Validate a swap request.
 * @param {object} params
 * @param {string} params.tokenIn  - Input token address
 * @param {string} params.tokenOut - Output token address
 * @param {string} params.amount   - Amount in human-readable units
 * @param {number} [params.slippageBps] - Max slippage in basis points
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validateSwap({ tokenIn, tokenOut, amount, slippageBps }) {
  const errors = [];

  if (!tokenIn || typeof tokenIn !== 'string') errors.push('tokenIn is required');
  if (!tokenOut || typeof tokenOut !== 'string') errors.push('tokenOut is required');
  if (tokenIn && tokenOut && tokenIn.toLowerCase() === tokenOut.toLowerCase()) {
    errors.push('tokenIn and tokenOut must be different');
  }
  if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
    errors.push('amount must be a positive number');
  }
  if (slippageBps !== undefined) {
    if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 5000) {
      errors.push('slippageBps must be an integer between 0 and 5000');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate a lending request.
 */
function validateLend({ token, amount, action }) {
  const errors = [];
  const ALLOWED_ACTIONS = ['supply', 'withdraw', 'borrow', 'repay'];

  if (!token || typeof token !== 'string') errors.push('token is required');
  if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
    errors.push('amount must be a positive number');
  }
  if (!action || !ALLOWED_ACTIONS.includes(action)) {
    errors.push(`action must be one of: ${ALLOWED_ACTIONS.join(', ')}`);
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate a bridge request.
 */
function validateBridge({ tokenIn, sourceChain, destChain, amount }) {
  const errors = [];

  if (!tokenIn || typeof tokenIn !== 'string') errors.push('tokenIn is required');
  if (!sourceChain) errors.push('sourceChain is required');
  if (!destChain) errors.push('destChain is required');
  if (sourceChain && destChain && sourceChain.toLowerCase() === destChain.toLowerCase()) {
    errors.push('sourceChain and destChain must be different');
  }
  if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
    errors.push('amount must be a positive number');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Apply default slippage if none provided.
 */
function applyDefaults(params) {
  return {
    slippageBps: DEFAULT_MAX_SLIPPAGE_BPS,
    ...params,
  };
}

module.exports = {
  validateSwap,
  validateLend,
  validateBridge,
  applyDefaults,
  DEFAULT_MAX_SLIPPAGE_BPS,
  DEFAULT_MAX_TX_VALUE_USD,
};
