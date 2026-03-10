/**
 * Swap module — execute token swaps through a DEX router.
 * Validates parameters, builds the transaction, signs, and broadcasts.
 */

const { ethers } = require('ethers');
const { getConnectedSigner } = require('./wallet');
const { validateSwap, applyDefaults } = require('./validate');
const { success, failure, txReceipt } = require('./response');
const { getChainConfig } = require('./chains');

function isSimulation() {
  return process.env.MCP_SIMULATION === 'true';
}

// Minimal Uniswap V2 Router ABI (swapExactTokensForTokens)
const ROUTER_ABI = [
  'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
  'function getAmountsOut(uint amountIn, address[] calldata path) external view returns (uint[] memory amounts)',
];

// ERC-20 minimal ABI
const ERC20_ABI = [
  'function approve(address spender, uint256 amount) external returns (bool)',
  'function allowance(address owner, address spender) external view returns (uint256)',
  'function decimals() external view returns (uint8)',
  'function balanceOf(address owner) external view returns (uint256)',
];

/**
 * Get a quote for a swap without executing.
 * @param {object} opts
 * @param {string} opts.walletLabel
 * @param {string} opts.chain
 * @param {string} opts.routerAddress - DEX router contract
 * @param {string} opts.tokenIn
 * @param {string} opts.tokenOut
 * @param {string} opts.amount - Human-readable amount of tokenIn
 */
async function quoteSwap({ walletLabel, chain, routerAddress, tokenIn, tokenOut, amount }) {
  try {
    const signer = getConnectedSigner(walletLabel, chain);
    const tokenInContract = new ethers.Contract(tokenIn, ERC20_ABI, signer);
    const decimals = await tokenInContract.decimals();
    const amountIn = ethers.parseUnits(amount, decimals);

    const router = new ethers.Contract(routerAddress, ROUTER_ABI, signer);
    const amounts = await router.getAmountsOut(amountIn, [tokenIn, tokenOut]);
    const amountOut = amounts[1];

    return success('swap.quote', {
      chain,
      tokenIn,
      tokenOut,
      amountIn: amount,
      estimatedOut: ethers.formatUnits(amountOut, decimals),
    });
  } catch (err) {
    return failure('swap.quote', err, { chain, tokenIn, tokenOut });
  }
}

/**
 * Execute a token swap.
 * @param {object} opts
 * @param {string} opts.walletLabel
 * @param {string} opts.chain
 * @param {string} opts.routerAddress
 * @param {string} opts.tokenIn
 * @param {string} opts.tokenOut
 * @param {string} opts.amount
 * @param {number} [opts.slippageBps]
 * @param {number} [opts.deadlineSeconds=300]
 */
async function executeSwap(opts) {
  const params = applyDefaults(opts);
  const validation = validateSwap(params);
  if (!validation.valid) {
    return failure('swap.execute', `Validation failed: ${validation.errors.join('; ')}`, { chain: params.chain });
  }

  try {
    if (isSimulation()) {
      const fake = {
        hash: `0xswap${Math.random().toString(16).slice(2).padEnd(60, '0').slice(0, 60)}`,
        blockNumber: Math.floor(Date.now() / 1000),
        gasUsed: BigInt(210000),
        status: 1,
      };
      return txReceipt('swap.execute', fake, opts.chain);
    }

    const {
      walletLabel, chain, routerAddress,
      tokenIn, tokenOut, amount,
      slippageBps, deadlineSeconds = 300,
    } = params;

    const signer = getConnectedSigner(walletLabel, chain);
    const tokenInContract = new ethers.Contract(tokenIn, ERC20_ABI, signer);
    const decimals = await tokenInContract.decimals();
    const amountIn = ethers.parseUnits(amount, decimals);

    // Ensure allowance
    const currentAllowance = await tokenInContract.allowance(signer.address, routerAddress);
    if (currentAllowance < amountIn) {
      const approveTx = await tokenInContract.approve(routerAddress, amountIn);
      await approveTx.wait();
    }

    // Get expected output
    const router = new ethers.Contract(routerAddress, ROUTER_ABI, signer);
    const amounts = await router.getAmountsOut(amountIn, [tokenIn, tokenOut]);
    const expectedOut = amounts[1];
    // Apply slippage tolerance
    const minOut = expectedOut * BigInt(10000 - slippageBps) / BigInt(10000);

    const deadline = Math.floor(Date.now() / 1000) + deadlineSeconds;

    const tx = await router.swapExactTokensForTokens(
      amountIn,
      minOut,
      [tokenIn, tokenOut],
      signer.address,
      deadline,
    );
    const receipt = await tx.wait();

    return txReceipt('swap.execute', receipt, chain);
  } catch (err) {
    return failure('swap.execute', err, { chain: opts.chain });
  }
}

module.exports = { quoteSwap, executeSwap };
