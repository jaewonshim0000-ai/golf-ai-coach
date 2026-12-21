"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";

import { browserClient } from "@/lib/db/supabase";
import { authButton, authError, authField, authLabel, authNotice } from "./styles";

/**
 * Password recovery.
 *
 * "request" emails a link; "confirm" is where that link lands, with a recovery
 * session already in the cookie, and sets the new password.
 *
 * The request step says the same thing whether or not the address has an
 * account. Telling a stranger which emails are registered here is not worth
 * the small convenience of a more specific message.
 */
export function ResetForm({ mode }: { mode: "request" | "confirm" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    setPending(true);
    try {
      if (mode === "request") {
        const email = String(data.get("email") ?? "").trim();
        const { error: sendError } = await supabase.auth.resetPasswordForEmail(email, {
          // The phone app has no address of its own for the email link; the website takes it.
          redirectTo: `${process.env.NEXT_PUBLIC_APP_BUNDLE === "1" ? process.env.NEXT_PUBLIC_APP_SERVER || "https://www.golfdoc.golf" : window.location.origin}/auth/callback?next=/reset/confirm`,
        });
        if (sendError) throw sendError;
        setNotice("If that address has an account, a reset link is on its way.");
        return;
      }

      const password = String(data.get("password") ?? "");
      const confirm = String(data.get("confirm") ?? "");
      if (password !== confirm) {
        setError("Those passwords do not match.");
        return;
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      router.push("/home");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "That did not work. Request a new link and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3.5">
      {mode === "request" ? (
        <label className="flex flex-col gap-1.5">
          <span className={authLabel}>Email</span>
          <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required className={authField} />
        </label>
      ) : (
        <>
          <label className="flex flex-col gap-1.5">
            <span className={authLabel}>New password</span>
            <input name="password" type="password" autoComplete="new-password" required minLength={8} aria-describedby="rs-hint" className={authField} />
            <span id="rs-hint" className="px-1 text-[12.5px] text-[#62665E]">At least 8 characters</span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={authLabel}>Repeat it</span>
            <input name="confirm" type="password" autoComplete="new-password" required minLength={8} className={authField} />
          </label>
        </>
      )}

      {error ? (
        <p role="alert" className={authError}>
          {error}
          {mode === "confirm" ? (
            <>
              {" "}
              <Link href="/reset" className="underline">
                Request a new link
              </Link>
              .
            </>
          ) : null}
        </p>
      ) : null}

      {notice ? (
        <p role="status" className={authNotice}>
          {notice}
        </p>
      ) : null}

      <button type="submit" className={authButton} disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {mode === "request" ? "Send reset link" : "Set new password"}
      </button>
    </form>
  );
}
