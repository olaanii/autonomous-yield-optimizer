const axios = require('axios');
const { ChainProvider } = require('./ChainProvider');

/**
 * Provider for the Solana blockchain.
 * Uses JSON-RPC API since Solana has a different transaction model than EVM chains.
 */
class SolanaProvider extends ChainProvider {
  constructor(rpcUrl = 'https://api.mainnet-beta.solana.com') {
    super(0, 'Solana', rpcUrl);
    this._requestId = 0;
  }

  async connect() {
    const result = await this._rpc('getHealth');
    if (result !== 'ok') {
      throw new Error(`Solana RPC health check failed: ${result}`);
    }
    this.connected = true;
    return { chainId: this.chainId, chainName: this.chainName };
  }

  async broadcastTransaction(signedTx) {
    this._ensureConnected();
    // signedTx should be a base64-encoded serialized transaction from WDK SDK
    const txHash = await this._rpc('sendTransaction', [
      signedTx,
      { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' },
    ]);
    return { txHash, timestamp: Date.now() };
  }

  async getTransactionStatus(txHash) {
    this._ensureConnected();
    const result = await this._rpc('getSignatureStatuses', [[txHash]], {
      searchTransactionHistory: true,
    });
    const status = result?.value?.[0];
    if (!status) {
      return { confirmed: false, confirmations: 0, blockNumber: null };
    }
    if (status.err) {
      throw new Error(`Solana transaction failed: ${JSON.stringify(status.err)}`);
    }
    const confirmations = status.confirmations ?? 0;
    const isFinalized = status.confirmationStatus === 'finalized';
    return {
      confirmed: isFinalized || confirmations >= this.requiredConfirmations,
      confirmations,
      blockNumber: status.slot ?? null,
    };
  }

  async getNonce(_address) {
    // Solana uses recent blockhash instead of nonces for replay protection
    this._ensureConnected();
    const result = await this._rpc('getLatestBlockhash', [{ commitment: 'finalized' }]);
    return result?.value?.lastValidBlockHeight ?? 0;
  }

  async estimateFees(txParams) {
    this._ensureConnected();
    // Solana fees are mostly fixed at 5000 lamports per signature
    const baseFee = 5000;
    const sigCount = txParams?.signatureCount ?? 1;
    const totalLamports = baseFee * sigCount;
    return {
      gasEstimate: sigCount.toString(),
      gasPriceGwei: (baseFee / 1e9).toFixed(9), // In SOL per signature
      totalCostNative: (totalLamports / 1e9).toFixed(9),
    };
  }

  async getBalance(address) {
    this._ensureConnected();
    const lamports = await this._rpc('getBalance', [address, { commitment: 'confirmed' }]);
    return ((lamports?.value ?? 0) / 1e9).toFixed(9);
  }

  get requiredConfirmations() {
    return 31; // Solana finalized commitment ≈ 31 confirmations
  }

  async _rpc(method, params = []) {
    this._requestId += 1;
    const { data } = await axios.post(
      this.rpcUrl,
      { jsonrpc: '2.0', id: this._requestId, method, params },
      { headers: { 'Content-Type': 'application/json' }, timeout: 30000 }
    );
    if (data.error) {
      throw new Error(`Solana RPC error [${method}]: ${JSON.stringify(data.error)}`);
    }
    return data.result;
  }

  _ensureConnected() {
    if (!this.connected) {
      throw new Error('Solana provider not connected. Call connect() first.');
    }
  }
}

module.exports = { SolanaProvider };
