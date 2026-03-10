const axios = require('axios');
const { ChainProvider } = require('./ChainProvider');

/**
 * Provider for the TON (The Open Network) blockchain.
 * Uses TON Center HTTP API v2.
 */
class TonProvider extends ChainProvider {
  constructor(rpcUrl = 'https://toncenter.com/api/v2') {
    super(0, 'TON', rpcUrl);
    this._apiKey = process.env.TONCENTER_API_KEY || '';
  }

  _headers() {
    const h = { 'Content-Type': 'application/json' };
    if (this._apiKey) h['X-API-Key'] = this._apiKey;
    return h;
  }

  async connect() {
    const { data } = await axios.get(`${this.rpcUrl}/getMasterchainInfo`, {
      headers: this._headers(),
      timeout: 15000,
    });
    if (!data?.ok) {
      throw new Error(`TON RPC health check failed: ${JSON.stringify(data)}`);
    }
    this.connected = true;
    return { chainId: this.chainId, chainName: this.chainName };
  }

  /**
   * Broadcast a signed BOC (Bag of Cells) to the TON network.
   * @param {string} signedTx - Base64-encoded BOC from WDK SDK.
   */
  async broadcastTransaction(signedTx) {
    this._ensureConnected();
    const { data } = await axios.post(
      `${this.rpcUrl}/sendBoc`,
      { boc: signedTx },
      { headers: this._headers(), timeout: 30000 },
    );
    if (!data?.ok) {
      throw new Error(`TON broadcast failed: ${data?.error || JSON.stringify(data)}`);
    }
    // TON doesn't return a tx hash from sendBoc directly; compute from the BOC hash
    const txHash = data.result?.hash || this._computeBocHash(signedTx);
    return {
      txHash,
      timestamp: Date.now(),
    };
  }

  async getTransactionStatus(txHash) {
    this._ensureConnected();
    // TON transactions are identified by (address, lt, hash).
    // For simplified lookup, we query by message hash.
    try {
      const { data } = await axios.get(`${this.rpcUrl}/getTransactions`, {
        params: { hash: txHash, limit: 1 },
        headers: this._headers(),
        timeout: 15000,
      });
      if (!data?.ok || !data.result?.length) {
        return { confirmed: false, confirmations: 0, blockNumber: null };
      }
      const tx = data.result[0];
      // TON has near-instant finality after the block is produced
      return {
        confirmed: true,
        confirmations: 1,
        blockNumber: tx.block_id?.seqno ?? null,
      };
    } catch {
      return { confirmed: false, confirmations: 0, blockNumber: null };
    }
  }

  async getNonce(address) {
    this._ensureConnected();
    // TON uses seqno (sequence number) for replay protection on wallets
    try {
      const { data } = await axios.get(`${this.rpcUrl}/getWalletInformation`, {
        params: { address },
        headers: this._headers(),
        timeout: 15000,
      });
      return data?.result?.seqno ?? 0;
    } catch {
      return 0;
    }
  }

  async estimateFees(txParams) {
    this._ensureConnected();
    // TON fees are very low; estimate ~0.01 TON for a standard transfer
    const estimatedNanoton = txParams?.estimatedFee ?? 10_000_000; // 0.01 TON
    return {
      gasEstimate: '1',
      gasPriceGwei: '0',
      totalCostNative: (estimatedNanoton / 1e9).toFixed(9),
    };
  }

  async getBalance(address) {
    this._ensureConnected();
    const { data } = await axios.get(`${this.rpcUrl}/getAddressBalance`, {
      params: { address },
      headers: this._headers(),
      timeout: 15000,
    });
    if (!data?.ok) {
      throw new Error(`TON getBalance failed: ${data?.error || 'unknown'}`);
    }
    const nanotons = BigInt(data.result || '0');
    return (Number(nanotons) / 1e9).toFixed(9);
  }

  get requiredConfirmations() {
    return 1; // TON finality is achieved once block is committed by validators
  }

  /**
   * Derive a deterministic hash from the BOC for tracking purposes.
   * In production, the WDK SDK should provide the message hash.
   */
  _computeBocHash(boc) {
    // Simple hash of base64 content for identification only
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(boc).digest('hex');
  }

  _ensureConnected() {
    if (!this.connected) {
      throw new Error('TON provider not connected. Call connect() first.');
    }
  }
}

module.exports = { TonProvider };
