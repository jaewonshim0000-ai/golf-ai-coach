-- Apply after 0015_pro_plan.sql. Safe to re-run.
begin;

/*
  A practice block can run one of the player's own personal drills.

  The block keeps the drill's id in drill_id, as it does for a library drill
  (personal drill ids start "pdrill_", library ids "drill_" or "test_"), so a
  result, the one-result-per-drill rule and the drill_attempts policy work as
  they always have. drill_id can no longer be a foreign key to the library,
  so this trigger takes its place: the id must be a library drill or a
  personal drill of the session's owner. It is a trigger, not a policy, so it
  also holds for the service role, which skips RLS.

  Personal drills are Pro's: planning one needs Pro. A result for a block
  already planned does not, so a lapse mid-session loses nothing. Neither
  uses one of the month's personal drills; only making or changing one does.

  Deleting a personal drill keeps the blocks and results logged with it.
*/
alter table public.practice_items drop constraint if exists practice_items_drill_id_fkey;
alter table public.drill_attempts drop constraint if exists drill_attempts_drill_id_fkey;

create or replace function public.check_practice_drill()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  if exists (select 1 from drills where id = new.drill_id) then
    return new;
  end if;
  select s.user_id into owner from personal_drills d join practice_sessions s on s.user_id = d.user_id
    where d.id = new.drill_id and s.id = new.session_id;
  if owner is null then
    raise exception 'That drill is not in the library or your drills.';
  end if;
  if tg_table_name = 'practice_items' and current_plan(owner) <> 'pro' then
    raise exception using errcode = 'GC402', message = 'Personal drills come with Pro.';
  end if;
  return new;
end;
$$;
revoke all on function public.check_practice_drill() from public;

drop trigger if exists practice_items_drill on public.practice_items;
create trigger practice_items_drill before insert or update of drill_id, session_id on public.practice_items
  for each row execute function public.check_practice_drill();
drop trigger if exists drill_attempts_drill on public.drill_attempts;
create trigger drill_attempts_drill before insert or update of drill_id, session_id on public.drill_attempts
  for each row execute function public.check_practice_drill();

commit;
