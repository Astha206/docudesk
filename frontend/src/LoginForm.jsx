import { useState } from "react";

const API = "http://localhost:3000";


// Export LoginForm and read auth props passed down from App.jsx:
// - token: current JWT string (empty/falsy when logged out)
// - user: object with signed-in user details (e.g., email, role)
// - onAuth: callback to store token & user in App.jsx after login
// - onLogout: callback to clear auth state on logout

export default function LoginForm({ token, user, onAuth, onLogout }) {
  //const [stateValue, setStateValue] = useState(initialValue);

  // Tracks whether the form is in "login" mode or "register" mode.
  const [mode, setMode] = useState("login"); // "login" | "register"
  // Stores the email address currently typed into the email input.
  const [email, setEmail] = useState("");
  // Stores the password currently typed into the password input.
  const [password, setPassword] = useState("");
  // Stores an error message (e.g., 401/network failure) to display in red.
  const [error, setError] = useState("");
  // Stores a success/info message (e.g., account created) to display in green.
  const [notice, setNotice] = useState("");
  

// Async function that runs when the user clicks the submit button on the form.
  async function handleSubmit(e) {
    // Stop the browser from reloading the page (which would wipe React state).
    e.preventDefault();
    // Clear any old red error or green notice messages from the previous attempt.
    setError("");
    setNotice("");

    // Pick the backend URL based on whether the user is registering or logging in.
    const endpoint = mode === "register" ? "/auth/register" : "/auth/login";
    // Build the outgoing JSON object; self-registration is locked to "reviewer" role.
    const payload =
      mode === "register"
        ? { email, password, role: "reviewer" }
        : { email, password };

    try {
      // Send a POST request to the backend with JSON text in the request body.
      const res = await fetch(`${API}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      // Parse the backend's JSON reply into a JS object; fall back to {} if invalid/empty.
      const data = await res.json().catch(() => ({}));
      // If HTTP status is not 200-299, throw an Error so it jumps to the catch block.
      if (!res.ok) {
        throw new Error(
          data.error ||
            `${mode === "register" ? "Registration" : "Login"} failed (${res.status})`
        );
      }

      // After registering, flip back to login mode, clear the password, and show a message.
      if (mode === "register") {
        setMode("login");
        setPassword("");
        setNotice("Account created. Click Log in to continue.");
        return;
      }

      // After logging in, hand the JWT token and user info up to App.jsx, then clear password.
      onAuth(data.token, data.user);
      setPassword("");
    } catch (err) {
      // Show the thrown error message (or a generic fallback) in the red banner.
      setError(err.message || "Request failed");
    }
  }

  // Skip the login form when a JWT token is already stored in App.jsx state.
  if (token) {
    return (
      // Outer wrapper with bottom spacing (inline style object inside JSX braces).
      <div style={{ marginBottom: 16 }}>
        {/* Safe optional chaining (?.) avoids crashes if user is briefly null/undefined; {" "} adds a space. */}
        Signed in as <strong>{user?.email}</strong> ({user?.role}){" "}
        {/* type="button" prevents accidental form submission; onClick clears auth state in App.jsx. */}
        <button type="button" onClick={onLogout}>
          Log out
        </button>
      </div>
    );
  }

  
  return (
    <div style={{ marginBottom: 16 }}>
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", gap: 8, alignItems: "center" }}
      >
        <input
          type="email"
          placeholder="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)} 
          required
        />
        <input
          type="password"
          placeholder="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)} 
          required
        />
        <button type="submit">
          {mode === "register" ? "Create account" : "Log in"}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode((m) => (m === "login" ? "register" : "login"));
            setError("");
            setNotice("");
          }}
        >
          {mode === "login" ? "Need an account? Register" : "Back to Log in"}
        </button>
      </form>
      {notice && <p style={{ color: "#15803d", marginTop: 6 }}>{notice}</p>}
      {error && <p style={{ color: "#b91c1c", marginTop: 6 }}>{error}</p>}
    </div>
  );
}
