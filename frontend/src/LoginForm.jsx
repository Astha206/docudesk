import { useState } from "react";

const API = "http://localhost:3000";

export default function LoginForm({ token, user, onAuth, onLogout }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);

    const endpoint = mode === "register" ? "/auth/register" : "/auth/login";
    const payload =
      mode === "register"
        ? { email, password, role: "reviewer" }
        : { email, password };

    try {
      const res = await fetch(`${API}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ||
            `${mode === "register" ? "Registration" : "Sign in"} failed (${res.status})`
        );
      }

      if (mode === "register") {
        setMode("login");
        setPassword("");
        setNotice("Account created. Sign in to continue.");
        return;
      }

      onAuth(data.token, data.user);
      setPassword("");
    } catch (err) {
      setError(err.message || "Request failed");
    } finally {
      setBusy(false);
    }
  }

  if (token) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 13, color: "var(--muted)" }}>
          <strong style={{ color: "var(--ink)" }}>{user?.email}</strong>{" "}
          <span className="badge">{user?.role}</span>
        </span>
        <button type="button" className="btn btn-sm" onClick={onLogout}>
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <h1 className="auth-title">DocuDesk</h1>
        <p className="auth-subtitle">
          {mode === "register"
            ? "Create a reviewer account"
            : "Sign in to review invoices and run grounded Q&A"}
        </p>

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="auth-email">
              Email
            </label>
            <input
              id="auth-email"
              className="input"
              type="email"
              placeholder="reviewer@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="auth-password">
              Password
            </label>
            <input
              id="auth-password"
              className="input"
              type="password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {notice && (
            <div className="alert alert-ok" style={{ marginBottom: 12 }}>
              {notice}
            </div>
          )}
          {error && (
            <div className="alert alert-error" role="alert" style={{ marginBottom: 12 }}>
              {error}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy
                ? "Please wait..."
                : mode === "register"
                  ? "Create account"
                  : "Sign in"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setMode((m) => (m === "login" ? "register" : "login"));
                setError("");
                setNotice("");
              }}
            >
              {mode === "login" ? "Need an account? Register" : "Back to Sign in"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
