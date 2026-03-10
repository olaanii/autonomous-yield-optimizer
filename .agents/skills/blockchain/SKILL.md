---
name: blockchain
description: Execute and verify on-chain transactions for Ethereum, EVM chains, Solana, TRON, and TON with retry, confirmation tracking, replay/nonce checks, and immutable ledger recording.
---

# Blockchain Layer Agent

## Purpose
Execute settlement transactions from signed WDK payloads and verify finality safely across supported chains.

## Use This Skill When
- A workflow includes a pre-signed transaction payload and needs chain-specific broadcasting.
- The agent must wait for confirmations before marking an action successful.
- You need retry logic, transient error handling, and reorg-aware confirmation polling.
- You must record immutable transaction history for audit and recovery.
- You need nonce/replay protection checks before broadcast.

## Supported Chains
- Ethereum and EVM-compatible chains: Ethereum, Polygon, Arbitrum, Optimism, BSC, Avalanche, Base.
- Non-EVM chains: Solana, TRON, TON.

## Core Responsibilities
1. Validate settlement request and chain selection.
2. Run security checks before broadcast (replay and nonce checks where applicable).
3. Broadcast signed payload using chain-specific provider.
4. Retry transient failures with bounded attempts and circuit-breaker protection.
5. Poll for confirmations using chain-specific defaults.
6. Detect potential reorg conditions and flag in result metadata.
7. Append immutable ledger records for broadcast and confirmation status changes.

## Integration Points
- High-level facade: `blockchain/index.js`
	- `sendTransaction(opts)`
	- `sendAndConfirm(opts)`
	- `waitForConfirmation(opts)`
	- `getProvider(chainKey)`
- MCP settlement adapter: `mcp/settlement.js`
	- `executeSignedSettlement(opts)`
- Agent execution path: `agent/portfolio-monitor.js`
	- Routes any action containing `signedTx` through MCP settlement.
- Immutable ledger: `logs/tx-ledger.jsonl`

## Required Input Shape
For signed-settlement execution, provide:
- `chain`: target chain key.
- `signedTx`: signed payload from WDK SDK.

Optional fields:
- `from`, `to`, `value`, `label`
- `nonce` (EVM nonce integrity checks)
- `txHash` (precomputed hash for replay check)
- `maxRetries`
- `waitForConfirmation`

## Expected Output Shape
- `ok`: boolean success flag.
- `data.txHash`: transaction hash (if broadcast succeeded).
- `data.confirmed`: whether required confirmations were reached.
- `data.confirmations`, `data.blockNumber`
- `data.reorgDetected`: boolean signal for potential reorg.
- `timestamp` and structured action metadata.

## Operational Rules
- Never sign transactions in this skill. Assume WDK already signs.
- Never mutate ledger entries in place. Append status transitions as new records.
- For EVM chains, validate nonce against pending nonce before broadcast.
- Treat confirmation polling errors as transient unless timeout is reached.
- Fail closed for replay risk (`txHash` already seen on same chain).

## Examples

### Example 1: Send + Confirm (Ethereum)
```js
const { executeSignedSettlement } = require('../mcp/settlement');

const res = await executeSignedSettlement({
	chain: 'ethereum',
	signedTx: signedTxFromWdk,
	from: '0xSender',
	to: '0xRouter',
	value: '0',
	label: 'swap',
	nonce: 104,
	waitForConfirmation: true,
	maxRetries: 3,
});
```

### Example 2: Fast Broadcast Without Waiting (Solana)
```js
const res = await executeSignedSettlement({
	chain: 'solana',
	signedTx: base64SerializedTx,
	label: 'rebalance-solana',
	waitForConfirmation: false,
});
```

### Example 3: Agent Action Contract
```js
// Any action with signedTx is automatically settled via MCP settlement.
const action = {
	type: 'bridge',
	chain: 'tron',
	signedTx: tronSignedPayload,
	label: 'bridge-tron-to-eth',
	waitForConfirmation: true,
};
```

## Failure Handling Guidelines
- Broadcast failure: retry up to configured max retries.
- Timeout waiting for confirmation: return `ok: false` with timeout message; keep ledger trail.
- Reorg signal: mark `reorgDetected: true` and continue polling until timeout or finality.
- Unsupported chain: return explicit supported-chain list.

## Verification Checklist
- Transaction hash is returned after broadcast.
- Confirmation status transitions from `broadcast` to `confirmed` or `failed` in ledger.
- Security checks reject replay/non-sensical nonce usage.
- Multi-chain provider routing selects correct implementation.
- Agent action execution accepts both protocol actions and signed-settlement actions.