import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { FeedbackForm } from "@/components/feedback-form";
import { LocalDate } from "@/components/ui/local-date";
import { RoundButton, ScreenTitle, TopBar } from "@/components/ui/primitives";
import * as repo from "@/lib/db/repo";
import { FEEDBACK_AREAS, FEEDBACK_KINDS, type Feedback } from "@/lib/feedback";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Send feedback" };
export const dynamic = "force-dynamic";

export default async function FeedbackPage() {
  const user = await repo.currentUser();
  if (!user) return null;
  // Without migration 0014 the list is empty and sending says why; the page still opens.
  const sent: Feedback[] = await repo.getMyFeedback(user.id).catch(() => []);

  return (
    <div className="flex flex-col gap-4">
      <TopBar
        left={
          <RoundButton href="/profile" label="Back to Profile">
            <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </RoundButton>
        }
        right={repo.ownsInbox(user) ? <Link href="/inbox" className="dsp text-[11px] text-accent underline underline-offset-2">Open inbox</Link> : undefined}
      />
      <ScreenTitle>
        Send
        <br />
        feedback
      </ScreenTitle>
      <p className="text-[14px] leading-normal text-fg-muted">
        Something not working, or an idea to make the app better? It goes straight to the people who build it.
      </p>

      <FeedbackForm />

      {sent.length > 0 ? (
        <section aria-labelledby="sent" className="flex flex-col gap-2">
          <h2 id="sent" className="dsp mb-1 text-[22px] leading-none">You sent</h2>
          {sent.map((item) => (
            <article key={item.id} className="flex flex-col gap-1.5 rounded-[22px] bg-surface px-4 py-3.5">
              <div className="flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-[0.08em] text-fg-subtle">
                <span>{FEEDBACK_AREAS[item.area]} · <LocalDate iso={item.created_at} /></span>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1", item.status === "done" ? "bg-accent-soft text-accent-strong" : "bg-surface-2")}>
                  {item.status === "done" ? "Done" : "Received"}
                </span>
              </div>
              <p className="text-[13px] font-semibold">{FEEDBACK_KINDS[item.kind]}</p>
              <p className="whitespace-pre-line text-[13.5px] leading-normal text-fg-muted">{item.message}</p>
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}
