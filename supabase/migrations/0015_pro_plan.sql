-- Apply after 0014_feedback.sql. Safe to re-run.
begin;

/*
  Three plans: Free, Premium and Pro.

  Stripe still decides who pays. The webhook now also copies which price the
  subscription is on into subscriptions.plan, so the database can tell Premium
  from Pro. A row that pays but was written before this migration (or a comp
  tester row) is Premium until Stripe syncs it again.

  Monthly allowances, per plan (lib/billing/plans.ts holds the same numbers and
  lib/db/migrations.test.ts checks they agree):
                       Free   Premium   Pro
    swing analyses        3        40   120
    rounds                4        20   unlimited
    personal drills       0         0    20   (each new drill or change to one)
  Ask Coach model answers a day: Free 3, Premium 20, Pro 50.
*/
alter table public.subscriptions add column if not exists plan text not null default 'premium';
alter table public.subscriptions drop constraint if exists subscriptions_plan_check;
alter table public.subscriptions add constraint subscriptions_plan_check check (plan in ('premium', 'pro'));

alter table public.usage_events drop constraint if exists usage_events_kind_check;
alter table public.usage_events add constraint usage_events_kind_check check (kind in ('round', 'swing', 'ask', 'drill'));

/*
  Drills the AI coach designed for one Pro player from their own data and their
  request. `drill` is the drill as the app shows it; `requests` is what the
  player asked for, in order, so a later change can keep the earlier ones.
  Writing a drill, or changing it, uses one of the month's personal drills;
  the meter below counts it, so a model answer that fails to save costs the
  player nothing.
*/
create table if not exists public.personal_drills (
  id text primary key,
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  requests jsonb not null default '[]' check (jsonb_typeof(requests) = 'array' and pg_column_size(requests) < 8192),
  drill jsonb not null check (jsonb_typeof(drill) = 'object' and pg_column_size(drill) < 32768),
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists personal_drills_user_time on public.personal_drills (user_id, updated_at desc);

alter table public.personal_drills enable row level security;
drop policy if exists personal_drills_read on public.personal_drills;
create policy personal_drills_read on public.personal_drills for select using (auth.uid() = user_id);
drop policy if exists personal_drills_write on public.personal_drills;
create policy personal_drills_write on public.personal_drills for insert with check (auth.uid() = user_id);
drop policy if exists personal_drills_change on public.personal_drills;
create policy personal_drills_change on public.personal_drills for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists personal_drills_remove on public.personal_drills;
create policy personal_drills_remove on public.personal_drills for delete using (auth.uid() = user_id);

-- The player's plan as the meters read it: Free unless a subscription is paid or trialing.
create or replace function public.current_plan(player uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select plan from subscriptions where user_id = player and status in ('active', 'trialing')), 'free');
$$;
revoke all on function public.current_plan(uuid) from public;

create or replace function public.meter_usage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  what text := tg_argv[0];
  tier text;
  quota integer;
  used integer;
begin
  if auth.uid() is null then
    return new;
  end if;
  -- One count at a time per player, so two quick saves cannot both take the last slot.
  perform pg_advisory_xact_lock(hashtext('usage:' || new.user_id::text));
  tier := current_plan(new.user_id);
  quota := case what
    when 'swing' then case tier when 'pro' then 120 when 'premium' then 40 else 3 end
    when 'round' then case tier when 'pro' then null when 'premium' then 20 else 4 end
    when 'drill' then case tier when 'pro' then 20 else 0 end
  end;
  if quota is not null then
    select count(*) into used from usage_events
      where user_id = new.user_id and kind = what
        and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
    if used >= quota then
      raise exception using errcode = 'GC402', message = case
        when what = 'drill' and quota = 0 then 'Personal drills come with Pro.'
        when what = 'drill' then format('You have made all %s personal drills this month. More arrive on the 1st.', quota)
        when tier = 'free' and what = 'round' then format('You have used your %s free rounds this month. Upgrade to Premium for 20 a month.', quota)
        when tier = 'free' then format('You have used your %s free swing analyses this month. Upgrade to Premium for 40 a month.', quota)
        when what = 'round' then format('You have used all %s rounds this month. Upgrade to Pro for unlimited rounds.', quota)
        when tier = 'premium' then format('You have used all %s swing analyses this month. Upgrade to Pro for 120 a month.', quota)
        else format('You have used all %s swing analyses this month. More arrive on the 1st.', quota)
      end;
    end if;
  end if;
  insert into usage_events (user_id, kind) values (new.user_id, what);
  return new;
end;
$$;

drop trigger if exists personal_drills_meter on public.personal_drills;
create trigger personal_drills_meter before insert on public.personal_drills
  for each row execute function public.meter_usage('drill');
drop trigger if exists personal_drills_meter_change on public.personal_drills;
create trigger personal_drills_meter_change before update of drill on public.personal_drills
  for each row when (old.drill is distinct from new.drill) execute function public.meter_usage('drill');

-- Ask Coach model answers a day: Free 3, Premium 20, Pro 50.
create or replace function public.claim_ai_answer()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  quota integer;
  used integer;
begin
  if me is null then
    return false;
  end if;
  -- The same per-player lock as meter_usage, so two quick questions cannot both take the last answer.
  perform pg_advisory_xact_lock(hashtext('usage:' || me::text));
  quota := case current_plan(me) when 'pro' then 50 when 'premium' then 20 else 3 end;
  select count(*) into used from usage_events
    where user_id = me and kind = 'ask'
      and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  if used >= quota then
    return false;
  end if;
  insert into usage_events (user_id, kind) values (me, 'ask');
  return true;
end;
$$;

revoke all on function public.claim_ai_answer() from public;
grant execute on function public.claim_ai_answer() to authenticated;

commit;
