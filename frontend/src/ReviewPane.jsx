import { useEffect, useState } from "react";

const API = "http://localhost:3000";

function confidenceColor(score) {
  if (typeof score !== "number") return "#6b7280";
  if (score >= 0.85) return "#15803d";
  if (score >= 0.5) return "#b45309";
  return "#b91c1c";
}

function buildEditableFields(doc) {
  const fields = doc?.extraction?.fields ?? {};
  const draft = {};
  for (const [key, entry] of Object.entries(fields)) {
    if (Array.isArray(entry)) continue;
    const isObj = entry && typeof entry === "object" && "value" in entry;
    draft[key] = isObj ? (entry.value ?? "") : (entry ?? "");
  }
  return draft;
}

export default function ReviewPane({ doc, token, onExtract, onRefresh, onBackToDocuments, busy }) {
  const docId = doc?._id ?? doc?.id;
  const [draftFields, setDraftFields] = useState(() => buildEditableFields(doc));
  const [auditLogs, setAuditLogs] = useState([]);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [auditRefreshKey, setAuditRefreshKey] = useState(0);

  useEffect(() => {
    if (!docId || !token) return;
    let active = true;
    fetch(`${API}/documents/${docId}/audit`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((logs) => {
        if (active) setAuditLogs(Array.isArray(logs) ? logs : []);
      })
      .catch(() => {
        if (active) setAuditLogs([]);
      });
    return () => {
      active = false;
    };
  }, [docId, token, auditRefreshKey]);

  if (!doc) {
    return (
      <div className="page-shell">
        <div className="card">
          <p style={{ marginBottom: 12, color: "var(--muted)" }}>
            No document selected for review.
          </p>
          {onBackToDocuments && (
            <button type="button" className="btn" onClick={onBackToDocuments}>
              Go to Documents
            </button>
          )}
        </div>
      </div>
    );
  }

  const fields = doc.extraction?.fields ?? {};
  const lineItems = Array.isArray(fields.items) ? fields.items : [];
  const issues = doc.routingIssues ?? [];
  const visibleAuditLogs = docId && token ? auditLogs : [];

  async function handleSaveFields(e) {
    e.preventDefault();
    if (!token) {
      setActionError("Please sign in to save field edits.");
      return;
    }
    setActionBusy(true);
    setActionError("");
    try {
      const res = await fetch(`${API}/documents/${docId}/fields`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ fields: draftFields }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Save failed (${res.status})`);
      setAuditRefreshKey((k) => k + 1);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setActionError(err.message || "Failed to save field edits");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDecision(action) {
    if (!token) {
      setActionError(`Please sign in to ${action} this document.`);
      return;
    }
    setActionBusy(true);
    setActionError("");
    try {
      const res = await fetch(`${API}/documents/${docId}/${action}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `${action} failed (${res.status})`);
      setAuditRefreshKey((k) => k + 1);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setActionError(err.message || `Failed to ${action} document`);
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h2 className="page-title">{doc.originalName}</h2>
          <p className="page-subtitle mono">{docId}</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className={`badge badge-${doc.status}`}>{doc.status}</span>
          <button
            type="button"
            className="btn"
            onClick={() => onExtract(docId)}
            disabled={busy || actionBusy || doc.status === "processing"}
          >
            {busy || doc.status === "processing" ? "Extracting..." : "Run Extraction"}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleDecision("approve")}
            disabled={busy || actionBusy}
          >
            Approve
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => handleDecision("reject")}
            disabled={busy || actionBusy}
          >
            Reject
          </button>
        </div>
      </div>

      {actionError && (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      )}

      <div className="split-pane">
        <div className="card">
          <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Source Document</h3>
          <img
            src={`${API}/documents/${docId}/image`}
            alt={doc.originalName}
            style={{
              width: "100%",
              display: "block",
              borderRadius: 6,
              border: "1px solid var(--border)",
            }}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 14 }}>Extracted Fields</h3>
            {Object.keys(draftFields).length === 0 ? (
              <p style={{ color: "var(--muted)", fontSize: 13 }}>
                No extracted fields yet. Run extraction to populate fields.
              </p>
            ) : (
              <form onSubmit={handleSaveFields}>
                {Object.entries(fields).map(([key, entry]) => {
                  if (Array.isArray(entry)) return null;
                  const isObj = entry && typeof entry === "object" && "value" in entry;
                  const confidence = isObj ? entry.confidence : undefined;
                  return (
                    <div
                      key={key}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "130px 1fr 52px",
                        alignItems: "center",
                        gap: 10,
                        marginBottom: 10,
                      }}
                    >
                      <label htmlFor={`field-${key}`} className="field-label">
                        {key}
                      </label>
                      <input
                        id={`field-${key}`}
                        className="input num"
                        type="text"
                        value={draftFields[key] ?? ""}
                        onChange={(e) =>
                          setDraftFields((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                      />
                      <span
                        className="num"
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          textAlign: "right",
                          color: confidenceColor(confidence),
                        }}
                      >
                        {typeof confidence === "number"
                          ? `${Math.round(confidence * 100)}%`
                          : "—"}
                      </span>
                    </div>
                  );
                })}
                <div style={{ marginTop: 14 }}>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={actionBusy || busy}
                  >
                    {actionBusy ? "Saving..." : "Save Edits"}
                  </button>
                </div>
              </form>
            )}
          </div>

          {lineItems.length > 0 && (
            <div className="card">
              <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>
                Line Items ({lineItems.length})
              </h3>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Description</th>
                      <th>Qty</th>
                      <th>Unit</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineItems.map((item, idx) => (
                      <tr key={idx}>
                        <td>{item.description ?? "—"}</td>
                        <td className="num">{item.quantity ?? item.qty ?? "—"}</td>
                        <td className="num">{item.unitPrice ?? "—"}</td>
                        <td className="num">{item.lineTotal ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="card">
            <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Rule Issues</h3>
            {issues.length === 0 ? (
              <p style={{ color: "var(--muted)", fontSize: 13 }}>No issues recorded.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {issues.map((issue, i) => (
                  <div
                    key={i}
                    className={
                      issue.severity === "error" || issue.rule === "prompt_injection"
                        ? "alert alert-error"
                        : "alert alert-warn"
                    }
                  >
                    <strong className="mono">{issue.rule}</strong> ({issue.severity}):{" "}
                    {issue.message}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Audit Trail</h3>
            {visibleAuditLogs.length === 0 ? (
              <p style={{ color: "var(--muted)", fontSize: 13 }}>No audit events recorded.</p>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                {visibleAuditLogs.map((log) => (
                  <li key={log._id} style={{ marginBottom: 6 }}>
                    <span className="mono">{log.action}</span>
                    {log.field ? ` (${log.field})` : ""}:{" "}
                    <span className="num">{String(log.oldValue ?? "null")}</span> {"->"}{" "}
                    <span className="num">{String(log.newValue ?? "null")}</span> by{" "}
                    <strong>{log.actor}</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
