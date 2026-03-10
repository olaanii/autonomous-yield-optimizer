const { runCycle, fetchPortfolio, fetchYields, updatePreferences, DEFAULT_PREFERENCES } = require('../agent/portfolio-monitor');
const { IntegrationEventBus } = require('./event-bus');
const blockchain = require('../blockchain');
const { getRecentLogs, getRecentDecisions } = require('../agent/audit-logger');
const { ensureWallet, formatWalletBalances, formatYields } = require('./adapters/mcp-adapter');

const MAX_EVENTS = 100;
const MAX_TX = 100;

function formatTxRecord(actionResult) {
  const action = actionResult.action || {};
  const result = actionResult.result || {};
  const nested = result.result || {};
  const txHash = nested?.data?.txHash || nested?.txHash || null;
  const ok = !!(result.success && nested.ok);

  return {
    id: txHash || `tx-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    type: action.type || 'action',
    status: ok ? 'pending' : 'failed',
    chain: action.to?.chain || action.from?.chain || 'unknown',
    protocol: action.to?.protocol || action.from?.protocol || 'unknown',
    asset: action.to?.asset || action.from?.asset || 'UNKNOWN',
    amount: Number(action.amount || action.amountUsd || 0),
    txHash,
    gasFee: 0,
    description: action.reason || `${action.type || 'action'} executed`,
  };
}

class IntegrationOrchestrator {
  constructor() {
    this.bus = new IntegrationEventBus();
    this.state = {
      agentRunning: true,
      connected: true,
      walletBalances: [],
      yieldOpportunities: [],
      transactionLogs: [],
      agentEvents: [],
      settings: {
        maxRiskLevel: 'medium',
        minApyThreshold: 1,
        maxGasPerTx: 15,
        rebalanceInterval: 15,
        preferredAssets: ['USDC', 'ETH'],
        enabledChains: DEFAULT_PREFERENCES.activeChains.map((c) => c.charAt(0).toUpperCase() + c.slice(1)),
        slippageTolerance: 0.5,
        autoRebalance: true,
      },
      lastCycleAt: null,
      errors: [],
    };
  }

  emitAgentEvent(type, message, extra = {}) {
    const event = this.bus.emitEvent(type, { message, ...extra });
    this.state.agentEvents = [event, ...this.state.agentEvents].slice(0, MAX_EVENTS);
    return event;
  }

  normalizeSettingsForEngine(uiSettings) {
    const riskToScore = { low: 3, medium: 6, high: 9 };
    return {
      strategy: 'risk-adjusted',
      maxRiskScore: riskToScore[uiSettings.maxRiskLevel] || 6,
      minApy: Number(uiSettings.minApyThreshold || 1),
      slippageBps: Math.round(Number(uiSettings.slippageTolerance || 0.5) * 100),
      activeChains: (uiSettings.enabledChains || []).map((c) => c.toLowerCase()),
      walletLabel: 'main',
    };
  }

  async bootstrap() {
    process.env.MCP_SIMULATION = process.env.MCP_SIMULATION || 'true';
    process.env.MCP_YIELD_STATIC = process.env.MCP_YIELD_STATIC || 'true';

    const wallet = await ensureWallet('main');
    if (wallet.ok) {
      this.emitAgentEvent('decision', `Wallet ready: ${wallet.data.address}`);
    } else {
      this.emitAgentEvent('error', `Wallet setup failed: ${wallet.error}`);
    }

    await this.refreshSnapshot();
    return this.getDashboardState();
  }

  async refreshSnapshot() {
    const [portfolio, yields] = await Promise.all([fetchPortfolio(), fetchYields()]);
    this.state.walletBalances = formatWalletBalances(portfolio);
    this.state.yieldOpportunities = formatYields(yields);
    this.state.connected = true;
  }

  async setSettings(nextSettings) {
    this.state.settings = { ...this.state.settings, ...nextSettings };
    const engineSettings = this.normalizeSettingsForEngine(this.state.settings);
    updatePreferences(engineSettings);
    this.emitAgentEvent('decision', 'Preferences updated from dashboard', { settings: this.state.settings });
    return this.state.settings;
  }

  async runRebalanceCycle() {
    if (!this.state.agentRunning) {
      return { ok: false, message: 'Agent paused' };
    }

    this.emitAgentEvent('scan', 'Starting portfolio scan and decision cycle');

    const cycle = await runCycle();
    this.state.lastCycleAt = new Date().toISOString();

    if (!cycle) {
      this.emitAgentEvent('error', 'Cycle failed or no holdings available');
      return { ok: false, message: 'No cycle result' };
    }

    this.emitAgentEvent('decision', `Strategy ${cycle.decision.strategy}: ${cycle.decision.reason}`);

    const txRecords = (cycle.results || []).map(formatTxRecord);
    this.state.transactionLogs = [...txRecords, ...this.state.transactionLogs].slice(0, MAX_TX);

    for (const tx of txRecords) {
      if (!tx.txHash) continue;

      if (process.env.MCP_SIMULATION === 'true') {
        tx.status = 'confirmed';
        this.emitAgentEvent('swap', `Simulated confirmation for ${tx.type} on ${tx.chain}`);
        continue;
      }

      try {
        const confirmation = await blockchain.waitForConfirmation({ chainKey: tx.chain, txHash: tx.txHash, timeoutMs: 120000 });
        tx.status = confirmation.confirmed ? 'confirmed' : 'failed';
        this.emitAgentEvent(
          confirmation.confirmed ? 'swap' : 'error',
          `${tx.type} ${confirmation.confirmed ? 'confirmed' : 'failed'} on ${tx.chain} (${tx.txHash})`
        );
      } catch (err) {
        tx.status = 'failed';
        this.emitAgentEvent('error', `Confirmation error on ${tx.chain}: ${err.message}`);
      }
    }

    await this.refreshSnapshot();
    return { ok: true, cycle, txRecords };
  }

  async toggleAgent(force) {
    this.state.agentRunning = typeof force === 'boolean' ? force : !this.state.agentRunning;
    this.emitAgentEvent('decision', this.state.agentRunning ? 'Agent resumed' : 'Agent paused');
    return this.state.agentRunning;
  }

  getDashboardState() {
    return {
      ...this.state,
      recentAuditLogs: getRecentLogs(20),
      recentDecisions: getRecentDecisions(10),
    };
  }
}

module.exports = { IntegrationOrchestrator };
