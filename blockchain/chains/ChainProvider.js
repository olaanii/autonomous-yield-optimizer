/**
 * Abstract base class for all chain providers.
 * Each chain (Ethereum, Solana, TRON, TON, EVM) must implement these methods.
 */
class ChainProvider {
  constructor(chainId, chainName, rpcUrl) {
    if (new.target === ChainProvider) {
      throw new Error('ChainProvider is abstract and cannot be instantiated directly');
    }
    this.chainId = chainId;
    this.chainName = chainName;
    this.rpcUrl = rpcUrl;
    this.connected = false;
  }

  async connect() {
    throw new Error('connect() must be implemented by subclass');
  }

  async disconnect() {
    this.connected = false;
  }

  /**
   * Broadcast a signed transaction to the network.
   * @param {string|Uint8Array} signedTx - The signed transaction payload from WDK SDK.
   * @returns {Promise<{txHash: string, timestamp: number}>}
   */
  async broadcastTransaction(signedTx) {
    throw new Error('broadcastTransaction() must be implemented by subclass');
  }

  /**
   * Check whether a transaction has been confirmed.
   * @param {string} txHash
   * @returns {Promise<{confirmed: boolean, confirmations: number, blockNumber: number|null}>}
   */
  async getTransactionStatus(txHash) {
    throw new Error('getTransactionStatus() must be implemented by subclass');
  }

  /**
   * Get the current nonce for an address (chains that use nonces).
   * @param {string} address
   * @returns {Promise<number>}
   */
  async getNonce(address) {
    throw new Error('getNonce() must be implemented by subclass');
  }

  /**
   * Estimate gas/fees for a transaction.
   * @param {object} txParams
   * @returns {Promise<{gasEstimate: string, gasPriceGwei: string, totalCostNative: string}>}
   */
  async estimateFees(txParams) {
    throw new Error('estimateFees() must be implemented by subclass');
  }

  /**
   * Get the native balance of an address.
   * @param {string} address
   * @returns {Promise<string>} Balance in native units
   */
  async getBalance(address) {
    throw new Error('getBalance() must be implemented by subclass');
  }

  /**
   * Required confirmations before considering a transaction final.
   */
  get requiredConfirmations() {
    return 1;
  }
}

module.exports = { ChainProvider };
