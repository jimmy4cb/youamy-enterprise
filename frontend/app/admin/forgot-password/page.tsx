"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

export default function AdminForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not request a password reset.");
      setMessage(result.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not request a password reset.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-login-shell">
      <section className="admin-login-card admin-login-card--recovery" aria-label="Staff password recovery">
        <div className="admin-login-panel">
          <Link className="admin-login-back" href="/admin/login">Back to sign in</Link>
          <div className="admin-login-heading">
            <span className="admin-login-step">Account recovery</span>
            <h1>Forgot your password?</h1>
            <p>Enter your work email and we will send a secure reset link if an active staff account exists.</p>
          </div>
          <form onSubmit={submit} className="admin-login-form">
            <label>
              Work email
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            {error && <div className="admin-login-error" role="alert">{error}</div>}
            {message && <div className="admin-login-notice" role="status">{message}</div>}
            <button className="admin-login-submit" type="submit" disabled={busy}>
              {busy ? "Sending…" : "Send reset link"}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
