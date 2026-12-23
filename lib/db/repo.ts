import type { SupabaseClient } from "@supabase/supabase-js";

import type { HandicapEntry, PlayerProfile, User } from "../../types/player";
import type { Course, Round, Shot } from "../../types/rounds";
import type {
  Drill,
  DrillAttempt,
  PracticeItem,
  PracticeSession,
  SwingFinding,
  SwingMeasurement,
  SwingSession,
} from "../../types/practice";
import { DRILLS } from "../seed/drills";
import { cleanDrillPriorities } from "../practice/drill-priorities";
import { serviceClient, supabaseConfigured } from "./supabase";
import { dbClient } from "./client";
import { isOwner, ownerEmails, type Feedback } from "../feedback";
import { privateVideoPath } from "../video-upload";
import type { PoseModel } from "../golf/pose";
import { compactMotionModel, expandMotionModel } from "../golf/motion-storage";
import { readSwingReference, swingReferenceSchema, type SwingReference, type SwingReferenceMetadata } from "../golf/swing-reference";
import { DEMO_USER_ID, newId, store } from "./demo-store";
import { APPSTORE_PREFIX, ASK_PER_DAY, COMP_PREFIX, LIMIT_ERROR, monthStart, planFor, type Billing, type Metered, type Plan } from "../billing/plans";
import type { PersonalDrill } from "../practice/personal-drill";

/**
 * Single data-access layer.
 *
 * Every page and server action goes through here. Each function has the same
 * shape: use Supabase when it is configured, or an explicitly enabled demo
 * store. Unconfigured real deployments fail closed instead of sharing a player.
 *
 * Row-level security means the Supabase branch never needs to filter by user
 * itself for reads - but it does anyway, so a misconfigured policy fails
 * closed rather than leaking.
 */

export type Mode = "demo" | "supabase" | "setup";

export function mode(): Mode {
  return supabaseConfigured() ? "supabase" : process.env.ENABLE_DEMO_MODE === "true" ? "demo" : "setup";
}

async function client(): Promise<SupabaseClient | null> {
  if (!supabaseConfigured()) {
    if (mode() !== "demo") throw new Error("Connect Supabase before saving player data.");
    return null;
  }
  return dbClient();
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null; status?: number }, what: string): T {
  // An empty-bodied gateway error has no message; the status still says what failed.
  if (result.error) throw new Error(`${what}: ${result.error.message || `HTTP ${result.status ?? "error"} with no message`}`);
  return (result.data ?? []) as T;
}

type Query = ReturnType<ReturnType<SupabaseClient["from"]>["select"]>;

/** Supabase's default "Max rows". A project set lower still reads everything, in smaller steps. */
const PAGE = 1000;

/**
 * Every row a query matches. Supabase silently stops a response at its row
 * limit, so a whole-history read pages until it has the count it was promised.
 * `shape` adds the filters and order; `id` breaks ties so no row changes page.
 *
 * The first response gives the count and the real page size, so the rest are
 * asked for at once: a long history costs one more round trip, not one per page.
 */
export async function selectAll<T>(
  sb: SupabaseClient,
  table: string,
  columns: string,
  what: string,
  shape: (query: Query) => Query,
): Promise<T[]> {
  // ponytail: offset paging; a row saved mid-read can shift one row between pages.
  const read = async (from: number, size: number, count?: "exact") => {
    const result = await shape(sb.from(table).select(columns, count && { count })).order("id").range(from, from + size - 1);
    return { page: unwrap(result, what) as T[], count: result.count };
  };
  const first = await read(0, PAGE, "exact");
  const rows = first.page;
  const total = first.count ?? Infinity;
  const step = rows.length;
  if (step > 0 && Number.isFinite(total)) {
    const offsets = [];
    for (let at = step; at < total; at += step) offsets.push(at);
    for (const { page } of await Promise.all(offsets.map((at) => read(at, step)))) rows.push(...page);
  }
  // Whatever the count did not cover: no count at all, or rows removed mid-read.
  for (let page = rows; page.length > 0 && rows.length < total; ) {
    page = (await read(rows.length, PAGE)).page;
    rows.push(...page);
  }
  return rows;
}

// ------------------------------------------------------------------- auth

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  /** Chose Premium on the pricing page before signing up; only steers them back there after onboarding, never unlocks anything. */
  wantsPremium: boolean;
  /** Their answer to sending their data to the AI model (lib/ai/provider.ts aiAllowed); null until asked. */
  aiConsent: boolean | null;
  /** Their own choice of the simple view (lib/simple-view.ts); null follows their experience level. */
  simpleView: boolean | null;
};

export async function currentUser(): Promise<SessionUser | null> {
  if (mode() === "setup") return null;
  const sb = await client();
  if (!sb) {
    const demo = store().user;
    return { id: demo.id, email: demo.email, name: demo.name, wantsPremium: false, aiConsent: store().aiConsent ?? null, simpleView: store().simpleView ?? null };
  }
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    name: (data.user.user_metadata?.name as string | undefined) ?? null,
    wantsPremium: data.user.user_metadata?.wants_premium === true,
    aiConsent: typeof data.user.user_metadata?.ai_consent === "boolean" ? data.user.user_metadata.ai_consent : null,
    simpleView: typeof data.user.user_metadata?.simple_view === "boolean" ? data.user.user_metadata.simple_view : null,
  };
}

/** Records the player's answer on their account, with when they gave it. */
export async function setAiConsent(allow: boolean): Promise<void> {
  const sb = await client();
  if (!sb) {
    store().aiConsent = allow;
    return;
  }
  const { error } = await sb.auth.updateUser({ data: { ai_consent: allow, ai_consent_at: new Date().toISOString() } });
  if (error) throw new Error(`setAiConsent: ${error.message}`);
}

/** Saved on the account like the AI answer, so it needs no table column. */
export async function setSimpleView(on: boolean): Promise<void> {
  const sb = await client();
  if (!sb) {
    store().simpleView = on;
    return;
  }
  const { error } = await sb.auth.updateUser({ data: { simple_view: on } });
  if (error) throw new Error(`setSimpleView: ${error.message}`);
}

export async function signOut(): Promise<void> {
  const sb = await client();
  await sb?.auth.signOut();
}

// --------------------------------------------------------------- billing

/** The player's plan and this month's metered use. */
export async function getBilling(userId: string): Promise<Billing> {
  const sb = await client();
  // The demo is throwaway sample data; show it with everything unlocked.
  if (!sb) {
    const drills = store().personalDrillUses.filter((at) => at >= monthStart()).length;
    return { plan: "pro", status: "active", periodEnd: null, cancelAtPeriodEnd: false, used: { swing: 0, round: 0, drill: drills } };
  }
  const since = monthStart();
  const count = (kind: Metered) =>
    sb.from("usage_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", kind).gte("created_at", since);
  const [sub, swings, rounds, drills] = await Promise.all([
    sb.from("subscriptions").select("stripe_customer_id,status,plan,current_period_end,cancel_at_period_end").eq("user_id", userId).maybeSingle(),
    count("swing"),
    count("round"),
    count("drill"),
  ]);
  const failed = sub.error ?? swings.error ?? rounds.error ?? drills.error;
  if (failed) throw new Error(`getBilling: ${failed.message}`);
  const row = sub.data as {
    stripe_customer_id: string;
    status: string | null;
    plan: string | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
  } | null;
  return {
    plan: planFor(row?.status, row?.plan),
    status: row?.status ?? null,
    periodEnd: row?.current_period_end ?? null,
    cancelAtPeriodEnd: row?.cancel_at_period_end ?? false,
    comp: row?.stripe_customer_id.startsWith(COMP_PREFIX) ?? false,
    appStore: row?.stripe_customer_id.startsWith(APPSTORE_PREFIX) ?? false,
    used: { swing: swings.count ?? 0, round: rounds.count ?? 0, drill: drills.count ?? 0 },
  };
}

/** Ask Coach model answers left today (UTC day, as claim_ai_answer counts them); null in demo mode or on error. */
export async function aiAnswersLeft(userId: string, plan: Plan): Promise<number | null> {
  const sb = await client();
  if (!sb) return null;
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const { count, error } = await sb.from("usage_events").select("id", { count: "exact", head: true })
    .eq("user_id", userId).eq("kind", "ask").gte("created_at", since.toISOString());
  return error ? null : Math.max(0, ASK_PER_DAY[plan] - (count ?? 0));
}

// -------------------------------------------------------------- feedback

/** Whether this player may open the owner's pages, /inbox and /usage: an ADMIN_EMAILS address, or anyone in local demo mode. */
export function ownsInbox(user: SessionUser): boolean {
  return mode() === "demo" || isOwner(user.email);
}

/** Send the owner a message; the database adds who sent it, the time and status "new". */
export async function addFeedback(userId: string, input: Pick<Feedback, "area" | "kind" | "message" | "platform">): Promise<void> {
  const sb = await client();
  if (!sb) {
    store().feedback.unshift({ ...input, id: store().feedback.length + 1, status: "new", created_at: new Date().toISOString(), email: store().user.email, name: store().user.name });
    return;
  }
  const { error } = await sb.from("feedback").insert({ ...input, user_id: userId });
  if (error) throw new Error(error.code === "GC429" ? error.message : `addFeedback: ${error.message}`);
}

/** What this player has sent, newest first. */
export async function getMyFeedback(userId: string): Promise<Feedback[]> {
  const sb = await client();
  if (!sb) return store().feedback;
  const { data, error } = await sb.from("feedback").select("id,area,kind,message,platform,status,created_at")
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(`getMyFeedback: ${error.message}`);
  return data as Feedback[];
}

/**
 * Every player's feedback, newest first, with who sent it: the owner's inbox.
 * Reads past row-level security with the service-role key, so callers check
 * isOwner() first. Throws when the key is missing.
 */
export async function getInbox(): Promise<Feedback[]> {
  if (mode() === "demo") return store().feedback;
  const admin = serviceClient();
  if (!admin) throw new Error("Set SUPABASE_SERVICE_ROLE_KEY to read the inbox.");
  const { data, error } = await admin.from("feedback").select("id,area,kind,message,platform,status,created_at,users(email,name)")
    .order("created_at", { ascending: false }).limit(300);
  if (error) throw new Error(`getInbox: ${error.message}`);
  return (data as unknown as (Feedback & { users: { email: string; name: string | null } | null })[])
    .map(({ users, ...item }) => ({ ...item, email: users?.email ?? null, name: users?.name ?? null }));
}

export type OwnerStats = {
  accounts: number;
  premium: number;
  pro: number;
  /** The last 1, 7 and 30 days, in that order. */
  periods: { days: number; joined: number; opened: number; active: number; swings: number; rounds: number; practice: number }[];
};

/**
 * How many people use the app, without the owner or testers (0018_owner_stats.sql).
 * Reads with the service-role key, so callers check ownsInbox() first.
 */
export async function getOwnerStats(): Promise<OwnerStats> {
  if (mode() === "demo") {
    return {
      accounts: 48, premium: 5, pro: 2,
      periods: [
        { days: 1, joined: 2, opened: 9, active: 6, swings: 11, rounds: 2, practice: 8 },
        { days: 7, joined: 12, opened: 27, active: 19, swings: 64, rounds: 15, practice: 41 },
        { days: 30, joined: 48, opened: 41, active: 33, swings: 187, rounds: 52, practice: 120 },
      ],
    };
  }
  const admin = serviceClient();
  if (!admin) throw new Error("Set SUPABASE_SERVICE_ROLE_KEY to read the numbers.");
  const { data, error } = await admin.rpc("owner_stats", { excluded: ownerEmails() });
  if (error) throw new Error(`getOwnerStats: ${error.message}`);
  return data as OwnerStats;
}

/** The owner marks a message done, or opens it again. Callers check isOwner() first. */
export async function setFeedbackStatus(id: number, status: Feedback["status"]): Promise<void> {
  if (mode() === "demo") {
    const item = store().feedback.find((entry) => entry.id === id);
    if (item) item.status = status;
    return;
  }
  const admin = serviceClient();
  if (!admin) throw new Error("Set SUPABASE_SERVICE_ROLE_KEY to use the inbox.");
  const { error } = await admin.from("feedback").update({ status }).eq("id", id);
  if (error) throw new Error(`setFeedbackStatus: ${error.message}`);
}

/**
 * Takes one of today's Ask Coach model answers for the signed-in player.
 * False when they are used up, and also when the count fails: a missing
 * migration should cost a rule-based answer, not an uncapped bill.
 */
export async function claimAiAnswer(): Promise<boolean> {
  const sb = await client();
  if (!sb) return true;
  const { data, error } = await sb.rpc("claim_ai_answer");
  if (error) {
    console.error(`claimAiAnswer: ${error.message}`);
    return false;
  }
  return data === true;
}

// --------------------------------------------------------------- profile

export async function getProfile(userId: string): Promise<PlayerProfile | null> {
  const sb = await client();
  if (!sb) return store().profile;
  const { data, error } = await sb
    .from("player_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`getProfile: ${error.message}`);
  return (data as PlayerProfile | null) ?? null;
}

export async function upsertProfile(profile: PlayerProfile): Promise<PlayerProfile> {
  const sb = await client();
  const next = { ...profile, updated_at: new Date().toISOString() };
  if (!sb) {
    store().profile = next;
    return next;
  }
  const { data, error } = await sb
    .from("player_profiles")
    .upsert(next, { onConflict: "user_id" })
    .select()
    .single();
  if (error) throw new Error(`upsertProfile: ${error.message}`);
  return data as PlayerProfile;
}

export async function getHandicapHistory(userId: string): Promise<HandicapEntry[]> {
  const sb = await client();
  if (!sb) return store().handicapHistory;
  return selectAll<HandicapEntry>(sb, "handicap_entries", "*", "getHandicapHistory", (q) =>
    q.eq("user_id", userId).order("recorded_on"),
  );
}

export async function addHandicapEntry(entry: Omit<HandicapEntry, "id">): Promise<void> {
  const sb = await client();
  if (!sb) {
    store().handicapHistory.push({ ...entry, id: newId("hcp") });
    return;
  }
  const { error } = await sb.from("handicap_entries").insert({ ...entry, id: newId("hcp") });
  if (error) throw new Error(`addHandicapEntry: ${error.message}`);
}

// --------------------------------------------------------------- drills

/** Drills are reference data shipped with the app and mirrored into Postgres. */
export function getDrills(): Drill[] {
  return DRILLS;
}

/** Small account preferences stored alongside the user's existing auth metadata. */
export async function getPracticeDrillPriorities(userId: string): Promise<string[]> {
  const sb = await client();
  if (!sb) return userId === DEMO_USER_ID ? cleanDrillPriorities(store().practiceDrillPriorities) : [];
  const { data, error } = await sb.auth.getUser();
  if (error) throw new Error(`getPracticeDrillPriorities: ${error.message}`);
  if (!data.user || data.user.id !== userId) throw new Error("Sign in to read your practice priorities.");
  return cleanDrillPriorities(data.user.user_metadata?.practice_drill_priorities);
}

export async function savePracticeDrillPriorities(userId: string, drillIds: string[]): Promise<void> {
  const priorities = cleanDrillPriorities(drillIds);
  const sb = await client();
  if (!sb) {
    if (userId !== DEMO_USER_ID) throw new Error("That player does not exist.");
    store().practiceDrillPriorities = priorities;
    return;
  }
  const { data, error: userError } = await sb.auth.getUser();
  if (userError) throw new Error(`savePracticeDrillPriorities: ${userError.message}`);
  if (!data.user || data.user.id !== userId) throw new Error("Sign in to save your practice priorities.");
  const { error } = await sb.auth.updateUser({ data: { practice_drill_priorities: priorities } });
  if (error) throw new Error(`savePracticeDrillPriorities: ${error.message}`);
}

// -------------------------------------------------------- personal drills

/** The Pro player's own drills, newest change first. */
export async function getPersonalDrills(userId: string): Promise<PersonalDrill[]> {
  const sb = await client();
  if (!sb) return [...store().personalDrills].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return selectAll<PersonalDrill>(sb, "personal_drills", "*", "getPersonalDrills", (q) =>
    q.eq("user_id", userId).order("updated_at", { ascending: false }),
  );
}

export async function getPersonalDrill(userId: string, id: string): Promise<PersonalDrill | null> {
  const sb = await client();
  if (!sb) return store().personalDrills.find((drill) => drill.id === id && drill.user_id === userId) ?? null;
  const { data, error } = await sb.from("personal_drills").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  if (error) throw new Error(`getPersonalDrill: ${error.message}`);
  return (data as PersonalDrill | null) ?? null;
}

/**
 * Save a drill the coach wrote: a new one, or a new version of `id`. The
 * database counts it against the month's personal drills and refuses it
 * (LIMIT_ERROR, with the player's message) past the allowance or off Pro.
 */
export async function savePersonalDrill(
  userId: string,
  input: Pick<PersonalDrill, "requests" | "drill" | "model">,
  id?: string,
): Promise<PersonalDrill> {
  const sb = await client();
  const now = new Date().toISOString();
  if (!sb) {
    const s = store();
    const existing = id ? s.personalDrills.find((drill) => drill.id === id && drill.user_id === userId) : undefined;
    const row: PersonalDrill = existing
      ? { ...existing, ...input, updated_at: now }
      : { ...input, id: newId("pdrill"), user_id: userId, created_at: now, updated_at: now };
    s.personalDrills = [row, ...s.personalDrills.filter((drill) => drill.id !== row.id)];
    s.personalDrillUses.push(now);
    return row;
  }
  const result = id
    ? await sb.from("personal_drills").update({ ...input, updated_at: now }).eq("id", id).eq("user_id", userId).select().maybeSingle()
    : await sb.from("personal_drills").insert({ ...input, id: newId("pdrill"), user_id: userId }).select().single();
  if (result.error) {
    throw new Error(result.error.code === LIMIT_ERROR ? result.error.message : `savePersonalDrill: ${result.error.message}`);
  }
  if (!result.data) throw new Error("That drill is no longer in your account.");
  return result.data as PersonalDrill;
}

export async function deletePersonalDrill(userId: string, id: string): Promise<void> {
  const sb = await client();
  if (!sb) {
    store().personalDrills = store().personalDrills.filter((drill) => !(drill.id === id && drill.user_id === userId));
    return;
  }
  const { error } = await sb.from("personal_drills").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error(`deletePersonalDrill: ${error.message}`);
}

// --------------------------------------------------------------- courses

export async function getCourses(userId: string): Promise<Course[]> {
  const sb = await client();
  if (!sb) return store().courses;
  return selectAll<Course>(sb, "courses", "*", "getCourses", (q) =>
    q.or(`user_id.is.null,user_id.eq.${userId}`).order("name"),
  );
}

export async function createCourse(course: Omit<Course, "id" | "created_at">): Promise<Course> {
  const sb = await client();
  const row: Course = { ...course, id: newId("course"), created_at: new Date().toISOString() };
  if (!sb) {
    store().courses.push(row);
    return row;
  }
  const { data, error } = await sb.from("courses").insert(row).select().single();
  if (error) throw new Error(`createCourse: ${error.message}`);
  return data as Course;
}

// ---------------------------------------------------------------- rounds

export async function getRounds(userId: string): Promise<Round[]> {
  const sb = await client();
  if (!sb) {
    return [...store().rounds].sort((a, b) => b.played_on.localeCompare(a.played_on));
  }
  return selectAll<Round>(sb, "rounds", "*", "getRounds", (q) =>
    q.eq("user_id", userId).order("played_on", { ascending: false }),
  );
}

export async function getRound(userId: string, roundId: string): Promise<Round | null> {
  const sb = await client();
  if (!sb) return store().rounds.find((r) => r.id === roundId) ?? null;
  const { data, error } = await sb
    .from("rounds")
    .select("*")
    .eq("user_id", userId)
    .eq("id", roundId)
    .maybeSingle();
  if (error) throw new Error(`getRound: ${error.message}`);
  return (data as Round | null) ?? null;
}

export async function createRound(round: Omit<Round, "id" | "created_at">): Promise<Round> {
  const sb = await client();
  const row: Round = { ...round, id: newId("round"), created_at: new Date().toISOString() };
  if (!sb) {
    store().rounds.push(row);
    return row;
  }
  const { data, error } = await sb.from("rounds").insert(row).select().single();
  if (error) throw new Error(error.code === LIMIT_ERROR ? error.message : `createRound: ${error.message}`);
  return data as Round;
}

export async function updateRound(
  userId: string,
  roundId: string,
  patch: Partial<Round>,
): Promise<void> {
  const sb = await client();
  if (!sb) {
    const rounds = store().rounds;
    const index = rounds.findIndex((r) => r.id === roundId);
    if (index >= 0) rounds[index] = { ...rounds[index]!, ...patch };
    return;
  }
  const { error } = await sb.from("rounds").update(patch).eq("id", roundId).eq("user_id", userId);
  if (error) throw new Error(`updateRound: ${error.message}`);
}

export async function deleteRound(userId: string, roundId: string): Promise<void> {
  const sb = await client();
  if (!sb) {
    const s = store();
    s.rounds = s.rounds.filter((r) => r.id !== roundId);
    s.shots = s.shots.filter((x) => x.round_id !== roundId);
    return;
  }
  const { error } = await sb.from("rounds").delete().eq("id", roundId).eq("user_id", userId);
  if (error) throw new Error(`deleteRound: ${error.message}`);
}

// ----------------------------------------------------------------- shots

export async function getShots(userId: string, roundId?: string): Promise<Shot[]> {
  const sb = await client();
  if (!sb) {
    const shots = roundId ? store().shots.filter((s) => s.round_id === roundId) : store().shots;
    return [...shots].sort(
      (a, b) => a.hole_number - b.hole_number || a.shot_number - b.shot_number,
    );
  }
  return selectAll<Shot>(sb, "shots", "*", "getShots", (q) =>
    (roundId ? q.eq("round_id", roundId) : q).eq("user_id", userId).order("hole_number").order("shot_number"),
  );
}

/**
 * Replace one hole's shots with the ones just entered. The hole is saved
 * whole, so editing it is the same as entering it.
 */
export async function replaceHoleShots(
  userId: string,
  roundId: string,
  holeNumber: number,
  shots: Omit<Shot, "id" | "created_at">[],
): Promise<void> {
  const sb = await client();
  const rows: Shot[] = shots.map((shot) => ({ ...shot, id: newId("shot"), created_at: new Date().toISOString() }));
  if (!sb) {
    const s = store();
    s.shots = [...s.shots.filter((x) => !(x.round_id === roundId && x.hole_number === holeNumber)), ...rows];
    return;
  }
  // ponytail: delete then insert is two requests, not one transaction; a failed
  // insert leaves the hole empty, and the entry screen still holds the rows to retry.
  const removed = await sb
    .from("shots")
    .delete()
    .eq("user_id", userId)
    .eq("round_id", roundId)
    .eq("hole_number", holeNumber);
  if (removed.error) throw new Error(`replaceHoleShots: ${removed.error.message}`);
  if (rows.length === 0) return;
  const { error } = await sb.from("shots").insert(rows);
  if (error) throw new Error(`replaceHoleShots: ${error.message}`);
}

// -------------------------------------------------------------- practice

export async function getPracticeSessions(userId: string): Promise<PracticeSession[]> {
  const sb = await client();
  if (!sb) {
    return [...store().practiceSessions].sort((a, b) =>
      b.scheduled_for.localeCompare(a.scheduled_for),
    );
  }
  return selectAll<PracticeSession>(sb, "practice_sessions", "*", "getPracticeSessions", (q) =>
    q.eq("user_id", userId).order("scheduled_for", { ascending: false }),
  );
}

export async function getPracticeSession(
  userId: string,
  sessionId: string,
): Promise<{ session: PracticeSession; items: PracticeItem[]; attempts: DrillAttempt[] } | null> {
  const sb = await client();
  if (!sb) {
    const s = store();
    const session = s.practiceSessions.find((x) => x.id === sessionId && x.user_id === userId);
    if (!session) return null;
    return {
      session,
      items: s.practiceItems
        .filter((i) => i.session_id === sessionId)
        .sort((a, b) => a.order_index - b.order_index),
      attempts: s.drillAttempts.filter((a) => a.session_id === sessionId),
    };
  }
  // All three at once; the blocks and results are kept only when the session is this player's.
  const [{ data: session, error }, itemRows, attemptRows] = await Promise.all([
    sb.from("practice_sessions").select("*").eq("id", sessionId).eq("user_id", userId).maybeSingle(),
    sb.from("practice_items").select("*").eq("session_id", sessionId).order("order_index"),
    sb.from("drill_attempts").select("*").eq("session_id", sessionId),
  ]);
  if (error) throw new Error(`getPracticeSession: ${error.message}`);
  if (!session) return null;
  const items = unwrap(itemRows, "getPracticeSession.items") as PracticeItem[];
  const attempts = unwrap(attemptRows, "getPracticeSession.attempts") as DrillAttempt[];
  return { session: session as PracticeSession, items, attempts };
}

/**
 * The data export's whole-history reads, one paged query each: practice with
 * its blocks embedded (not three requests per session), each swing's analysis
 * without its body-point tracks, and the plan and usage history.
 */
export async function getExportExtras(userId: string) {
  const sb = await client();
  if (!sb) throw new Error("getExportExtras: the export needs a database.");
  const mine = (q: Query) => q.eq("user_id", userId);
  const [practice, swingAnalyses, subscription, usage] = await Promise.all([
    selectAll<PracticeSession & { practice_items: PracticeItem[] }>(sb, "practice_sessions", "*,practice_items(*)", "export.practice", mine),
    // ponytail: tracks left out, ~40 KB a swing would outgrow one response; stream the export if players need them.
    selectAll<Record<string, unknown>>(
      sb,
      "swing_sessions",
      "id,view:pose_model->cameraAngle,handedness:pose_model->handedness,ball_side:pose_model->ballSide,clip:pose_model->clip," +
        "slow_motion:pose_model->slowMotion,phases:pose_model->phases,timing:pose_model->timingStatus,setup:pose_model->setup,reference:pose_model->reference",
      "export.swings",
      mine,
    ),
    sb.from("subscriptions").select("status,plan,current_period_end,cancel_at_period_end,updated_at").eq("user_id", userId).maybeSingle(),
    selectAll<Record<string, unknown>>(sb, "usage_events", "kind,created_at", "export.usage", mine),
  ]);
  if (subscription.error) throw new Error(`export.subscription: ${subscription.error.message}`);
  return { practice, swingAnalyses, subscription: subscription.data, usage };
}

export async function createPracticeSession(
  session: Omit<PracticeSession, "id" | "created_at">,
  items: Omit<PracticeItem, "id" | "session_id">[],
): Promise<PracticeSession> {
  const sb = await client();
  const row: PracticeSession = {
    ...session,
    id: newId("practice"),
    created_at: new Date().toISOString(),
  };
  const itemRows: PracticeItem[] = items.map((item, index) => ({
    ...item,
    id: `${row.id}_item_${index}`,
    session_id: row.id,
  }));

  if (!sb) {
    store().practiceSessions.push(row);
    store().practiceItems.push(...itemRows);
    return row;
  }
  const { data, error } = await sb.rpc("create_practice", { session_row: row, item_rows: itemRows });
  // A database without 0016 still holds blocks to library drills only.
  if (error?.code === "23503" && error.message.includes("drill_id")) {
    throw new Error("Your own drills can't go in a practice yet while the app is being updated. Untick them under Your drills to start the plan without them.");
  }
  if (error) throw new Error(`createPracticeSession: ${error.message}`);
  return data as PracticeSession;
}

export async function updatePracticeSession(
  userId: string,
  sessionId: string,
  patch: Partial<PracticeSession>,
): Promise<void> {
  const sb = await client();
  if (!sb) {
    const sessions = store().practiceSessions;
    const index = sessions.findIndex((s) => s.id === sessionId);
    if (index >= 0) sessions[index] = { ...sessions[index]!, ...patch };
    return;
  }
  const { error } = await sb
    .from("practice_sessions")
    .update(patch)
    .eq("id", sessionId)
    .eq("user_id", userId);
  if (error) throw new Error(`updatePracticeSession: ${error.message}`);
}

export async function deletePracticeSession(userId: string, sessionId: string): Promise<void> {
  const sb = await client();
  if (!sb) {
    const s = store();
    if (!s.practiceSessions.some((session) => session.id === sessionId && session.user_id === userId)) return;
    s.practiceSessions = s.practiceSessions.filter((session) => session.id !== sessionId);
    s.practiceItems = s.practiceItems.filter((item) => item.session_id !== sessionId);
    s.drillAttempts = s.drillAttempts.filter((attempt) => attempt.session_id !== sessionId);
    return;
  }
  const { error } = await sb
    .from("practice_sessions")
    .delete()
    .eq("id", sessionId)
    .eq("user_id", userId);
  if (error) throw new Error(`deletePracticeSession: ${error.message}`);
}

export async function getDrillAttempts(userId: string): Promise<DrillAttempt[]> {
  const sb = await client();
  if (!sb) {
    return [...store().drillAttempts].sort((a, b) => a.completed_at.localeCompare(b.completed_at));
  }
  return selectAll<DrillAttempt>(sb, "drill_attempts", "*", "getDrillAttempts", (q) =>
    q.eq("user_id", userId).order("completed_at"),
  );
}

export async function recordDrillAttempt(
  attempt: Omit<DrillAttempt, "id">,
): Promise<DrillAttempt> {
  const sb = await client();
  const row: DrillAttempt = { ...attempt, id: newId("attempt") };
  if (!sb) {
    const s = store();
    // One result per drill per session: re-recording replaces rather than stacks.
    s.drillAttempts = s.drillAttempts.filter(
      (a) => !(a.session_id === row.session_id && a.drill_id === row.drill_id),
    );
    s.drillAttempts.push(row);
    return row;
  }
  const { data, error } = await sb.from("drill_attempts").upsert(row, { onConflict: "session_id,drill_id" }).select().single();
  if (error) throw new Error(`recordDrillAttempt: ${error.message}`);
  return data as DrillAttempt;
}

// ----------------------------------------------------------------- swing

export async function getSwingSessions(userId: string): Promise<SwingSession[]> {
  const sb = await client();
  if (!sb) {
    return [...store().swingSessions].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  return selectAll<SwingSession>(
    sb,
    "swing_sessions",
    // Everything but the 3D model, which is ~40 KB a swing and only the
    // swing's own page draws it.
    "id,user_id,video_url,camera_angle,club,shot_type,swing_pattern,notes,analysis_status,clip_start,clip_end,created_at",
    "getSwingSessions",
    (q) => q.eq("user_id", userId).order("created_at", { ascending: false }),
  );
}

export async function getSwingFindings(userId: string): Promise<SwingFinding[]> {
  const sb = await client();
  if (!sb) {
    return [...store().swingFindings].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  return selectAll<SwingFinding>(sb, "swing_findings", "*", "getSwingFindings", (q) =>
    q.eq("user_id", userId).order("created_at", { ascending: false }),
  );
}

export async function createSwingSession(
  session: Omit<SwingSession, "id" | "created_at">,
): Promise<SwingSession> {
  const sb = await client();
  const row: SwingSession = { ...session, id: newId("swing"), created_at: new Date().toISOString() };
  if (!sb) {
    store().swingSessions.unshift(row);
    return row;
  }
  const { data, error } = await sb.from("swing_sessions").insert(row).select().single();
  if (error) throw new Error(error.code === LIMIT_ERROR ? error.message : `createSwingSession: ${error.message}`);
  return data as SwingSession;
}

export async function addSwingFinding(
  finding: Omit<SwingFinding, "id" | "created_at">,
): Promise<void> {
  const sb = await client();
  const row: SwingFinding = {
    ...finding,
    id: newId("finding"),
    created_at: new Date().toISOString(),
  };
  if (!sb) {
    store().swingFindings.unshift(row);
    return;
  }
  const { error } = await sb.from("swing_findings").insert(row);
  if (error) throw new Error(`addSwingFinding: ${error.message}`);
}

/**
 * Delete a swing and everything hanging off it. The stored video goes first:
 * if the row went first and the object delete then failed, the file would be
 * left paid for and unreachable, with nothing left pointing at it.
 */
/**
 * Delete the account and everything in it. Storage first, because the bucket
 * does not cascade from the row and an orphaned video is still the player's
 * data sitting on a server they have left.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const sb = await client();
  if (!sb) {
    // Demo mode has one shared player; wiping it is what reset already does.
    throw new Error("Connect Supabase before deleting an account.");
  }

  await removeVideoFolder(sb, userId);
  const { error } = await sb.rpc("delete_my_account");
  if (error) throw new Error(`deleteAccount: ${error.message}`);
}

/**
 * Every file in the player's video folder. Storage lists at most 1,000 a call,
 * so this lists and removes until the folder is empty. A read error stops the
 * account delete rather than leaving videos behind it.
 */
export async function removeVideoFolder(sb: SupabaseClient, userId: string): Promise<void> {
  const bucket = sb.storage.from("swing-videos");
  for (;;) {
    const { data: files, error } = await bucket.list(userId, { limit: 1000 });
    if (error) throw new Error(`deleteAccount: ${error.message}`);
    if (!files?.length) return;
    const { data: removed, error: removeError } = await bucket.remove(files.map((file) => `${userId}/${file.name}`));
    if (removeError) throw new Error(`deleteAccount: ${removeError.message}`);
    // Storage reports a delete its policy refused as success with nothing removed.
    if (!removed?.length) throw new Error("deleteAccount: your videos could not be deleted. Please try again.");
  }
}

export async function deleteSwingSession(userId: string, sessionId: string): Promise<void> {
  const sb = await client();
  if (!sb) {
    const s = store();
    s.swingSessions = s.swingSessions.filter((session) => session.id !== sessionId);
    s.swingFindings = s.swingFindings.filter((f) => f.swing_session_id !== sessionId);
    s.swingMeasurements = s.swingMeasurements.filter((m) => m.swing_session_id !== sessionId);
    delete s.swingModels[sessionId];
    return;
  }

  const { data, error: readError } = await sb
    .from("swing_sessions")
    .select("video_url")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) throw new Error(`deleteSwingSession: ${readError.message}`);
  if (!data) return;

  const path = privateVideoPath((data as { video_url: string | null }).video_url ?? "", userId);
  if (path) {
    const { error: storageError } = await sb.storage.from("swing-videos").remove([path]);
    if (storageError) throw new Error(`deleteSwingSession: ${storageError.message}`);
  }

  // Measurements and findings cascade from the row.
  const { error } = await sb
    .from("swing_sessions")
    .delete()
    .eq("id", sessionId)
    .eq("user_id", userId);
  if (error) throw new Error(`deleteSwingSession: ${error.message}`);
}

/** Store a trim on the swing itself, so it travels with the video. */
export async function saveSwingClip(
  userId: string,
  sessionId: string,
  clip: { start: number; end: number } | null,
): Promise<void> {
  const patch = { clip_start: clip?.start ?? null, clip_end: clip?.end ?? null };
  const sb = await client();
  if (!sb) {
    const s = store();
    s.swingSessions = s.swingSessions.map((session) =>
      session.id === sessionId ? { ...session, ...patch } : session,
    );
    return;
  }
  const { error } = await sb
    .from("swing_sessions")
    .update(patch)
    .eq("id", sessionId)
    .eq("user_id", userId);
  if (error) throw new Error(`saveSwingClip: ${error.message}`);
}

export async function getSwingModel(userId: string, sessionId: string): Promise<PoseModel | null> {
  const sb = await client();
  if (!sb) {
    const state = store();
    if (!state.swingSessions.some((session) => session.id === sessionId && session.user_id === userId)) return null;
    return expandMotionModel(state.swingModels[sessionId] ?? null);
  }
  const { data, error } = await sb
    .from("swing_sessions")
    .select("pose_model")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`getSwingModel: ${error.message}`);
  return expandMotionModel((data as { pose_model: PoseModel | null } | null)?.pose_model ?? null);
}

/** Several swings' models in one read (~40 KB each), keyed by session id. */
export async function getSwingModels(userId: string, sessionIds: string[]): Promise<Map<string, PoseModel>> {
  if (sessionIds.length === 0) return new Map();
  const sb = await client();
  const rows: { id: string; pose_model: PoseModel | null }[] = sb
    ? unwrap(await sb.from("swing_sessions").select("id,pose_model").eq("user_id", userId).in("id", sessionIds), "getSwingModels")
    : store().swingSessions
      .filter((session) => session.user_id === userId && sessionIds.includes(session.id))
      .map((session) => ({ id: session.id, pose_model: store().swingModels[session.id] ?? null }));
  return new Map(rows.flatMap(({ id, pose_model }) => {
    const model = expandMotionModel(pose_model);
    return model ? [[id, model] as const] : [];
  }));
}

export type SwingWriteGuard = {
  revision: string | null; videoUrl: string | null; clipStart: number | null; clipEnd: number | null;
};
/** References are private swing rows, protected by the same ownership and storage policies. */
export async function getSwingReferences(userId: string): Promise<SwingReference[]> {
  const sb = await client();
  const rows: (SwingSession & { pose_model: PoseModel | null })[] = sb
    ? await selectAll(sb, "swing_sessions", "*", "getSwingReferences", (query) =>
      query.eq("user_id", userId).not("pose_model->reference", "is", null))
    : store().swingSessions.filter((session) => session.user_id === userId)
      .map((session) => ({ ...session, pose_model: store().swingModels[session.id] ?? null }));
  return rows.flatMap(({ pose_model, ...session }) => {
    const reference = readSwingReference(session, expandMotionModel(pose_model));
    return reference ? [reference] : [];
  });
}

export async function saveSwingReference(userId: string, sessionId: string, metadata: SwingReferenceMetadata | null): Promise<void> {
  const sessions = await getSwingSessions(userId);
  const session = sessions.find((row) => row.id === sessionId && row.user_id === userId);
  if (!session) throw new Error("That recording is not in your account.");
  const model = await getSwingModel(userId, sessionId);
  if (!model) throw new Error("Review the video before adding it as a reference.");
  const guard = { revision: model.revision ?? null, videoUrl: session.video_url, clipStart: session.clip_start, clipEnd: session.clip_end };
  if (metadata) {
    const parsed = swingReferenceSchema.parse(metadata);
    const references = await getSwingReferences(userId);
    if (!model.reference && references.length >= 24) throw new Error("Your reference library is full. Remove a reference before adding another.");
    await saveSwingModel(userId, sessionId, { ...model, reference: parsed }, guard);
  } else {
    const { reference: _reference, ...rest } = model;
    await saveSwingModel(userId, sessionId, rest, guard);
  }
}

export async function saveSwingModel(
  userId: string,
  sessionId: string,
  model: PoseModel,
  guard?: SwingWriteGuard,
  /** Attach data that does not change the tracks, such as written feedback, without invalidating open tabs. */
  keepRevision = false,
): Promise<void> {
  const sb = await client();
  const stored = compactMotionModel(keepRevision ? model : { ...model, revision: crypto.randomUUID() });
  // The view is detected from the video, so the swing row follows its review.
  const view = model.cameraAngle === "face_on" || model.cameraAngle === "down_the_line" ? { camera_angle: model.cameraAngle } : {};
  if (!sb) {
    const state = store();
    const session = state.swingSessions.find((row) => row.id === sessionId && row.user_id === userId);
    if (!session) throw new Error("That swing recording is unavailable.");
    if (guard && ((state.swingModels[sessionId]?.revision ?? null) !== guard.revision || session.video_url !== guard.videoUrl ||
        session.clip_start !== guard.clipStart || session.clip_end !== guard.clipEnd))
      throw new Error("This recording changed during analysis. Reload to use the latest version.");
    state.swingModels[sessionId] = stored;
    Object.assign(session, view);
    return;
  }
  let query = sb
    .from("swing_sessions")
    .update({ pose_model: stored, analysis_status: "processed", ...view })
    .eq("id", sessionId)
    .eq("user_id", userId);
  if (guard) {
    query = guard.revision === null ? query.is("pose_model->>revision", null) : query.eq("pose_model->>revision", guard.revision);
    query = guard.videoUrl === null ? query.is("video_url", null) : query.eq("video_url", guard.videoUrl);
    query = guard.clipStart === null ? query.is("clip_start", null) : query.eq("clip_start", guard.clipStart);
    query = guard.clipEnd === null ? query.is("clip_end", null) : query.eq("clip_end", guard.clipEnd);
  }
  const { data, error } = await query.select("id").maybeSingle();
  if (error) throw new Error(`saveSwingModel: ${error.message}`);
  if (!data) throw new Error("This recording changed during analysis. Reload to use the latest version.");
}

export async function deleteSwingFinding(userId: string, findingId: string): Promise<void> {
  const sb = await client();
  if (!sb) {
    const s = store();
    s.swingFindings = s.swingFindings.filter((f) => f.id !== findingId);
    return;
  }
  const { error } = await sb
    .from("swing_findings")
    .delete()
    .eq("id", findingId)
    .eq("user_id", userId);
  if (error) throw new Error(`deleteSwingFinding: ${error.message}`);
}

export { DEMO_USER_ID };

export async function getSwingMeasurements(userId: string): Promise<SwingMeasurement[]> {
  const sb = await client();
  if (!sb) return [...store().swingMeasurements];
  // Filtered through the swing's owner in the same request, so it no longer
  // waits for the swings to be read first.
  const rows = await selectAll<SwingMeasurement & { swing_sessions?: unknown }>(
    sb, "swing_measurements", "*,swing_sessions!inner(user_id)", "getSwingMeasurements",
    (q) => q.eq("swing_sessions.user_id", userId),
  );
  return rows.map(({ swing_sessions: _owner, ...row }) => row);
}

/** Remove a previous automated reading before writing the new supported set. */
export async function deleteSwingMeasurementsBySource(
  userId: string,
  sessionId: string,
  source: "pose" | "vision",
): Promise<void> {
  const sb = await client();
  if (!sb) {
    const s = store();
    s.swingMeasurements = s.swingMeasurements.filter(
      (row) => !(row.swing_session_id === sessionId && row.source === source),
    );
    return;
  }
  const owned = await sb
    .from("swing_sessions")
    .select("id")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (owned.error) throw new Error(`deleteSwingMeasurementsBySource: ${owned.error.message}`);
  if (!owned.data) return;
  const { error } = await sb
    .from("swing_measurements")
    .delete()
    .eq("swing_session_id", sessionId)
    .eq("source", source);
  if (error) throw new Error(`deleteSwingMeasurementsBySource: ${error.message}`);
}

/**
 * One row per metric per session. Re-measuring replaces the previous value
 * rather than appending, so the diagnostic reads the current swing and not an
 * average of every attempt to measure it.
 */
export async function saveSwingMeasurement(
  measurement: Omit<SwingMeasurement, "id">,
): Promise<void> {
  const sb = await client();
  const row: SwingMeasurement = { ...measurement, id: newId("measure") };
  if (!sb) {
    const s = store();
    s.swingMeasurements = s.swingMeasurements.filter(
      (m) => !(m.swing_session_id === row.swing_session_id && m.metric === row.metric),
    );
    s.swingMeasurements.push(row);
    return;
  }
  const { error } = await sb.from("swing_measurements").upsert(row, { onConflict: "swing_session_id,metric" });
  if (error) throw new Error(`saveSwingMeasurement: ${error.message}`);
}
