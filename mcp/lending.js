/**
 * Lending module — supply, withdraw, borrow, and repay through Aave-V3-style pools.
 * Validates parameters, builds the transaction, signs, and broadcasts.
 */

const { ethers } = require('ethers');
const { getConnectedSigner } = require('./wallet');
const { validateLend, applyDefaults } = require('./validate');
const { success, failure, txReceipt } = require('./response');

function isSimulation() {
  return process.env.MCP_SIMULATION === 'true';
}

// Minimal Aave V3 Pool ABI
const POOL_ABI = [
  'function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode) external',
  'function withdraw(address asset, uint256 amount, address to) external returns (uint256)',
  'function borrow(address asset, uint256 amount, uint256 interestRateMode, uint16 referralCode, address onBehalfOf) external',
  'function repay(address asset, uint256 amount, uint256 interestRateMode, address onBehalfOf) external returns (uint256)',
  'function getUserAccountData(address user) external view returns (uint256 totalCollateralBase, uint256 totalDebtBase, uint256 availableBorrowsBase, uint256 currentLiquidationThreshold, uint256 ltv, uint256 healthFactor)',
];

const ERC20_ABI = [
  'function approve(address spender, uint256 amount) external returns (bool)',
  'function allowance(address owner, address spender) external view returns (uint256)',
  'function decimals() external view returns (uint8)',
];

/**
 * Get user account data from the lending pool.
 */
async function getAccountData({ walletLabel, chain, poolAddress }) {
  try {
    const signer = getConnectedSigner(walletLabel, chain);
    const pool = new ethers.Contract(poolAddress, POOL_ABI, signer);
    const data = await pool.getUserAccountData(signer.address);

    return success('lending.accountData', {
      chain,
      totalCollateralUSD: ethers.formatUnits(data.totalCollateralBase, 8),
      totalDebtUSD: ethers.formatUnits(data.totalDebtBase, 8),
      availableBorrowsUSD: ethers.formatUnits(data.availableBorrowsBase, 8),
      healthFactor: ethers.formatUnits(data.healthFactor, 18),
    });
  } catch (err) {
    return failure('lending.accountData', err, { chain });
  }
}

/**
 * Execute a lending pool action (supply, withdraw, borrow, repay).
 * @param {object} opts
 * @param {string} opts.walletLabel
 * @param {string} opts.chain
 * @param {string} opts.poolAddress - Lending pool contract address
 * @param {string} opts.token       - ERC-20 asset address
 * @param {string} opts.amount      - Human-readable amount
 * @param {'supply'|'withdraw'|'borrow'|'repay'} opts.action
 * @param {number} [opts.interestRateMode=2] - 1 = stable, 2 = variable
 */
async function executeLend(opts) {
  const validation = validateLend(opts);
  if (!validation.valid) {
    return failure('lending.execute', `Validation failed: ${validation.errors.join('; ')}`, { chain: opts.chain });
  }

  try {
    if (isSimulation()) {
      const fake = {
        hash: `0xlend${Math.random().toString(16).slice(2).padEnd(60, '0').slice(0, 60)}`,
        blockNumber: Math.floor(Date.now() / 1000),
        gasUsed: BigInt(190000),
        status: 1,
      };
      return txReceipt('lending.execute', fake, opts.chain);
    }

    const {
      walletLabel, chain, poolAddress, token, amount,
      action, interestRateMode = 2,
    } = opts;

    const signer = getConnectedSigner(walletLabel, chain);
    const erc20 = new ethers.Contract(token, ERC20_ABI, signer);
    const decimals = await erc20.decimals();
    const parsedAmount = ethers.parseUnits(amount, decimals);
    const pool = new ethers.Contract(poolAddress, POOL_ABI, signer);

    // Approve pool for supply/repay
    if (action === 'supply' || action === 'repay') {
      const currentAllowance = await erc20.allowance(signer.address, poolAddress);
      if (currentAllowance < parsedAmount) {
        const approveTx = await erc20.approve(poolAddress, parsedAmount);
        await approveTx.wait();
      }
    }

    let tx;
    switch (action) {
      case 'supply':
        tx = await pool.supply(token, parsedAmount, signer.address, 0);
        break;
      case 'withdraw':
        tx = await pool.withdraw(token, parsedAmount, signer.address);
        break;
      case 'borrow':
        tx = await pool.borrow(token, parsedAmount, interestRateMode, 0, signer.address);
        break;
      case 'repay':
        tx = await pool.repay(token, parsedAmount, interestRateMode, signer.address);
        break;
    }

    const receipt = await tx.wait();
    return txReceipt('lending.execute', receipt, chain);
  } catch (err) {
    return failure('lending.execute', err, { chain: opts.chain, action: opts.action });
  }
}

module.exports = { getAccountData, executeLend };
