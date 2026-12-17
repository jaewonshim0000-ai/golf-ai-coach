"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { designDrill, drillFacts, type DrillAsk } from "@/lib/ai/personal-drill";
import { holeLines } from "@/lib/analytics/classic";
import { limitMessage, remaining } from "@/lib/billing/plans";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { drillChangeSchema, drillRequestSchema, requestLine } from "@/lib/practice/personal-drill";
import { simpleView } from "@/lib/simple-view";
import { recentSwingNotes } from "@/lib/swing/picks";

export type DrillFormState = { error: string | null };

/**
 * The coach writes the drill from everything the app knows about the player,
 * then it is saved, which is what uses one of the month's personal drills.
 * The database refuses the save off Pro or past the allowance, whatever this
 * checks first.
 */
async function design(user: repo.SessionUser, ask: DrillAsk, requests: string[], id?: string): Promise<DrillFormState> {
  const billing = await repo.getBilling(user.id);
  if (billing.plan !== "pro" || remaining(billing, "drill") === 0) return { error: limitMessage(billing.plan, "drill") };

  const [state, courses, earlier] = await Promise.all([
    loadPlayerState(user.id),
    repo.getCourses(user.id),
    repo.getPersonalDrills(user.id),
  ]);
  const holes = new Map(courses.map((course) => [course.id, course.holes]));
  const lines = [...state.finishedRounds]
    .sort((a, b) => b.played_on.localeCompare(a.played_on))
    .slice(0, 10)
    .flatMap((round) => holeLines(round, holes.get(round.course_id) ?? [], state.shotsByRound.get(round.id) ?? []));
  const swings = await recentSwingNotes(user.id, state.swingSessions).catch(() => []);
  const facts = drillFacts({ state, lines, swings, earlier });

  const outcome = await designDrill(ask, facts, { bag: state.profile?.bag ?? [], simple: simpleView(user, state.profile), earlier });
  if (!outcome.ok) return { error: outcome.error };
  let saved;
  try {
    saved = await repo.savePersonalDrill(user.id, { requests, drill: outcome.drill, model: outcome.model }, id);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save your drill." };
  }
  revalidatePath("/practice", "layout");
  redirect(`/practice/drills/mine/${saved.id}?${id ? "changed" : "made"}=1`);
}

export async function makeDrillAction(_prev: DrillFormState, formData: FormData): Promise<DrillFormState> {
  const user = await repo.currentUser();
  if (!user) redirect("/login");
  const request = drillRequestSchema.safeParse({
    ask: formData.get("ask") ?? "",
    area: formData.get("area") || null,
    where: formData.get("where") || null,
    minutes: formData.get("minutes") || null,
    difficulty: formData.get("difficulty") || null,
  });
  if (!request.success) return { error: "Keep your request under 500 characters." };
  return design(user, { kind: "new", request: request.data }, [requestLine(request.data)]);
}

export async function changeDrillAction(_prev: DrillFormState, formData: FormData): Promise<DrillFormState> {
  const user = await repo.currentUser();
  if (!user) redirect("/login");
  const change = drillChangeSchema.safeParse(formData.get("change") ?? "");
  if (!change.success) return { error: change.error.issues[0]?.message ?? "Say what to change." };
  const current = await repo.getPersonalDrill(user.id, String(formData.get("id") ?? ""));
  if (!current) return { error: "That drill is no longer in your account." };
  return design(user, { kind: "change", change: change.data, current }, [...current.requests, change.data].slice(-10), current.id);
}

export async function deleteDrillAction(formData: FormData): Promise<void> {
  const user = await repo.currentUser();
  if (!user) redirect("/login");
  await repo.deletePersonalDrill(user.id, String(formData.get("id") ?? ""));
  revalidatePath("/practice", "layout");
  redirect("/practice/drills/mine");
}
