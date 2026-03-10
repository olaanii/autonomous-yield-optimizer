/**
 * MCP Toolkit — unified entry point.
 *
 * Re-exports every MCP module so the agent layer (and OpenClaw) can import
 * the full DeFi toolkit from a single require:
 *
 *   const mcp = require('../mcp');
 *   await mcp.wallet.getBalance('main', 'ethereum');
 */

const wallet   = require('./wallet');
const swap     = require('./swap');
const lending  = require('./lending');
const bridge   = require('./bridge');
const yield_   = require('./yield');
const settlement = require('./settlement');
const chains   = require('./chains');
const validate = require('./validate');
const response = require('./response');

module.exports = {
  wallet,
  swap,
  lending,
  bridge,
  settlement,
  yield: yield_,
  chains,
  validate,
  response,
};
