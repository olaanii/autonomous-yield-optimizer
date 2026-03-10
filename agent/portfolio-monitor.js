/**
 * Portfolio Monitor & Scheduler.
 *
 * Periodically fetches wallet balances and DeFi yield data, builds a portfolio
 * snapshot, runs the decision engine, and dispatches actions through the MCP toolkit.
 */

const { evaluate } = require('./decision-engine');
const { logAction, logDecision } = require('./audit-logger');
const { withRetry, CircuitBreaker } = require('./error-recovery');
const { fetchYields: mcpFetchYields, getBestYield } = require('../mcp/yield');
const { getBalance } = require('../mcp/wallet');
const { executeSwap } = require('../mcp/swap');
const { executeLend } = require('../mcp/lending');
const { executeBridge } = require('../mcp/bridge');
const { executeSignedSettlement } = require('../mcp/settlement');
const { listChains } = require('../mcp/chains');

// Circuit breakers for external services
const yieldBreaker = new CircuitBreaker('yield-api', { failureThreshold: 3, resetTimeoutMs: 30_000 });
const txBreaker = new CircuitBreaker('transactions', { failureThreshold: 5, resetTimeoutMs: 60_000 });

/** Default user preferences (overridable via config) */
const DEFAULT_PREFERENCES = {
  strategy: 'risk-adjusted',
  maxRiskScore: 7,
  minApy: 1,
  maxSingleAllocationPct: 35,
  stopLossPct: 10,
  safeAsset: 'USDC',
  walletLabel: 'main',
  activeChains: ['ethereum', 'arbitrum', 'polygon', 'base'],
};

let _timer = null;
let _running = false;
let _preferences = { ...DEFAULT_PREFERENCES };
let _lastSnapshot = null;

/**
 * Fetch current yield opportunities across configured chains.
 * Uses circuit breaker and retry logic.
 */
async function fetchYields() {
  if (!yieldBreaker.canExecute()) {
    console.warn('[Monitor] Yield API circuit is open — skipping fetch');
    return _lastSnapshot?.yields ?? [];
  }

  const result = await withRetry('fetchYields', async () => {
    // Use the full multi-chain yield aggregator (DeFiLlama + fallback).
    const res = await mcpFetchYields({
      chains: _preferences.activeChains,
      limit: 30,
    });
    if (res.ok) return normalizeYields(res.data);
    // Backward-compat: fall back to single-entry helper
    const best = await getBestYield();
    return normalizeYields(best);
  });

  if (result.success) {
    yieldBreaker.recordSuccess();
    return result.result;
  }
  yieldBreaker.recordFailure();
  return _lastSnapshot?.yields ?? [];
}

/**
 * Normalize raw yield data into the format the decision engine expects.
 */
function normalizeYields(raw) {
  // The current MVP getBestYield returns { chain, asset, apy }.
  // Wrap it and provide defaults for fields the strategies need.
  if (!Array.isArray(raw)) raw = [raw];

  return raw.map((y, i) => ({
    chain: (y.chain || 'ethereum').toLowerCase(),
    asset: y.asset || 'USDC',
    protocol: y.protocol || `protocol-${i}`,
    apy: Number(y.apy) || 0,
    riskScore: y.riskScore ?? estimateRisk(y),
    type: y.type || 'lending',
    tvl: y.tvl || null,
  }));
}

/**
 * Simple heuristic risk score (1-10) when real risk data is unavailable.
 */
function estimateRisk(yield_) {
  const apy = Number(yield_.apy) || 0;
  if (apy < 3) return 2;
  if (apy < 8) return 4;
  if (apy < 15) return 6;
  if (apy < 30) return 8;
  return 9;
}

/**
 * Build a portfolio snapshot from on-chain wallet balances.
 */
async function fetchPortfolio() {
  const { walletLabel, activeChains } = _preferences;
  const holdings = [];

  for (const chainKey of activeChains) {
    const result = await withRetry(`balance:${chainKey}`, async () => {
      return getBalance(walletLabel, chainKey);
    }, { maxRetries: 2 });

    if (result.success && result.result?.ok) {
      const d = result.result.data;
      holdings.push({
        chain: chainKey,
        asset: d.nativeToken || chainKey,
        protocol: 'wallet',
        balance: d.balance || '0',
        valueUsd: Number(d.valueUsd) || 0,
        entryValueUsd: null, // TODO: track entry values for stop-loss
      });
    }
  }

  return { holdings };
}

/**
 * Execute a single action produced by the decision engine.
 */
async function executeAction(action) {
  if (!txBreaker.canExecute()) {
    logAction({ action: action.type, params: action, result: null, success: false, error: 'Transaction circuit open' });
    return { ok: false, error: 'Transaction circuit open' };
  }

  const result = await withRetry(`action:${action.type}`, async () => {
    // If the decision provides a pre-signed WDK payload, route through blockchain settlement.
    if (action.signedTx) {
      return executeSignedSettlement({
        chain: action.chain || action.to?.chain || action.from?.chain || 'ethereum',
        signedTx: action.signedTx,
        from: action.fromAddress || action.from?.address,
        to: action.toAddress || action.to?.address,
        value: action.value,
        label: action.label || action.type,
        nonce: action.nonce,
        txHash: action.txHash,
        maxRetries: action.maxRetries ?? 3,
        waitForConfirmation: action.waitForConfirmation,
      });
    }

    switch (action.type) {
      case 'swap':
        return executeSwap({
          walletLabel: _preferences.walletLabel,
          chain: action.to.chain,
          routerAddress: action.routerAddress || process.env.DEX_ROUTER_ADDRESS,
          tokenIn: action.from?.asset,
          tokenOut: action.to.asset,
          amount: String(action.amount || action.amountUsd || '0'),
          slippageBps: _preferences.slippageBps || 50,
        });

      case 'lend':
        return executeLend({
          walletLabel: _preferences.walletLabel,
          chain: action.to.chain,
          poolAddress: action.poolAddress || process.env.LENDING_POOL_ADDRESS,
          token: action.to.asset,
          amount: String(action.amount || action.amountUsd || '0'),
          action: 'supply',
        });

      case 'exit':
        // Exit = withdraw from lending or swap back to safe asset
        return executeLend({
          walletLabel: _preferences.walletLabel,
          chain: action.from.chain,
          poolAddress: action.poolAddress || process.env.LENDING_POOL_ADDRESS,
          token: action.from.asset,
          amount: String(action.amount || '0'),
          action: 'withdraw',
        });

      case 'bridge':
        return executeBridge({
          walletLabel: _preferences.walletLabel,
          sourceChain: action.from.chain,
          destChain: action.to.chain,
          bridgeRouter: action.bridgeRouter || process.env.BRIDGE_ROUTER_ADDRESS,
          tokenIn: action.from.asset,
          amount: String(action.amount || action.amountUsd || '0'),
        });

      default:
        return { ok: false, error: `Unknown action type: ${action.type}` };
    }
  }, {
    maxRetries: 2,
    fallback: () => ({ ok: false, error: `Action ${action.type} failed after retries` }),
  });

  const success = result.success && result.result?.ok;
  if (success) {
    txBreaker.recordSuccess();
  } else {
    txBreaker.recordFailure();
  }

  logAction({
    action: action.type,
    params: action,
    result: result.result,
    success,
    txHash: result.result?.data?.txHash || null,
    error: result.error || result.result?.error || null,
  });

  return result;
}

/**
 * Run one full evaluation cycle:
 * 1. Fetch portfolio state
 * 2. Fetch yield opportunities
 * 3. Run decision engine
 * 4. Execute resulting actions sequentially
 */
async function runCycle() {
  if (_running) {
    console.log('[Monitor] Cycle already in progress — skipping');
    return null;
  }
  _running = true;

  try {
    console.log('[Monitor] Starting evaluation cycle...');

    const [portfolio, yields] = await Promise.all([
      fetchPortfolio(),
      fetchYields(),
    ]);

    _lastSnapshot = { portfolio, yields, timestamp: new Date().toISOString() };

    if (!portfolio.holdings.length) {
      console.log('[Monitor] No holdings found — nothing to evaluate');
      return null;
    }

    const decision = evaluate({
      portfolio,
      yields,
      preferences: _preferences,
    });

    console.log(`[Monitor] Strategy="${decision.strategy}" actions=${decision.actions.length} reason="${decision.reason}"`);

    if (!decision.actions.length) {
      return { decision, results: [] };
    }

    // Execute actions sequentially to avoid nonce collisions
    const results = [];
    for (const action of decision.actions) {
      console.log(`[Monitor] Executing: ${action.type} — ${action.reason}`);
      const result = await executeAction(action);
      results.push({ action, result });
    }

    return { decision, results };
  } catch (err) {
    console.error('[Monitor] Cycle error:', err.message);
    logDecision({
      strategy: _preferences.strategy,
      input: { error: true },
      output: { error: err.message },
      reason: `Cycle failed: ${err.message}`,
    });
    return null;
  } finally {
    _running = false;
  }
}

/**
 * Start the periodic scheduler.
 * @param {object} [opts]
 * @param {number} [opts.intervalMs=60000] - Evaluation interval in milliseconds
 * @param {object} [opts.preferences] - Override default user preferences
 * @param {boolean} [opts.runImmediately=true] - Run first cycle immediately
 */
function startScheduler(opts = {}) {
  const intervalMs = opts.intervalMs ?? 60_000;
  if (opts.preferences) {
    _preferences = { ...DEFAULT_PREFERENCES, ...opts.preferences };
  }

  console.log(`[Monitor] Scheduler started — interval=${intervalMs}ms strategy=${_preferences.strategy}`);

  if (opts.runImmediately !== false) {
    runCycle();
  }

  _timer = setInterval(runCycle, intervalMs);
  return { intervalMs, preferences: _preferences };
}

/**
 * Stop the periodic scheduler.
 */
function stopScheduler() {
  if (_timer) {
    clearInterval(_timer);
    _timer = null;
    console.log('[Monitor] Scheduler stopped');
  }
}

/**
 * Update preferences at runtime (e.g., user changes strategy via frontend).
 */
function updatePreferences(patch) {
  _preferences = { ..._preferences, ...patch };
  console.log('[Monitor] Preferences updated:', _preferences);
  return _preferences;
}

/**
 * Get the last portfolio snapshot for the frontend.
 */
function getLastSnapshot() {
  return _lastSnapshot;
}

module.exports = {
  runCycle,
  startScheduler,
  stopScheduler,
  updatePreferences,
  getLastSnapshot,
  fetchYields,
  fetchPortfolio,
  executeAction,
  DEFAULT_PREFERENCES,
};
