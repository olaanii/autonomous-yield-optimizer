const { getStrategy } = require('./strategies');
const { logDecision } = require('./audit-logger');

/**
 * Core Decision Engine.
 *
 * Evaluates the current portfolio against available DeFi yields using
 * the configured strategy, and returns a prioritised list of actions.
 *
 * @param {object} params
 * @param {object} params.portfolio - Current portfolio state (holdings, total value)
 * @param {Array}  params.yields    - Available yield opportunities from DeFi protocols
 * @param {object} params.preferences - User preferences (strategy, risk tolerance, etc.)
 * @returns {{ actions: Array, strategy: string, reason: string }}
 */
function evaluate({ portfolio, yields, preferences }) {
  const strategyName = preferences.strategy ?? 'risk-adjusted';
  const strategyFn = getStrategy(strategyName);

  // Run stop-loss check first regardless of primary strategy
  let stopLossActions = [];
  if (strategyName !== 'stop-loss') {
    const stopLossResult = getStrategy('stop-loss')(portfolio, yields, preferences);
    stopLossActions = stopLossResult.actions;
  }

  // Run primary strategy
  const result = strategyFn(portfolio, yields, preferences);

  // Merge: stop-loss actions take priority
  const allActions = [...stopLossActions, ...result.actions];

  // Filter out conflicting actions (don't move funds we're exiting)
  const exitingAssets = new Set(
    stopLossActions.map((a) => `${a.from.chain}:${a.from.asset}:${a.from.protocol}`)
  );
  const filteredActions = allActions.filter((action) => {
    if (action.type === 'exit') return true;
    if (action.from) {
      const key = `${action.from.chain}:${action.from.asset}:${action.from.protocol}`;
      if (exitingAssets.has(key)) return false;
    }
    return true;
  });

  // Apply minimum action threshold: skip if total actions are trivially small
  const meaningfulActions = filteredActions.filter((a) => {
    if (a.amountUsd !== undefined && a.amountUsd < 5) return false;
    return true;
  });

  const decision = {
    strategy: strategyName,
    actions: meaningfulActions,
    reason: result.reason,
    stopLossTriggered: stopLossActions.length > 0,
  };

  // Audit log the decision
  logDecision({
    strategy: strategyName,
    input: {
      holdingCount: portfolio.holdings.length,
      yieldCount: yields.length,
      totalValueUsd: portfolio.holdings.reduce((s, h) => s + h.valueUsd, 0),
    },
    output: {
      actionCount: meaningfulActions.length,
      stopLossTriggered: decision.stopLossTriggered,
    },
    reason: decision.reason,
  });

  return decision;
}

module.exports = { evaluate };
