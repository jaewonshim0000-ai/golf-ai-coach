import type { Metadata } from "next";
import Link from "next/link";
import {
  Briefcase,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock,
  Crosshair,
  Download,
  FileText,
  Inbox,
  LifeBuoy,
  LogOut,
  MessageSquare,
  MoveUpRight,
  Pencil,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Type,
  User as UserIcon,
  Users,
  type LucideIcon,
} from "lucide-react";

import { saveProfileAction, setAiConsentAction, setSimpleViewAction, signOutAction } from "@/app/actions";
import { DeleteAccountButton } from "@/components/auth/delete-account";
import { PlanCard } from "@/components/billing/plan";
import { ProfileForm } from "@/components/forms/profile-form";
import { ThemeChoice } from "@/components/layout/theme-choice";
import { TrendLine } from "@/components/charts";
import { Button, ButtonLink, Card, HeroPill, InkCard, PageHero } from "@/components/ui/primitives";
import { getProvider } from "@/lib/ai/provider";
import * as repo from "@/lib/db/repo";
import { AI_SHARED } from "@/lib/legal";
import { billingConfigured, syncCheckout, syncUser } from "@/lib/billing/stripe";
import { PLAN_NAMES } from "@/lib/billing/plans";
import { loadPlayerState } from "@/lib/player-state";
import { simpleView } from "@/lib/simple-view";
import { cn } from "@/lib/utils";
import { GOAL_LABELS } from "@/types/player";
import { labelize } from "@/types/golf";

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
  const profile = state.profile;
  const name = profile?.display_name ?? "";
  const initials = name.split(/\s+/).map((word) => word[0] ?? "").join("").slice(0, 2).toUpperCase();
  const simple = simpleView(user, profile);
  const supabase = repo.mode() === "supabase";

  return (
    <div className="space-y-5">
      <PageHero
        art="profile"
        eyebrow="Your profile"
        title={name || "Profile"}
        description={profile ? `${labelize(profile.experience_level)} golfer · ${labelize(profile.dominant_hand)}-handed` : "Your details, goals and settings."}
        pills={
          <>
            {profile?.handicap_index !== null && profile?.handicap_index !== undefined ? (
              <HeroPill tone="solid">{simple ? "Handicap" : "HCP"} {profile.handicap_index.toFixed(1)}</HeroPill>
            ) : null}
            {supabase ? <HeroPill>{PLAN_NAMES[billing.plan]} plan</HeroPill> : null}
          </>
        }
        topLeft={
          <ButtonLink href="/home" variant="onHero" size="sm" className="md:hidden">
            Close
          </ButtonLink>
        }
        topRight={
          <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-white bg-accent text-[20px] font-bold text-accent-fg shadow-[var(--shadow-raised)]">
            {initials || <UserIcon className="h-7 w-7" />}
          </span>
        }
      />

      <InkCard className="grid grid-cols-2 gap-px overflow-hidden bg-white/10 p-0 sm:grid-cols-4">
        {[
          { label: "Handicap", value: profile?.handicap_index?.toFixed(1) ?? "—", sub: "index" },
          { label: "Rounds", value: state.rounds.filter((round) => round.status === "complete").length, sub: "logged" },
          { label: "Practice", value: state.volume.sessions_completed, sub: `${state.volume.total_minutes} min` },
          { label: "Swings", value: state.swingSessions.length, sub: "filmed" },
        ].map((stat) => (
          <div key={stat.label} className="bg-ink p-4">
            <p className="dsp text-[11px] tracking-[0.1em] text-gold">{stat.label}</p>
            <p className="dsp tabular mt-1.5 text-[34px] leading-none">{stat.value}</p>
            <p className="mt-1 text-[12px] text-ink-fg/65">{stat.sub}</p>
          </div>
        ))}
      </InkCard>

      {handicapPoints.length > 1 ? (
        <Card className="p-5">
          <h2 className="mb-3 text-[15px] font-semibold">Handicap trend</h2>
          <TrendLine points={handicapPoints} height={170} invert />
        </Card>
      ) : null}

      <Card className="space-y-4 p-5">
        <h2 className="dsp text-[22px] leading-none">About your game</h2>
        {profile ? (
          <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Fact icon={Trophy} label="Main goal" value={GOAL_LABELS[profile.primary_goal]} />
            <Fact icon={CalendarDays} label="Practice" value={`${profile.practice_days_per_week} day${profile.practice_days_per_week === 1 ? "" : "s"} a week`} />
            <Fact icon={Clock} label="A session" value={`${profile.typical_practice_duration} min`} />
            <Fact icon={Briefcase} label="In the bag" value={`${profile.bag.length} club${profile.bag.length === 1 ? "" : "s"}`} />
            {profile.average_driver_distance ? <Fact icon={MoveUpRight} label="Driver" value={`${profile.average_driver_distance} yd`} /> : null}
            {profile.common_miss ? <Fact icon={Crosshair} label="Usual miss" value={labelize(profile.common_miss)} /> : null}
          </dl>
        ) : null}
        <details className="group/edit border-t border-border pt-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-[14px] font-semibold text-accent [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-2"><Pencil className="h-4 w-4" aria-hidden /> Edit your details</span>
            <ChevronDown className="h-4 w-4 transition-transform group-open/edit:rotate-180" aria-hidden />
          </summary>
          <div className="mt-3">
            <ProfileForm profile={profile} action={saveProfileAction} />
          </div>
        </details>
      </Card>

      {supabase ? <PlanCard billing={billing} notice={notice} /> : null}

      <section aria-labelledby="settings" className="space-y-2">
        <h2 id="settings" className="dsp px-1 text-[22px] leading-none">Settings</h2>
        <Card className="divide-y divide-border p-0">
          <ThemeChoice />
          <SwitchRow
            icon={Type}
            title="Simple view"
            text={`Bigger text and plain sentences instead of golf statistics.${user.simpleView !== null ? "" : simple ? " On because your experience is set to beginner." : ""}`}
            on={simple}
            action={setSimpleViewAction}
            name="on"
          />
          {getProvider().id === "anthropic" ? (
            <SwitchRow
              icon={Sparkles}
              title="AI coaching"
              text={user.aiConsent
                ? `Claude, Anthropic's AI model, writes your coaching from ${AI_SHARED}.`
                : "Coaching is written by the app's own rules. Turn on to have Claude write it from your data."}
              on={Boolean(user.aiConsent)}
              action={setAiConsentAction}
              name="allow"
            />
          ) : null}
          {/* The download is a signed-in website request; the phone app has no cookie to send. */}
          {supabase && process.env.NEXT_PUBLIC_APP_BUNDLE !== "1" ? <LinkRow href="/api/export" icon={Download} title="Download your data" text="A copy of your profile and golf records." prefetch={false} /> : null}
        </Card>
      </section>

      <section aria-labelledby="help" className="space-y-2">
        <h2 id="help" className="dsp px-1 text-[22px] leading-none">Help</h2>
        <Card className="divide-y divide-border p-0">
          <LinkRow href="/feedback" icon={MessageSquare} title="Send feedback" />
          {repo.ownsInbox(user) ? <LinkRow href="/inbox" icon={Inbox} title="Inbox" /> : null}
          {repo.ownsInbox(user) ? <LinkRow href="/usage" icon={Users} title="App usage" /> : null}
          <LinkRow href="/support" icon={LifeBuoy} title="Help" />
          <LinkRow href="/privacy" icon={Shield} title="Privacy policy" />
          <LinkRow href="/terms" icon={FileText} title="Terms of service" />
        </Card>
      </section>

      {supabase ? (
        <section aria-labelledby="account" className="space-y-2">
          <h2 id="account" className="dsp px-1 text-[22px] leading-none">Account</h2>
          <Card className="divide-y divide-border p-0">
            <form action={signOutAction} className="flex items-center gap-3 p-4">
              <RowIcon icon={LogOut} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">Sign out</p>
                <p className="mt-0.5 break-all text-[12.5px] text-fg-muted">Signed in as {user.email}</p>
              </div>
              <Button type="submit" variant="secondary" size="sm">Sign out</Button>
            </form>
            <details className="p-4">
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-3 text-[14px] font-semibold text-bad [&::-webkit-details-marker]:hidden">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bad-soft text-bad"><Trash2 className="h-4 w-4" aria-hidden /></span>
                Delete account
              </summary>
              <p className="mb-3 mt-2 text-xs text-fg-muted">Permanently remove your account and saved golf data.</p>
              <DeleteAccountButton />
            </details>
          </Card>
        </section>
      ) : null}
    </div>
  );
}

function RowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
      <Icon className="h-4 w-4" aria-hidden />
    </span>
  );
}

function Fact({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <dt className="flex items-center gap-1.5 text-[11.5px] font-semibold text-fg-subtle">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
      </dt>
      <dd className="mt-1 text-[14px] font-semibold leading-snug">{value}</dd>
    </div>
  );
}

/** A setting that is on or off: the switch submits its form, so it works before the page's scripts load. */
function SwitchRow({ icon, title, text, on, action, name }: {
  icon: LucideIcon;
  title: string;
  text: string;
  on: boolean;
  action: (formData: FormData) => Promise<void>;
  name: string;
}) {
  return (
    <form action={action} className="flex items-center gap-3 p-4">
      <RowIcon icon={icon} />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold">{title}</p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-fg-muted">{text}</p>
      </div>
      <button
        type="submit"
        name={name}
        value={on ? "no" : "yes"}
        role="switch"
        aria-checked={on}
        aria-label={title}
        className={cn(
          "press relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
          on ? "bg-accent" : "bg-track",
        )}
      >
        <span className={cn("absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform", on && "translate-x-5")} />
      </button>
    </form>
  );
}

function LinkRow({ href, icon, title, text, prefetch }: { href: string; icon: LucideIcon; title: string; text?: string; prefetch?: boolean }) {
  return (
    <Link href={href} prefetch={prefetch} className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2">
      <RowIcon icon={icon} />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{title}</span>
        {text ? <span className="mt-0.5 block text-[12.5px] text-fg-muted">{text}</span> : null}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
    </Link>
  );
}
