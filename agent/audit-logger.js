const fs = require('fs');
const path = require('path');

const LOG_DIR = path.join(__dirname, '..', 'logs');
const AUDIT_FILE = path.join(LOG_DIR, 'audit.jsonl');
const DECISION_FILE = path.join(LOG_DIR, 'decisions.jsonl');

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function appendLog(filePath, entry) {
  ensureLogDir();
  const line = JSON.stringify({ ...entry, timestamp: new Date().toISOString() }) + '\n';
  fs.appendFileSync(filePath, line, 'utf-8');
}

/** Log an agent decision (strategy evaluation, rebalance trigger, etc.) */
function logDecision(decision) {
  const entry = {
    type: 'decision',
    strategy: decision.strategy,
    input: decision.input,
    output: decision.output,
    reason: decision.reason,
  };
  appendLog(DECISION_FILE, entry);
  console.log(`[AUDIT] Decision: ${decision.strategy} — ${decision.reason}`);
}

/** Log an executed action (swap, transfer, lend, bridge) */
function logAction(action) {
  const entry = {
    type: 'action',
    action: action.action,
    params: action.params,
    result: action.result,
    success: action.success,
    txHash: action.txHash || null,
    error: action.error || null,
  };
  appendLog(AUDIT_FILE, entry);
  console.log(`[AUDIT] Action: ${action.action} success=${action.success}`);
}

/** Log an error or recovery event */
function logError(error) {
  const entry = {
    type: 'error',
    source: error.source,
    message: error.message,
    recoveryAction: error.recoveryAction || null,
    recovered: error.recovered || false,
  };
  appendLog(AUDIT_FILE, entry);
  console.error(`[AUDIT] Error in ${error.source}: ${error.message}`);
}

/** Read recent audit entries for reporting */
function getRecentLogs(count = 50) {
  ensureLogDir();
  if (!fs.existsSync(AUDIT_FILE)) return [];
  const lines = fs.readFileSync(AUDIT_FILE, 'utf-8').trim().split('\n').filter(Boolean);
  return lines.slice(-count).map((line) => JSON.parse(line));
}

/** Read recent decision entries for reporting */
function getRecentDecisions(count = 20) {
  ensureLogDir();
  if (!fs.existsSync(DECISION_FILE)) return [];
  const lines = fs.readFileSync(DECISION_FILE, 'utf-8').trim().split('\n').filter(Boolean);
  return lines.slice(-count).map((line) => JSON.parse(line));
}

module.exports = { logDecision, logAction, logError, getRecentLogs, getRecentDecisions };
