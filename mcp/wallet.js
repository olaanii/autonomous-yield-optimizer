/**
 * Wallet management — create, load, sign, and manage self-custodial wallets.
 * Uses ethers.js v6. Private keys are NEVER logged or returned in responses.
 */

const { ethers } = require('ethers');
const { getChainConfig } = require('./chains');
const { success, failure } = require('./response');

/** In-memory wallet registry keyed by a label the agent assigns. */
const wallets = new Map();

function isSimulation() {
  return process.env.MCP_SIMULATION === 'true';
}

const SIM_BALANCES = {
  ethereum: 6.2,
  polygon: 8300,
  arbitrum: 4900,
  optimism: 3600,
  base: 4100,
  bsc: 2200,
  avalanche: 1800,
};

const NATIVE_PRICES = {
  ETH: 3100,
  MATIC: 0.85,
  BNB: 520,
  AVAX: 34,
};

/**
 * Create a fresh random wallet and register it under `label`.
 * Returns the public address only; the private key stays in memory.
 */
function createWallet(label) {
  if (wallets.has(label)) {
    return failure('wallet.create', `Wallet "${label}" already exists`);
  }
  const wallet = ethers.Wallet.createRandom();
  wallets.set(label, wallet);
  return success('wallet.create', {
    label,
    address: wallet.address,
  });
}

/**
 * Import a wallet from an encrypted JSON keystore or a raw private key
 * stored in an environment variable name (not the key itself).
 * @param {string} label
 * @param {string} envVarName - Name of the env var holding the private key
 */
function importWalletFromEnv(label, envVarName) {
  const key = process.env[envVarName];
  if (!key) {
    return failure('wallet.import', `Environment variable ${envVarName} is not set`);
  }
  try {
    const wallet = new ethers.Wallet(key);
    wallets.set(label, wallet);
    return success('wallet.import', { label, address: wallet.address });
  } catch (err) {
    return failure('wallet.import', err);
  }
}

/**
 * Connect a registered wallet to a specific chain's provider.
 * Returns an ethers Signer ready for transactions.
 */
function getConnectedSigner(label, chainKey) {
  const wallet = wallets.get(label);
  if (!wallet) throw new Error(`Wallet "${label}" not found`);
  const cfg = getChainConfig(chainKey);
  const provider = new ethers.JsonRpcProvider(cfg.rpcUrl, {
    name: cfg.name,
    chainId: cfg.chainId,
  });
  return wallet.connect(provider);
}

/**
 * Get the address for a labelled wallet.
 */
function getAddress(label) {
  const wallet = wallets.get(label);
  if (!wallet) return failure('wallet.address', `Wallet "${label}" not found`);
  return success('wallet.address', { label, address: wallet.address });
}

/**
 * Fetch native-token balance for a wallet on a given chain.
 */
async function getBalance(label, chainKey) {
  try {
    if (isSimulation()) {
      const cfg = getChainConfig(chainKey);
      const amount = SIM_BALANCES[chainKey] ?? 1000;
      const price = NATIVE_PRICES[cfg.nativeToken] ?? 1;
      return success('wallet.balance', {
        label,
        chain: chainKey,
        balance: String(amount),
        nativeToken: cfg.nativeToken,
        unit: cfg.nativeToken,
        valueUsd: Number((amount * price).toFixed(2)),
      });
    }

    const signer = getConnectedSigner(label, chainKey);
    const balance = await signer.provider.getBalance(signer.address);
    const cfg = getChainConfig(chainKey);
    const unit = cfg.nativeToken;
    const formatted = Number(ethers.formatEther(balance));
    const valueUsd = Number(((NATIVE_PRICES[unit] || 0) * formatted).toFixed(2));

    return success('wallet.balance', {
      label,
      chain: chainKey,
      balance: ethers.formatEther(balance),
      nativeToken: unit,
      unit,
      valueUsd,
    });
  } catch (err) {
    return failure('wallet.balance', err);
  }
}

/**
 * Sign arbitrary message data (EIP-191).
 */
async function signMessage(label, message) {
  try {
    const wallet = wallets.get(label);
    if (!wallet) throw new Error(`Wallet "${label}" not found`);
    const signature = await wallet.signMessage(message);
    return success('wallet.sign', { label, signature });
  } catch (err) {
    return failure('wallet.sign', err);
  }
}

/**
 * List all registered wallet labels + addresses.
 */
function listWallets() {
  const list = [];
  for (const [label, wallet] of wallets) {
    list.push({ label, address: wallet.address });
  }
  return success('wallet.list', list);
}

module.exports = {
  createWallet,
  importWalletFromEnv,
  getConnectedSigner,
  getAddress,
  getBalance,
  signMessage,
  listWallets,
};
