"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";

import { browserClient } from "@/lib/db/supabase";
import { authButton, authError, authField, authLabel } from "./styles";

/**
 * Email + password sign-in against Supabase. Only rendered when Supabase is
 * configured - in demo mode the page shows the demo entry point instead.
 * Sign-up has its own form (components/auth/signup-form.tsx).
 */
export function AuthForm({ initialError = null, next = "/home" }: { initialError?: string | null; next?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  // One password box with a reveal, instead of typing it twice blind.
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const supabase = browserClient();
    if (!supabase) {
      setError("Supabase is not configured.");
      return;
    }

    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    setPending(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError?.code === "email_not_confirmed") {
        // Supabase checks the password first, so only the account's owner gets here.
        const { error: resendError } = await supabase.auth.resend({ type: "signup", email });
        setError(
          resendError
            ? "Confirm your email first: open the link we emailed you, then sign in."
            : "Confirm your email first. We just sent you a new link; open it, then sign in.",
        );
        return;
      }
      if (signInError) throw signInError;
      router.push(next);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3.5">
      <label className="flex flex-col gap-1.5">
        <span className={authLabel}>Email</span>
        <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required className={authField} />
      </label>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="si-pw" className={authLabel}>Password</label>
        <div className="relative">
          <input
            id="si-pw"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            minLength={8}
            className={`${authField} pr-[84px]`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-[7px] top-[7px] h-11 rounded-[14px] bg-white px-3.5 text-[13px] font-semibold text-[#141612]"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className={authError}>
          {error}
        </p>
      ) : null}

      <button type="submit" className={authButton} disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Sign in
      </button>
    </form>
  );
}
