
"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ClientResetPasswordPage() {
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

      setOtpVerified(true);
      setMessage("Your recovery code is verified. You can now choose a new password.");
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

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) throw updateError;

      const { error: signOutError } = await supabase.auth.signOut({
        scope: "local",
      });

      if (signOutError) throw signOutError;

      setMessage("Your password has been updated successfully. You can now sign in.");
      setPassword("");
      setConfirmPassword("");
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
    <main className="journey-page">
      <section className="journey-panel">
        <Link className="journey-back" href="/sign-in">
          Back to sign in
        </Link>

        <p className="section-kicker">Youamy client account</p>

        <h1>
          {otpVerified ? "Choose a new password" : "Verify your recovery code"}
        </h1>

        <p className="journey-intro">
          {otpVerified
            ? "Enter your new password below."
            : "Enter the 6-digit code sent to your email address."}
        </p>

        {!email ? (
          <p className="journey-error" role="alert">
            Recovery email is missing. Please request a new recovery code.
          </p>
        ) : !otpVerified ? (
          <form className="journey-form" onSubmit={verifyCode}>
            <label>
              Email address
              <input type="email" value={email} readOnly />
            </label>

            <label>
              6-digit recovery code
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]{6}"
                value={otp}
                onChange={(event) =>
                  setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="123456"
                required
              />
            </label>

            {error && (
              <p className="journey-error" role="alert">{error}</p>
            )}

            <button type="submit" disabled={busy || otp.length !== 6}>
              {busy ? "Verifying…" : "Verify recovery code"}
            </button>
          </form>
        ) : (
          <form className="journey-form" onSubmit={updatePassword}>
            <label>
              New password
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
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
                minLength={8}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </label>

            {error && (
              <p className="journey-error" role="alert">{error}</p>
            )}

            <button type="submit" disabled={busy}>
              {busy ? "Updating password…" : "Update password"}
            </button>
          </form>
        )}

        {message && (
          <p role="status" className="journey-intro">
            {message}
          </p>
        )}

        {message.includes("updated successfully") && (
          <Link className="journey-back" href="/sign-in">
            Continue to sign in
          </Link>
        )}
      </section>
    </main>
  );
}
