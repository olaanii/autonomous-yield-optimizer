import React, { createContext, useContext, useReducer, useCallback, useEffect } from "react";
import {
  initialWalletBalances,
  initialYieldOpportunities,
  initialTransactionLogs,
  initialAgentEvents,
  defaultSettings,
} from "../data/dummyData";

const API_BASE = process.env.REACT_APP_INTEGRATION_API || "http://localhost:4010";

const AppContext = createContext(null);

const initialState = {
  walletBalances: initialWalletBalances,
  yieldOpportunities: initialYieldOpportunities,
  transactionLogs: initialTransactionLogs,
  agentEvents: initialAgentEvents,
  settings: defaultSettings,
  agentRunning: true,
  connected: true,
  selectedChainFilter: "All",
  loading: false,
};

function appReducer(state, action) {
  switch (action.type) {
    case "SET_DASHBOARD_STATE":
      return {
        ...state,
        ...action.payload,
        loading: false,
      };
    case "SET_CONNECTED":
      return { ...state, connected: action.payload };
    case "SET_LOADING":
      return { ...state, loading: action.payload };
    case "UPDATE_BALANCES":
      return { ...state, walletBalances: action.payload };
    case "ADD_YIELD_OPPORTUNITY":
      return { ...state, yieldOpportunities: [action.payload, ...state.yieldOpportunities] };
    case "ADD_TRANSACTION":
      return { ...state, transactionLogs: [action.payload, ...state.transactionLogs] };
    case "ADD_AGENT_EVENT":
      return { ...state, agentEvents: [action.payload, ...state.agentEvents] };
    case "UPDATE_SETTINGS":
      return { ...state, settings: { ...state.settings, ...action.payload } };
    case "TOGGLE_AGENT":
      return { ...state, agentRunning: !state.agentRunning };
    case "SET_CHAIN_FILTER":
      return { ...state, selectedChainFilter: action.payload };
    default:
      return state;
  }
}

async function apiGet(path) {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "API error");
  return json;
}

async function apiPost(path, body = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "API error");
  return json;
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, initialState);

  const syncState = useCallback(async () => {
    try {
      const json = await apiGet("/api/dashboard/state");
      dispatch({ type: "SET_DASHBOARD_STATE", payload: json.data });
      dispatch({ type: "SET_CONNECTED", payload: true });
    } catch {
      dispatch({ type: "SET_CONNECTED", payload: false });
    }
  }, []);

  useEffect(() => {
    syncState();
    const id = setInterval(syncState, 5000);
    return () => clearInterval(id);
  }, [syncState]);

  const simulateTick = useCallback(async () => {
    dispatch({ type: "SET_LOADING", payload: true });
    try {
      const json = await apiPost("/api/agent/run-cycle");
      dispatch({ type: "SET_DASHBOARD_STATE", payload: json.state });
      dispatch({ type: "SET_CONNECTED", payload: true });
    } catch {
      dispatch({ type: "SET_LOADING", payload: false });
      dispatch({ type: "SET_CONNECTED", payload: false });
    }
  }, []);

  const toggleAgent = useCallback(async () => {
    try {
      const json = await apiPost("/api/agent/toggle", { running: !state.agentRunning });
      dispatch({ type: "SET_DASHBOARD_STATE", payload: json.state });
      dispatch({ type: "SET_CONNECTED", payload: true });
    } catch {
      dispatch({ type: "SET_CONNECTED", payload: false });
    }
  }, [state.agentRunning]);

  const updateSettings = useCallback(async (s) => {
    try {
      const json = await apiPost("/api/settings", s);
      dispatch({ type: "SET_DASHBOARD_STATE", payload: json.state });
      dispatch({ type: "SET_CONNECTED", payload: true });
    } catch {
      dispatch({ type: "SET_CONNECTED", payload: false });
      dispatch({ type: "UPDATE_SETTINGS", payload: s });
    }
  }, []);

  const setChainFilter = useCallback((c) => dispatch({ type: "SET_CHAIN_FILTER", payload: c }), []);

  const value = { state, dispatch, simulateTick, toggleAgent, updateSettings, setChainFilter };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used within AppProvider");
  return ctx;
}
