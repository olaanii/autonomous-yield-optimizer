import React from "react";
import { useAppContext } from "../context/AppContext";

const riskColors = { low: "#22c55e", medium: "#f59e0b", high: "#ef4444" };

export default function WalletBalances() {
  const { state, setChainFilter } = useAppContext();
  const { walletBalances, selectedChainFilter } = state;

  const chains = ["All", ...new Set(walletBalances.map((b) => b.chain))];
  const filtered =
    selectedChainFilter === "All"
      ? walletBalances
      : walletBalances.filter((b) => b.chain === selectedChainFilter);

  const totalUsd = filtered.reduce((sum, b) => sum + b.usdValue, 0);

  return (
    <div className="card">
      <div className="card-header">
        <h2>Wallet Balances</h2>
        <span className="badge badge-green">${totalUsd.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
      </div>
      <div className="chain-filter">
        {chains.map((c) => (
          <button
            key={c}
            className={`filter-btn ${selectedChainFilter === c ? "active" : ""}`}
            onClick={() => setChainFilter(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Chain</th>
              <th>Asset</th>
              <th>Balance</th>
              <th>USD Value</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((b, i) => (
              <tr key={i}>
                <td><span className="chain-dot" style={{ background: chainColor(b.chain) }} />{b.chain}</td>
                <td>{b.asset}</td>
                <td>{b.balance.toLocaleString(undefined, { maximumFractionDigits: 4 })}</td>
                <td>${b.usdValue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function chainColor(chain) {
  const map = {
    Ethereum: "#627eea",
    Polygon: "#8247e5",
    Arbitrum: "#28a0f0",
    Optimism: "#ff0420",
    Solana: "#14f195",
  };
  return map[chain] || "#888";
}
