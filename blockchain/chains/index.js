/**
 * Chain factory — instantiate the correct ChainProvider for a given chain key.
 */

const { EthereumProvider } = require('./EthereumProvider');
const { SolanaProvider } = require('./SolanaProvider');
const { TronProvider } = require('./TronProvider');
const { TonProvider } = require('./TonProvider');
const { CHAINS } = require('../../mcp/chains');

/** Cache of connected providers keyed by chain identifier. */
const _providers = new Map();

/**
 * Chain key → provider class mapping.
 * All EVM-compatible chains use EthereumProvider.
 */
const PROVIDER_MAP = {
  ethereum: EthereumProvider,
  polygon: EthereumProvider,
  arbitrum: EthereumProvider,
  optimism: EthereumProvider,
  bsc: EthereumProvider,
  avalanche: EthereumProvider,
  base: EthereumProvider,
  solana: SolanaProvider,
  tron: TronProvider,
  ton: TonProvider,
};

/**
 * Get (or create + connect) a ChainProvider for the given chain key.
 * @param {string} chainKey - e.g. 'ethereum', 'solana', 'tron', 'ton'
 * @returns {Promise<import('./ChainProvider').ChainProvider>}
 */
async function getProvider(chainKey) {
  const key = chainKey.toLowerCase();

  if (_providers.has(key)) {
    const cached = _providers.get(key);
    if (cached.connected) return cached;
  }

  const ProviderClass = PROVIDER_MAP[key];
  if (!ProviderClass) {
    throw new Error(
      `No provider for chain "${chainKey}". Supported: ${Object.keys(PROVIDER_MAP).join(', ')}`
    );
  }

  let provider;
  if (ProviderClass === SolanaProvider) {
    const rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
    provider = new SolanaProvider(rpcUrl);
  } else if (ProviderClass === TronProvider) {
    const rpcUrl = process.env.TRON_RPC_URL || 'https://api.trongrid.io';
    provider = new TronProvider(rpcUrl);
  } else if (ProviderClass === TonProvider) {
    const rpcUrl = process.env.TON_RPC_URL || 'https://toncenter.com/api/v2';
    provider = new TonProvider(rpcUrl);
  } else {
    // EVM chain — look up from chain config
    const cfg = CHAINS[key];
    if (!cfg) throw new Error(`Unknown EVM chain: ${key}`);
    provider = new EthereumProvider(cfg.chainId, cfg.name, cfg.rpcUrl);
  }

  await provider.connect();
  _providers.set(key, provider);
  return provider;
}

/**
 * Disconnect and remove a cached provider.
 */
async function disconnectProvider(chainKey) {
  const key = chainKey.toLowerCase();
  const provider = _providers.get(key);
  if (provider) {
    await provider.disconnect();
    _providers.delete(key);
  }
}

/**
 * Disconnect all cached providers.
 */
async function disconnectAll() {
  for (const [key, provider] of _providers) {
    await provider.disconnect();
  }
  _providers.clear();
}

/**
 * List currently connected chain keys.
 */
function listConnected() {
  return Array.from(_providers.entries())
    .filter(([, p]) => p.connected)
    .map(([key, p]) => ({ key, chainName: p.chainName, chainId: p.chainId }));
}

/**
 * List all supported chain keys.
 */
function listSupported() {
  return Object.keys(PROVIDER_MAP);
}

module.exports = {
  getProvider,
  disconnectProvider,
  disconnectAll,
  listConnected,
  listSupported,
  PROVIDER_MAP,
};
