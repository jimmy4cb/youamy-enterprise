
"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AdminResetPasswordPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setEmail((params.get("email") || "").trim().toLowerCase());
  }, []);

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token: otp.trim(),
        type: "recovery",
      });

      if (verifyError) throw verifyError;

      // Confirm that the verified Supabase account belongs to
      // an active staff account.
      const response = await fetch("/api/admin/auth/recovery-check", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        await supabase.auth.signOut({ scope: "local" });

        throw new Error(
          result.error ||
            "This account is not authorized for staff recovery."
        );
      }

      setOtpVerified(true);
      setMessage(
        "Your staff recovery code is verified. You can now choose a new password."
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The recovery code is invalid or has expired."
      );
    } finally {
      setBusy(false);
    }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (password.length < 12) {
      setError("Your password must contain at least 12 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);

    try {
      // Update the password in Supabase Auth.
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) throw updateError;

      // End the local recovery session.
      const { error: signOutError } = await supabase.auth.signOut({
        scope: "local",
      });

      if (signOutError) throw signOutError;

      setMessage(
        "Your password has been updated successfully. You can now sign in."
      );

      setPassword("");
      setConfirmPassword("");
      setOtp("");
      setOtpVerified(false);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not update your password. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-login-shell">
      <section
        className="admin-login-card admin-login-card--recovery"
        aria-label="Set a new staff password"
      >
        <div className="admin-login-panel">
          <Link className="admin-login-back" href="/admin/login">
            Back to sign in
          </Link>

          <div className="admin-login-heading">
            <span className="admin-login-step">Account recovery</span>

            <h1>
              {otpVerified
                ? "Set a new password"
                : "Verify your recovery code"}
            </h1>

            <p>
              {otpVerified
                ? "Choose a strong password with at least 12 characters."
                : "Enter the six-digit recovery code sent to your work email."}
            </p>
          </div>

          {!email ? (
            <div className="admin-login-error" role="alert">
              Recovery email is missing. Please request a new recovery code.
            </div>
          ) : !otpVerified ? (
            <form onSubmit={verifyCode} className="admin-login-form">
              <label>
                Work email
                <input type="email" value={email} readOnly />
              </label>

              <label>
                Six-digit recovery code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={otp}
                  onChange={(event) =>
                    setOtp(
                      event.target.value.replace(/\D/g, "").slice(0, 6)
                    )
                  }
                  placeholder="123456"
                  required
                />
              </label>

              {error && (
                <div className="admin-login-error" role="alert">
                  {error}
                </div>
              )}

              <button
                className="admin-login-submit"
                type="submit"
                disabled={busy || otp.length !== 6}
              >
                {busy ? "Verifying…" : "Verify recovery code"}
              </button>
            </form>
          ) : (
            <form onSubmit={updatePassword} className="admin-login-form">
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
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  required
                />
              </label>

              {error && (
                <div className="admin-login-error" role="alert">
                  {error}
                </div>
              )}

              <button
                className="admin-login-submit"
                type="submit"
                disabled={busy}
              >
                {busy ? "Updating password…" : "Update password"}
              </button>
            </form>
          )}

          {message && (
            <p className="admin-login-notice" role="status">
              {message}
            </p>
          )}

          {message.includes("updated successfully") && (
            <Link className="admin-login-back" href="/admin/login">
              Continue to staff sign in
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}
