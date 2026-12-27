import { useCallback, useEffect, useRef, useState } from "react";
import LoginForm from "./LoginForm";
import ReviewPane from "./ReviewPane";

const API = "http://localhost:3000";

function readStoredUser() {
  try {
    const raw = localStorage.getItem("docudesk_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [docs, setDocs] = useState([]);
  const [file, setFile] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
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
  }, []);

  function handleAuth(nextToken, nextUser) {
    setToken(nextToken);
    setUser(nextUser);
    localStorage.setItem("docudesk_token", nextToken);
    localStorage.setItem("docudesk_user", JSON.stringify(nextUser ?? null));
  }

  function handleLogout() {
    setToken("");
    setUser(null);
    localStorage.removeItem("docudesk_token");
    localStorage.removeItem("docudesk_user");
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setError("");
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch(`${API}/documents/upload`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Upload failed (${res.status})`);
      }
      const created = await res.json();
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadDocs();
      const newId = created?._id ?? created?.id;
      if (newId) setSelectedId(newId);
    } catch (err) {
      setError(err.message || "Upload failed");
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
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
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

  const selectedDoc = docs.find((d) => (d._id ?? d.id) === selectedId) ?? null;

  return (
    <main style={{ maxWidth: 1040, margin: "40px auto", padding: "0 16px", fontFamily: "sans-serif" }}>
      <h1>DocuDesk</h1>

      <LoginForm token={token} user={user} onAuth={handleAuth} onLogout={handleLogout} />

      <form onSubmit={handleUpload}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <button type="submit">Upload</button>
      </form>

      {error && (
        <p role="alert" style={{ color: "#b91c1c", marginTop: 12 }}>
          {error}
        </p>
      )}

      {loading ? (
        <p style={{ marginTop: 16 }}>Loading documents...</p>
      ) : (
        <ul style={{ marginTop: 16 }}>
          {docs.map((d, index) => {
            const id = d._id ?? d.id ?? index;
            const isSelected = id === selectedId;
            return (
              <li key={id} style={{ marginBottom: 6 }}>
                <button
                  type="button"
                  onClick={() => setSelectedId(d._id ?? d.id)}
                  style={{ fontWeight: isSelected ? 700 : 400 }}
                >
                  {d.originalName}
                </button>{" "}
                — <strong>{d.status}</strong>
              </li>
            );
          })}
        </ul>
      )}

      <ReviewPane
        key={`${selectedDoc?._id ?? selectedDoc?.id ?? "none"}:${selectedDoc?.status ?? ""}:${selectedDoc?.extraction?.latencyMs ?? ""}`}
        doc={selectedDoc}
        token={token}
        onExtract={handleExtract}
        onRefresh={loadDocs}
        busy={extractingId === (selectedDoc?._id ?? selectedDoc?.id)}
      />
    </main>
  );
}
