"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AdminForgotPasswordPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    const normalizedEmail = email.trim().toLowerCase();

    try {
      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(normalizedEmail);

      if (resetError) throw resetError;

      router.push(
        `/admin/reset-password?email=${encodeURIComponent(normalizedEmail)}`
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not send the recovery code. Please try again."
      );
      setBusy(false);
    }
  }

  return (
    <main className="admin-login-shell">
      <section
        className="admin-login-card admin-login-card--recovery"
        aria-label="Staff password recovery"
      >
        <div className="admin-login-panel">
          <Link className="admin-login-back" href="/admin/login">
            Back to sign in
          </Link>

          <div className="admin-login-heading">
            <span className="admin-login-step">Account recovery</span>
            <h1>Forgot your password?</h1>
            <p>
              Enter your work email. We will send you a six-digit
              password recovery code.
            </p>
          </div>

          <form onSubmit={submit} className="admin-login-form">
            <label>
              Work email
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@youamyenterprises.com"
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
              {busy ? "Sending code…" : "Send recovery code"}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}