import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";

import { saveProfileAction, setAiConsentAction, setSimpleViewAction, signOutAction } from "@/app/actions";
import { DeleteAccountButton } from "@/components/auth/delete-account";
import { PlanCard } from "@/components/billing/plan";
import { ProfileForm } from "@/components/forms/profile-form";
import { TrendLine } from "@/components/charts";
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  HeroPill,
  PageHero,
  Stat,
} from "@/components/ui/primitives";
import { getProvider } from "@/lib/ai/provider";
import * as repo from "@/lib/db/repo";
import { AI_SHARED } from "@/lib/legal";
import { billingConfigured, syncCheckout, syncUser } from "@/lib/billing/stripe";
import { PLAN_NAMES } from "@/lib/billing/plans";
import { loadPlayerState } from "@/lib/player-state";
import { simpleView } from "@/lib/simple-view";

export const metadata: Metadata = { title: "Profile" };
export const dynamic = "force-dynamic";

const NOTICES = new Map([
  ["unavailable", "Billing is not set up yet."],
  ["error", "Could not open Stripe. Please try again."],
  ["switched", "Your plan has changed."],
  ["elsewhere", "Your plan isn't billed through Stripe. A plan bought in the iPhone app is changed in the App Store."],
]);

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; billing?: string }>;
}) {
  const user = await repo.currentUser();
  if (!user) return null;
  const search = await searchParams;
  const checkout = typeof search.checkout === "string" && /^cs_\w{1,250}$/.test(search.checkout);
  if (checkout && billingConfigured()) {
    // The webhook catches up if this fails.
    await syncCheckout(search.checkout!, user.id).catch((error) => console.error("checkout sync", error));
  } else if (search.billing === "switched" && billingConfigured()) {
    // Back from moving to another plan in Stripe; the webhook catches up if this fails.
    await syncUser(user.id).catch((error) => console.error("plan switch sync", error));
  }
  const [state, billing] = await Promise.all([loadPlayerState(user.id), repo.getBilling(user.id)]);
  const notice = checkout
    ? billing.plan !== "free"
      ? `Welcome to ${PLAN_NAMES[billing.plan]}.`
      : "Payment received. Your plan updates in a moment; refresh to check."
    : (NOTICES.get(search.billing ?? "") ?? null);

  const handicapPoints = state.handicapHistory.map((entry) => ({
    date: entry.recorded_on,
    label: "Handicap index",
    value: entry.handicap_index,
  }));

  return (
    <div className="space-y-5">
      <PageHero
        art="plain"
        size="sm"
        eyebrow="Your profile"
        title={state.profile?.display_name ?? "Profile"}
        description="Your details, goals and practice preferences."
        pills={
          state.profile?.handicap_index !== null && state.profile?.handicap_index !== undefined ? (
            <HeroPill tone="solid">HCP {state.profile.handicap_index.toFixed(1)}</HeroPill>
          ) : null
        }
        topLeft={
          <ButtonLink href="/practice" variant="onHero" size="sm" className="md:hidden">
            Close
          </ButtonLink>
        }
      />

      <SimpleViewCard on={simpleView(user, state.profile)} chosen={user.simpleView !== null} />

      <ProfileForm profile={state.profile} action={saveProfileAction} />

      <Card>
        <CardHeader>
          <CardTitle>Your progress</CardTitle>
          <CardDescription>{state.finishedRounds.length} rounds · {state.volume.sessions_completed} completed practices</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
        <div className="grid grid-cols-3 gap-3 rounded-xl bg-surface-2 p-4">
          <Stat
            label="Handicap"
            value={state.profile?.handicap_index ?? "—"}
            sub={`${state.finishedRounds.length} rounds`}
          />
          <Stat
            label="Rounds"
            value={state.finishedRounds.length}
            sub="logged"
          />
          <Stat
            label="Practice"
            value={state.volume.sessions_completed}
            sub={`${state.volume.total_minutes} min`}
          />
        </div>

      {handicapPoints.length > 1 ? (
        <div>
          <p className="mb-2 text-xs font-medium text-fg-muted">Handicap trend</p>
          <TrendLine points={handicapPoints} height={170} invert />
        </div>
      ) : null}
        </CardContent>
      </Card>

      {repo.mode() === "supabase" ? <PlanCard billing={billing} notice={notice} /> : null}

      {getProvider().id === "anthropic" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3">
            <CardTitle>AI coaching</CardTitle>
            <Badge tone={user.aiConsent ? "accent" : "neutral"}>{user.aiConsent ? "On" : "Off"}</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-relaxed text-fg-muted">
              {user.aiConsent
                ? `Claude, Anthropic's AI model, writes your coaching from ${AI_SHARED}.`
                : "Coaching is written by the app's own rules. Turn this on to have Claude, Anthropic's AI model, write it from your data."}
            </p>
            <form action={setAiConsentAction}>
              <Button type="submit" name="allow" value={user.aiConsent ? "no" : "yes"} size="sm" variant={user.aiConsent ? "secondary" : "primary"}>
                {user.aiConsent ? "Turn off" : "Turn on"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {repo.mode() === "supabase" ? (
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-xs text-fg-muted">Signed in as</p><p className="mt-1 break-all text-sm font-medium">{user.email}</p></div>
              <form action={signOutAction}><Button type="submit" variant="secondary" size="sm">Sign out</Button></form>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 p-3.5">
              <div>
                <p className="text-sm font-medium">Your data</p>
                <p className="mt-0.5 text-xs text-fg-muted">Download a copy of your profile and golf records.</p>
              </div>
              <ButtonLink href="/api/export" variant="secondary" size="sm" prefetch={false}>
                <Download className="h-3.5 w-3.5" /> Download data
              </ButtonLink>
            </div>
            <details className="border-t border-border pt-3">
              <summary className="min-h-10 cursor-pointer py-2 text-xs font-medium text-bad">Delete account</summary>
              <p className="mb-3 text-xs text-fg-muted">Permanently remove your account and saved golf data.</p>
              <DeleteAccountButton />
            </details>
          </CardContent>
        </Card>
      ) : null}

      <nav aria-label="Help and legal" className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[13px] font-medium">
        <Link href="/feedback" className="text-accent hover:underline">Send feedback</Link>
        {repo.ownsInbox(user) ? <Link href="/inbox" className="text-accent hover:underline">Inbox</Link> : null}
        <Link href="/support" className="text-accent hover:underline">Help</Link>
        <Link href="/privacy" className="text-accent hover:underline">Privacy policy</Link>
        <Link href="/terms" className="text-accent hover:underline">Terms of service</Link>
      </nav>
    </div>
  );
}

/** Bigger text and plain words. Beginners start with it on; the switch overrides the experience level. */
function SimpleViewCard({ on, chosen }: { on: boolean; chosen: boolean }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>Simple view</CardTitle>
        <Badge tone={on ? "accent" : "neutral"}>{on ? "On" : "Off"}</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm leading-relaxed text-fg-muted">
          Bigger text, and plain sentences instead of golf statistics.
          {chosen ? "" : on ? " On because your experience is set to beginner." : " Beginners get it automatically."}
        </p>
        <form action={setSimpleViewAction}>
          <Button type="submit" name="on" value={on ? "no" : "yes"} size="sm" variant={on ? "secondary" : "primary"}>
            {on ? "Turn off" : "Turn on"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
