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

export default function ReviewPane({ doc, token, onExtract, onRefresh, busy }) {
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

  if (!doc) return <p>Select a document to review.</p>;

  const fields = doc.extraction?.fields ?? {};
  const issues = doc.routingIssues ?? [];
  const visibleAuditLogs = docId && token ? auditLogs : [];

  async function handleSaveFields(e) {
    e.preventDefault();
    if (!token) {
      setActionError("Please log in to save field edits.");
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
      setActionError(`Please log in to ${action} this document.`);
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
    <section
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 24,
        marginTop: 24,
        textAlign: "left",
      }}
    >
      <div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
          <button type="button" onClick={() => onExtract(docId)} disabled={busy || actionBusy}>
            {busy ? "Extracting..." : "Run Extraction"}
          </button>
          <button type="button" onClick={() => handleDecision("approve")} disabled={busy || actionBusy}>
            Approve
          </button>
          <button type="button" onClick={() => handleDecision("reject")} disabled={busy || actionBusy}>
            Reject
          </button>
          <span>
            Status: <strong>{doc.status}</strong>
          </span>
        </div>
        {actionError && (
          <p role="alert" style={{ color: "#b91c1c", marginBottom: 8 }}>
            {actionError}
          </p>
        )}
        <img
          src={`${API}/documents/${docId}/image`}
          alt={doc.originalName}
          style={{ width: "100%", border: "1px solid #d1d5db" }}
        />
      </div>

      <div>
        <h2>Extracted Fields</h2>
        <form onSubmit={handleSaveFields}>
          {Object.entries(fields).map(([key, entry]) => {
            if (Array.isArray(entry)) {
              return (
                <div key={key} style={{ marginBottom: 12 }}>
                  <strong>{key}</strong> ({entry.length})
                  {entry.length > 0 && (
                    <ul>
                      {entry.map((item, idx) => (
                        <li key={idx}>
                          {item.description ?? "Item"} — qty: {item.quantity ?? "-"}, unit:{" "}
                          {item.unitPrice ?? "-"}, total: {item.lineTotal ?? "-"}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            }
            const isObj = entry && typeof entry === "object" && "value" in entry;
            const confidence = isObj ? entry.confidence : undefined;
            return (
              <div key={key} style={{ marginBottom: 10 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <strong style={{ minWidth: 130 }}>{key}</strong>
                  <input
                    type="text"
                    value={draftFields[key] ?? ""}
                    onChange={(e) =>
                      setDraftFields((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                  />
                  {typeof confidence === "number" && (
                    <span style={{ color: confidenceColor(confidence) }}>
                      ({Math.round(confidence * 100)}%)
                    </span>
                  )}
                </label>
              </div>
            );
          })}
          {Object.keys(draftFields).length > 0 && (
            <button type="submit" disabled={actionBusy || busy}>
              {actionBusy ? "Saving..." : "Save Edits"}
            </button>
          )}
        </form>

        <h3>Rule Issues</h3>
        {issues.length === 0 ? (
          <p>No issues recorded.</p>
        ) : (
          <ul>
            {issues.map((issue, i) => (
              <li key={i}>
                [{issue.severity}] {issue.rule}: {issue.message}
              </li>
            ))}
          </ul>
        )}

        <h3>Audit Trail</h3>
        {!token ? (
          <p>Log in to view audit logs.</p>
        ) : visibleAuditLogs.length === 0 ? (
          <p>No audit events recorded.</p>
        ) : (
          <ul>
            {visibleAuditLogs.map((log) => (
              <li key={log._id}>
                <strong>{log.action}</strong>
                {log.field ? ` (${log.field})` : ""}: {String(log.oldValue ?? "")} {"->"}{" "}
                {String(log.newValue ?? "")} by {log.actor}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
