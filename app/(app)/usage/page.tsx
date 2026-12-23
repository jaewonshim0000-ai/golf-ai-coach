import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { Card, RoundButton, ScreenTitle, TopBar } from "@/components/ui/primitives";
import * as repo from "@/lib/db/repo";

export const metadata: Metadata = { title: "App usage", robots: { index: false } };
export const dynamic = "force-dynamic";

const PERIOD: Record<number, string> = { 1: "24 hours", 7: "7 days", 30: "30 days" };

const GROUPS = [
  ["People", [["joined", "Signed up"], ["opened", "Opened the app"], ["active", "Logged golf"]]],
  ["What they logged", [["swings", "Swings"], ["rounds", "Rounds"], ["practice", "Practice results"]]],
] as const;

/**
 * How many people use GolfDoc. Like the inbox, only ADMIN_EMAILS get past the
 * check and everyone else gets a 404. Totals only (repo.getOwnerStats).
 */
export default async function UsagePage() {
  const user = await repo.currentUser();
  if (!user || !repo.ownsInbox(user)) notFound();

  let stats: repo.OwnerStats | null = null;
  let problem: string | null = null;
  try {
    stats = await repo.getOwnerStats();
  } catch (error) {
    problem = error instanceof Error ? error.message : "The numbers could not be read.";
  }

  return (
    <div className="flex flex-col gap-4">
      <TopBar
        left={
          <RoundButton href="/profile" label="Back to Profile">
            <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </RoundButton>
        }
      />
      <ScreenTitle>App usage</ScreenTitle>
      <p className="text-[14px] text-fg-muted">
        {repo.mode() === "demo" ? "Example numbers: demo mode has no real players." : "iPhone, Android and website together. Your own account and testers aren't counted."}
      </p>

      {problem ? (
        <p role="alert" className="rounded-2xl bg-bad-soft px-3.5 py-2.5 text-[13px] text-bad">
          {problem} If the owner_stats function is missing, apply supabase/migrations/0018_owner_stats.sql.
        </p>
      ) : null}

      {stats ? (
        <>
          <dl className="grid grid-cols-3 gap-2">
            {([["Accounts", stats.accounts], ["Premium", stats.premium], ["Pro", stats.pro]] as const).map(([label, value]) => (
              <Card key={label} className="flex flex-col-reverse gap-1 p-4">
                <dt className="text-[12px] text-fg-muted">{label}</dt>
                <dd className="dsp text-[32px] leading-none">{value.toLocaleString("en-US")}</dd>
              </Card>
            ))}
          </dl>

          {GROUPS.map(([title, rows]) => (
            <Card key={title} className="p-4">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="text-[12px] text-fg-muted">
                    <th scope="col" className="pb-2 text-left font-semibold">{title}</th>
                    {stats.periods.map(({ days }) => <th key={days} scope="col" className="pb-2 pl-2 text-right font-normal">{PERIOD[days]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([key, label]) => (
                    <tr key={key} className="border-t border-track">
                      <th scope="row" className="py-2.5 text-left font-normal">{label}</th>
                      {stats.periods.map((period) => <td key={period.days} className="py-2.5 pl-2 text-right font-semibold tabular-nums">{period[key].toLocaleString("en-US")}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ))}

          <p className="text-[12.5px] leading-[1.6] text-fg-muted">
            &ldquo;Logged golf&rdquo; means they added a swing, a round or a practice result. &ldquo;Opened the app&rdquo; is a close
            estimate from when their sign-in last renewed. Downloads are in App Store Connect, under Analytics.
          </p>
        </>
      ) : null}
    </div>
  );
}
