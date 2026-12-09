"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AdminLoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [step, setStep] = useState<"password" | "verify">("password");
  const [factorId, setFactorId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function finishLogin() {
    const response = await fetch("/api/admin/auth/check", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) {
      await supabase.auth.signOut({ scope: "local" });
      throw new Error(result.error || "This account cannot access the staff workspace.");
    }
    router.replace("/admin");
    router.refresh();
  }

  useEffect(() => {
    let active = true;
    async function checkExistingSession() {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError && userError.name !== "AuthSessionMissingError") throw userError;
      if (!userData.user || !active) return;

      const { data: assurance, error: assuranceError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) throw assuranceError;
      if (assurance.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
        const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
        if (factorsError) throw factorsError;
        const factor = factors.totp.find((candidate) => candidate.status === "verified");
        if (!factor) throw new Error("No verified authenticator factor is available for this account.");
        if (active) {
          setFactorId(factor.id);
          setStep("verify");
        }
        return;
      }

      await finishLogin();
    }

    checkExistingSession().catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not verify your staff session.");
    });
    return () => { active = false; };
  }, [router, supabase]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = new FormData(event.currentTarget);
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: String(data.get("email") || "").trim().toLowerCase(),
        password: String(data.get("password") || ""),
      });
      if (signInError) throw signInError;

      const { data: assurance, error: assuranceError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) throw assuranceError;
      if (assurance.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
        const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
        if (factorsError) throw factorsError;
        const factor = factors.totp.find((candidate) => candidate.status === "verified");
        if (!factor) throw new Error("No verified authenticator factor is available for this account.");
        setFactorId(factor.id);
        setStep("verify");
        return;
      }
      await finishLogin();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = new FormData(event.currentTarget);
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error) throw challenge.error;
      const verification = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: String(data.get("code") || "").trim(),
      });
      if (verification.error) throw verification.error;
      await finishLogin();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not verify the authenticator code.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="admin-login-shell">
      <section className="admin-login-card" aria-label="Administration sign in">
        <aside className="admin-login-brand">
          <Image
            src="/yel-logo.jpg"
            alt="Youamy Enterprises Limited"
            width={88}
            height={66}
            priority
          />
          <div className="admin-login-brand-copy">
            <p>Administration</p>
            <h2>One workspace.<br />Every division.</h2>
          </div>
          <span className="admin-login-brand-mark" aria-hidden="true">YEL</span>
        </aside>

        <div className="admin-login-panel">
          <Link className="admin-login-back" href="/">← Public website</Link>
          <div className="admin-login-heading">
            <span className="admin-login-step">
              {step === "password" ? "Secure access" : "Identity check"}
            </span>
            <h1>{step === "password" ? "Welcome back" : "Enter verification code"}</h1>
            <p>
              {step === "password"
                ? "Sign in to manage Youamy Enterprises."
                : "Open your authenticator app and enter the six-digit code."}
            </p>
          </div>

          {step === "password" ? (
            <form onSubmit={signIn} className="admin-login-form">
              <label>
                Work email
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="name@youamyenterprises.com"
                  required
                />
              </label>
              <label>
                Password
                <span className="admin-password-field">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </span>
              </label>
              {error && <div className="admin-login-error" role="alert">{error}</div>}
              <button className="admin-login-submit" type="submit" disabled={loading}>
                {loading ? "Signing in…" : "Sign in"}
              </button>
              <Link className="admin-login-forgot" href="/admin/forgot-password">Forgot your password?</Link>
            </form>
          ) : (
            <form onSubmit={verify} className="admin-login-form">
              <label>
                Verification code
                <input
                  className="admin-totp-input"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  placeholder="000000"
                  required
                />
              </label>
              {error && <div className="admin-login-error" role="alert">{error}</div>}
              <button className="admin-login-submit" type="submit" disabled={loading}>
                {loading ? "Verifying…" : "Verify and continue"}
              </button>
              <button
                className="admin-login-secondary"
                type="button"
                onClick={async () => {
                  await supabase.auth.signOut({ scope: "local" });
                  setFactorId("");
                  setError("");
                  setStep("password");
                }}
              >
                Back to sign in
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
