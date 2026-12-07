-- Student Workplace Prep — Supabase schema
-- Run in the Supabase SQL Editor. Idempotent: safe to re-run.

create extension if not exists "pgcrypto";

-- users
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  uni text,
  year int,
  major text,
  target_role text not null,
  weekly_hours int not null default 5,
  include_weekends boolean not null default false,
  level text not null default 'beginner' check (level in ('beginner','intermediate','advanced')),
  created_at timestamptz not null default now()
);

-- weekend toggle added post-launch; idempotent for existing deployments
alter table users add column if not exists include_weekends boolean not null default false;

-- state (for public holidays by Malaysian state); idempotent
alter table users add column if not exists state text;

-- email is unique, but /api/users upserts on it (on conflict do update) instead of failing
create unique index if not exists users_email_key on users (email);

-- busy_slots: 0 = Monday ... 6 = Sunday
create table if not exists busy_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  day int not null check (day between 0 and 6),
  start_time time not null,
  end_time time not null,
  label text,
  check (end_time > start_time)
);

-- resources
create table if not exists resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  url text not null,
  type text not null check (type in ('course','lab','video','article')),
  base_hours numeric not null,
  role_tags text[] not null default '{}',
  skill_tag text not null
);

-- seed.sql upserts resources on title
create unique index if not exists resources_title_key on resources (title);

-- tasks
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  resource_id uuid not null references resources(id),
  scheduled_date date not null,
  start_time time not null,
  end_time time not null,
  effective_hours numeric not null,
  status text not null default 'todo' check (status in ('todo','done'))
);

-- sim_attempts
create table if not exists sim_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  scenario text not null,
  reply text not null,
  score int not null check (score between 1 and 10),
  feedback text not null,
  rewrite text not null,
  created_at timestamptz not null default now()
);

-- email_sends: one row per sent plan email, used for the daily rate limit
create table if not exists email_sends (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  sent_at timestamptz not null default now()
);
create index if not exists email_sends_user_id_idx on email_sends (user_id);

create index if not exists busy_slots_user_id_idx on busy_slots (user_id);
create index if not exists tasks_user_id_date_idx on tasks (user_id, scheduled_date);
create index if not exists sim_attempts_user_id_idx on sim_attempts (user_id);

-- Atomic replace of a user's busy slots (delete + insert in one transaction),
-- used by POST /api/busy-slots.
create or replace function replace_busy_slots(
  p_user_id uuid,
  p_slots jsonb
) returns void
language plpgsql
set search_path = public
as $$
begin
  -- caller must exist
  if not exists (select 1 from users where id = p_user_id) then
    raise exception 'user not found: %', p_user_id;
  end if;

  delete from busy_slots where user_id = p_user_id;

  insert into busy_slots (user_id, day, start_time, end_time)
  select
    p_user_id,
    (s->>'day')::int,
    (s->>'start_time')::time,
    (s->>'end_time')::time
  from jsonb_array_elements(p_slots) as s;
end;
$$;

revoke all on function replace_busy_slots(uuid, jsonb) from public, anon, authenticated;
grant execute on function replace_busy_slots(uuid, jsonb) to service_role;

-- Idempotent plan regeneration used by POST /api/plan:
-- delete the user's todo tasks scheduled today or later, insert the new
-- tasks, keep done tasks untouched. Single transaction.
create or replace function regenerate_tasks(
  p_user_id uuid,
  p_today date,
  p_tasks jsonb
) returns integer
language plpgsql
set search_path = public
as $$
begin
  -- lock the user row so concurrent calls for the same user queue
  -- instead of racing the delete/insert and duplicating tasks
  perform 1 from users where id = p_user_id for update;
  if not found then
    raise exception 'user not found: %', p_user_id;
  end if;

  delete from tasks
  where user_id = p_user_id and status = 'todo' and scheduled_date >= p_today;

  insert into tasks (user_id, resource_id, scheduled_date, start_time, end_time, effective_hours, status)
  select
    p_user_id,
    r.id,
    (t->>'date')::date,
    (t->>'start')::time,
    (t->>'end')::time,
    (t->>'effectiveHours')::numeric,
    'todo'
  from jsonb_array_elements(p_tasks) as t
  join resources r on r.id::text = t->>'resourceId';

  return (select count(*) from tasks where user_id = p_user_id and scheduled_date >= p_today);
end;
$$;

revoke all on function regenerate_tasks(uuid, date, jsonb) from public, anon, authenticated;
grant execute on function regenerate_tasks(uuid, date, jsonb) to service_role;

-- Atomic move of rescheduled tasks used by POST /api/tasks/reschedule:
-- updates each task's date/times only when it belongs to the user.
create or replace function move_tasks(
  p_user_id uuid,
  p_moves jsonb
) returns integer
language plpgsql
set search_path = public
as $$
declare
  moved integer := 0;
  t jsonb;
begin
  -- lock the user row so concurrent reschedules serialize
  perform 1 from users where id = p_user_id for update;
  if not found then
    raise exception 'user not found: %', p_user_id;
  end if;

  for t in select * from jsonb_array_elements(p_moves) loop
    update tasks
    set scheduled_date = (t->>'date')::date,
        start_time = (t->>'start')::time,
        end_time = (t->>'end')::time
    where id = (t->>'id')::uuid
      and user_id = p_user_id;
    moved := moved + 1;
  end loop;

  return moved;
end;
$$;

revoke all on function move_tasks(uuid, jsonb) from public, anon, authenticated;
grant execute on function move_tasks(uuid, jsonb) to service_role;

-- Row Level Security: enabled on all tables, no policies.
-- All access goes through the Next.js API routes using the
-- server-only service role key, which bypasses RLS.
alter table users        enable row level security;
alter table busy_slots   enable row level security;
alter table resources    enable row level security;
alter table tasks        enable row level security;
alter table sim_attempts enable row level security;
alter table email_sends  enable row level security;

-- Grants for the service_role (used by the Next.js API routes).
-- Without these, service_role queries fail with 42501 permission denied.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
