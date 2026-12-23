-- Apply after 0017_round_exclusion.sql. Safe to re-run.
begin;

/*
  How many people use GolfDoc, for the owner's page (/usage). Totals only: no
  names, emails or golf data leave this function. Sign-ins live in the auth
  schema, which the REST API can't read, so this runs as its owner and only
  the service-role key may call it.

  Left out: the owner's own accounts (excluded: lower-case emails), and
  testers (plus-addressed by scripts/create-test-accounts.ts, or given a plan
  as a comp_ row).

  "opened" is when a player's sign-in was last made or renewed. It renews
  about hourly while the app is in use, so it is close rather than exact.
*/
create or replace function public.owner_stats(excluded text[] default '{}')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select u.id, u.created_at, greatest(
      u.last_sign_in_at,
      -- Supabase keeps refreshed_at without a time zone, in UTC.
      (select max(greatest(s.created_at, s.refreshed_at at time zone 'utc')) from auth.sessions s where s.user_id = u.id)
    ) as last_seen
    from auth.users u
    where lower(coalesce(u.email, '')) <> all (excluded)
      and coalesce(u.email, '') not like '%+tester%'
      and not exists (select 1 from public.subscriptions c where c.user_id = u.id and starts_with(c.stripe_customer_id, 'comp_'))
  ),
  activity as (
    select a.* from (
      select 'swing' as kind, user_id, created_at as at from public.swing_sessions
      union all select 'round', user_id, created_at from public.rounds
      union all select 'practice', user_id, completed_at from public.drill_attempts
    ) a join people p on p.id = a.user_id
  ),
  paid as (
    select s.plan from public.subscriptions s join people p on p.id = s.user_id where s.status in ('active', 'trialing')
  )
  select jsonb_build_object(
    'accounts', (select count(*) from people),
    'premium', (select count(*) from paid where plan = 'premium'),
    'pro', (select count(*) from paid where plan = 'pro'),
    'periods', (
      select jsonb_agg(jsonb_build_object(
        'days', d.days,
        'joined', (select count(*) from people where created_at > now() - make_interval(days => d.days)),
        'opened', (select count(*) from people where last_seen > now() - make_interval(days => d.days)),
        'active', (select count(distinct user_id) from activity where at > now() - make_interval(days => d.days)),
        'swings', (select count(*) from activity where kind = 'swing' and at > now() - make_interval(days => d.days)),
        'rounds', (select count(*) from activity where kind = 'round' and at > now() - make_interval(days => d.days)),
        'practice', (select count(*) from activity where kind = 'practice' and at > now() - make_interval(days => d.days))
      ) order by d.days)
      from unnest(array[1, 7, 30]) as d(days)
    )
  );
$$;

revoke execute on function public.owner_stats(text[]) from public, anon, authenticated;
grant execute on function public.owner_stats(text[]) to service_role;

commit;
