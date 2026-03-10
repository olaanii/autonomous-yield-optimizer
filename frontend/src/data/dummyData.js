// Dummy data for the Autonomous Cross-Chain Yield Optimizer MVP

export const CHAINS = ["Ethereum", "Polygon", "Arbitrum", "Optimism", "Solana"];

export const SUPPORTED_ASSETS = ["USDC", "USDT", "ETH", "WBTC", "DAI", "SOL"];

export const initialWalletBalances = [
  { chain: "Ethereum", asset: "USDC", balance: 12500.0, usdValue: 12500.0 },
  { chain: "Ethereum", asset: "ETH", balance: 3.25, usdValue: 9750.0 },
  { chain: "Ethereum", asset: "WBTC", balance: 0.15, usdValue: 6300.0 },
  { chain: "Polygon", asset: "USDC", balance: 8200.0, usdValue: 8200.0 },
  { chain: "Polygon", asset: "DAI", balance: 3100.0, usdValue: 3100.0 },
  { chain: "Arbitrum", asset: "USDC", balance: 5600.0, usdValue: 5600.0 },
  { chain: "Arbitrum", asset: "ETH", balance: 1.8, usdValue: 5400.0 },
  { chain: "Optimism", asset: "USDC", balance: 4200.0, usdValue: 4200.0 },
  { chain: "Solana", asset: "SOL", balance: 120, usdValue: 4800.0 },
  { chain: "Solana", asset: "USDC", balance: 2600.0, usdValue: 2600.0 },
];

export const initialYieldOpportunities = [
  { id: 1, protocol: "Aave V3", chain: "Ethereum", asset: "USDC", apy: 8.42, tvl: "1.2B", risk: "low" },
  { id: 2, protocol: "Compound", chain: "Ethereum", asset: "ETH", apy: 5.18, tvl: "890M", risk: "low" },
  { id: 3, protocol: "Curve", chain: "Polygon", asset: "USDC", apy: 12.65, tvl: "430M", risk: "medium" },
  { id: 4, protocol: "GMX", chain: "Arbitrum", asset: "USDC", apy: 18.3, tvl: "280M", risk: "medium" },
  { id: 5, protocol: "Yearn", chain: "Ethereum", asset: "DAI", apy: 7.92, tvl: "560M", risk: "low" },
  { id: 6, protocol: "Beefy", chain: "Optimism", asset: "USDC", apy: 14.1, tvl: "95M", risk: "medium" },
  { id: 7, protocol: "Marinade", chain: "Solana", asset: "SOL", apy: 6.85, tvl: "1.5B", risk: "low" },
  { id: 8, protocol: "Raydium", chain: "Solana", asset: "USDC", apy: 22.4, tvl: "120M", risk: "high" },
  { id: 9, protocol: "Velodrome", chain: "Optimism", asset: "USDC", apy: 16.8, tvl: "210M", risk: "medium" },
  { id: 10, protocol: "Stargate", chain: "Arbitrum", asset: "USDC", apy: 9.6, tvl: "340M", risk: "low" },
];

export const initialTransactionLogs = [
  {
    id: "tx-001",
    timestamp: "2026-03-10T08:12:34Z",
    type: "rebalance",
    status: "confirmed",
    chain: "Ethereum",
    protocol: "Aave V3",
    asset: "USDC",
    amount: 2500,
    txHash: "0xabc1...def1",
    gasFee: 4.82,
    description: "Deposited 2,500 USDC into Aave V3 on Ethereum",
  },
  {
    id: "tx-002",
    timestamp: "2026-03-10T07:45:10Z",
    type: "bridge",
    status: "confirmed",
    chain: "Polygon → Arbitrum",
    protocol: "Stargate",
    asset: "USDC",
    amount: 1800,
    txHash: "0xabc2...def2",
    gasFee: 1.23,
    description: "Bridged 1,800 USDC from Polygon to Arbitrum via Stargate",
  },
  {
    id: "tx-003",
    timestamp: "2026-03-10T06:30:55Z",
    type: "withdraw",
    status: "confirmed",
    chain: "Optimism",
    protocol: "Beefy",
    asset: "USDC",
    amount: 3200,
    txHash: "0xabc3...def3",
    gasFee: 0.45,
    description: "Withdrew 3,200 USDC from Beefy on Optimism (APY dropped below threshold)",
  },
  {
    id: "tx-004",
    timestamp: "2026-03-10T05:15:22Z",
    type: "rebalance",
    status: "confirmed",
    chain: "Arbitrum",
    protocol: "GMX",
    asset: "USDC",
    amount: 5600,
    txHash: "0xabc4...def4",
    gasFee: 0.32,
    description: "Deposited 5,600 USDC into GMX on Arbitrum",
  },
  {
    id: "tx-005",
    timestamp: "2026-03-10T04:00:11Z",
    type: "swap",
    status: "confirmed",
    chain: "Ethereum",
    protocol: "Uniswap V3",
    asset: "ETH → USDC",
    amount: 1.5,
    txHash: "0xabc5...def5",
    gasFee: 8.15,
    description: "Swapped 1.5 ETH for 4,500 USDC on Uniswap V3",
  },
  {
    id: "tx-006",
    timestamp: "2026-03-09T22:30:00Z",
    type: "rebalance",
    status: "failed",
    chain: "Solana",
    protocol: "Raydium",
    asset: "USDC",
    amount: 2600,
    txHash: "0xabc6...def6",
    gasFee: 0.01,
    description: "Failed to deposit into Raydium — slippage exceeded tolerance",
  },
];

export const initialAgentEvents = [
  { id: 1, timestamp: "2026-03-10T08:12:00Z", type: "decision", message: "Agent detected higher APY on Aave V3 (8.42%). Initiating rebalance." },
  { id: 2, timestamp: "2026-03-10T07:44:00Z", type: "bridge", message: "Bridging 1,800 USDC Polygon→Arbitrum for GMX opportunity." },
  { id: 3, timestamp: "2026-03-10T06:30:00Z", type: "withdraw", message: "Beefy APY dropped to 3.2% — below 5% threshold. Withdrawing." },
  { id: 4, timestamp: "2026-03-10T05:15:00Z", type: "decision", message: "GMX on Arbitrum offering 18.3% APY — risk: medium, within tolerance." },
  { id: 5, timestamp: "2026-03-10T04:00:00Z", type: "swap", message: "ETH overweight at 22%. Swapping 1.5 ETH to USDC for yield allocation." },
  { id: 6, timestamp: "2026-03-09T22:30:00Z", type: "error", message: "Raydium deposit failed: slippage too high. Will retry next cycle." },
  { id: 7, timestamp: "2026-03-09T22:00:00Z", type: "scan", message: "Scanning 10 protocols across 5 chains for optimal yields..." },
];

export const defaultSettings = {
  maxRiskLevel: "medium",       // low | medium | high
  minApyThreshold: 5.0,         // minimum APY to consider (%)
  maxGasPerTx: 15.0,            // max gas fee per transaction (USD)
  rebalanceInterval: 10,        // seconds between rebalance checks
  preferredAssets: ["USDC", "ETH", "SOL"],
  enabledChains: ["Ethereum", "Polygon", "Arbitrum", "Optimism", "Solana"],
  slippageTolerance: 0.5,       // percent
  autoRebalance: true,
};
