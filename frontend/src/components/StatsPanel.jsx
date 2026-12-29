import { useCallback, useEffect, useState } from "react";

export default function StatsPanel() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/stats");
      const json = await res.json().catch(() => ({}));
      if (res.status === 429) {
        throw new Error(json.error || "Rate limit exceeded. Please wait before refreshing.");
      }
      if (!res.ok) {
        throw new Error(json.error || `Failed to load stats (${res.status})`);
      }
      setStats(json);
    } catch (err) {
      setError(err.message || "Unable to fetch stats");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/stats")
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `Failed to load stats (${res.status})`);
        return json;
      })
      .then((json) => {
        if (active) setStats(json);
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to fetch stats");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const totalDocs = stats?.documents?.total ?? 0;
  const approvedDocs = stats?.documents?.approved ?? 0;
  const approvalPct = totalDocs > 0 ? Math.round((approvedDocs / totalDocs) * 100) : 0;
  const totalQueries = stats?.qa?.totalQueries ?? 0;
  const refusalRate = stats?.qa?.refusalRate ?? 0;
  const refusalPct = Math.round(refusalRate * 100);
  const avgLatencyMs = stats?.qa?.avgLatencyMs ?? 0;

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h2 className="page-title">System Metrics</h2>
          <p className="page-subtitle">
            Document approval progress and grounded Q&amp;A telemetry from /api/stats.
          </p>
        </div>
        <button type="button" className="btn" onClick={loadStats} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading && !stats ? (
        <div className="card">Loading metrics...</div>
      ) : (
        <div className="kpi-grid">
          <div className="card">
            <div className="kpi-label">Total Documents</div>
            <div className="kpi-value num">{totalDocs}</div>
          </div>

          <div className="card">
            <div className="kpi-label">Approved Documents</div>
            <div className="kpi-value num">
              {approvedDocs}{" "}
              <span style={{ fontSize: 13, color: "var(--muted)", fontWeight: 500 }}>
                ({approvalPct}%)
              </span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${approvalPct}%` }} />
            </div>
          </div>

          <div className="card">
            <div className="kpi-label">Total Q&amp;A Queries</div>
            <div className="kpi-value num">{totalQueries}</div>
          </div>

          <div className="card">
            <div className="kpi-label">Refusal Rate</div>
            <div className="kpi-value num">{refusalPct}%</div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${refusalPct}%` }} />
            </div>
          </div>

          <div className="card">
            <div className="kpi-label">Avg Q&amp;A Latency</div>
            <div className="kpi-value num">{avgLatencyMs} ms</div>
          </div>
        </div>
      )}
    </div>
  );
}
