import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, ChevronLeft, Mail, RotateCcw } from "lucide-react";

import { setFeedbackStatusAction } from "@/app/actions";
import { LocalDate } from "@/components/ui/local-date";
import { Button, RoundButton, ScreenTitle, TopBar, chip } from "@/components/ui/primitives";
import * as repo from "@/lib/db/repo";
import { FEEDBACK_AREAS, type Feedback } from "@/lib/feedback";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inbox", robots: { index: false } };
export const dynamic = "force-dynamic";

const PLATFORM = { web: "Website", ios: "iPhone app", android: "Android app" } as const;

/**
 * The owner's inbox: every player's feedback, newest first. Only addresses in
 * ADMIN_EMAILS get past the check; everyone else gets a 404, as if the page
 * were not there. Reads with the service-role key (repo.getInbox).
 */
export default async function InboxPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await repo.currentUser();
  if (!user || !repo.ownsInbox(user)) notFound();
  const all = (await searchParams).show === "all";

  let items: Feedback[] = [];
  let problem: string | null = null;
  try {
    items = await repo.getInbox();
  } catch (error) {
    problem = error instanceof Error ? error.message : "The inbox could not be read.";
  }
  const open = items.filter((item) => item.status === "new");
  const shown = all ? items : open;

  return (
    <div className="flex flex-col gap-4">
      <TopBar
        left={
          <RoundButton href="/profile" label="Back to Profile">
            <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </RoundButton>
        }
      />
      <ScreenTitle>Inbox</ScreenTitle>
      <p className="text-[14px] text-fg-muted">
        {open.length === 0 ? "Nothing new." : `${open.length} new message${open.length === 1 ? "" : "s"}.`} Players send these from
        Profile → Send feedback.
      </p>
      <nav aria-label="Show" className="flex gap-2">
        <Link href="/inbox" aria-current={!all ? "page" : undefined} className={chip(!all)}>New · {open.length}</Link>
        <Link href="/inbox?show=all" aria-current={all ? "page" : undefined} className={chip(all)}>All · {items.length}</Link>
      </nav>

      {problem ? (
        <p role="alert" className="rounded-2xl bg-bad-soft px-3.5 py-2.5 text-[13px] text-bad">
          {problem} If the feedback table is missing, apply supabase/migrations/0014_feedback.sql.
        </p>
      ) : null}

      {shown.map((item) => (
        <article key={item.id} className={cn("flex flex-col gap-2.5 rounded-[24px] p-4", item.status === "new" ? "bg-surface shadow-[var(--shadow-card)]" : "bg-surface/60")}>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em]">
            <span className={cn("rounded-full px-2.5 py-1", item.kind === "broken" ? "bg-bad-soft text-bad" : "bg-accent-soft text-accent-strong")}>
              {item.kind === "broken" ? "Not working" : "Idea"}
            </span>
            <span className="rounded-full bg-surface-2 px-2.5 py-1">{FEEDBACK_AREAS[item.area]}</span>
            <span className="text-fg-subtle">{PLATFORM[item.platform]} · <LocalDate iso={item.created_at} /></span>
          </div>
          <p className="whitespace-pre-line text-[14px] leading-normal">{item.message}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-track pt-2.5">
            {item.email ? (
              <a
                href={`mailto:${item.email}?subject=${encodeURIComponent("Your Golf AI Coach feedback")}`}
                className="inline-flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold text-accent underline underline-offset-2"
              >
                <Mail className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.name ? `${item.name} · ` : ""}{item.email}</span>
              </a>
            ) : <span />}
            <form action={setFeedbackStatusAction}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="status" value={item.status === "new" ? "done" : "new"} />
              <Button type="submit" size="sm" variant={item.status === "new" ? "primary" : "secondary"}>
                {item.status === "new" ? <><Check className="h-3.5 w-3.5" /> Mark done</> : <><RotateCcw className="h-3.5 w-3.5" /> Reopen</>}
              </Button>
            </form>
          </div>
        </article>
      ))}
      {!problem && shown.length === 0 ? <p className="py-6 text-center text-[13px] text-fg-subtle">{all ? "No feedback yet." : "You're all caught up."}</p> : null}
    </div>
  );
}
