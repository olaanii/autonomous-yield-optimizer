const { evaluate } = require('../agent/decision-engine');
const { logAction } = require('../agent/audit-logger');
const { fetchYields, getBestYield } = require('../mcp/yield');
const { executeAction } = require('../agent/portfolio-monitor');

/**
 * Legacy rebalance flow — kept for backward compatibility.
 * Fetches the best yield, runs the decision engine, and executes actions
 * through the MCP toolkit (swap / lend / bridge).
 */
async function rebalancePortfolio() {
  console.log('Checking yield opportunities...');

  // Use the full aggregator if available, fall back to single-entry
  let yields;
  const res = await fetchYields({ limit: 10 });
  if (res.ok && res.data.length > 0) {
    yields = res.data;
  } else {
    const best = await getBestYield();
    yields = Array.isArray(best) ? best : [best];
  }

  const normalizedYields = yields.map((y) => ({
    chain: (y.chain || 'ethereum').toLowerCase(),
    asset: y.asset || 'USDC',
    protocol: y.protocol || 'default',
    apy: Number(y.apy) || 0,
    riskScore: y.riskScore ?? 5,
    type: y.type || 'lending',
  }));

  console.log(`Found ${normalizedYields.length} yield opportunities`);

  const portfolio = { holdings: [] };
  const decision = evaluate({
    portfolio,
    yields: normalizedYields,
    preferences: { strategy: 'highest-apy' },
  });

  console.log(`Decision: ${decision.reason} (${decision.actions.length} actions)`);

  for (const action of decision.actions) {
    const result = await executeAction(action);
    logAction({
      action: action.type,
      params: action,
      result: result?.result || result,
      success: !!(result?.success ?? result?.ok),
      txHash: result?.result?.data?.txHash || null,
    });
  }
}

module.exports = { rebalancePortfolio };