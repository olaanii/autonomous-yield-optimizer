const axios = require('axios');
const { ChainProvider } = require('./ChainProvider');

/**
 * Provider for the TRON blockchain.
 * Uses TRON's HTTP Full Node API.
 */
class TronProvider extends ChainProvider {
  constructor(rpcUrl = 'https://api.trongrid.io') {
    super(728126428, 'TRON', rpcUrl);
    this._apiKey = process.env.TRONGRID_API_KEY || '';
  }

  _headers() {
    const h = { 'Content-Type': 'application/json' };
    if (this._apiKey) h['TRON-PRO-API-KEY'] = this._apiKey;
    return h;
  }

  async connect() {
    const { data } = await axios.get(`${this.rpcUrl}/wallet/getnowblock`, {
      headers: this._headers(),
      timeout: 15000,
    });
    if (!data?.blockID) {
      throw new Error('TRON RPC health check failed: no block returned');
    }
    this.connected = true;
    return { chainId: this.chainId, chainName: this.chainName };
  }

  /**
   * Broadcast a signed transaction to the TRON network.
   * @param {object|string} signedTx - Signed transaction object from WDK SDK (or JSON string).
   */
  async broadcastTransaction(signedTx) {
    this._ensureConnected();
    const payload = typeof signedTx === 'string' ? JSON.parse(signedTx) : signedTx;
    const { data } = await axios.post(
      `${this.rpcUrl}/wallet/broadcasttransaction`,
      payload,
      { headers: this._headers(), timeout: 30000 },
    );
    if (!data.result) {
      throw new Error(`TRON broadcast failed: ${data.message || JSON.stringify(data)}`);
    }
    return {
      txHash: data.txid || payload.txID,
      timestamp: Date.now(),
    };
  }

  async getTransactionStatus(txHash) {
    this._ensureConnected();
    const { data } = await axios.post(
      `${this.rpcUrl}/wallet/gettransactioninfobyid`,
      { value: txHash },
      { headers: this._headers(), timeout: 15000 },
    );
    if (!data || !data.blockNumber) {
      return { confirmed: false, confirmations: 0, blockNumber: null };
    }
    // Get current block for confirmation count
    const { data: nowBlock } = await axios.get(`${this.rpcUrl}/wallet/getnowblock`, {
      headers: this._headers(),
      timeout: 15000,
    });
    const currentBlock = nowBlock?.block_header?.raw_data?.number || 0;
    const confirmations = currentBlock - data.blockNumber + 1;
    return {
      confirmed: confirmations >= this.requiredConfirmations,
      confirmations,
      blockNumber: data.blockNumber,
    };
  }

  async getNonce(_address) {
    // TRON doesn't use sequential nonces; transactions are uniquely identified by their hash
    return 0;
  }

  async estimateFees(txParams) {
    this._ensureConnected();
    // TRON uses bandwidth/energy model; base transfer costs ~270 bandwidth
    const bandwidthCost = txParams?.bandwidthCost ?? 270;
    const energyCost = txParams?.energyCost ?? 0;
    // 1 TRX = 1,000,000 SUN
    const baseFee = bandwidthCost * 1000; // SUN
    const totalSun = baseFee + energyCost;
    return {
      gasEstimate: bandwidthCost.toString(),
      gasPriceGwei: '0', // N/A for TRON
      totalCostNative: (totalSun / 1e6).toFixed(6),
    };
  }

  async getBalance(address) {
    this._ensureConnected();
    const { data } = await axios.post(
      `${this.rpcUrl}/wallet/getaccount`,
      { address, visible: true },
      { headers: this._headers(), timeout: 15000 },
    );
    const balanceSun = data?.balance ?? 0;
    return (balanceSun / 1e6).toFixed(6);
  }

  get requiredConfirmations() {
    return 19; // TRON uses 19 SR confirmations for finality
  }

  _ensureConnected() {
    if (!this.connected) {
      throw new Error('TRON provider not connected. Call connect() first.');
    }
  }
}

module.exports = { TronProvider };
