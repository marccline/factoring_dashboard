import React, { useEffect, useState, useRef } from "react";
import { getMonitoringHistory } from "../lib/supabase";

const metricConfig = {
  complaints: {
    label: "Complaints",
    icon: (
      <span className="inline-block bg-yellow-100 text-yellow-800 rounded px-2 py-0.5 text-xs font-bold mr-2">
        <svg className="inline w-4 h-4 mr-1" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 20a16.88 16.88 0 01-9 2c-7 0-9-3.5-9-8a16.88 16.88 0 019-2c7 0 9 3.5 9 8z"/>
        </svg>
        Complaints
      </span>
    ),
  },
  violations: {
    label: "Violations",
    icon: (
      <span className="inline-block bg-pink-100 text-pink-800 rounded px-2 py-0.5 text-xs font-bold mr-2">
        <svg className="inline w-4 h-4 mr-1" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>
        </svg>
        Violations
      </span>
    ),
  },
  authority: {
    label: "Authority",
    icon: (
      <span className="inline-block bg-blue-100 text-blue-800 rounded px-2 py-0.5 text-xs font-bold mr-2">
        <svg className="inline w-4 h-4 mr-1" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l8 4v5c0 5-3.8 9.4-8 10-4.2-.6-8-5-8-10V7l8-4z"/>
        </svg>
        Authority
      </span>
    ),
  },
  out_of_service: {
    label: "Out of Service",
    icon: (
      <span className="inline-block bg-red-100 text-red-800 rounded px-2 py-0.5 text-xs font-bold mr-2">
        <svg className="inline w-4 h-4 mr-1" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <polygon points="7 2 17 2 22 7 22 17 17 22 7 22 2 17 2 7" stroke="currentColor" strokeWidth={2} fill="none"/>
          <line x1="8" y1="16" x2="16" y2="8" stroke="currentColor" strokeWidth={2}/>
        </svg>
        Out of Service
      </span>
    ),
  },
};

function getMetricType(metric) {
  if (!metric) return null;
  if (metric.toLowerCase().includes("complaint")) return "complaints";
  if (metric.toLowerCase().includes("violation")) return "violations";
  if (["authority_status", "authority", "allow_to_operate"].some(s => metric.toLowerCase().includes(s))) return "authority";
  if (["out_of_service"].some(s => metric.toLowerCase().includes(s))) return "out_of_service";
  return null;
}

function valueDisplay(value, metricType) {
  if (metricType === "authority" && (value === "Y" || value === "N"))
    return value === "Y" ? "Active" : "Revoked";
  if (metricType === "out_of_service")
    return value ? "Yes" : "No";
  if (value === null || value === undefined || value === "")
    return "-";
  return value;
}

function getChangeColor(metricType, oldVal, newVal) {
  if (typeof oldVal === "number" && typeof newVal === "number") {
    if (newVal < oldVal) return "text-green-600";
    if (newVal > oldVal) return "text-red-600";
  }
  if (metricType === "authority") {
    if ((oldVal === "N" || oldVal === false) && (newVal === "Y" || newVal === true)) return "text-green-600";
    if ((oldVal === "Y" || oldVal === true) && (newVal === "N" || newVal === false)) return "text-red-600";
  }
  if (metricType === "out_of_service") {
    if ((oldVal === true || oldVal === "Y") && (newVal === false || newVal === "N")) return "text-green-600";
    if ((oldVal === false || oldVal === "N") && (newVal === true || newVal === "Y")) return "text-red-600";
  }
  return "";
}

function normalizeHistory(data) {
  // log for debugging
  console.log("Fetched monitoring history:", data);
  // Normalize each entry to expected fields
  if (!Array.isArray(data)) return [];
  return data.map((row, idx) => ({
    // Use stable ID: id/history_id/timestamp+metric, otherwise fallback to index
    id:
      row.id ??
      row.history_id ??
      (row.timestamp && row.metric
        ? row.timestamp + "--" + row.metric
        : idx),
    timestamp: row.timestamp || row.created_at || row.date || row.time || "-",
    metric: row.metric || row.field || row.type || "Unknown",
    old_value: row.old_value ?? row.oldValue ?? row.from ?? "-",
    new_value: row.new_value ?? row.newValue ?? row.to ?? "-",
    alert: typeof row.alert === "boolean" ? row.alert : Boolean(row.alert || row.is_alert),
  }));
}

function SkeletonRow({ cols = 5 }) {
  return (
    <tr>
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="py-2 px-4">
          <div className="h-4 bg-gray-200 rounded animate-pulse" />
        </td>
      ))}
    </tr>
  );
}

function displayDate(timestamp) {
  if (!timestamp || timestamp === "-") return "-";
  try {
    const d = new Date(timestamp);
    // Check for "Invalid Date"
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleString();
  } catch (e) {
    return "-";
  }
}

const RETRY_DELAY_MS = 2000; // 2 seconds between retries

export default function MonitoringHistory({ carrierId }) {
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const [error, setError] = useState(null);
  // Retry state management
  const [retrying, setRetrying] = useState(false);
  const retryTimeoutRef = useRef(null);

  // Clear retry timer when unmount
  useEffect(() => {
    return () => {
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchHistory(attempt = 1) {
      setLoading(true);
      setError(null);
      setRetrying(false);

      try {
        const raw = await getMonitoringHistory(carrierId);
        console.log("[MonitoringHistory] Raw history result:", raw);
        const norm = normalizeHistory(raw);
        setHistory(norm || []);
        setError(null); // clear if previously errored
      } catch (err) {
        console.error("Error fetching monitoring history:", err);
        // Compose the error message
        const message =
          err && err.message
            ? `Failed to load monitoring history: ${err.message}`
            : "Failed to load monitoring history.";
        setError(message);

        if (attempt < 3 && !cancelled) {
          setRetrying(true);
          retryTimeoutRef.current = setTimeout(
            () => fetchHistory(attempt + 1),
            RETRY_DELAY_MS
          );
        }
        setHistory([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (carrierId) fetchHistory();
    return () => {
      cancelled = true;
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
    };
  }, [carrierId, refreshCount]);

  return (
    <div className="bg-white rounded shadow-sm p-4 mt-4">
      <div className="flex justify-between items-center mb-4">
        <h2 className="font-semibold text-lg flex items-center">
          Monitoring History
        </h2>
        <button
          disabled={loading}
          className={`inline-flex items-center px-2 py-1 bg-sky-600 text-white text-xs font-semibold rounded hover:bg-sky-700 transition ${loading ? "opacity-50" : ""}`}
          onClick={() => setRefreshCount(c => c+1)}
        >
          {loading ? (
            <>
              <svg className="animate-spin h-4 w-4 mr-1" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} fill="none"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l5-5-5-5v4C6.477 3 2 7.477 2 13c0 5.523 4.477 10 10 10s10-4.477 10-10h-2c0 4.418-3.582 8-8 8s-8-3.582-8-8z"/>
              </svg>
              Loading...
            </>
          ) : (
            <>
              <svg className="h-4 w-4 mr-1" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582M20 20v-5h-.581M9 17a5 5 0 006-6M21 12A9 9 0 003 12"/>
              </svg>
              Refresh
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="bg-red-100 text-red-700 py-2 px-3 rounded mb-4">
          {error}
          {retrying && (
            <div className="text-xs mt-1 text-red-500">
              Retrying...
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm text-left">
              <thead>
                <tr className="bg-gray-100 font-semibold">
                  <th className="py-2 px-4">Timestamp</th>
                  <th className="py-2 px-4">Metric</th>
                  <th className="py-2 px-4">Old Value</th>
                  <th className="py-2 px-4">New Value</th>
                  <th className="py-2 px-4">Alert</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 4 }).map((_, idx) => (
                  <SkeletonRow key={idx} cols={5} />
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-sky-500 text-center mt-4 mb-2">
            <span className="inline-flex items-center">
              <svg className="animate-spin h-5 w-5 mr-2" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} fill="none"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l5-5-5-5v4C6.477 3 2 7.477 2 13c0 5.523 4.477 10 10 10s10-4.477 10-10h-2c0 4.418-3.582 8-8 8s-8-3.582-8-8z"/>
              </svg>
              Loading monitoring history...
            </span>
          </div>
        </div>
      ) : history && history.length === 0 ? (
        <div className="py-8 text-center text-gray-500">
          No changes recorded
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm text-left">
            <thead>
              <tr className="bg-gray-100 font-semibold">
                <th className="py-2 px-4">Timestamp</th>
                <th className="py-2 px-4">Metric</th>
                <th className="py-2 px-4">Old Value</th>
                <th className="py-2 px-4">New Value</th>
                <th className="py-2 px-4">Alert</th>
              </tr>
            </thead>
            <tbody>
              {history && history.map((row, i) => {
                const metricType = getMetricType(row.metric);
                const displayIcon = metricType && metricConfig[metricType] ? metricConfig[metricType].icon : null;
                const oldVal = row.old_value;
                const newVal = row.new_value;
                const colorClass = getChangeColor(metricType, oldVal, newVal);

                return (
                  <tr key={row.id ?? i} className="border-b hover:bg-gray-50">
                    <td className="py-2 px-4">
                      <span className="whitespace-nowrap">
                        {displayDate(row.timestamp)}
                      </span>
                    </td>
                    <td className="py-2 px-4 flex items-center">
                      {displayIcon}
                      <span>{row.metric}</span>
                    </td>
                    <td className={`py-2 px-4`}>
                      <span>
                        {valueDisplay(oldVal, metricType)}
                      </span>
                    </td>
                    <td className={`py-2 px-4 font-semibold ${colorClass}`}>
                      {valueDisplay(newVal, metricType)}
                    </td>
                    <td className="py-2 px-4">
                      {row.alert
                        ? (
                          <span className="inline-block bg-red-600 text-white px-2 py-0.5 rounded text-xs font-semibold">
                            Alert
                          </span>
                        )
                        : (
                          <span className="inline-block bg-gray-200 text-gray-700 px-2 py-0.5 rounded text-xs">
                            -
                          </span>
                        )
                      }
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


