import React, { useState } from "react";
import { useAppContext } from "../context/AppContext";
import { CHAINS, SUPPORTED_ASSETS } from "../data/dummyData";

export default function SettingsPanel() {
  const { state, updateSettings, toggleAgent } = useAppContext();
  const { settings, agentRunning } = state;
  const [local, setLocal] = useState({ ...settings });

  const handleChange = (key, value) => {
    setLocal((prev) => ({ ...prev, [key]: value }));
  };

  const toggleArrayItem = (key, item) => {
    setLocal((prev) => {
      const arr = prev[key];
      const next = arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];
      return { ...prev, [key]: next };
    });
  };

  const handleSave = () => {
    updateSettings(local);
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2>Settings</h2>
      </div>
      <div className="settings-grid">
        {/* Agent control */}
        <div className="setting-group">
          <label className="setting-label">Agent Status</label>
          <button className={`toggle-btn ${agentRunning ? "on" : "off"}`} onClick={toggleAgent}>
            {agentRunning ? "Running — Click to Pause" : "Paused — Click to Resume"}
          </button>
        </div>

        <div className="setting-group">
          <label className="setting-label">Auto Rebalance</label>
          <button
            className={`toggle-btn ${local.autoRebalance ? "on" : "off"}`}
            onClick={() => handleChange("autoRebalance", !local.autoRebalance)}
          >
            {local.autoRebalance ? "Enabled" : "Disabled"}
          </button>
        </div>

        {/* Risk level */}
        <div className="setting-group">
          <label className="setting-label">Max Risk Level</label>
          <div className="radio-group">
            {["low", "medium", "high"].map((r) => (
              <button
                key={r}
                className={`radio-btn ${local.maxRiskLevel === r ? "active" : ""} risk-${r}`}
                onClick={() => handleChange("maxRiskLevel", r)}
              >
                {r.charAt(0).toUpperCase() + r.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Numeric settings */}
        <div className="setting-group">
          <label className="setting-label">Min APY Threshold (%)</label>
          <input
            type="number"
            className="setting-input"
            value={local.minApyThreshold}
            step={0.5}
            min={0}
            onChange={(e) => handleChange("minApyThreshold", parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="setting-group">
          <label className="setting-label">Max Gas per Tx (USD)</label>
          <input
            type="number"
            className="setting-input"
            value={local.maxGasPerTx}
            step={1}
            min={0}
            onChange={(e) => handleChange("maxGasPerTx", parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="setting-group">
          <label className="setting-label">Slippage Tolerance (%)</label>
          <input
            type="number"
            className="setting-input"
            value={local.slippageTolerance}
            step={0.1}
            min={0}
            max={5}
            onChange={(e) => handleChange("slippageTolerance", parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="setting-group">
          <label className="setting-label">Rebalance Interval (sec)</label>
          <input
            type="number"
            className="setting-input"
            value={local.rebalanceInterval}
            step={5}
            min={5}
            onChange={(e) => handleChange("rebalanceInterval", parseInt(e.target.value, 10) || 10)}
          />
        </div>

        {/* Chain selection */}
        <div className="setting-group full-width">
          <label className="setting-label">Enabled Chains</label>
          <div className="chip-group">
            {CHAINS.map((c) => (
              <button
                key={c}
                className={`chip ${local.enabledChains.includes(c) ? "active" : ""}`}
                onClick={() => toggleArrayItem("enabledChains", c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Asset selection */}
        <div className="setting-group full-width">
          <label className="setting-label">Preferred Assets</label>
          <div className="chip-group">
            {SUPPORTED_ASSETS.map((a) => (
              <button
                key={a}
                className={`chip ${local.preferredAssets.includes(a) ? "active" : ""}`}
                onClick={() => toggleArrayItem("preferredAssets", a)}
              >
                {a}
              </button>
            ))}
          </div>
        </div>

        {/* Save */}
        <div className="setting-group full-width">
          <button className="save-btn" onClick={handleSave}>
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
