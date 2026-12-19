"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, Loader2 } from "lucide-react";

import { browserClient } from "@/lib/db/supabase";
import { LEGAL } from "@/lib/legal";

const field =
  "h-[58px] w-full rounded-[20px] border-[1.5px] border-transparent bg-[#F4F3EF] px-5 text-[17px] text-[#141612] focus:border-[#141612] focus:bg-white";
const label = "text-[13px] font-medium text-[#62665E]";

/** Email + password sign-up against Supabase, in the create-account design. */
export function SignupForm({ wantsPremium = false }: { wantsPremium?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pwOk = password.length >= 8;
  // Looks ready; the button stays clickable so the browser can say what is missing.
  const ready = name.trim() !== "" && /.+@.+\..+/.test(email) && pwOk && agree;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const supabase = browserClient();
    if (!supabase) {
      setError("Supabase is not configured.");
      return;
    }
    setPending(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          // When they agreed, kept with the account.
          data: { name: name.trim(), terms_accepted_at: new Date().toISOString(), ...(wantsPremium ? { wants_premium: true } : {}) },
        },
      });
      if (signUpError) throw signUpError;
      if (!data.session) {
        // Only when Supabase still has "Confirm email" on; it is off for now.
        setNotice("Your account needs email confirmation before you can sign in. Please contact support.");
        return;
      }
      router.push("/home");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-up failed. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3.5">
      <label className="flex flex-col gap-1.5">
        <span className={label}>Name</span>
        <input name="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required className={field} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className={label}>Email</span>
        <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" required className={field} />
      </label>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="su-pw" className={label}>Password</label>
        <div className="relative">
          <input
            id="su-pw"
            name="password"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            aria-describedby="su-pw-hint"
            className={`${field} pr-[84px]`}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            className="absolute right-[7px] top-[7px] h-11 rounded-[14px] bg-white px-3.5 text-[13px] font-semibold text-[#141612]"
          >
            {show ? "Hide" : "Show"}
          </button>
        </div>
        <div className="flex items-center gap-2.5 px-1 pt-0.5">
          <span aria-hidden className="h-1 max-w-[120px] flex-1 overflow-hidden rounded-full bg-[#ECEAE3]">
            <span
              className="block h-full rounded-full transition-[width] duration-300"
              style={{ width: `${Math.min(100, Math.round((password.length / 8) * 100))}%`, background: pwOk ? "#5C7A2A" : "#E8C547" }}
            />
          </span>
          <span id="su-pw-hint" className={`text-[12.5px] ${pwOk ? "text-[#3F5A1A]" : "text-[#62665E]"}`}>At least 8 characters</span>
        </div>
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-[20px] bg-[#F4F3EF] px-4 py-3.5">
        <input type="checkbox" name="terms" checked={agree} onChange={(e) => setAgree(e.target.checked)} required className="peer sr-only" />
        <span
          aria-hidden
          className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[9px] border-[1.5px] transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#E8C547] ${agree ? "border-[#141612] bg-[#141612]" : "border-[#B8BAB2] bg-white"}`}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#E8C547" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity={agree ? 1 : 0}>
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </span>
        <span className="text-[13.5px] leading-[1.45] text-[#3E4238]">
          I&apos;m {LEGAL.minAge} or older and agree to the{" "}
          <Link href="/terms" className="font-semibold text-[#141612] underline">Terms</Link> and the{" "}
          <Link href="/privacy" className="font-semibold text-[#141612] underline">Privacy policy</Link>.
        </span>
      </label>

      {error ? <p role="alert" className="rounded-[16px] bg-[#FBE9E5] px-4 py-3 text-[14px] text-[#9A2B1B]">{error}</p> : null}
      {notice ? <p role="status" className="rounded-[16px] bg-[#EEF3E4] px-4 py-3 text-[14px] text-[#3F5A1A]">{notice}</p> : null}

      <button
        type="submit"
        disabled={pending}
        className={`flex h-[58px] items-center justify-center gap-2.5 rounded-full text-[16px] font-semibold ${ready ? "su-go bg-[#141612] text-white" : "bg-[#E4E2DB] text-[#5E6157]"}`}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Create account
        {ready && !pending ? <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.2} /> : null}
      </button>
    </form>
  );
}
