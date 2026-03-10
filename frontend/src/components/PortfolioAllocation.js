import React from "react";
import { useAppContext } from "../context/AppContext";

const COLORS = ["#627eea", "#8247e5", "#28a0f0", "#ff0420", "#14f195", "#f59e0b", "#6366f1", "#ec4899"];

export default function PortfolioAllocation() {
  const { state } = useAppContext();
  const { walletBalances } = state;

  const totalUsd = walletBalances.reduce((s, b) => s + b.usdValue, 0);

  // Aggregate by chain
  const byChain = {};
  walletBalances.forEach((b) => {
    byChain[b.chain] = (byChain[b.chain] || 0) + b.usdValue;
  });
  const chainEntries = Object.entries(byChain).sort((a, b) => b[1] - a[1]);

  // Aggregate by asset
  const byAsset = {};
  walletBalances.forEach((b) => {
    byAsset[b.asset] = (byAsset[b.asset] || 0) + b.usdValue;
  });
  const assetEntries = Object.entries(byAsset).sort((a, b) => b[1] - a[1]);

  return (
    <div className="card">
      <div className="card-header">
        <h2>Portfolio Allocation</h2>
        <span className="badge badge-purple">
          Total: ${totalUsd.toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </span>
      </div>

      <div className="allocation-grid">
        <div>
          <h3 className="alloc-title">By Chain</h3>
          <div className="bar-chart">
            {chainEntries.map(([chain, value], i) => {
              const pct = ((value / totalUsd) * 100).toFixed(1);
              return (
                <div key={chain} className="bar-row">
                  <span className="bar-label">{chain}</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${pct}%`, background: COLORS[i % COLORS.length] }}
                    />
                  </div>
                  <span className="bar-pct">{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <h3 className="alloc-title">By Asset</h3>
          <div className="bar-chart">
            {assetEntries.map(([asset, value], i) => {
              const pct = ((value / totalUsd) * 100).toFixed(1);
              return (
                <div key={asset} className="bar-row">
                  <span className="bar-label">{asset}</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${pct}%`, background: COLORS[(i + 3) % COLORS.length] }}
                    />
                  </div>
                  <span className="bar-pct">{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
