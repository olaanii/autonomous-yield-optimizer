/**
 * Strategy modules for autonomous portfolio management.
 * Each strategy evaluates the current portfolio state and yields,
 * then returns a list of recommended actions.
 */

/**
 * Highest APY Allocation: Move all available capital to the single highest-yielding opportunity.
 * Simple but aggressive — no diversification.
 */
function highestApyStrategy(portfolio, yields, _preferences) {
  if (!yields.length) return { actions: [], reason: 'No yields available' };

  const best = yields.reduce((a, b) => (a.apy > b.apy ? a : b));
  const actions = [];

  for (const holding of portfolio.holdings) {
    if (holding.protocol === best.protocol && holding.chain === best.chain && holding.asset === best.asset) {
      continue; // Already in the best position
    }
    if (holding.valueUsd < 1) continue; // Skip dust

    actions.push({
      type: best.type === 'lending' ? 'lend' : 'swap',
      from: { chain: holding.chain, asset: holding.asset, protocol: holding.protocol },
      to: { chain: best.chain, asset: best.asset, protocol: best.protocol },
      amount: holding.balance,
      reason: `Move ${holding.asset} to ${best.protocol} (${best.apy}% APY)`,
    });
  }

  return {
    actions,
    reason: `Allocate fully to ${best.protocol}/${best.asset} at ${best.apy}% APY`,
  };
}

/**
 * Risk-Adjusted Rebalancing: Distribute capital across opportunities weighted by
 * risk-adjusted APY (APY / riskScore). Diversifies across protocols and chains.
 */
function riskAdjustedStrategy(portfolio, yields, preferences) {
  if (!yields.length) return { actions: [], reason: 'No yields available' };

  const maxRisk = preferences.maxRiskScore ?? 8;
  const minApy = preferences.minApy ?? 1;
  const maxAllocationPct = preferences.maxSingleAllocationPct ?? 40;

  // Filter yields within risk tolerance
  const eligible = yields.filter((y) => y.riskScore <= maxRisk && y.apy >= minApy);
  if (!eligible.length) return { actions: [], reason: 'No yields within risk tolerance' };

  // Compute risk-adjusted scores
  const scored = eligible.map((y) => ({
    ...y,
    adjustedScore: y.apy / Math.max(y.riskScore, 0.1),
  }));

  const totalScore = scored.reduce((sum, y) => sum + y.adjustedScore, 0);
  const totalValueUsd = portfolio.holdings.reduce((sum, h) => sum + h.valueUsd, 0);

  // Compute target allocations (capped at maxAllocationPct)
  let targets = scored.map((y) => {
    const rawPct = (y.adjustedScore / totalScore) * 100;
    return { ...y, targetPct: Math.min(rawPct, maxAllocationPct) };
  });

  // Normalize after capping
  const sumPct = targets.reduce((sum, t) => sum + t.targetPct, 0);
  targets = targets.map((t) => ({
    ...t,
    targetPct: (t.targetPct / sumPct) * 100,
    targetUsd: (t.targetPct / sumPct) * totalValueUsd,
  }));

  // Generate rebalancing actions
  const actions = [];
  const currentByKey = {};
  for (const h of portfolio.holdings) {
    const key = `${h.chain}:${h.asset}:${h.protocol}`;
    currentByKey[key] = (currentByKey[key] || 0) + h.valueUsd;
  }

  for (const target of targets) {
    const key = `${target.chain}:${target.asset}:${target.protocol}`;
    const currentUsd = currentByKey[key] || 0;
    const diffUsd = target.targetUsd - currentUsd;

    if (Math.abs(diffUsd) < 10) continue; // Skip small deviations (< $10)

    if (diffUsd > 0) {
      actions.push({
        type: target.type === 'lending' ? 'lend' : 'swap',
        to: { chain: target.chain, asset: target.asset, protocol: target.protocol },
        amountUsd: diffUsd,
        reason: `Increase ${target.protocol}/${target.asset} by $${diffUsd.toFixed(2)} (target ${target.targetPct.toFixed(1)}%)`,
      });
    }
  }

  return {
    actions,
    reason: `Risk-adjusted rebalance across ${targets.length} positions`,
  };
}

/**
 * Stop-Loss Strategy: Monitor positions and exit any that have dropped below
 * a configured loss threshold relative to their entry value.
 */
function stopLossStrategy(portfolio, _yields, preferences) {
  const maxLossPct = preferences.stopLossPct ?? 10;
  const actions = [];

  for (const holding of portfolio.holdings) {
    if (!holding.entryValueUsd || holding.entryValueUsd === 0) continue;

    const lossPct = ((holding.entryValueUsd - holding.valueUsd) / holding.entryValueUsd) * 100;
    if (lossPct >= maxLossPct) {
      actions.push({
        type: 'exit',
        from: { chain: holding.chain, asset: holding.asset, protocol: holding.protocol },
        to: { asset: preferences.safeAsset ?? 'USDC' },
        amount: holding.balance,
        reason: `Stop-loss triggered: ${holding.asset} lost ${lossPct.toFixed(1)}% (threshold ${maxLossPct}%)`,
      });
    }
  }

  return {
    actions,
    reason: actions.length
      ? `Stop-loss: exiting ${actions.length} position(s)`
      : 'No stop-loss triggers',
  };
}

/** Registry of available strategies */
const STRATEGIES = {
  'highest-apy': highestApyStrategy,
  'risk-adjusted': riskAdjustedStrategy,
  'stop-loss': stopLossStrategy,
};

function getStrategy(name) {
  const strategy = STRATEGIES[name];
  if (!strategy) throw new Error(`Unknown strategy: ${name}. Available: ${Object.keys(STRATEGIES).join(', ')}`);
  return strategy;
}

function listStrategies() {
  return Object.keys(STRATEGIES);
}

module.exports = { highestApyStrategy, riskAdjustedStrategy, stopLossStrategy, getStrategy, listStrategies };
