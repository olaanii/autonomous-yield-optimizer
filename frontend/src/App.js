import React, { useEffect, useState } from "react";
import { AppProvider, useAppContext } from "./context/AppContext";
import WalletBalances from "./components/WalletBalances";
import YieldOverview from "./components/YieldOverview";
import PortfolioAllocation from "./components/PortfolioAllocation";
import AgentActivityFeed from "./components/AgentActivityFeed";
import TransactionLogs from "./components/TransactionLogs";
import SettingsPanel from "./components/SettingsPanel";
import "./App.css";

const TABS = [
  { key: "dashboard", label: "Dashboard" },
  { key: "yields", label: "Yields" },
  { key: "transactions", label: "Transactions" },
  { key: "settings", label: "Settings" },
];

function Dashboard() {
  const { state, simulateTick } = useAppContext();
  const [tab, setTab] = useState("dashboard");

  // Simulate agent ticks when running
  useEffect(() => {
    if (!state.agentRunning) return;
    const id = setInterval(simulateTick, state.settings.rebalanceInterval * 1000);
    return () => clearInterval(id);
  }, [state.agentRunning, state.settings.rebalanceInterval, simulateTick]);

  const totalPortfolio = state.walletBalances.reduce((s, b) => s + b.usdValue, 0);
  const avgApy = state.yieldOpportunities.length
    ? state.yieldOpportunities.reduce((s, y) => s + y.apy, 0) / state.yieldOpportunities.length
    : 0;
  const confirmedTxns = state.transactionLogs.filter((t) => t.status === "confirmed").length;
  const failedTxns = state.transactionLogs.filter((t) => t.status === "failed").length;

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="header-left">
          <h1 className="logo">Cross-Chain Yield Optimizer</h1>
          <span className={`status-dot ${state.agentRunning ? "live" : "paused"}`} />
          <span className="status-text">{state.agentRunning ? "Agent Live" : "Agent Paused"}</span>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab-btn ${tab === t.key ? "active" : ""}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Summary bar */}
      <div className="summary-bar">
        <div className="summary-item">
          <span className="summary-label">Total Portfolio</span>
          <span className="summary-value">
            ${totalPortfolio.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Avg APY</span>
          <span className="summary-value green">{avgApy.toFixed(2)}%</span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Chains Active</span>
          <span className="summary-value">{state.settings.enabledChains.length}</span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Confirmed Txns</span>
          <span className="summary-value">{confirmedTxns}</span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Failed Txns</span>
          <span className="summary-value red">{failedTxns}</span>
        </div>
      </div>

      {/* Content */}
      <main className="content">
        {tab === "dashboard" && (
          <div className="grid-2col">
            <WalletBalances />
            <AgentActivityFeed />
            <PortfolioAllocation />
            <YieldOverview />
          </div>
        )}
        {tab === "yields" && <YieldOverview />}
        {tab === "transactions" && <TransactionLogs />}
        {tab === "settings" && <SettingsPanel />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Dashboard />
    </AppProvider>
  );
}
