import { useState } from "react";

function renderFormattedText(text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function AskPanel({ token, onSelectDocument }) {
  const [question, setQuestion] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleAsk(e) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    setError("");
    try {
      const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const res = await fetch("/api/ask", {
        method: "POST",
        headers,
        body: JSON.stringify({ question }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 429) {
        throw new Error(json.error || "Rate limit exceeded. Please wait a moment and try again.");
      }
      if (!res.ok) {
        throw new Error(json.error || `Ask failed (${res.status})`);
      }
      setData(json);
    } catch (err) {
      setError(err.message || "Ask request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h2 className="page-title">Ask Invoices</h2>
          <p className="page-subtitle">
            Query approved invoices with grounded citations. Answers refuse when evidence is weak.
          </p>
        </div>
      </div>

      <section className="card">
        <form onSubmit={handleAsk} style={{ display: "flex", gap: 8 }}>
          <input
            className="input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about an invoice, vendor, line item, or INV-2026-0042..."
          />
          <button type="submit" className="btn btn-primary" disabled={loading || !question.trim()}>
            {loading ? "Searching..." : "Ask"}
          </button>
        </form>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginTop: 14 }}>
            {error}
          </div>
        )}

        {data && (
          <div style={{ marginTop: 18 }}>
            {data.refused ? (
              <div className="alert alert-warn" style={{ marginBottom: 12 }}>
                <strong>Refused:</strong> {renderFormattedText(data.answer)}
              </div>
            ) : (
              <p style={{ fontSize: 15, lineHeight: 1.6, marginBottom: 10 }}>
                {renderFormattedText(data.answer)}
              </p>
            )}

            <div style={{ display: "flex", gap: 12, color: "var(--muted)", fontSize: 12 }} className="num">
              <span>Confidence: {data.confidence}</span>
              <span>Latency: {data.latencyMs} ms</span>
              {data.flagged && <span className="badge badge-failed">flagged</span>}
            </div>

            {(data.citations || []).length > 0 && (
              <div style={{ marginTop: 16 }}>
                <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                  Citations ({data.citations.length})
                </h3>
                {data.citations.map((src) => (
                  <div key={`${src.index}-${src.chunkIndex}`} className="citation-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span className="mono">
                        [{src.index}] {src.section} · chunk {src.chunkIndex}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onSelectDocument?.(src.documentId)}
                      >
                        Open in Review
                      </button>
                    </div>
                    <pre className="citation-snippet">{src.snippet}</pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
