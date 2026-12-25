import type { Metadata } from "next";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Inbox,
  LifeBuoy,
  LogOut,
  MessageSquare,
  Pencil,
  Shield,
  Sparkles,
  Trash2,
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
import { EditButton } from "@/components/profile/edit-button";
import { HandicapMap } from "@/components/profile/handicap-map";
import { TrendLine } from "@/components/charts";
import { Button, ButtonLink, Card, HeroPill, PageHero, SectionHeading } from "@/components/ui/primitives";
import { Disclosure } from "@/components/ui/disclosure";
import { getProvider } from "@/lib/ai/provider";
import * as repo from "@/lib/db/repo";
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
    <div className="space-y-10">
      <PageHero
        art="profile"
        title={name || "Profile"}
        description={profile ? `${labelize(profile.experience_level)} golfer · ${labelize(profile.dominant_hand)}-handed` : undefined}
        pills={
          <>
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

      <HandicapMap
        handicap={profile?.handicap_index ?? null}
        history={state.handicapHistory.map((entry) => entry.handicap_index)}
        action={<EditButton field="handicap_index">{profile?.handicap_index == null ? "Add my handicap" : "Update my handicap"}</EditButton>}
      />

      <nav aria-label="Your golf so far" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Total href="/rounds" art="course" bg="#5c7a2a" value={state.rounds.filter((round) => round.status === "complete").length} one="round" many="rounds" />
        <Total href="/practice" art="cones" bg="#4f6b2b" value={state.volume.sessions_completed} one="practice" many="practices" />
        <Total href="/swing" art="ob-radar" bg="#3e5426" value={state.swingSessions.length} one="swing" many="swings" />
        <Total href="/practice" art="ob-medal" bg="#465e1f" value={state.volume.streak_weeks} one="week streak" many="week streak" />
      </nav>

      <section className="space-y-4">
        <SectionHeading title="Your game" />
        <Card className="space-y-5 p-4">
          {profile ? (
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Fact art="ob-trophy" label="Goal" value={GOAL_LABELS[profile.primary_goal]} />
              <Fact art="ob-shoe" label="Practice" value={`${profile.practice_days_per_week} day${profile.practice_days_per_week === 1 ? "" : "s"} a week`} />
              <Fact art="ob-timer" label="Each time" value={`${profile.typical_practice_duration} min`} />
              <Fact art="iron" label="Bag" value={`${profile.bag.length} club${profile.bag.length === 1 ? "" : "s"}`} />
              {profile.average_driver_distance ? <Fact art="ob-driver" label="Driver" value={`${profile.average_driver_distance} yd`} /> : null}
              {profile.common_miss ? <Fact art="arc" label="Usual miss" value={labelize(profile.common_miss)} /> : null}
            </dl>
          ) : null}
          <details id="edit-profile" className="group/edit scroll-mt-6">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-2 rounded-full border-[1.5px] border-fg px-4 text-[14px] font-semibold [&::-webkit-details-marker]:hidden">
              <Pencil className="h-4 w-4" aria-hidden /> Edit your details
              <ChevronDown className="h-4 w-4 transition-transform group-open/edit:rotate-180" aria-hidden />
            </summary>
            <div className="mt-3">
              <ProfileForm profile={profile} action={saveProfileAction} />
            </div>
          </details>
        </Card>
      </section>

      {handicapPoints.length > 1 ? (
        <Disclosure title="Handicap history">
          <TrendLine points={handicapPoints} height={170} invert />
        </Disclosure>
      ) : null}

      {supabase ? <PlanCard billing={billing} notice={notice} /> : null}

      <section aria-labelledby="settings" className="space-y-4">
        <h2 id="settings" className="dsp px-1 text-[22px] leading-none">Settings</h2>
        <Card className="divide-y divide-border p-0">
          <ThemeChoice />
          <SwitchRow
            icon={Type}
            title="Simple view"
            text="Bigger text, plain words"
            on={simple}
            action={setSimpleViewAction}
            name="on"
          />
          {getProvider().id === "anthropic" ? (
            <SwitchRow
              icon={Sparkles}
              title="AI coaching"
              text={user.aiConsent
                ? "Written by Claude, Anthropic's AI model. The privacy policy lists what it reads."
                : "Off: the app's own rules coach you."}
              on={Boolean(user.aiConsent)}
              action={setAiConsentAction}
              name="allow"
            />
          ) : null}
          {/* The download is a signed-in website request; the phone app has no cookie to send. */}
          {supabase && process.env.NEXT_PUBLIC_APP_BUNDLE !== "1" ? <LinkRow href="/api/export" icon={Download} title="Download your data" prefetch={false} /> : null}
        </Card>
      </section>

      <section aria-labelledby="help" className="space-y-4">
        <h2 id="help" className="dsp px-1 text-[22px] leading-none">Help</h2>
        <Card className="grid grid-cols-4 gap-y-5 p-5">
          <IconLink href="/support" icon={LifeBuoy} title="Help" />
          <IconLink href="/feedback" icon={MessageSquare} title="Feedback" />
          <IconLink href="/privacy" icon={Shield} title="Privacy" />
          <IconLink href="/terms" icon={FileText} title="Terms" />
          {repo.ownsInbox(user) ? <IconLink href="/inbox" icon={Inbox} title="Inbox" /> : null}
          {repo.ownsInbox(user) ? <IconLink href="/usage" icon={Users} title="App usage" /> : null}
        </Card>
      </section>

      {supabase ? (
        <section aria-labelledby="account" className="space-y-4">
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

/** A picture, a number and what it counts: the way into that part of the app. */
function Total({ href, art, bg, value, one, many }: { href: string; art: string; bg: string; value: number; one: string; many: string }) {
  return (
    <Link href={href} className="press relative flex min-h-[108px] flex-col justify-end overflow-hidden rounded-[var(--radius-card)] p-4 text-white" style={{ background: bg }}>
      <img src={`/landing/${art}.png`} alt="" aria-hidden className="absolute right-3 top-1/2 h-[76px] w-[76px] -translate-y-1/2 object-contain" />
      <span className="font-display tabular relative text-[40px] leading-none">{value}</span>
      <span className="relative mt-1 text-[13px] font-semibold">{value === 1 ? one : many}</span>
    </Link>
  );
}

function Fact({ art, label, value }: { art: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 max-sm:last:odd:col-span-2">
      <img src={`/landing/${art}.png`} alt="" aria-hidden className="h-11 w-9 shrink-0 object-contain" />
      <div className="min-w-0">
        <dt className="text-[12px] text-fg-muted">{label}</dt>
        <dd className="mt-0.5 text-[14px] font-semibold leading-tight">{value}</dd>
      </div>
    </div>
  );
}

function IconLink({ href, icon: Icon, title }: { href: string; icon: LucideIcon; title: string }) {
  return (
    <Link href={href} className="press flex flex-col items-center gap-2 rounded-xl py-1 text-center text-[12px] font-semibold">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-strong"><Icon className="h-5 w-5" aria-hidden /></span>
      {title}
    </Link>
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
