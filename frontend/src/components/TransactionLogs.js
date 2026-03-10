import React, { useState } from "react";
import { useAppContext } from "../context/AppContext";

const statusClass = { confirmed: "badge-green", pending: "badge-yellow", failed: "badge-red" };

export default function TransactionLogs() {
  const { state } = useAppContext();
  const { transactionLogs } = state;
  const [typeFilter, setTypeFilter] = useState("all");

  const types = ["all", ...new Set(transactionLogs.map((t) => t.type))];
  const filtered =
    typeFilter === "all" ? transactionLogs : transactionLogs.filter((t) => t.type === typeFilter);

  return (
    <div className="card">
      <div className="card-header">
        <h2>Transaction Logs</h2>
        <span className="badge badge-blue">{transactionLogs.length} txns</span>
      </div>
      <div className="chain-filter">
        {types.map((t) => (
          <button
            key={t}
            className={`filter-btn ${typeFilter === t ? "active" : ""}`}
            onClick={() => setTypeFilter(t)}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Type</th>
              <th>Chain</th>
              <th>Protocol</th>
              <th>Asset</th>
              <th>Amount</th>
              <th>Gas</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((tx) => (
              <tr key={tx.id} className={tx.status === "failed" ? "row-failed" : ""}>
                <td className="mono">{formatTime(tx.timestamp)}</td>
                <td>
                  <span className="tx-type">{tx.type}</span>
                </td>
                <td>{tx.chain}</td>
                <td className="bold">{tx.protocol}</td>
                <td>{tx.asset}</td>
                <td>{typeof tx.amount === "number" ? tx.amount.toLocaleString() : tx.amount}</td>
                <td className="dim">${tx.gasFee}</td>
                <td>
                  <span className={`badge ${statusClass[tx.status]}`}>{tx.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
