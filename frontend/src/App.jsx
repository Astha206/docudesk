import { useCallback, useEffect, useRef, useState } from "react";
import AskPanel from "./components/AskPanel";
import StatsPanel from "./components/StatsPanel";
import LoginForm from "./LoginForm";
import ReviewPane from "./ReviewPane";

const API = "http://localhost:3000";
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png"];

function readStoredUser() {
  try {
    const raw = localStorage.getItem("docudesk_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState("documents"); // "documents" | "review" | "ask" | "stats"
  const [docs, setDocs] = useState([]);
  const [file, setFile] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [extractingId, setExtractingId] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem("docudesk_token") || "");
  const [user, setUser] = useState(readStoredUser);
  const fileInputRef = useRef(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API}/documents`);
      if (!res.ok) throw new Error(`Failed to load documents (${res.status})`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setDocs(list);
      setSelectedId((prev) => prev ?? (list.length > 0 ? (list[0]._id ?? list[0].id) : null));
    } catch (err) {
      setError(err.message || "Unable to fetch documents");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`${API}/documents`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load documents (${res.status})`);
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        setDocs(list);
        setSelectedId((prev) => prev ?? (list.length > 0 ? (list[0]._id ?? list[0].id) : null));
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Unable to fetch documents");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  function handleAuth(nextToken, nextUser) {
    setToken(nextToken);
    setUser(nextUser);
    localStorage.setItem("docudesk_token", nextToken);
    localStorage.setItem("docudesk_user", JSON.stringify(nextUser ?? null));
  }

  function handleLogout() {
    setToken("");
    setUser(null);
    setActiveTab("documents");
    localStorage.removeItem("docudesk_token");
    localStorage.removeItem("docudesk_user");
  }

  function handleFileChange(e) {
    const picked = e.target.files?.[0] ?? null;
    setError("");
    if (!picked) {
      setFile(null);
      return;
    }
    if (!ALLOWED_MIME_TYPES.includes(picked.type)) {
      setError("Only JPG and PNG files are allowed.");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (picked.size > MAX_UPLOAD_BYTES) {
      setError("File exceeds the 5 MB upload limit.");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setFile(picked);
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError("");
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch(`${API}/documents/upload`, {
        method: "POST",
        body: form,
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) {
        throw new Error(body.error || "Rate limit exceeded. Please wait before uploading again.");
      }
      if (!res.ok) {
        throw new Error(body.error || `Upload failed (${res.status})`);
      }
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadDocs();
      const newId = body?._id ?? body?.id;
      if (newId) setSelectedId(newId);
    } catch (err) {
      setError(err.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleExtract(docId) {
    if (!docId) return;
    setExtractingId(docId);
    setError("");
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${API}/documents/${docId}/extract`, {
        method: "POST",
        headers,
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 409) {
        await loadDocs();
        throw new Error(body.error || "Extraction is already in progress for this document.");
      }
      if (res.status === 429) {
        throw new Error(body.error || "Rate limit exceeded. Please wait before extracting again.");
      }
      if (!res.ok) {
        await loadDocs();
        throw new Error(body.error || `Extraction failed (${res.status})`);
      }
      await loadDocs();
    } catch (err) {
      setError(err.message || "Extraction failed");
    } finally {
      setExtractingId(null);
    }
  }

  if (!token) {
    return <LoginForm token={token} user={user} onAuth={handleAuth} onLogout={handleLogout} />;
  }

  const selectedDoc = docs.find((d) => (d._id ?? d.id) === selectedId) ?? null;

  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <span className="brand">DocuDesk</span>
            <nav className="nav-tabs" aria-label="Primary">
              {[
                ["documents", "Documents"],
                ["review", "Review"],
                ["ask", "Ask"],
                ["stats", "Stats"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`nav-tab${activeTab === key ? " active" : ""}`}
                  onClick={() => setActiveTab(key)}
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>
          <LoginForm token={token} user={user} onAuth={handleAuth} onLogout={handleLogout} />
        </div>
      </header>

      {activeTab === "documents" && (
        <main className="page-shell">
          <div className="page-header">
            <div>
              <h1 className="page-title">Documents</h1>
              <p className="page-subtitle">
                Upload JPG or PNG invoices (up to 5 MB) and trigger structured extraction.
              </p>
            </div>
            <button type="button" className="btn" onClick={loadDocs} disabled={loading}>
              Refresh
            </button>
          </div>

          <section className="card">
            <form
              onSubmit={handleUpload}
              style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png"
                onChange={handleFileChange}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!file || uploading}
              >
                {uploading ? "Uploading..." : "Upload Invoice"}
              </button>
            </form>
          </section>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <section className="card" style={{ padding: 0 }}>
            {loading ? (
              <p style={{ padding: 20, color: "var(--muted)" }}>Loading documents...</p>
            ) : docs.length === 0 ? (
              <p style={{ padding: 20, color: "var(--muted)" }}>
                No documents uploaded yet. Upload a JPG or PNG invoice above to begin.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Invoice #</th>
                      <th>Total</th>
                      <th>Status</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map((d, index) => {
                      const id = d._id ?? d.id ?? index;
                      const invNo = d.extraction?.fields?.invoiceNumber?.value ?? "—";
                      const total = d.extraction?.fields?.total?.value;
                      const currency = d.extraction?.fields?.currency?.value ?? "";
                      const isBusy = extractingId === id || d.status === "processing";
                      return (
                        <tr key={id}>
                          <td>
                            <strong>{d.originalName}</strong>
                          </td>
                          <td className="mono">{invNo}</td>
                          <td className="num">
                            {total != null ? `${currency ? `${currency} ` : ""}${total}` : "—"}
                          </td>
                          <td>
                            <span className={`badge badge-${d.status}`}>{d.status}</span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: 8 }}>
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={isBusy}
                                onClick={() => handleExtract(id)}
                              >
                                {isBusy ? "Extracting..." : "Extract"}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => {
                                  setSelectedId(id);
                                  setActiveTab("review");
                                }}
                              >
                                Review
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      )}

      {activeTab === "review" && (
        <ReviewPane
          key={`${selectedDoc?._id ?? selectedDoc?.id ?? "none"}:${selectedDoc?.status ?? ""}:${selectedDoc?.extraction?.latencyMs ?? ""}`}
          doc={selectedDoc}
          token={token}
          onExtract={handleExtract}
          onRefresh={loadDocs}
          onBackToDocuments={() => setActiveTab("documents")}
          busy={extractingId === (selectedDoc?._id ?? selectedDoc?.id)}
        />
      )}

      {activeTab === "ask" && (
        <AskPanel
          token={token}
          onSelectDocument={(docId) => {
            setSelectedId(String(docId));
            setActiveTab("review");
          }}
        />
      )}

      {activeTab === "stats" && <StatsPanel />}
    </div>
  );
}
