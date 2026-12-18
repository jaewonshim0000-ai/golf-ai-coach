import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Flag, Target, User, Video } from "lucide-react";

import { DrillPicks } from "@/components/practice/drill-picks";
import { ButtonLink, Card, HeroPill, InkCard, PageHero, Stat } from "@/components/ui/primitives";
import { PLAN_NAMES } from "@/lib/billing/plans";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { rankPracticeDrills } from "@/lib/practice/drill-priorities";
import { mergePicks, roundPicks } from "@/lib/practice/recommend";
import { PLAIN_CATEGORY, aboutShots, simpleView } from "@/lib/simple-view";
import { latestSwingPicks, recentSwingNotes } from "@/lib/swing/picks";
import { cn, formatShortDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Home" };
export const dynamic = "force-dynamic";

/** One of the four places the app goes, as a picture to tap, with where the player stands there. */
function Tile({ href, title, line, art, icon: Icon }: {
  href: string;
  title: string;
  line: string;
  art: string;
  icon: typeof Target;
}) {
  return (
    <Link
      href={href}
      className={cn("press group relative flex min-h-[150px] flex-col justify-between overflow-hidden rounded-[var(--radius-card)] p-4 text-white shadow-[var(--shadow-card)] md:min-h-[190px]", art)}
    >
      <span className="hero-scrim pointer-events-none absolute inset-0" aria-hidden />
      <span className="relative flex items-center justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/80 bg-white/15 backdrop-blur-sm">
          <Icon className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <ArrowRight className="h-4 w-4 opacity-80 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
      <span className="relative">
        <span className="dsp block text-[24px] leading-none sm:text-[30px]">{title}</span>
        <span className="mt-1.5 block text-[12.5px] font-semibold leading-snug text-white/90">{line}</span>
      </span>
    </Link>
  );
}

/**
 * The home screen: who you are, the one thing to do next, and the four
 * places the app goes. Practice, Play, Swing and Profile are their own tabs;
 * this is where they meet.
 */
export default async function HomePage() {
  const user = await repo.currentUser();
  if (!user) return null;
  const [state, billing] = await Promise.all([loadPlayerState(user.id), repo.getBilling(user.id)]);
  const [lastSwing, fromSwing] = await Promise.all([
    recentSwingNotes(user.id, state.swingSessions, 1).then((notes) => notes[0] ?? null).catch(() => null),
    latestSwingPicks(user.id, state.swingSessions).catch(() => []),
  ]);
  const simple = simpleView(user, state.profile);

  const name = state.profile?.display_name ?? "";
  const initials = name.split(/\s+/).map((word) => word[0] ?? "").join("").slice(0, 2).toUpperCase();
  const handicap = state.profile?.handicap_index;
  const lastRound = [...state.finishedRounds].sort((a, b) => b.played_on.localeCompare(a.played_on))[0];
  const open = state.practiceSessions.find((session) => session.status === "in_progress");
  const top = state.weaknesses[0];
  const picks = mergePicks(fromSwing, roundPicks(rankPracticeDrills(state.drills, state)));

  // The one thing to do next: finish what's open, else the costliest leak, else get some data in.
  const next = open
    ? { eyebrow: "Pick up where you left off", title: open.title, text: "Your practice is still open.", href: `/practice/sessions/${open.id}`, action: "Keep practicing" }
    : top
      ? {
          eyebrow: "Work on this next",
          title: simple ? `Your ${PLAIN_CATEGORY[top.category]}` : top.title,
          text: simple
            ? `This costs you ${aboutShots(top.strokes_lost_per_round) ?? "a little"} a round. A short practice plan is ready.`
            : `${top.strokes_lost_per_round.toFixed(1)} strokes lost a round. ${top.recommended_action}`,
          href: `/practice/start?goal=${top.id}`,
          action: "Start practice",
        }
      : state.finishedRounds.length === 0
        ? { eyebrow: "Get started", title: "Log your first round", text: "Your coach learns your game from your rounds.", href: "/rounds/new", action: "Log a round" }
        : { eyebrow: "Get started", title: "Film your swing", text: "Your coach reads it and picks drills for it.", href: "/swing", action: "Add a swing" };

  return (
    <div className="space-y-5">
      <PageHero
        art="course"
        size="lg"
        eyebrow="GolfDoc"
        title={name ? <>Hello<br />{name.split(/\s+/)[0]}!</> : "Welcome"}
        description={simple ? "Your golf, all in one place." : "Your rounds, swings and practice, all in one place."}
        topRight={
          <Link
            href="/profile"
            aria-label="Profile"
            className="flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-white bg-accent text-[14px] font-bold text-accent-fg"
          >
            {initials || "You"}
          </Link>
        }
        pills={
          <>
            {handicap !== null && handicap !== undefined ? <HeroPill tone="solid">{simple ? "Handicap" : "HCP"} {handicap.toFixed(1)}</HeroPill> : null}
            {state.volume.streak_weeks > 1 ? <HeroPill>{state.volume.streak_weeks}-week streak</HeroPill> : null}
          </>
        }
      />

      <InkCard className="p-5">
        <p className="dsp text-[12px] tracking-[0.1em] text-gold">{next.eyebrow}</p>
        <h2 className="dsp mt-2 text-[30px] leading-[1]">{next.title}</h2>
        <p className="mt-2 max-w-lg text-[14px] leading-relaxed text-ink-fg/75">{next.text}</p>
        <ButtonLink href={next.href} variant="onHeroSolid" className="mt-4">
          {next.action} <ArrowRight className="h-4 w-4" aria-hidden />
        </ButtonLink>
      </InkCard>

      <nav aria-label="Sections" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          href="/practice"
          title="Practice"
          art="hero-art-practice"
          icon={Target}
          line={state.volume.sessions_completed ? `${state.volume.sessions_completed} sessions · ${state.volume.total_minutes} min` : "Plans and drills"}
        />
        <Tile
          href="/swing"
          title="Swing"
          art="hero-art-swing"
          icon={Video}
          line={lastSwing?.score_out_of_10 != null ? `Last swing ${lastSwing.score_out_of_10.toFixed(1)} / 10` : state.swingSessions.length ? `${state.swingSessions.length} swings` : "Film your swing"}
        />
        <Tile
          href="/rounds"
          title="Play"
          art="hero-art-play"
          icon={Flag}
          line={lastRound?.score ? `Last round ${lastRound.score} · ${formatShortDate(lastRound.played_on)}` : "Log a round"}
        />
        <Tile
          href="/profile"
          title="Profile"
          art="hero-art-profile"
          icon={User}
          line={repo.mode() === "supabase" ? `${PLAN_NAMES[billing.plan]} plan` : "You and your bag"}
        />
      </nav>

      <Card className="grid grid-cols-3 gap-3 p-4">
        <Stat label={simple ? "Practice, 2 weeks" : "Practice · 14d"} value={state.volume.last_14_days} sub="sessions" />
        <Stat label="Rounds" value={state.rounds.filter((round) => round.status === "complete").length} sub="logged" />
        <Stat label="Swings" value={state.swingSessions.length} sub="filmed" />
      </Card>

      <DrillPicks
        picks={picks}
        description={fromSwing.length ? "From your last swing and your recent rounds." : "From your recent rounds."}
      />
    </div>
  );
}
