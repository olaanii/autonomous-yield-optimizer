/**
 * Autonomous Yield Optimizer — OpenClaw Agent Entry Point
 *
 * This module is the main orchestrator loaded by VS Code Copilot / OpenClaw.
 * It exposes event handlers for:
 *   - Agent startup (initialize wallet, start scheduler)
 *   - Manual triggers (force evaluation, change strategy)
 *   - Chat commands (status, audit log, preferences)
 *   - Shutdown (graceful cleanup)
 */

const {
  startScheduler,
  stopScheduler,
  runCycle,
  updatePreferences,
  getLastSnapshot,
  DEFAULT_PREFERENCES,
} = require('./portfolio-monitor');
const { listStrategies } = require('./strategies');
const { getRecentLogs, getRecentDecisions } = require('./audit-logger');
const { rebalancePortfolio } = require('../integration/rebalance');

// ---------------------------------------------------------------------------
// Configuration — override via environment or chat commands
// ---------------------------------------------------------------------------
const EVAL_INTERVAL_MS = Number(process.env.EVAL_INTERVAL_MS) || 60_000;
const INITIAL_STRATEGY = process.env.AGENT_STRATEGY || 'risk-adjusted';

// ---------------------------------------------------------------------------
// Event Handlers (OpenClaw lifecycle)
// ---------------------------------------------------------------------------

/**
 * Called once when the agent is activated.
 * Initializes the portfolio monitor and starts the scheduler.
 */
async function onActivate() {
  console.log('[Agent] Autonomous Yield Optimizer activating...');

  startScheduler({
    intervalMs: EVAL_INTERVAL_MS,
    preferences: {
      ...DEFAULT_PREFERENCES,
      strategy: INITIAL_STRATEGY,
    },
    runImmediately: true,
  });

  console.log('[Agent] Scheduler running. Use /yield-status to check state.');
}

/**
 * Called when the agent is deactivated / VS Code closes.
 */
function onDeactivate() {
  console.log('[Agent] Shutting down...');
  stopScheduler();
}

// ---------------------------------------------------------------------------
// Chat Command Handlers — invoked by Copilot Chat / OpenClaw slash commands
// ---------------------------------------------------------------------------

const commands = {
  /**
   * /yield-status — Show current portfolio snapshot and last decision.
   */
  'yield-status': () => {
    const snapshot = getLastSnapshot();
    if (!snapshot) return { message: 'No evaluation has run yet.' };
    return {
      message: 'Current portfolio snapshot',
      data: {
        timestamp: snapshot.timestamp,
        holdings: snapshot.portfolio.holdings.length,
        yieldOpportunities: snapshot.yields.length,
        totalValueUsd: snapshot.portfolio.holdings.reduce((s, h) => s + h.valueUsd, 0),
      },
    };
  },

  /**
   * /yield-evaluate — Force an immediate evaluation cycle.
   */
  'yield-evaluate': async () => {
    const result = await runCycle();
    if (!result) return { message: 'Evaluation completed — no actions needed.' };
    return {
      message: `Evaluation completed: ${result.decision.actions.length} action(s)`,
      strategy: result.decision.strategy,
      reason: result.decision.reason,
      actions: result.decision.actions.map((a) => ({
        type: a.type,
        reason: a.reason,
      })),
    };
  },

  /**
   * /yield-strategies — List available strategies.
   */
  'yield-strategies': () => {
    return {
      message: 'Available strategies',
      strategies: listStrategies(),
    };
  },

  /**
   * /yield-set-strategy <name> — Change the active strategy.
   */
  'yield-set-strategy': (args) => {
    const name = (args || '').trim();
    const available = listStrategies();
    if (!available.includes(name)) {
      return { message: `Unknown strategy "${name}". Available: ${available.join(', ')}` };
    }
    const prefs = updatePreferences({ strategy: name });
    return { message: `Strategy changed to "${name}"`, preferences: prefs };
  },

  /**
   * /yield-preferences [json] — View or update preferences.
   */
  'yield-preferences': (args) => {
    if (!args || !args.trim()) {
      const snapshot = getLastSnapshot();
      return {
        message: 'Current preferences',
        preferences: snapshot ? undefined : DEFAULT_PREFERENCES,
      };
    }
    try {
      const patch = JSON.parse(args);
      const prefs = updatePreferences(patch);
      return { message: 'Preferences updated', preferences: prefs };
    } catch {
      return { message: 'Invalid JSON. Usage: /yield-preferences {"maxRiskScore": 5}' };
    }
  },

  /**
   * /yield-audit [count] — Show recent audit log entries.
   */
  'yield-audit': (args) => {
    const count = parseInt(args, 10) || 20;
    return {
      message: `Last ${count} audit entries`,
      entries: getRecentLogs(count),
    };
  },

  /**
   * /yield-decisions [count] — Show recent decision log entries.
   */
  'yield-decisions': (args) => {
    const count = parseInt(args, 10) || 10;
    return {
      message: `Last ${count} decisions`,
      entries: getRecentDecisions(count),
    };
  },

  /**
   * /yield-rebalance — Run the legacy rebalance flow (backward compat).
   */
  'yield-rebalance': async () => {
    await rebalancePortfolio();
    return { message: 'Legacy rebalance executed.' };
  },
};

/**
 * Route a chat command to its handler.
 * @param {string} command - Slash command name (without /)
 * @param {string} [args] - Arguments passed after the command
 */
async function handleCommand(command, args) {
  const handler = commands[command];
  if (!handler) {
    return { message: `Unknown command: ${command}. Available: ${Object.keys(commands).join(', ')}` };
  }
  return handler(args);
}

// ---------------------------------------------------------------------------
// Standalone execution — run directly with `node agent/agent.js`
// ---------------------------------------------------------------------------
if (require.main === module) {
  onActivate().catch((err) => {
    console.error('[Agent] Fatal:', err);
    process.exit(1);
  });

  process.on('SIGINT', () => {
    onDeactivate();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    onDeactivate();
    process.exit(0);
  });
}

module.exports = {
  onActivate,
  onDeactivate,
  handleCommand,
  commands,
};