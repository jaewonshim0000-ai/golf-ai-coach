import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { compactMotionModel, expandMotionModel } from "../golf/motion-storage";
import { denseMotionModel } from "../golf/__fixtures__/motion";
import type { PoseModel } from "../golf/pose";
import type { OwnerStats } from "./repo";
import { ASK_PER_DAY, LIMIT_ERROR, LIMITS, limitMessage, type Metered, type Plan } from "../billing/plans";

test("live schema: atomic practice, persistent results, and cross-user isolation", async () => {
  const db = new PGlite();
  try {
    // Minimal Supabase-owned schemas; execute the app's actual migrations and seed.
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now(), last_sign_in_at timestamptz);
      create table auth.sessions(user_id uuid references auth.users (id) on delete cascade, created_at timestamptz, refreshed_at timestamp);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create function auth.role() returns text language sql stable as $$ select 'authenticated'::text $$;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id text primary key, bucket_id text, name text);
      create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1, '/') $$;
    `);
    for (const path of ["supabase/migrations/0001_init.sql", "supabase/migrations/0002_live_practice.sql", "supabase/migrations/0003_swing_vision.sql", "supabase/migrations/0004_swing_clips.sql", "supabase/migrations/0005_delete_account.sql", "supabase/migrations/0006_pose_source.sql", "supabase/migrations/0007_scorecards.sql", "supabase/migrations/0008_swing_model.sql", "supabase/migrations/0009_plans_plots_scorecards.sql", "supabase/migrations/0010_round_type.sql", "supabase/migrations/0011_practice_tests.sql", "supabase/migrations/0012_subscriptions.sql", "supabase/migrations/0013_ask_limit.sql", "supabase/migrations/0014_feedback.sql", "supabase/migrations/0015_pro_plan.sql", "supabase/migrations/0016_personal_drill_practice.sql", "supabase/migrations/0017_round_exclusion.sql", "supabase/migrations/0018_owner_stats.sql", "supabase/seed/seed.sql"]) {
      const sql = (await readFile(path, "utf8")).replace('create extension if not exists "pgcrypto";', "");
      await db.exec(sql);
    }
    const user = "00000000-0000-0000-0000-000000000001";
    const other = "00000000-0000-0000-0000-000000000002";
    await db.exec(`insert into auth.users values ('${user}', 'a@example.test', '{}'), ('${other}', 'b@example.test', '{}');
      grant usage on schema public, auth to authenticated;
      grant select, insert, update, delete on all tables in schema public to authenticated;
      set role authenticated;
      set request.jwt.claim.sub = '${user}';`);
    const session = { id: "practice_test", user_id: user, title: "Wedges", focus: "start_line", planned_duration: 10, status: "in_progress", scheduled_for: "2026-09-20", created_at: new Date().toISOString() };
    const item = { id: "item_test", session_id: session.id, drill_id: "drill_wedge_accuracy", block: "skill", order_index: 0, duration: 10, target_reps: 10, target_value: 0.7, objective: "7 of 10" };
    await assert.rejects(db.query("select create_practice($1, $2)", [{ ...session, id: "failed" }, [{ ...item, session_id: "failed", drill_id: "missing" }]]));
    assert.equal((await db.query("select * from practice_sessions where id = 'failed'")).rows.length, 0);
    await db.query("select create_practice($1, $2)", [session, [item]]);
    assert.equal((await db.query("select * from practice_items")).rows.length, 1);
    await db.query(`insert into drill_attempts(id,user_id,session_id,practice_item_id,drill_id,attempts,successes,score,shot_offsets)
      values ('result', $1, 'practice_test', 'item_test', 'drill_wedge_accuracy', 10, 7, 0.7, '[0,1,-1,2,-2,4,-4,6,-8,10]')`, [user]);
    await db.query(`insert into drill_attempts(id,user_id,session_id,practice_item_id,drill_id,attempts,successes,score)
      values ('updated', $1, 'practice_test', 'item_test', 'drill_wedge_accuracy', 10, 8, 0.8)
      on conflict(session_id,drill_id) do update set successes=excluded.successes, score=excluded.score`, [user]);
    assert.equal((await db.query<{ successes: number }>("select successes from drill_attempts")).rows[0]!.successes, 8);
    await db.query(`insert into practice_items(id,session_id,drill_id,block,order_index,duration,target_reps,target_value,objective)
      values ('spiral_item','practice_test','test_putt_spiral','pressure',1,15,4,1,'Four consecutive makes')`);
    await db.query(`insert into drill_attempts(id,user_id,session_id,practice_item_id,drill_id,attempts,successes,score,raw_value,shot_offsets)
      values ('spiral_result',$1,'practice_test','spiral_item','test_putt_spiral',45,4,1,41,$2::jsonb)`, [user, JSON.stringify([...Array(41).fill(0), 1, 1, 1, 1])]);
    assert.equal((await db.query<{ count: number }>("select jsonb_array_length(shot_offsets) as count from drill_attempts where id='spiral_result'")).rows[0]!.count, 45);
    await assert.rejects(db.query("update drill_attempts set shot_offsets=$1::jsonb where id='spiral_result'", [JSON.stringify(Array(501).fill(0))]));
    await db.exec(`set request.jwt.claim.sub = '${other}'`);
    assert.equal((await db.query("select * from practice_sessions")).rows.length, 0);
    assert.equal((await db.query("select * from drill_attempts")).rows.length, 0);
    await assert.rejects(db.query(`insert into drill_attempts(id,user_id,session_id,practice_item_id,drill_id,attempts,successes,score)
      values ('attack', $1, 'practice_test', 'item_test', 'drill_wedge_accuracy', 10, 10, 1)`, [other]));
    await assert.rejects(db.query("select create_practice($1, $2)", [{ ...session, id: "spoof" }, [item]]));
    await db.exec(`set request.jwt.claim.sub = '${user}'; update practice_sessions set status = 'complete' where id = 'practice_test';`);
    await assert.rejects(db.exec("update drill_attempts set successes = 9 where id = 'result'"));

    // A plan is several blocks saved together, each scored against its own band.
    const plan = { ...session, id: "plan_test", status: "in_progress" };
    const block = (index: number, drill: string, tolerance: number | null) => ({ ...item, id: `plan_item_${index}`, session_id: "plan_test", drill_id: drill, order_index: index, tolerance });
    await assert.rejects(db.query("select create_practice($1, $2)", [plan, [block(0, "drill_warmup_ladder", null), { ...block(1, "drill_iron_accuracy", 8), session_id: "practice_test" }]]));
    assert.equal((await db.query("select * from practice_sessions where id = 'plan_test'")).rows.length, 0);
    await assert.rejects(db.query("select create_practice($1, $2)", [plan, [block(0, "drill_iron_accuracy", 0)]]));
    await db.query("select create_practice($1, $2)", [plan, [block(0, "drill_warmup_ladder", null), block(1, "drill_iron_accuracy", 8), block(2, "drill_one_ball_pressure", null)]]);
    assert.equal((await db.query("select * from practice_items where session_id = 'plan_test'")).rows.length, 3);
    await db.query(`insert into drill_attempts(id,user_id,session_id,practice_item_id,drill_id,attempts,successes,score,shot_offsets,shot_points)
      values ('plotted', $1, 'plan_test', 'plan_item_1', 'drill_iron_accuracy', 10, 7, 0.7, '[1,-2,3,0,4,-9,2,1,0,12]', '[[1,4],[-2,0],[3,-5],[0,1],[4,2],[-9,3],[2,0],[1,-1],[0,0],[12,6]]')`, [user]);

    // A model estimate may never be stored as if a person had measured it.
    await db.exec(`insert into swing_sessions(id,user_id,camera_angle,club,shot_type,swing_pattern,analysis_status)
      values ('swing_test', '${user}', 'down_the_line', '7_iron', 'full swing', 'unknown', 'manual');`);
    await db.exec(`insert into swing_measurements(id,swing_session_id,phase,metric,value,unit,confidence,source)
      values ('m_vision', 'swing_test', 'impact', 'pelvis_sway_impact', 0.8, 'in', 0.5, 'vision');`);
    await assert.rejects(db.exec(`insert into swing_measurements(id,swing_session_id,phase,metric,value,unit,confidence,source)
      values ('m_overconfident', 'swing_test', 'top', 'chest_turn_top', 88, 'deg', 0.95, 'vision');`));
    await assert.rejects(db.exec(`insert into swing_measurements(id,swing_session_id,phase,metric,value,unit,confidence,source)
      values ('m_bogus', 'swing_test', 'top', 'chest_turn_top', 88, 'deg', 0.5, 'guessed');`));
    // A pose reading may be surer than an eyeball estimate, and still not sure.
    await db.exec(`insert into swing_measurements(id,swing_session_id,phase,metric,value,unit,confidence,source)
      values ('m_pose', 'swing_test', 'top', 'chest_turn_top', 88, 'deg', 0.75, 'pose');`);
    await assert.rejects(db.exec(`insert into swing_measurements(id,swing_session_id,phase,metric,value,unit,confidence,source)
      values ('m_toosure', 'swing_test', 'top', 'pelvis_turn_top', 41, 'deg', 0.9, 'pose');`));
    // A number a person typed carries no ceiling at all.
    await db.exec(`insert into swing_measurements(id,swing_session_id,phase,metric,value,unit,confidence,source)
      values ('m_manual', 'swing_test', 'top', 'pelvis_turn_top', 41, 'deg', 1.0, 'manual');`);
    assert.equal(
      (await db.query<{ source: string }>("select source from swing_measurements")).rows[0]!.source,
      "vision",
    );

    // A trim is a range or it is nothing: no inverted or hairline clips.
    await db.exec("update swing_sessions set clip_start = 0.4, clip_end = 2.1 where id = 'swing_test'");
    await assert.rejects(db.exec("update swing_sessions set clip_start = 3, clip_end = 1 where id = 'swing_test'"));
    await assert.rejects(db.exec("update swing_sessions set clip_start = 1, clip_end = 1.05 where id = 'swing_test'"));
    await db.exec("update swing_sessions set clip_start = null, clip_end = null where id = 'swing_test'");
    // The 3D model is a skeleton per frame, not a place to park a file.
    await db.exec(`update swing_sessions set pose_model = '{"v":1,"frames":[]}' where id = 'swing_test'`);
    await assert.rejects(db.exec(`update swing_sessions set pose_model = '[1,2,3]' where id = 'swing_test'`));
    await assert.rejects(db.query("update swing_sessions set pose_model = jsonb_build_object('frames', '[]'::jsonb, 'junk', repeat(md5(random()::text), 20000)) where id = 'swing_test'"));
    // Exercise the real JSONB constraint: 128 precise projected samples fit.
    const dense = compactMotionModel(denseMotionModel());
    await db.query("update swing_sessions set pose_model = $1 where id = 'swing_test'", [dense]);
    const stored = (await db.query<{ pose_model: PoseModel; bytes: number }>("select pose_model, pg_column_size(pose_model) as bytes from swing_sessions where id = 'swing_test'")).rows[0]!;
    assert.ok(stored.bytes < 262144);
    assert.deepEqual(expandMotionModel(stored.pose_model)!.imageFrames, expandMotionModel(dense)!.imageFrames);
    // A dense reconstructed replay fits the same constraint, with no migration.
    const reconstructed = denseMotionModel();
    reconstructed.reconstructionVersion = 1;
    reconstructed.reconstructionEngine = "mediapipe-ghum-heavy";
    reconstructed.frames = reconstructed.imageFrames!.map((frame) => frame.map(([x, y, z, visibility]) => [
      Math.round((x - 0.5) * 1000) / 1000, Math.round((y - 0.5) * 1000) / 1000, z, visibility,
    ]));
    const compact = compactMotionModel(reconstructed);
    await db.query("update swing_sessions set pose_model = $1 where id = 'swing_test'", [compact]);
    const replay = (await db.query<{ pose_model: PoseModel; bytes: number }>("select pose_model, pg_column_size(pose_model) as bytes from swing_sessions where id = 'swing_test'")).rows[0]!;
    assert.ok(replay.bytes < 262144);
    assert.equal(JSON.stringify(expandMotionModel(replay.pose_model)!.frames.map((frame) => frame.map((point) => point.slice(0, 3)))), JSON.stringify(reconstructed.frames.map((frame) => frame.map((point) => point.slice(0, 3)))));

    // A live scorecard has an entry per hole of a 9 or 18 hole course.
    await db.exec(`insert into courses(id,user_id,name,par,holes) values ('course_test', '${user}', 'Test', 36, '[]')`);
    await db.exec(`insert into rounds(id,user_id,course_id,course_name,played_on,holes_played,status) values ('round_test', '${user}', 'course_test', 'Test', '2026-09-20', 1, 'in_progress')`);
    await db.exec(`update rounds set hole_stats = jsonb_build_array('{"score":4,"putts":2,"fairway":"hit","penalties":0}'::jsonb, null, null, null, null, null, null, null, null) where id = 'round_test'`);
    await assert.rejects(db.exec(`update rounds set hole_stats = '[null, null]' where id = 'round_test'`));

    // Monthly allowances hold in the database, whatever a client sends. The
    // player already saved one round and one swing above.
    const round = (id: string) => db.exec(`insert into rounds(id,user_id,course_id,course_name,played_on,holes_played,status) values ('${id}', '${user}', 'course_test', 'Test', '2026-09-20', 1, 'in_progress')`);
    const swing = (id: string) => db.exec(`insert into swing_sessions(id,user_id,camera_angle,club,shot_type,swing_pattern,analysis_status) values ('${id}', '${user}', 'face_on', '7_iron', 'full swing', 'unknown', 'manual')`);
    const limited = (plan: Plan, kind: Metered) => (error: unknown) => {
      assert.equal((error as { code?: string }).code, LIMIT_ERROR);
      assert.equal((error as Error).message, limitMessage(plan, kind));
      return true;
    };
    for (let i = 1; i < LIMITS.free.round; i++) await round(`round_${i}`);
    await assert.rejects(round("round_over"), limited("free", "round"));
    // Deleting a round does not give it back.
    await db.exec("delete from rounds where id = 'round_1'");
    await assert.rejects(round("round_over"), limited("free", "round"));
    for (let i = 1; i < LIMITS.free.swing; i++) await swing(`swing_${i}`);
    await assert.rejects(swing("swing_over"), limited("free", "swing"));
    // Players can read their plan and usage, never write them.
    await assert.rejects(db.exec(`insert into subscriptions(user_id, stripe_customer_id, status) values ('${user}', 'cus_self', 'active')`));
    await assert.rejects(db.exec(`insert into usage_events(user_id, kind) values ('${user}', 'swing')`));
    await db.exec("delete from usage_events");
    assert.equal((await db.query("select * from usage_events")).rows.length, LIMITS.free.round + LIMITS.free.swing);
    // The webhook (service role) marks the player Premium: a row written without a plan is Premium.
    await db.exec(`reset role; insert into subscriptions(user_id, stripe_customer_id, status) values ('${user}', 'cus_test', 'active'); set role authenticated;`);
    for (let i = LIMITS.free.round; i < LIMITS.premium.round; i++) await round(`round_p${i}`);
    await assert.rejects(round("round_over"), limited("premium", "round"));
    for (let i = LIMITS.free.swing; i < LIMITS.premium.swing; i++) await swing(`swing_${i}`);
    await assert.rejects(swing("swing_over"), limited("premium", "swing"));
    // Personal drills are Pro's alone.
    const drill = (id: string) => db.exec(`insert into personal_drills(id, drill, requests) values ('${id}', '{"name":"v0"}', '["Coach''s choice"]')`);
    await assert.rejects(drill("pd_premium"), limited("premium", "drill"));
    await assert.rejects(db.exec(`reset role; update subscriptions set plan = 'gold'`));
    // Pro: unlimited rounds, more swings, and personal drills where every new version counts.
    await db.exec(`reset role; update subscriptions set plan = 'pro'; set role authenticated;`);
    await round("round_pro");
    for (let i = LIMITS.premium.swing; i < LIMITS.pro.swing; i++) await swing(`swing_${i}`);
    await assert.rejects(swing("swing_over"), limited("pro", "swing"));
    await drill("pd_1");
    assert.equal((await db.query<{ user_id: string }>("select user_id from personal_drills")).rows[0]!.user_id, user);
    for (let i = 1; i < LIMITS.pro.drill; i++) await db.exec(`update personal_drills set drill = '{"name":"v${i}"}' where id = 'pd_1'`);
    await assert.rejects(db.exec(`update personal_drills set drill = '{"name":"one too many"}' where id = 'pd_1'`), limited("pro", "drill"));
    await assert.rejects(drill("pd_2"), limited("pro", "drill"));
    // Changing anything but the drill itself costs nothing.
    await db.exec(`update personal_drills set requests = '["Make it shorter"]' where id = 'pd_1'`);
    await assert.rejects(db.exec(`update personal_drills set drill = '"not a drill"' where id = 'pd_1'`));
    await db.exec(`set request.jwt.claim.sub = '${other}'`);
    assert.equal((await db.query("select * from personal_drills")).rows.length, 0);
    await assert.rejects(db.exec(`insert into personal_drills(id, user_id, drill) values ('pd_spoof', '${user}', '{}')`));
    await db.exec(`update personal_drills set drill = '{"name":"hijacked"}'`);
    await db.exec(`set request.jwt.claim.sub = '${user}'`);
    assert.equal((await db.query<{ name: string }>("select drill->>'name' as name from personal_drills")).rows[0]!.name, `v${LIMITS.pro.drill - 1}`);
    // A personal drill can be a practice block and logged like a library drill, but only by its owner.
    const own = { ...session, id: "own_test", status: "in_progress" };
    const ownBlock = { ...item, id: "own_item", session_id: "own_test", drill_id: "pd_1", block: "technical" };
    const drillUses = async () => (await db.query<{ count: number }>("select count(*)::int as count from usage_events where kind = 'drill'")).rows[0]!.count;
    const usedBefore = await drillUses();
    await assert.rejects(db.query("select create_practice($1, $2)", [own, [{ ...ownBlock, drill_id: "pdrill_missing" }]]), /not in the library or your drills/);
    await db.query("select create_practice($1, $2)", [own, [ownBlock]]);
    await db.query(`insert into drill_attempts(id,user_id,session_id,practice_item_id,drill_id,attempts,successes,score)
      values ('own_result', $1, 'own_test', 'own_item', 'pd_1', 12, 8, 0.667)
      on conflict(session_id,drill_id) do update set successes=excluded.successes, score=excluded.score`, [user]);
    // Practicing a drill never uses one of the month's 20; only making or changing one does.
    assert.equal(await drillUses(), usedBefore);
    // Planning one is Pro's; a result for a block already planned is still saved after a lapse.
    await db.exec(`reset role; update subscriptions set plan = 'premium'; set role authenticated;`);
    await assert.rejects(db.query("select create_practice($1, $2)", [{ ...own, id: "own_lapsed" }, [{ ...ownBlock, id: "own_lapsed_item", session_id: "own_lapsed" }]]), limited("premium", "drill"));
    await db.query(`insert into drill_attempts(id,user_id,session_id,practice_item_id,drill_id,attempts,successes,score)
      values ('own_result', $1, 'own_test', 'own_item', 'pd_1', 12, 9, 0.75)
      on conflict(session_id,drill_id) do update set successes=excluded.successes, score=excluded.score`, [user]);
    await db.exec(`reset role; update subscriptions set plan = 'pro'; set role authenticated;`);
    await db.exec(`set request.jwt.claim.sub = '${other}'`);
    const theirs = { ...session, id: "their_test", user_id: other };
    await assert.rejects(db.query("select create_practice($1, $2)", [theirs, [{ ...ownBlock, session_id: "their_test" }]]));
    await db.query("select create_practice($1, $2)", [theirs, [{ ...item, id: "their_item", session_id: "their_test" }]]);
    await assert.rejects(db.exec("update practice_items set drill_id = 'pd_1' where id = 'their_item'"));
    // The trigger holds for the service role too, which skips RLS.
    await db.exec(`reset role`);
    await assert.rejects(db.exec(`insert into practice_items(id,session_id,drill_id,block,order_index,duration,target_reps,target_value,objective)
      values ('their_copy','their_test','pd_1','technical',1,10,10,0.7,'')`));
    await assert.rejects(db.exec(`insert into drill_attempts(id,user_id,session_id,practice_item_id,drill_id,attempts,successes,score)
      values ('their_result','${other}','their_test','their_item','pd_1',10,7,0.7)`));
    await db.exec(`set role authenticated; set request.jwt.claim.sub = '${user}'`);
    // Deleting the drill keeps what was logged with it.
    await db.exec("delete from personal_drills where id = 'pd_1'");
    assert.equal((await db.query<{ successes: number }>("select successes from drill_attempts where id = 'own_result'")).rows[0]!.successes, 9);
    assert.equal((await db.query("select * from practice_items where id = 'own_item'")).rows.length, 1);
    // A lapsed subscription falls back to Free; last month's use no longer counts.
    await db.exec(`reset role; update subscriptions set status = 'canceled', plan = 'premium'; update usage_events set created_at = now() - interval '40 days'; set role authenticated;`);
    await swing("swing_next_month");
    // Ask Coach model answers: a daily number per plan, the same as plans.ts.
    const claims = async (count: number) => {
      const out: boolean[] = [];
      for (let i = 0; i < count; i++) out.push((await db.query<{ ok: boolean }>("select claim_ai_answer() as ok")).rows[0]!.ok);
      return out;
    };
    assert.deepEqual(await claims(ASK_PER_DAY.free + 1), [...Array(ASK_PER_DAY.free).fill(true), false]);
    await db.exec(`reset role; update subscriptions set status = 'active'; set role authenticated;`);
    const more = ASK_PER_DAY.premium - ASK_PER_DAY.free;
    assert.deepEqual(await claims(more + 1), [...Array(more).fill(true), false]);
    await db.exec(`reset role; update subscriptions set plan = 'pro'; set role authenticated;`);
    const most = ASK_PER_DAY.pro - ASK_PER_DAY.premium;
    assert.deepEqual(await claims(most + 1), [...Array(most).fill(true), false]);
    // Yesterday's answers no longer count.
    await db.exec(`reset role; update usage_events set created_at = now() - interval '1 day' where kind = 'ask'; update subscriptions set status = 'canceled'; set role authenticated;`);
    assert.deepEqual(await claims(1), [true]);
    await assert.rejects(db.exec(`insert into usage_events(user_id, kind) values ('${user}', 'ask')`));
    await db.exec(`set request.jwt.claim.sub = '${other}'`);
    assert.equal((await db.query("select * from usage_events")).rows.length, 0);
    assert.equal((await db.query("select * from subscriptions")).rows.length, 0);
    await db.exec(`set request.jwt.claim.sub = '${user}'`);

    // Feedback: a player sends and reads only their own, can't close it themselves, and can't flood the inbox.
    await db.exec(`insert into feedback(area, kind, message, platform) values ('swing', 'broken', 'The camera froze', 'ios')`);
    assert.equal((await db.query<{ user_id: string; status: string }>("select user_id, status from feedback")).rows[0]!.user_id, user);
    await assert.rejects(db.exec(`insert into feedback(user_id, area, kind, message) values ('${other}', 'swing', 'idea', 'Spoofed')`));
    await assert.rejects(db.exec(`insert into feedback(area, kind, message, status) values ('swing', 'idea', 'Closed already', 'done')`));
    await assert.rejects(db.exec(`insert into feedback(area, kind, message) values ('nowhere', 'idea', 'Bad area')`));
    await db.exec("update feedback set status = 'done'");
    assert.equal((await db.query<{ status: string }>("select status from feedback")).rows[0]!.status, "new");
    for (let sent = 1; sent < 20; sent++) await db.exec(`insert into feedback(area, kind, message) values ('other', 'idea', 'Idea ${sent}')`);
    await assert.rejects(db.exec(`insert into feedback(area, kind, message) values ('other', 'idea', 'One too many')`), /a lot of feedback today/);
    await db.exec(`set request.jwt.claim.sub = '${other}'`);
    assert.equal((await db.query("select * from feedback")).rows.length, 0);
    await db.exec(`set request.jwt.claim.sub = '${user}'`);

    // The owner's totals: no player may ask for them, and the service key may.
    await assert.rejects(db.query("select owner_stats()"), /permission denied/);
    await db.exec("reset role; set role service_role");
    const totals = async (excluded: string[] = []) =>
      (await db.query<{ stats: OwnerStats }>("select public.owner_stats($1) as stats", [excluded])).rows[0]!.stats;
    const before = await totals();
    assert.equal(before.accounts, 2);
    assert.deepEqual(before.periods.map((p) => [p.days, p.joined, p.opened]), [[1, 2, 0], [7, 2, 0], [30, 2, 0]]);
    assert.equal(before.periods[0]!.active, 1); // Only the first player logged anything, several times over.
    assert.ok(before.periods[0]!.swings > 0 && before.periods[0]!.practice > 0);
    assert.equal((await totals(["a@example.test"])).periods[2]!.active, 0); // The owner's own golf is left out.
    await db.exec(`reset role;
      insert into auth.users(id, email, created_at, last_sign_in_at) values
        ('00000000-0000-0000-0000-000000000003', 'stays@example.test', now() - interval '60 days', now() - interval '60 days'),
        ('00000000-0000-0000-0000-000000000004', 'me+tester01@example.test', now(), now()),
        ('00000000-0000-0000-0000-000000000005', 'gift@example.test', now(), now()),
        ('00000000-0000-0000-0000-000000000006', 'left@example.test', now() - interval '60 days', now() - interval '20 days');
      -- Signed in once, 60 days ago, and still using the app: only the renewal shows it.
      insert into auth.sessions values ('00000000-0000-0000-0000-000000000003', now() - interval '60 days', (now() at time zone 'utc') - interval '2 days');
      insert into subscriptions(user_id, stripe_customer_id, status, plan) values
        ('00000000-0000-0000-0000-000000000003', 'appstore_3', 'active', 'pro'),
        ('00000000-0000-0000-0000-000000000005', 'comp_5', 'active', 'premium'),
        ('00000000-0000-0000-0000-000000000006', 'cus_6', 'canceled', 'premium');
      set role service_role;`);
    const after = await totals();
    assert.deepEqual([after.accounts, after.premium, after.pro], [4, before.premium, 1]);
    assert.deepEqual(after.periods.map((p) => p.opened), [0, 1, 2]);
    await db.exec("reset role; set role authenticated");

    // Leaving takes everything with it, and only ever the caller's own row.
    await db.query("select delete_my_account()");
    assert.equal((await db.query("select * from swing_sessions")).rows.length, 0);
    // auth.users is not readable by the app role, so check it as the owner.
    await db.exec("reset role");
    assert.equal((await db.query(`select * from auth.users where id = '${user}'`)).rows.length, 0);
    assert.equal((await db.query(`select * from auth.users where id = '${other}'`)).rows.length, 1);
    assert.equal((await db.query(`select * from public.users where id = '${user}'`)).rows.length, 0);
    assert.equal((await db.query("select * from feedback")).rows.length, 0);
  } finally { await db.close(); }
});
