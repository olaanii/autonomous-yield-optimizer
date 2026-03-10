/**
 * Chain configuration registry.
 * Maps chain identifiers to RPC endpoints, chain IDs, and native tokens.
 */

require('dotenv').config();

const CHAINS = {
  ethereum: {
    name: 'Ethereum',
    chainId: 1,
    rpcUrl: process.env.ETH_RPC_URL || 'https://eth.llamarpc.com',
    nativeToken: 'ETH',
    blockExplorer: 'https://etherscan.io',
  },
  polygon: {
    name: 'Polygon',
    chainId: 137,
    rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon.llamarpc.com',
    nativeToken: 'MATIC',
    blockExplorer: 'https://polygonscan.com',
  },
  arbitrum: {
    name: 'Arbitrum',
    chainId: 42161,
    rpcUrl: process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc',
    nativeToken: 'ETH',
    blockExplorer: 'https://arbiscan.io',
  },
  optimism: {
    name: 'Optimism',
    chainId: 10,
    rpcUrl: process.env.OPTIMISM_RPC_URL || 'https://mainnet.optimism.io',
    nativeToken: 'ETH',
    blockExplorer: 'https://optimistic.etherscan.io',
  },
  bsc: {
    name: 'BNB Smart Chain',
    chainId: 56,
    rpcUrl: process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org',
    nativeToken: 'BNB',
    blockExplorer: 'https://bscscan.com',
  },
  avalanche: {
    name: 'Avalanche',
    chainId: 43114,
    rpcUrl: process.env.AVAX_RPC_URL || 'https://api.avax.network/ext/bc/C/rpc',
    nativeToken: 'AVAX',
    blockExplorer: 'https://snowtrace.io',
  },
  base: {
    name: 'Base',
    chainId: 8453,
    rpcUrl: process.env.BASE_RPC_URL || 'https://mainnet.base.org',
    nativeToken: 'ETH',
    blockExplorer: 'https://basescan.org',
  },
  solana: {
    name: 'Solana',
    chainId: 101,
    rpcUrl: process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com',
    nativeToken: 'SOL',
    blockExplorer: 'https://explorer.solana.com',
  },
  tron: {
    name: 'TRON',
    chainId: 728126428,
    rpcUrl: process.env.TRON_RPC_URL || 'https://api.trongrid.io',
    nativeToken: 'TRX',
    blockExplorer: 'https://tronscan.org',
  },
  ton: {
    name: 'TON',
    chainId: 0,
    rpcUrl: process.env.TON_RPC_URL || 'https://toncenter.com/api/v2',
    nativeToken: 'TON',
    blockExplorer: 'https://tonviewer.com',
  },
};

function getChainConfig(chainKey) {
  const key = chainKey.toLowerCase();
  if (!CHAINS[key]) {
    throw new Error(`Unsupported chain: ${chainKey}. Supported: ${Object.keys(CHAINS).join(', ')}`);
  }
  return CHAINS[key];
}

function listChains() {
  return Object.entries(CHAINS).map(([key, cfg]) => ({
    key,
    name: cfg.name,
    chainId: cfg.chainId,
    nativeToken: cfg.nativeToken,
  }));
}

module.exports = { CHAINS, getChainConfig, listChains };
