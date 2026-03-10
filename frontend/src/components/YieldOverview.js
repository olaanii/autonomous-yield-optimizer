import React from "react";
import { useAppContext } from "../context/AppContext";

const riskLabel = { low: "Low", medium: "Med", high: "High" };
const riskClass = { low: "badge-green", medium: "badge-yellow", high: "badge-red" };

export default function YieldOverview() {
  const { state } = useAppContext();
  const yields = state.yieldOpportunities;
  const hasYields = yields.length > 0;

  const avgApy = hasYields ? yields.reduce((s, y) => s + y.apy, 0) / yields.length : 0;
  const bestYield = hasYields
    ? yields.reduce((best, y) => (y.apy > best.apy ? y : best), yields[0])
    : { apy: 0, protocol: "n/a", chain: "n/a" };

  return (
    <div className="card">
      <div className="card-header">
        <h2>Yield Opportunities</h2>
        <span className="badge badge-blue">Avg APY: {avgApy.toFixed(2)}%</span>
      </div>
      <div className="stats-row">
        <div className="stat">
          <span className="stat-label">Best APY</span>
          <span className="stat-value green">{bestYield.apy.toFixed(2)}%</span>
          <span className="stat-sub">{bestYield.protocol} · {bestYield.chain}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Protocols Tracked</span>
          <span className="stat-value">{yields.length}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Chains Covered</span>
          <span className="stat-value">{new Set(yields.map((y) => y.chain)).size}</span>
        </div>
      </div>
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Protocol</th>
              <th>Chain</th>
              <th>Asset</th>
              <th>APY</th>
              <th>TVL</th>
              <th>Risk</th>
            </tr>
          </thead>
          <tbody>
            {[...yields]
              .sort((a, b) => b.apy - a.apy)
              .map((y) => (
                <tr key={y.id}>
                  <td className="bold">{y.protocol}</td>
                  <td>{y.chain}</td>
                  <td>{y.asset}</td>
                  <td className="green">{y.apy.toFixed(2)}%</td>
                  <td>${y.tvl}</td>
                  <td>
                    <span className={`badge ${riskClass[y.risk]}`}>{riskLabel[y.risk]}</span>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
