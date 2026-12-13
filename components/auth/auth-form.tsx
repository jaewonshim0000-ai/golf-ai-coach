"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import { browserClient } from "@/lib/db/supabase";
import { LEGAL } from "@/lib/legal";
import { Button, Field, Input } from "@/components/ui/primitives";

/**
 * Email + password auth against Supabase. Only rendered when Supabase is
 * configured - in demo mode the page shows the demo entry point instead.
 */
export function AuthForm({
  mode,
  initialError = null,
  wantsPremium = false,
}: {
  mode: "login" | "signup";
  initialError?: string | null;
  /** Came from Premium on the pricing page: onboarding sends them back there. */
  wantsPremium?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  // One password box with a reveal, instead of typing it twice blind.
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const supabase = browserClient();
    if (!supabase) {
      setError("Supabase is not configured.");
      return;
    }

    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const name = String(data.get("name") ?? "").trim();

    setPending(true);
    try {
      if (mode === "signup") {
        const { data: result, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            // When they agreed, kept with the account.
            data: { name, terms_accepted_at: new Date().toISOString(), ...(wantsPremium ? { wants_premium: true } : {}) },
          },
        });
        if (signUpError) throw signUpError;
        if (!result.session) {
          // Only when Supabase still has "Confirm email" on; it is off for now.
          setNotice("Your account needs email confirmation before you can sign in. Please contact support.");
          return;
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
      }
      router.push("/practice");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {mode === "signup" ? (
        <Field label="Name">
          <Input name="name" autoComplete="name" required maxLength={80} />
        </Field>
      ) : null}

      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>

      <div className="relative">
        <Field label="Password" hint={mode === "signup" ? "At least 8 characters" : undefined}>
          <Input
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            required
            minLength={8}
            className="pr-12"
          />
        </Field>
        <button
          type="button"
          onClick={() => setShowPassword((shown) => !shown)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          aria-pressed={showPassword}
          className="absolute right-2 top-[2.05rem] flex h-[34px] w-[34px] items-center justify-center rounded-full text-fg-muted hover:text-fg"
        >
          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>

      {mode === "signup" ? (
        <label className="flex items-start gap-2.5 text-sm text-fg-muted">
          <input type="checkbox" name="terms" required className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--c-accent)]" />
          <span>
            I&apos;m {LEGAL.minAge} or older and agree to the{" "}
            <Link href="/terms" className="text-accent hover:underline">Terms</Link> and the{" "}
            <Link href="/privacy" className="text-accent hover:underline">Privacy policy</Link>.
          </span>
        </label>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="rounded-lg bg-good-soft px-3 py-2 text-sm text-good">
          {notice}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {mode === "signup" ? "Create account" : "Sign in"}
      </Button>
    </form>
  );
}
