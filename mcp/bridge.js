/**
 * Bridge module — move tokens between chains through bridge aggregators.
 *
 * Supports EVM ↔ EVM bridging via standardised bridge-router contracts.
 * Validates parameters, quotes fees, then signs and broadcasts.
 */

const { ethers } = require('ethers');
const { getConnectedSigner } = require('./wallet');
const { validateBridge, applyDefaults } = require('./validate');
const { success, failure, txReceipt } = require('./response');
const { getChainConfig } = require('./chains');

function isSimulation() {
  return process.env.MCP_SIMULATION === 'true';
}

// Minimal bridge router ABI (common across Hop / Across / Stargate style bridges)
const BRIDGE_ROUTER_ABI = [
  'function bridge(address token, uint256 amount, uint256 destChainId, address recipient, uint64 deadline) external payable',
  'function quoteRelayerFee(uint256 destChainId, address token, uint256 amount) external view returns (uint256)',
];

const ERC20_ABI = [
  'function approve(address spender, uint256 amount) external returns (bool)',
  'function allowance(address owner, address spender) external view returns (uint256)',
  'function decimals() external view returns (uint8)',
  'function balanceOf(address owner) external view returns (uint256)',
];

/**
 * Get a fee quote for bridging tokens to another chain.
 *
 * @param {object} opts
 * @param {string} opts.walletLabel
 * @param {string} opts.sourceChain     - Source chain key (e.g. "ethereum")
 * @param {string} opts.destChain       - Destination chain key (e.g. "arbitrum")
 * @param {string} opts.bridgeRouter    - Bridge router contract address on source chain
 * @param {string} opts.tokenIn         - ERC-20 address on source chain
 * @param {string} opts.amount          - Human-readable amount
 */
async function quoteBridge({ walletLabel, sourceChain, destChain, bridgeRouter, tokenIn, amount }) {
  try {
    const signer = getConnectedSigner(walletLabel, sourceChain);
    const destCfg = getChainConfig(destChain);
    const token = new ethers.Contract(tokenIn, ERC20_ABI, signer);
    const decimals = await token.decimals();
    const amountParsed = ethers.parseUnits(amount, decimals);

    const router = new ethers.Contract(bridgeRouter, BRIDGE_ROUTER_ABI, signer);
    const relayerFee = await router.quoteRelayerFee(destCfg.chainId, tokenIn, amountParsed);

    return success('bridge.quote', {
      sourceChain,
      destChain,
      tokenIn,
      amount,
      relayerFee: ethers.formatUnits(relayerFee, decimals),
      estimatedReceive: ethers.formatUnits(amountParsed - relayerFee, decimals),
    });
  } catch (err) {
    return failure('bridge.quote', err, { sourceChain, destChain, tokenIn });
  }
}

/**
 * Execute a cross-chain bridge transfer.
 *
 * @param {object} opts
 * @param {string} opts.walletLabel
 * @param {string} opts.sourceChain
 * @param {string} opts.destChain
 * @param {string} opts.bridgeRouter  - Bridge router contract address
 * @param {string} opts.tokenIn       - ERC-20 token address on source chain
 * @param {string} opts.amount        - Human-readable amount
 * @param {string} [opts.recipient]   - Override recipient on dest chain (default: sender)
 * @param {number} [opts.deadlineSeconds=600]
 */
async function executeBridge(opts) {
  const params = applyDefaults(opts);
  const validation = validateBridge(params);
  if (!validation.valid) {
    return failure('bridge.execute', `Validation failed: ${validation.errors.join('; ')}`, {
      sourceChain: params.sourceChain,
      destChain: params.destChain,
    });
  }

  try {
    if (isSimulation()) {
      const fake = {
        hash: `0xbridge${Math.random().toString(16).slice(2).padEnd(58, '0').slice(0, 58)}`,
        blockNumber: Math.floor(Date.now() / 1000),
        gasUsed: BigInt(260000),
        status: 1,
      };
      return txReceipt('bridge.execute', fake, opts.sourceChain);
    }

    const {
      walletLabel, sourceChain, destChain, bridgeRouter,
      tokenIn, amount, deadlineSeconds = 600,
    } = params;

    const signer = getConnectedSigner(walletLabel, sourceChain);
    const destCfg = getChainConfig(destChain);
    const recipient = params.recipient || signer.address;

    const token = new ethers.Contract(tokenIn, ERC20_ABI, signer);
    const decimals = await token.decimals();
    const amountParsed = ethers.parseUnits(amount, decimals);

    // Approve bridge router
    const currentAllowance = await token.allowance(signer.address, bridgeRouter);
    if (currentAllowance < amountParsed) {
      const approveTx = await token.approve(bridgeRouter, amountParsed);
      await approveTx.wait();
    }

    // Get relayer fee for value field
    const router = new ethers.Contract(bridgeRouter, BRIDGE_ROUTER_ABI, signer);
    const relayerFee = await router.quoteRelayerFee(destCfg.chainId, tokenIn, amountParsed);

    const deadline = Math.floor(Date.now() / 1000) + deadlineSeconds;

    const tx = await router.bridge(
      tokenIn,
      amountParsed,
      destCfg.chainId,
      recipient,
      deadline,
      { value: relayerFee },
    );
    const receipt = await tx.wait();

    return txReceipt('bridge.execute', receipt, sourceChain);
  } catch (err) {
    return failure('bridge.execute', err, {
      sourceChain: opts.sourceChain,
      destChain: opts.destChain,
    });
  }
}

module.exports = { quoteBridge, executeBridge };
