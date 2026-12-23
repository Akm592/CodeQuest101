-- CodeQuest — learning progress kept with the account
--
-- Three tables the browser reads and writes directly with the user's own JWT:
--   saved_designs     named playground designs ("My designs")
--   problem_progress  Design Problems status (tried / accepted) and the current draft
--   study_progress    topics the learner has marked as done (the study tracker)
--
-- Every row belongs to one user, and Row Level Security lets a user see and
-- change only their own rows. The anon role gets nothing: signed-out visitors
-- keep their progress in their own browser, as before.
--
-- Safe to run more than once: every statement is guarded.
--
-- HOW TO APPLY
--   Supabase dashboard -> SQL Editor -> paste -> Run.
--   Then run verify_rls.sql locally (see supabase/README.md) to prove the policies.

begin;

-- ---------------------------------------------------------------------------
-- 1. Tables
--
--    user_id defaults to auth.uid(), so the browser never has to send it, and
--    the insert policies below reject any row that names someone else.
--    Sizes are capped in the database, because the anon key is public and the
--    browser is not a trusted client.
-- ---------------------------------------------------------------------------

create table if not exists public.saved_designs (
    id         uuid        primary key default gen_random_uuid(),
    user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    name       text        not null check (char_length(name) between 1 and 80),
    -- The design in the same encoded form as a share link. The frontend checks
    -- and clamps it on load exactly as it does a link, so it is never trusted.
    design     text        not null check (octet_length(design) <= 65536),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.problem_progress (
    user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    problem_id text        not null check (problem_id ~ '^[a-z0-9-]{1,60}$'),
    -- null while the learner has a draft but has not submitted yet.
    status     text        check (status in ('tried', 'accepted')),
    -- { c: <encoded design>, roles: { blockId: 'app' | 'db' } }, or null.
    draft      jsonb       check (draft is null or octet_length(draft::text) <= 65536),
    updated_at timestamptz not null default now(),
    primary key (user_id, problem_id)
);

create table if not exists public.study_progress (
    user_id  uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    topic_id text        not null check (topic_id ~ '^[A-Za-z0-9/_.-]{1,120}$'),
    done_at  timestamptz not null default now(),
    primary key (user_id, topic_id)
);

create index if not exists idx_saved_designs_user_updated on public.saved_designs (user_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- 2. Triggers
-- ---------------------------------------------------------------------------

-- updated_at follows every change, whatever the client sends.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := now();
    return new;
end
$$;

drop trigger if exists saved_designs_touch on public.saved_designs;
create trigger saved_designs_touch before update on public.saved_designs
    for each row execute function public.touch_updated_at();

drop trigger if exists problem_progress_touch on public.problem_progress;
create trigger problem_progress_touch before update on public.problem_progress
    for each row execute function public.touch_updated_at();

-- Accepted stays accepted, so two devices saving at once can never undo a pass.
create or replace function public.keep_accepted()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if old.status = 'accepted' then
        new.status := 'accepted';
    end if;
    return new;
end
$$;

drop trigger if exists problem_progress_keep_accepted on public.problem_progress;
create trigger problem_progress_keep_accepted before update on public.problem_progress
    for each row execute function public.keep_accepted();

-- A cap on rows per user, so one account cannot fill the database.
-- TG_ARGV[0] is the limit. It counts the inserting user's own rows only.
create or replace function public.cap_rows_per_user()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
    n bigint;
begin
    execute format('select count(*) from %I.%I where user_id = $1', tg_table_schema, tg_table_name)
        into n using new.user_id;
    if n >= tg_argv[0]::bigint then
        raise exception 'row limit reached (%)', tg_argv[0] using errcode = 'check_violation';
    end if;
    return new;
end
$$;

drop trigger if exists saved_designs_cap on public.saved_designs;
create trigger saved_designs_cap before insert on public.saved_designs
    for each row execute function public.cap_rows_per_user('50');

drop trigger if exists problem_progress_cap on public.problem_progress;
create trigger problem_progress_cap before insert on public.problem_progress
    for each row execute function public.cap_rows_per_user('500');

drop trigger if exists study_progress_cap on public.study_progress;
create trigger study_progress_cap before insert on public.study_progress
    for each row execute function public.cap_rows_per_user('2000');

-- ---------------------------------------------------------------------------
-- 3. Row Level Security: own rows only
-- ---------------------------------------------------------------------------

alter table public.saved_designs    enable row level security;
alter table public.saved_designs    force  row level security;
alter table public.problem_progress enable row level security;
alter table public.problem_progress force  row level security;
alter table public.study_progress   enable row level security;
alter table public.study_progress   force  row level security;

do $$
declare
    t text;
begin
    foreach t in array array['saved_designs', 'problem_progress', 'study_progress'] loop
        execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
        execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select_own', t);

        execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
        execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert_own', t);

        execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
        execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_update_own', t);

        execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
        execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || '_delete_own', t);
    end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- 4. Grants: signed-in users only
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on public.saved_designs    to authenticated;
grant select, insert, update, delete on public.problem_progress to authenticated;
grant select, insert, update, delete on public.study_progress   to authenticated;

revoke all on public.saved_designs    from anon;
revoke all on public.problem_progress from anon;
revoke all on public.study_progress   from anon;

commit;
