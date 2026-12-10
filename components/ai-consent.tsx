"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, Sparkles } from "lucide-react";

import { setAiConsentAction } from "@/app/actions";
import { Button, type ButtonProps } from "@/components/ui/primitives";
import { AI_SHARED } from "@/lib/legal";

function Choice({ allow, variant, children }: { allow: boolean; variant: ButtonProps["variant"]; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" name="allow" value={allow ? "yes" : "no"} size="lg" variant={variant} disabled={pending}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {children}
    </Button>
  );
}

/**
 * Asks once, before anything about the player reaches Anthropic (App Review
 * 5.1.2(i)). Either answer is saved on the account; Escape leaves it unasked,
 * so it comes back on the next page. Shaped like the upgrade popup.
 */
export function AiConsent() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="ai-consent-title"
      className="menu-sheet m-0 mt-auto max-h-[92svh] w-full max-w-none overflow-y-auto rounded-t-[30px] bg-bg p-0 text-fg backdrop:bg-[rgb(20_24_15_/_0.55)] sm:m-auto sm:max-w-[440px] sm:rounded-[30px]"
    >
      <form action={setAiConsentAction} className="flex flex-col gap-3.5 px-5 pb-[calc(1.875rem+env(safe-area-inset-bottom))] pt-3">
        <span aria-hidden className="h-[5px] w-10 self-center rounded-full bg-border-strong" />
        <span className="dsp inline-flex h-9 items-center gap-2 self-start rounded-full bg-ink pl-1 pr-3.5 text-[11px] tracking-[0.1em] text-white">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#3a3f33] text-gold">
            <Sparkles className="h-[13px] w-[13px]" />
          </span>
          AI coaching
        </span>
        <h2 id="ai-consent-title" className="dsp text-[34px] leading-[0.98]">
          Let the AI coach read your game?
        </h2>
        <p className="text-[14px] leading-normal text-fg-muted">
          Your swing feedback, round read-outs and answers are written by Claude, an AI model made by Anthropic. To write
          them, we send Anthropic {AI_SHARED}. It never gets your video files, your email or your name, and it does not
          train its models on this data.
        </p>
        <p className="text-[13px] leading-normal text-fg-subtle">
          Say no and everything still works: coaching is then written by the app&apos;s own rules. You can change this any
          time in Profile. More in our{" "}
          <Link href="/privacy" className="font-bold text-accent underline underline-offset-2">
            Privacy policy
          </Link>
          .
        </p>
        <div className="flex flex-col gap-2 pt-1">
          <Choice allow variant="primary">Allow AI coaching</Choice>
          <Choice allow={false} variant="secondary">Not now</Choice>
        </div>
      </form>
    </dialog>
  );
}
