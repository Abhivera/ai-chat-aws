import React, { useState } from "react";
import { toast } from "react-toastify";
import styles from "./AuthPage.module.css";

function AuthPage({ onLogin, onRegister }) {
  const [tab, setTab] = useState("signin");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (tab === "signin") {
        await onLogin({ username, password });
      } else {
        await onRegister({ username, displayName, password });
      }
    } catch (err) {
      const msg =
        err.response?.data?.error || err.message || "Something went wrong";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>💬 P2P Chat</h1>
        <div className={styles.tabs}>
          <button
            type="button"
            className={tab === "signin" ? styles.tabActive : styles.tab}
            onClick={() => setTab("signin")}
          >
            Sign In
          </button>
          <button
            type="button"
            className={tab === "signup" ? styles.tabActive : styles.tab}
            onClick={() => setTab("signup")}
          >
            Create Account
          </button>
          <span
            className={styles.tabIndicator}
            style={{ transform: tab === "signin" ? "translateX(0)" : "translateX(100%)" }}
          />
        </div>
        <form onSubmit={handleSubmit} className={styles.form}>
          <label className={styles.label}>
            Username
            <input
              className={styles.input}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
            />
          </label>
          {tab === "signup" && (
            <label className={styles.label}>
              Display Name
              <input
                className={styles.input}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </label>
          )}
          <label className={styles.label}>
            Password
            <input
              className={styles.input}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={tab === "signin" ? "current-password" : "new-password"}
              required
              minLength={6}
            />
          </label>
          {error && <p className={styles.error}>{error}</p>}
          <button type="submit" className={styles.submit} disabled={loading}>
            {loading ? "Please wait…" : tab === "signin" ? "Sign In" : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default AuthPage;
