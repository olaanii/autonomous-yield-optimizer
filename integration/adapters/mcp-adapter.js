const mcp = require('../../mcp');

function chainDisplay(chain) {
  if (!chain) return 'Unknown';
  return chain.charAt(0).toUpperCase() + chain.slice(1);
}

function toRiskLabel(score) {
  if (score <= 3) return 'low';
  if (score <= 6) return 'medium';
  return 'high';
}

function formatWalletBalances(portfolio = { holdings: [] }) {
  return (portfolio.holdings || []).map((h, idx) => ({
    id: `bal-${idx}-${h.chain}-${h.asset}`,
    chain: chainDisplay(h.chain),
    asset: h.asset,
    balance: Number(h.balance || 0),
    usdValue: Number(h.valueUsd || 0),
  }));
}

function formatYields(yields = []) {
  return yields.map((y, idx) => ({
    id: y.poolId || `yield-${idx}-${y.protocol}-${y.chain}-${y.asset}`,
    protocol: y.protocol,
    chain: chainDisplay(y.chain),
    asset: y.asset,
    apy: Number(y.apy || 0),
    tvl: typeof y.tvl === 'number' ? y.tvl.toLocaleString() : (y.tvl || 'n/a'),
    risk: toRiskLabel(Number(y.riskScore || 5)),
  }));
}

async function ensureWallet(label = 'main') {
  const listed = mcp.wallet.listWallets();
  if (listed.ok && listed.data.some((w) => w.label === label)) {
    return mcp.wallet.getAddress(label);
  }

  const envVarName = process.env.WALLET_PRIVATE_KEY_ENV || 'MVP_WALLET_PRIVATE_KEY';
  if (process.env[envVarName]) {
    return mcp.wallet.importWalletFromEnv(label, envVarName);
  }

  return mcp.wallet.createWallet(label);
}

async function settleSignedTransaction(payload) {
  return mcp.settlement.executeSignedSettlement(payload);
}

module.exports = {
  ensureWallet,
  settleSignedTransaction,
  formatWalletBalances,
  formatYields,
};
