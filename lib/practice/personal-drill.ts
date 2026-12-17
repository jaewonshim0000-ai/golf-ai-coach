import { z } from "zod";

import { CLUBS } from "../../types/golf";
import { DIFFICULTIES, DRILL_CATEGORIES, SKILLS, type Drill } from "../../types/practice";
import { PRACTICE_TEST_IDS } from "./tests";

/**
 * A personal drill: one the AI coach designs for a Pro player from their own
 * rounds, swings and practice and what they asked for. It is not one of the
 * library drills; it is stored on the player's account (personal_drills).
 */

export const DRILL_PLACES = ["range", "short_game_area", "putting_green", "bunker", "simulator", "home", "course"] as const;
export type DrillPlace = (typeof DRILL_PLACES)[number];
export const PLACE_LABELS: Record<DrillPlace, string> = {
  range: "Driving range",
  short_game_area: "Short-game area",
  putting_green: "Putting green",
  bunker: "Practice bunker",
  simulator: "Simulator",
  home: "At home",
  course: "On the course",
};

export const DRILL_AREAS = ["driver", "woods", "irons", "wedges", "chipping", "bunker", "putting", "swing", "course_management"] as const;
export type DrillArea = (typeof DRILL_AREAS)[number];
export const DRILL_AREA_LABELS: Record<DrillArea, string> = {
  driver: "Driver",
  woods: "Woods and hybrids",
  irons: "Irons",
  wedges: "Wedges",
  chipping: "Chipping and pitching",
  bunker: "Bunker",
  putting: "Putting",
  swing: "The swing itself",
  course_management: "Decisions on the course",
};

/** What the player picks on "Make my own drill"; the coach pitches the whole drill to it. */
export const DIFFICULTY_LABELS: Record<(typeof DIFFICULTIES)[number], { name: string; hint: string }> = {
  beginner: { name: "Easy", hint: "Simple setup, a target you'll pass most times" },
  intermediate: { name: "Medium", hint: "Pass about half the time" },
  advanced: { name: "Hard", hint: "A real test, with pressure" },
};

/** The things a drill's map can show, top down. */
export const LAYOUT_MARKS = ["target", "hole", "gate", "stick", "tee", "ball", "towel", "coin"] as const;
export type LayoutMark = (typeof LAYOUT_MARKS)[number];

const text = (max: number) => z.string().trim().min(1).max(max);
/** A list the model may over-fill: extra items are dropped rather than failing the whole drill. */
const list = <T extends z.ZodTypeAny>(item: T, min: number, max: number) =>
  z.array(item).min(min).transform((items) => items.slice(0, max));
/** A value from a fixed list, or null when the model wrote something else. */
const oneOf = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values).nullable().catch(null);

export const personalDrillSchema = z.object({
  name: text(70),
  summary: text(420),
  why_for_you: list(text(320), 1, 4),
  skill: z.enum(SKILLS),
  category: z.enum(DRILL_CATEGORIES),
  where: z.enum(DRILL_PLACES),
  difficulty: z.enum(DIFFICULTIES),
  minutes: z.number().int().min(5).max(90),
  equipment: list(text(80), 0, 6),
  // Unknown clubs are dropped, not fatal.
  clubs: z.array(z.string()).transform((items) => items.filter((club): club is (typeof CLUBS)[number] => (CLUBS as readonly string[]).includes(club)).slice(0, 4)),
  setup: list(text(260), 1, 5),
  steps: list(text(320), 2, 8),
  scoring: z.object({
    success: text(220),
    reps: z.number().int().min(1).max(200),
    target: z.number().int().min(1).max(200),
  }).refine((value) => value.target <= value.reps, "target is more than reps"),
  feel: list(text(220), 1, 3),
  mistakes: list(z.object({ mistake: text(180), fix: text(240) }), 1, 3),
  easier: text(260),
  harder: text(260),
  dose: text(180),
  check: text(320),
  retest_id: oneOf(PRACTICE_TEST_IDS).default(null),
  /**
   * A top-down map of the setup the drill page draws: the golfer stands at
   * distance 0, side 0; side is left (negative) or right of the target line.
   * Null when nothing is laid out, and for drills made before it existed. A
   * broken map is dropped, never the drill.
   */
  layout: z.object({
    unit: z.enum(["yards", "feet"]),
    marks: list(z.object({
      kind: z.enum(LAYOUT_MARKS).catch("target"),
      label: text(32),
      distance: z.number().min(0).max(300),
      side: z.number().min(-60).max(60).catch(0),
    }), 1, 8),
  }).nullable().catch(null).default(null),
});
export type PersonalDrillContent = z.infer<typeof personalDrillSchema>;

export type PersonalDrill = {
  id: string;
  user_id: string;
  /** What the player asked for, oldest first; each change adds one. */
  requests: string[];
  drill: PersonalDrillContent;
  model: string | null;
  created_at: string;
  updated_at: string;
};

/** Personal drill ids start "pdrill_" (repo.savePersonalDrill); library ids never do. */
export const isPersonalDrillId = (id: string) => id.startsWith("pdrill_");

/**
 * A personal drill in the library's shape, so a practice plan and the session
 * screen run it like any library drill: its setup and steps are the
 * instructions, and its pass mark (target of reps) is the success threshold.
 */
export function asDrill({ id, drill }: Pick<PersonalDrill, "id" | "drill">): Drill {
  return {
    id,
    name: drill.name,
    category: drill.category,
    sub_category: null,
    description: drill.summary,
    instructions: [...drill.setup, ...drill.steps],
    skill_trained: drill.skill,
    difficulty: drill.difficulty,
    recommended_duration: drill.minutes,
    recommended_reps: drill.scoring.reps,
    equipment_required: drill.equipment,
    clubs: drill.clubs,
    metric_to_track: drill.scoring.success.replace(/[.!\s]+$/, ""),
    metric_unit: "%",
    scoring_method: "ratio",
    // Down, not to nearest, so "target of reps" never rounds up to one more ball.
    success_threshold: Math.floor((drill.scoring.target / drill.scoring.reps) * 1000) / 1000,
    progression_level: drill.harder,
    regression_level: drill.easier,
  };
}

/** What the player asks for on "Make my own drill". Everything is optional: the coach can choose. */
export const drillRequestSchema = z.object({
  ask: z.string().trim().max(500).default(""),
  area: z.enum(DRILL_AREAS).nullable().catch(null).default(null),
  where: z.enum(DRILL_PLACES).nullable().catch(null).default(null),
  minutes: z.coerce.number().int().min(5).max(90).nullable().catch(null).default(null),
  difficulty: z.enum(DIFFICULTIES).nullable().catch(null).default(null),
});
export type DrillRequest = z.infer<typeof drillRequestSchema>;

/** A change to a drill the player already has: "make it harder", "no alignment sticks". */
export const drillChangeSchema = z.string().trim().min(2, "Say what to change.").max(400);

/** The request in one line, as it is stored and shown: "Fix my slice · Irons · Driving range · 20 min". */
export function requestLine(request: DrillRequest): string {
  return [
    request.ask || "Coach's choice",
    request.area ? DRILL_AREA_LABELS[request.area] : null,
    request.where ? PLACE_LABELS[request.where] : null,
    request.minutes ? `${request.minutes} min` : null,
    request.difficulty ? DIFFICULTY_LABELS[request.difficulty].name : null,
  ].filter(Boolean).join(" · ");
}

/**
 * Where a run of the drill stands, rep by rep (true = a success). Passed as
 * soon as the target is reached; out of reach as soon as the reps left
 * can't get there.
 */
export function repStatus(results: boolean[], reps: number, target: number) {
  const made = results.filter(Boolean).length;
  const left = Math.max(0, reps - results.length);
  const status = made >= target ? "passed" : made + left < target ? "missed" : "going";
  return { made, left, needed: Math.max(0, target - made), status } as const;
}
