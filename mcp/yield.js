/**
 * Yield aggregation module — fetches DeFi yield opportunities across chains
 * and protocols, returning structured data for the decision engine.
 *
 * Data sources (in order of priority):
 *   1. DeFiLlama yields API (free, no key required)
 *   2. Static fallback pool list when API is unavailable
 */

const axios = require('axios');
const { listChains } = require('./chains');
const { success, failure } = require('./response');

const DEFILLAMA_YIELDS_URL = 'https://yields.llama.fi/pools';

/**
 * Known protocol-to-chain mappings for filtering DeFiLlama data.
 * Keys match our chain registry; values are what DeFiLlama uses.
 */
const CHAIN_MAP = {
  ethereum: 'Ethereum',
  polygon: 'Polygon',
  arbitrum: 'Arbitrum',
  optimism: 'Optimism',
  bsc: 'BSC',
  avalanche: 'Avalanche',
  base: 'Base',
};

/** Minimum TVL (USD) to consider a pool trustworthy. */
const MIN_TVL = 500_000;

/** Stablecoins we actively track for lending / LP yields. */
const TRACKED_ASSETS = ['USDC', 'USDT', 'DAI', 'WETH', 'ETH', 'WBTC'];

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Fetch yield opportunities for all active chains.
 * @param {object} [opts]
 * @param {string[]} [opts.chains]   - Chain keys to query (default: all)
 * @param {string[]} [opts.assets]   - Asset symbols to include (default: TRACKED_ASSETS)
 * @param {number}   [opts.minTvl]   - Minimum TVL filter (default: MIN_TVL)
 * @param {number}   [opts.limit]    - Max results to return (default: 30)
 * @returns {{ ok, action, data: Array<YieldEntry> }}
 */
async function fetchYields(opts = {}) {
  const {
    chains = Object.keys(CHAIN_MAP),
    assets = TRACKED_ASSETS,
    minTvl = MIN_TVL,
    limit = 30,
  } = opts;

  if (process.env.MCP_YIELD_STATIC === 'true') {
    return success('yield.fetch', getStaticFallback(chains, assets).slice(0, limit), { source: 'static-env' });
  }

  try {
    const raw = await fetchFromDefiLlama();
    const filtered = filterAndRank(raw, { chains, assets, minTvl, limit });
    return success('yield.fetch', filtered);
  } catch (err) {
    // Fall back to a static pool list so the agent never runs blind.
    const fallback = getStaticFallback(chains, assets);
    return success('yield.fetch', fallback, { source: 'fallback', error: err.message });
  }
}

/**
 * Convenience helper — returns a single best yield entry (backward-compat).
 */
async function getBestYield(opts = {}) {
  const res = await fetchYields({ ...opts, limit: 1 });
  if (res.ok && res.data.length > 0) return res.data[0];
  // absolute fallback
  return { chain: 'ethereum', asset: 'USDC', protocol: 'aave-v3', apy: 4, riskScore: 3, type: 'lending', tvl: 1_000_000 };
}

/**
 * Return yield data for a specific pool / protocol.
 * @param {string} poolId - DeFiLlama pool UUID or "<protocol>-<chain>-<asset>" slug
 */
async function getPoolDetail(poolId) {
  try {
    const { data } = await axios.get(`https://yields.llama.fi/chart/${encodeURIComponent(poolId)}`, { timeout: 10_000 });
    const recent = (data.data || []).slice(-30); // last 30 days
    return success('yield.poolDetail', {
      poolId,
      history: recent.map((d) => ({ date: d.timestamp, apy: d.apy, tvlUsd: d.tvlUsd })),
    });
  } catch (err) {
    return failure('yield.poolDetail', err, { poolId });
  }
}

// ── Internal helpers ────────────────────────────────────────────────────────

async function fetchFromDefiLlama() {
  const { data } = await axios.get(DEFILLAMA_YIELDS_URL, { timeout: 15_000 });
  return data.data || [];
}

function filterAndRank(pools, { chains, assets, minTvl, limit }) {
  const chainSet = new Set(chains.map((c) => CHAIN_MAP[c]?.toLowerCase()).filter(Boolean));
  const assetSet = new Set(assets.map((a) => a.toUpperCase()));

  return pools
    .filter((p) => {
      if (!chainSet.has((p.chain || '').toLowerCase())) return false;
      if ((p.tvlUsd || 0) < minTvl) return false;
      // Accept pool if any tracked asset appears in the symbol
      const sym = (p.symbol || '').toUpperCase();
      return [...assetSet].some((a) => sym.includes(a));
    })
    .sort((a, b) => (b.apy || 0) - (a.apy || 0))
    .slice(0, limit)
    .map(normalize);
}

function normalize(pool) {
  const chainKey = Object.entries(CHAIN_MAP).find(
    ([, v]) => v.toLowerCase() === (pool.chain || '').toLowerCase(),
  );
  return {
    chain: chainKey ? chainKey[0] : (pool.chain || '').toLowerCase(),
    asset: pool.symbol || 'UNKNOWN',
    protocol: pool.project || 'unknown',
    apy: round(pool.apy || 0),
    apyBase: round(pool.apyBase || 0),
    apyReward: round(pool.apyReward || 0),
    riskScore: estimateRisk(pool),
    type: guessType(pool),
    tvl: pool.tvlUsd || 0,
    poolId: pool.pool || null,
    ilRisk: pool.ilRisk === 'yes',
  };
}

function estimateRisk(pool) {
  let score = 2; // baseline
  const apy = pool.apy || 0;
  if (apy > 30) score += 3;
  else if (apy > 15) score += 2;
  else if (apy > 8) score += 1;
  if ((pool.tvlUsd || 0) < 2_000_000) score += 1;
  if (pool.ilRisk === 'yes') score += 1;
  if ((pool.exposure || '').toLowerCase().includes('multi')) score += 1;
  return Math.min(score, 10);
}

function guessType(pool) {
  const proj = (pool.project || '').toLowerCase();
  if (proj.includes('aave') || proj.includes('compound') || proj.includes('morpho')) return 'lending';
  if (proj.includes('lido') || proj.includes('rocket') || proj.includes('steth')) return 'staking';
  if (proj.includes('curve') || proj.includes('uniswap') || proj.includes('sushi')) return 'lp';
  return 'lending';
}

function round(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Static fallback pool list — used when DeFiLlama is unreachable.
 */
function getStaticFallback(chains, assets) {
  const pools = [
    { chain: 'ethereum', asset: 'USDC', protocol: 'aave-v3', apy: 4.2, riskScore: 2, type: 'lending', tvl: 2_000_000_000 },
    { chain: 'ethereum', asset: 'USDT', protocol: 'aave-v3', apy: 3.8, riskScore: 2, type: 'lending', tvl: 1_500_000_000 },
    { chain: 'ethereum', asset: 'DAI', protocol: 'compound-v3', apy: 3.5, riskScore: 3, type: 'lending', tvl: 800_000_000 },
    { chain: 'ethereum', asset: 'WETH', protocol: 'lido', apy: 3.4, riskScore: 2, type: 'staking', tvl: 15_000_000_000 },
    { chain: 'arbitrum', asset: 'USDC', protocol: 'aave-v3', apy: 5.1, riskScore: 3, type: 'lending', tvl: 500_000_000 },
    { chain: 'polygon', asset: 'USDC', protocol: 'aave-v3', apy: 4.8, riskScore: 3, type: 'lending', tvl: 400_000_000 },
    { chain: 'base', asset: 'USDC', protocol: 'compound-v3', apy: 5.5, riskScore: 3, type: 'lending', tvl: 200_000_000 },
    { chain: 'optimism', asset: 'USDC', protocol: 'aave-v3', apy: 4.9, riskScore: 3, type: 'lending', tvl: 300_000_000 },
    { chain: 'bsc', asset: 'USDT', protocol: 'venus', apy: 6.1, riskScore: 5, type: 'lending', tvl: 600_000_000 },
    { chain: 'avalanche', asset: 'USDC', protocol: 'aave-v3', apy: 4.3, riskScore: 3, type: 'lending', tvl: 250_000_000 },
  ];
  const chainSet = new Set(chains);
  const assetSet = new Set(assets.map((a) => a.toUpperCase()));
  return pools.filter((p) => chainSet.has(p.chain) && assetSet.has(p.asset.toUpperCase()));
}

module.exports = { fetchYields, getBestYield, getPoolDetail };