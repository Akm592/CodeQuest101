-- Proves the Row Level Security in migrations/0003_learning_progress.sql.
-- Run after _local_auth_stub.sql and the migration (see README.md).
-- Every line printed should match the expectation in its label.

\set ON_ERROR_STOP off
\pset pager off

insert into auth.users (id, email) values
    ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
    ('22222222-2222-2222-2222-222222222222', 'bob@example.com')
on conflict do nothing;

-- Seed as each user, through the policies.
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into public.saved_designs (name, design) values ('alice design', 'eyJ2IjoxfQ');
insert into public.problem_progress (problem_id, status) values ('url-shortener', 'accepted');
insert into public.study_progress (topic_id) values ('system-design/caching');
reset role;

set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
insert into public.saved_designs (name, design) values ('bob design', 'eyJ2IjoxfQ');
insert into public.problem_progress (problem_id, status) values ('url-shortener', 'tried');
insert into public.study_progress (topic_id) values ('system-design/upi');
reset role;
reset request.jwt.claim.sub;

\echo ''
\echo '=== ANON — every count must be ERROR (permission denied) ==='
set role anon;
select 'anon saved_designs: '    || count(*) from public.saved_designs;
select 'anon problem_progress: ' || count(*) from public.problem_progress;
select 'anon study_progress: '   || count(*) from public.study_progress;
reset role;

\echo ''
\echo '=== ALICE — must see only her own rows (1, 1, 1) ==='
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select 'alice designs: '  || string_agg(name, ',')     from public.saved_designs;
select 'alice problems: ' || string_agg(status, ',')   from public.problem_progress;
select 'alice topics: '   || string_agg(topic_id, ',') from public.study_progress;

\echo '-- alice inserts a row naming bob (must FAIL)'
insert into public.study_progress (user_id, topic_id) values ('22222222-2222-2222-2222-222222222222', 'spoof');

\echo '-- alice moves her row to bob (must FAIL)'
update public.saved_designs set user_id = '22222222-2222-2222-2222-222222222222';

\echo '-- alice updates and deletes bob rows (must be UPDATE 0 / DELETE 0)'
update public.problem_progress set status = 'accepted' where user_id = '22222222-2222-2222-2222-222222222222';
delete from public.saved_designs where name = 'bob design';

\echo '-- accepted stays accepted (must print accepted)'
update public.problem_progress set status = 'tried' where problem_id = 'url-shortener';
select 'alice status after downgrade: ' || status from public.problem_progress;

\echo '-- bad ids and oversized designs (must FAIL x3)'
insert into public.problem_progress (problem_id, status) values ('Bad Id!', 'tried');
insert into public.study_progress (topic_id) values ('<script>');
insert into public.saved_designs (name, design) values ('big', repeat('a', 70000));

\echo '-- the 51st design (must FAIL with row limit reached (50))'
insert into public.saved_designs (name, design) select 'd' || g, 'x' from generate_series(1, 49) g;
insert into public.saved_designs (name, design) values ('one too many', 'x');
select 'alice design count: ' || count(*) from public.saved_designs;
reset role;
reset request.jwt.claim.sub;

\echo ''
\echo '=== BOB — his rows untouched (bob design, tried, system-design/upi) ==='
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select 'bob designs: '  || string_agg(name, ',')     from public.saved_designs;
select 'bob problems: ' || string_agg(status, ',')   from public.problem_progress;
select 'bob topics: '   || string_agg(topic_id, ',') from public.study_progress;
reset role;
reset request.jwt.claim.sub;
