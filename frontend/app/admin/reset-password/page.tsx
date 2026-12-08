"use client";

import Link from "next/link";
import { FormEvent, Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function AdminResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/admin/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not reset your password.");
      setMessage(result.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not reset your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-login-shell">
      <section className="admin-login-card admin-login-card--recovery" aria-label="Set a new staff password">
        <div className="admin-login-panel">
          <Link className="admin-login-back" href="/admin/login">Back to sign in</Link>
          <div className="admin-login-heading">
            <span className="admin-login-step">Account recovery</span>
            <h1>Set a new password</h1>
            <p>Choose a password with at least 12 characters.</p>
          </div>
          {!token ? (
            <div className="admin-login-error" role="alert">This reset link is missing its token.</div>
          ) : (
            <form onSubmit={submit} className="admin-login-form">
              <label>
                New password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </label>
              <label>
                Confirm new password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                />
              </label>
              {error && <div className="admin-login-error" role="alert">{error}</div>}
              {message && <div className="admin-login-notice" role="status">{message}</div>}
              <button className="admin-login-submit" type="submit" disabled={busy}>
                {busy ? "Resetting…" : "Reset password"}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

export default function AdminResetPasswordPage() {
  return (
    <Suspense fallback={<main className="admin-login-shell"><section className="admin-login-card">Loading password reset…</section></main>}>
      <AdminResetPasswordForm />
    </Suspense>
  );
}
