/* eslint-disable @next/next/no-img-element -- the tile art is static, pre-sized PNGs in /public/landing */
import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ArrowRight, Flag, Target, User, Video } from "lucide-react";

import { CountUp } from "@/components/home/count-up";
import { HomeHero } from "@/components/home/home-hero";
import { DrillPicks } from "@/components/practice/drill-picks";
import { ButtonLink, Card, InkCard, Stat } from "@/components/ui/primitives";
import { PLAN_NAMES } from "@/lib/billing/plans";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { rankPracticeDrills } from "@/lib/practice/drill-priorities";
import { mergePicks, roundPicks } from "@/lib/practice/recommend";
import { PLAIN_CATEGORY, aboutShots, simpleView } from "@/lib/simple-view";
import { latestSwingPicks, recentSwingNotes } from "@/lib/swing/picks";
import { formatShortDate } from "@/lib/utils";
import "./home.css";

export const metadata: Metadata = { title: "Home" };
export const dynamic = "force-dynamic";

/** One of the four places the app goes, as a picture to tap, with where the player stands there. */
function Tile({ href, title, line, bg, art, icon: Icon }: {
  href: string;
  title: string;
  line: string;
  /** The tile's green. */
  bg: string;
  /** A picture from /public/landing and where it sits, as in the design. */
  art: { src: string; className: string };
  icon: typeof Target;
}) {
  return (
    <Link
      href={href}
      className="hh-tile press relative flex min-h-[150px] flex-col justify-between overflow-hidden rounded-[var(--radius-card)] p-4 text-white md:min-h-[190px]"
      style={{ background: bg }}
    >
      <img src={`/landing/${art.src}.png`} alt="" aria-hidden className={`hh-tile-art absolute object-contain ${art.className}`} />
      <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(20_24_15_/_0.18)_0%,rgb(20_24_15_/_0)_40%,rgb(20_24_15_/_0.62)_100%)]" aria-hidden />
      <span className="relative flex items-center justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/80 bg-white/15">
          <Icon className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <ArrowRight className="hh-tile-arrow h-4 w-4 opacity-85" aria-hidden />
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
  const next: { eyebrow: string; title: string; text: ReactNode; href: string; action: string } = open
    ? { eyebrow: "Pick up where you left off", title: open.title, text: "Your practice is still open.", href: `/practice/sessions/${open.id}`, action: "Keep practicing" }
    : top
      ? {
          eyebrow: "Work on this next",
          title: simple ? `Your ${PLAIN_CATEGORY[top.category]}` : top.title,
          text: simple
            ? `This costs you ${aboutShots(top.strokes_lost_per_round) ?? "a little"} a round. A short practice plan is ready.`
            : <><span className="tabular font-bold text-ink-fg"><CountUp value={top.strokes_lost_per_round} digits={1} /></span> strokes lost a round. {top.recommended_action}</>,
          href: `/practice/start?goal=${top.id}`,
          action: "Start practice",
        }
      : state.finishedRounds.length === 0
        ? { eyebrow: "Get started", title: "Log your first round", text: "Your coach learns your game from your rounds.", href: "/rounds/new", action: "Log a round" }
        : { eyebrow: "Get started", title: "Film your swing", text: "Your coach reads it and picks drills for it.", href: "/swing", action: "Add a swing" };

  const pills = [
    ...(handicap !== null && handicap !== undefined ? [{ label: `${simple ? "Handicap" : "HCP"} ${handicap.toFixed(1)}`, solid: true }] : []),
    ...(state.volume.streak_weeks > 1 ? [{ label: `${state.volume.streak_weeks}-week streak` }] : []),
  ];

  return (
    <div className="space-y-5">
      <HomeHero
        firstName={name.split(/\s+/)[0] ?? ""}
        initials={initials}
        description={simple ? "Your golf, all in one place." : "Your rounds, swings and practice, all in one place."}
        pills={pills}
      />

      <div className="hh-rise space-y-5">
        <InkCard className="p-5">
          <p className="dsp inline-flex flex-col gap-[5px] text-[12px] tracking-[0.1em] text-gold">
            {next.eyebrow}
            <span className="hh-sweep h-0.5 rounded-full bg-gold" aria-hidden />
          </p>
          <h2 className="dsp mt-2 text-[30px] leading-[1]">{next.title}</h2>
          <p className="mt-2 max-w-lg text-[14px] leading-relaxed text-ink-fg/75">{next.text}</p>
          <ButtonLink href={next.href} variant="onHeroSolid" className="mt-4">
            {next.action} <ArrowRight className="h-4 w-4" aria-hidden />
          </ButtonLink>
        </InkCard>

        <nav aria-label="Sections" className="hh-tiles grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile
            href="/practice"
            title="Practice"
            bg="#4f6b2b"
            art={{ src: "cones", className: "-right-2.5 bottom-[34px] h-20 w-[120px]" }}
            icon={Target}
            line={state.volume.sessions_completed ? `${state.volume.sessions_completed} sessions · ${state.volume.total_minutes} min` : "Plans and drills"}
          />
          <Tile
            href="/swing"
            title="Swing"
            bg="#3e5426"
            art={{ src: "ob-radar", className: "-right-3.5 bottom-[30px] h-[104px] w-[104px]" }}
            icon={Video}
            line={lastSwing?.score_out_of_10 != null ? `Last swing ${lastSwing.score_out_of_10.toFixed(1)} / 10` : state.swingSessions.length ? `${state.swingSessions.length} swings` : "Film your swing"}
          />
          <Tile
            href="/rounds"
            title="Play"
            bg="#5c7a2a"
            art={{ src: "course", className: "-right-1.5 bottom-[22px] h-28 w-[84px]" }}
            icon={Flag}
            line={lastRound?.score ? `Last round ${lastRound.score} · ${formatShortDate(lastRound.played_on)}` : "Log a round"}
          />
          <Tile
            href="/profile"
            title="Profile"
            bg="#465e1f"
            art={{ src: "ob-crouch", className: "-right-1 bottom-6 h-[120px] w-[92px]" }}
            icon={User}
            line={repo.mode() === "supabase" ? `${PLAN_NAMES[billing.plan]} plan` : "You and your bag"}
          />
        </nav>

        <Card className="grid grid-cols-3 gap-3 p-4">
          <Stat label={simple ? "Practice, 2 weeks" : "Practice · 14d"} value={<CountUp value={state.volume.last_14_days} />} sub="sessions" />
          <Stat label="Rounds" value={<CountUp value={state.rounds.filter((round) => round.status === "complete").length} />} sub="logged" />
          <Stat label="Swings" value={<CountUp value={state.swingSessions.length} />} sub="filmed" />
        </Card>

        <DrillPicks
          picks={picks}
          description={fromSwing.length ? "From your last swing and your recent rounds." : "From your recent rounds."}
        />
      </div>
    </div>
  );
}
