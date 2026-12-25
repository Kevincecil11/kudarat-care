"use client";
import { useState, type FormEvent } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { Field } from "../forms/Field";

// Default: passwordless. Supabase emails a secure one-time link that brings the user back to this page.
// allowPassword adds email + password sign-in (used on /admin, including the temporary admin login).
export function SignInForm({
  title = "Sign in or create an account",
  lead = "We will email you a secure login link. No password needed.",
  allowPassword = false,
}: {
  title?: string;
  lead?: string;
  allowPassword?: boolean;
}) {
  const [mode, setMode] = useState<"link" | "password">(allowPassword ? "password" : "link");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const supabase = getSupabaseBrowser();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const password = String(data.get("password") ?? "");
    if (!supabase) {
      setError("Sign-in is not connected on this build.");
      return;
    }
    setBusy(true);
    setError(null);

    if (mode === "password") {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (err) setError(err.status === 429 ? "Too many attempts. Please wait a few minutes and try again." : "That email and password do not match.");
      return;
    }

    const { error: err } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.href.split("#")[0], shouldCreateUser: true },
    });
    setBusy(false);
    if (err) {
      setError(err.status === 429 ? "Too many login emails were sent. Please wait a few minutes and try again." : "We could not send the login link. Please check the email and try again.");
      return;
    }
    setSentTo(email);
  };

  if (sentTo) {
    return (
      <div className="card form" role="status">
        <h2 className="form__title">Check your inbox</h2>
        <p>
          We sent a login link to <b>{sentTo}</b>. Open it on this device to sign in. It may take a minute, and it can land in spam.
        </p>
        <button type="button" className="text-btn" onClick={() => setSentTo(null)}>
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2 className="form__title">{title}</h2>
      <p className="muted">{mode === "password" ? "Sign in with your admin email and password." : lead}</p>
      <Field label="Email" htmlFor="a-email">
        <input id="a-email" name="email" type="email" className="input" required autoComplete="email" />
      </Field>
      {mode === "password" ? (
        <Field label="Password" htmlFor="a-password">
          <input id="a-password" name="password" type="password" className="input" required autoComplete="current-password" />
        </Field>
      ) : null}
      {error ? (
        <p className="form__error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
        {busy ? (mode === "password" ? "Signing in…" : "Sending link…") : mode === "password" ? "Sign in" : "Email me a login link"}
      </button>
      {allowPassword ? (
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            setError(null);
            setMode(mode === "password" ? "link" : "password");
          }}
        >
          {mode === "password" ? "Email me a login link instead" : "Sign in with a password instead"}
        </button>
      ) : null}
    </form>
  );
}
