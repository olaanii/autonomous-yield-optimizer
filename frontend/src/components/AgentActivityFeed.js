import React, { useRef, useEffect } from "react";
import { useAppContext } from "../context/AppContext";

const typeIcon = {
  decision: "\u2699\ufe0f",
  bridge: "\ud83c\udf09",
  withdraw: "\ud83d\udce4",
  swap: "\ud83d\udd04",
  error: "\u26a0\ufe0f",
  scan: "\ud83d\udd0d",
};

export default function AgentActivityFeed() {
  const { state } = useAppContext();
  const { agentEvents, agentRunning } = state;
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = 0;
    }
  }, [agentEvents]);

  return (
    <div className="card">
      <div className="card-header">
        <h2>Agent Activity</h2>
        <span className={`badge ${agentRunning ? "badge-green pulse" : "badge-red"}`}>
          {agentRunning ? "Running" : "Paused"}
        </span>
      </div>
      <div className="activity-feed" ref={feedRef}>
        {agentEvents.map((e) => (
          <div key={e.id} className={`activity-item type-${e.type}`}>
            <span className="activity-icon">{typeIcon[e.type] || "\u2022"}</span>
            <div className="activity-body">
              <span className="activity-time">{formatTime(e.timestamp)}</span>
              <span className="activity-msg">{e.message}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
