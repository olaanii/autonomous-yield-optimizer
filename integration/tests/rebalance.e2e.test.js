const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { IntegrationOrchestrator } = require('../orchestrator');

const scenarioPath = path.join(__dirname, '..', 'sample-data', 'rebalance-scenario.json');
const scenario = JSON.parse(fs.readFileSync(scenarioPath, 'utf8'));

test('integration mvp: decision triggers mcp and updates logs', async () => {
  process.env.MCP_SIMULATION = 'true';

  const orchestrator = new IntegrationOrchestrator();
  await orchestrator.bootstrap();

  await orchestrator.setSettings(scenario.settings);

  const before = orchestrator.getDashboardState();
  assert.ok(before.walletBalances.length >= scenario.expectations.minWalletHoldings);
  assert.ok(before.yieldOpportunities.length >= scenario.expectations.minYields);

  const run = await orchestrator.runRebalanceCycle();
  assert.equal(run.ok, true);

  const after = orchestrator.getDashboardState();
  assert.ok(after.agentEvents.length >= scenario.expectations.minEventsAfterCycle);
  assert.ok(after.transactionLogs.length >= scenario.expectations.minTransactionsAfterCycle);

  const firstTx = after.transactionLogs[0];
  assert.ok(firstTx.type);
  assert.ok(['confirmed', 'pending', 'failed'].includes(firstTx.status));
});

test('integration mvp: agent toggle updates shared state', async () => {
  const orchestrator = new IntegrationOrchestrator();
  await orchestrator.bootstrap();

  const initial = orchestrator.getDashboardState().agentRunning;
  await orchestrator.toggleAgent();
  const toggled = orchestrator.getDashboardState().agentRunning;
  assert.equal(toggled, !initial);
});
