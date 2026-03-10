const { logError } = require('./audit-logger');

const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [2000, 5000, 15000];

/**
 * Execute an async operation with automatic retry and exponential backoff.
 * @param {string} operationName - Name for audit trail
 * @param {Function} fn - Async function to execute
 * @param {object} [options]
 * @param {number} [options.maxRetries] - Override default max retries
 * @param {Function} [options.onRetry] - Callback before each retry (attempt, error)
 * @param {Function} [options.fallback] - Fallback function if all retries fail
 * @returns {Promise<{success: boolean, result: any, attempts: number, error: string|null}>}
 */
async function withRetry(operationName, fn, options = {}) {
  const maxRetries = options.maxRetries ?? MAX_RETRIES;
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const result = await fn(attempt);
      return { success: true, result, attempts: attempt, error: null };
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);

      logError({
        source: operationName,
        message: `Attempt ${attempt}/${maxRetries} failed: ${errMsg}`,
        recoveryAction: attempt < maxRetries ? 'retry' : 'exhausted',
        recovered: false,
      });

      if (attempt < maxRetries) {
        if (options.onRetry) options.onRetry(attempt, err);
        const delay = RETRY_DELAYS_MS[attempt - 1] || RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1];
        await sleep(delay);
      }
    }
  }

  // All retries exhausted — try fallback
  if (options.fallback) {
    try {
      const fallbackResult = await options.fallback(lastError);
      logError({
        source: operationName,
        message: `All ${maxRetries} retries failed, fallback executed`,
        recoveryAction: 'fallback',
        recovered: true,
      });
      return { success: true, result: fallbackResult, attempts: maxRetries, error: null };
    } catch (fallbackErr) {
      const errMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
      logError({
        source: operationName,
        message: `Fallback also failed: ${errMsg}`,
        recoveryAction: 'none',
        recovered: false,
      });
    }
  }

  const errMsg = lastError instanceof Error ? lastError.message : String(lastError);
  return { success: false, result: null, attempts: maxRetries, error: errMsg };
}

/**
 * Circuit breaker: tracks failure counts and opens/closes a circuit for a named service.
 */
class CircuitBreaker {
  constructor(name, { failureThreshold = 5, resetTimeoutMs = 60000 } = {}) {
    this.name = name;
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
    this.failures = 0;
    this.state = 'closed'; // closed | open | half-open
    this.lastFailureTime = null;
  }

  canExecute() {
    if (this.state === 'closed') return true;
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime >= this.resetTimeoutMs) {
        this.state = 'half-open';
        return true;
      }
      return false;
    }
    // half-open: allow one attempt
    return true;
  }

  recordSuccess() {
    this.failures = 0;
    this.state = 'closed';
  }

  recordFailure() {
    this.failures++;
    this.lastFailureTime = Date.now();
    if (this.failures >= this.failureThreshold) {
      this.state = 'open';
      logError({
        source: `CircuitBreaker:${this.name}`,
        message: `Circuit opened after ${this.failures} consecutive failures`,
        recoveryAction: `Will retry after ${this.resetTimeoutMs}ms`,
        recovered: false,
      });
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { withRetry, CircuitBreaker };
