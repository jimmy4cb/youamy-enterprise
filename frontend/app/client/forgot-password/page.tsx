
"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ClientForgotPasswordPage() {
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
        `/client/reset-password?email=${encodeURIComponent(normalizedEmail)}`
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
    <main className="journey-page">
      <section className="journey-panel">
        <Link className="journey-back" href="/sign-in">
          Back to sign in
        </Link>

        <p className="section-kicker">Youamy client account</p>

        <h1>Forgot your password?</h1>

        <p className="journey-intro">
          Enter the email address linked to your client account.
          We will send you a 6-digit password recovery code.
        </p>

        <form className="journey-form" onSubmit={submit}>
          <label>
            Email address
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>

          {error && (
            <p className="journey-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy}>
            {busy ? "Sending code…" : "Send recovery code"}
          </button>
        </form>
      </section>
    </main>
  );
}
