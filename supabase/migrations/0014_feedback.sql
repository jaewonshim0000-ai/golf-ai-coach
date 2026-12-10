-- Apply after 0013_ask_limit.sql. Safe to re-run.
begin;

/*
  Player feedback: what isn't working, or could be better, sent from the app
  to the owner's inbox (/inbox). A player can send and read their own
  messages, and never sees anyone else's or changes one after sending. The
  owner reads every message and marks it done with the service-role key,
  which bypasses these policies. Messages go when the account is deleted.
*/
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  area text not null check (area in ('swing', 'rounds', 'practice', 'coach', 'stats', 'account', 'other')),
  kind text not null check (kind in ('broken', 'idea')),
  message text not null check (char_length(message) between 3 and 2000),
  -- Which app it came from: the website, or the iPhone or Android app.
  platform text not null default 'web' check (platform in ('web', 'ios', 'android')),
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists feedback_user_time on public.feedback (user_id, created_at);
create index if not exists feedback_status_time on public.feedback (status, created_at desc);

alter table public.feedback enable row level security;
drop policy if exists feedback_read on public.feedback;
create policy feedback_read on public.feedback for select using (auth.uid() = user_id);
drop policy if exists feedback_send on public.feedback;
create policy feedback_send on public.feedback for insert with check (auth.uid() = user_id and status = 'new');

-- At most 20 messages a day per player, so a script can't flood the inbox.
create or replace function public.limit_feedback()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('feedback:' || auth.uid()::text));
  if (select count(*) from feedback where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You have sent a lot of feedback today. Please try again tomorrow.' using errcode = 'GC429';
  end if;
  return new;
end;
$$;

drop trigger if exists feedback_limit on public.feedback;
create trigger feedback_limit before insert on public.feedback
  for each row execute function public.limit_feedback();

commit;
