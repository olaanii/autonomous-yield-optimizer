const { ethers } = require('ethers');
const { ChainProvider } = require('./ChainProvider');

/**
 * Provider for Ethereum and EVM-compatible chains (Polygon, Arbitrum, BSC, etc.).
 */
class EthereumProvider extends ChainProvider {
  constructor(chainId, chainName, rpcUrl) {
    super(chainId, chainName, rpcUrl);
    this.provider = null;
  }

  async connect() {
    this.provider = new ethers.JsonRpcProvider(this.rpcUrl);
    const network = await this.provider.getNetwork();
    if (Number(network.chainId) !== this.chainId) {
      throw new Error(
        `Chain ID mismatch: expected ${this.chainId}, got ${network.chainId}`
      );
    }
    this.connected = true;
    return { chainId: this.chainId, chainName: this.chainName };
  }

  async disconnect() {
    if (this.provider && typeof this.provider.destroy === 'function') {
      this.provider.destroy();
    }
    this.provider = null;
    await super.disconnect();
  }

  async broadcastTransaction(signedTx) {
    this._ensureConnected();
    const txResponse = await this.provider.broadcastTransaction(signedTx);
    return {
      txHash: txResponse.hash,
      timestamp: Date.now(),
    };
  }

  async getTransactionStatus(txHash) {
    this._ensureConnected();
    const receipt = await this.provider.getTransactionReceipt(txHash);
    if (!receipt) {
      return { confirmed: false, confirmations: 0, blockNumber: null };
    }
    const currentBlock = await this.provider.getBlockNumber();
    const confirmations = currentBlock - receipt.blockNumber + 1;
    return {
      confirmed: confirmations >= this.requiredConfirmations,
      confirmations,
      blockNumber: receipt.blockNumber,
    };
  }

  async getNonce(address) {
    this._ensureConnected();
    return this.provider.getTransactionCount(address, 'pending');
  }

  async estimateFees(txParams) {
    this._ensureConnected();
    const feeData = await this.provider.getFeeData();
    const gasEstimate = await this.provider.estimateGas(txParams);
    const gasPriceWei = feeData.gasPrice ?? feeData.maxFeePerGas ?? 0n;
    const totalCostWei = gasEstimate * gasPriceWei;
    return {
      gasEstimate: gasEstimate.toString(),
      gasPriceGwei: ethers.formatUnits(gasPriceWei, 'gwei'),
      totalCostNative: ethers.formatEther(totalCostWei),
    };
  }

  async getBalance(address) {
    this._ensureConnected();
    const balance = await this.provider.getBalance(address);
    return ethers.formatEther(balance);
  }

  get requiredConfirmations() {
    // Ethereum mainnet needs more confirmations; L2s/sidechains need fewer
    if (this.chainId === 1) return 12;
    return 3;
  }

  _ensureConnected() {
    if (!this.connected || !this.provider) {
      throw new Error(`${this.chainName} provider not connected. Call connect() first.`);
    }
  }
}

module.exports = { EthereumProvider };
