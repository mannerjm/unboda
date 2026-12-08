#!/usr/bin/env bash
# Synthetic CI PostgreSQL only. This script intentionally commits fixture rows.
# Never accepts production/staging connection settings or credentials.
set -euo pipefail
if [[ "${GITHUB_ACTIONS:-}" != "true" || "${PGHOST:-}" != "127.0.0.1" || "${PGDATABASE:-}" != "conversion_fixture" || "${PGUSER:-}" != "postgres" || "${PGPASSWORD:-}" != "synthetic_ci_only" ]]; then
  echo "Refusing non-CI fixture database"; exit 1
fi
tmp=$(mktemp -d)
first=""
cleanup() {
  if [[ -n "$first" ]]; then kill "$first" 2>/dev/null || true; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
psql -X -v ON_ERROR_STOP=1 -v conversion_concurrency_fixture=1 -f scripts/purchase-conversion-first-profile-regression.sql
# Wait for the first transaction to have completed its insert and to be
# deliberately holding its lock, not merely for a background process to start.
wait_for_lock_holder() {
  local app="$1"
  local i
  for i in $(seq 1 50); do
    if [[ "$(psql -XAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_stat_activity where application_name='$app' and wait_event='PgSleep'")" == "1" ]]; then return 0; fi
    kill -0 "$first" 2>/dev/null || { cat "$tmp/first.log"; return 1; }
    sleep 0.1
  done
  echo "Fixture transaction did not reach lock hold"; cat "$tmp/first.log"; return 1
}
a="10000000-0000-4000-8000-000000000007"
b="10000000-0000-4000-8000-000000000008"
PGAPPNAME=conversion_rpc_first psql -X -v ON_ERROR_STOP=1 >"$tmp/first.log" 2>&1 <<SQL &
begin;
set local role service_role;
select public.register_conversion_first_profile('$a','first exact','1990-01-15','12:11',true,'male','solar',false);
select pg_sleep(4);
commit;
SQL
first=$!
wait_for_lock_holder conversion_rpc_first
if psql -X -v ON_ERROR_STOP=1 >"$tmp/second.log" 2>&1 <<SQL
begin;
set local role service_role;
set local lock_timeout='10s';
select public.register_conversion_first_profile('$a','second exact','1991-01-15','12:20',true,'male','solar',false);
commit;
SQL
then echo "Concurrent second RPC unexpectedly succeeded"; exit 1; fi
grep -q FIRST_PROFILE_ALREADY_EXISTS "$tmp/second.log"
wait "$first"; first=""
# Existing My Page self-profile writer does not use the lifecycle lock.
# The existing unique self index must still prevent the pilot from creating
# a second self profile, and no active row may be left by the failed RPC.
PGAPPNAME=conversion_existing_writer psql -X -v ON_ERROR_STOP=1 >"$tmp/first.log" 2>&1 <<SQL &
begin;
set local role service_role;
insert into public.profiles(user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month)
 values('$b','existing self','self','1990-01-15','08:11',true,'male','solar',false);
select pg_sleep(4);
commit;
SQL
first=$!
wait_for_lock_holder conversion_existing_writer
if psql -X -v ON_ERROR_STOP=1 >"$tmp/second.log" 2>&1 <<SQL
begin;
set local role service_role;
set local lock_timeout='10s';
select public.register_conversion_first_profile('$b','pilot self','1991-01-15','12:20',true,'male','solar',false);
commit;
SQL
then echo "Concurrent self writer unexpectedly overwritten"; exit 1; fi
grep -Eq 'profiles_one_self_per_user_idx|FIRST_PROFILE_ALREADY_EXISTS' "$tmp/second.log"
wait "$first"; first=""
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare a uuid:='10000000-0000-4000-8000-000000000007'; b uuid:='10000000-0000-4000-8000-000000000008';
begin
 if (select count(*) from public.profiles where user_id=a)<>1 or not exists(
  select 1 from public.profiles p join public.active_profiles ap on ap.user_id=p.user_id and ap.profile_id=p.id
   where p.user_id=a and p.label='first exact' and p.birth_time=time '12:11'
 ) then raise exception 'concurrent RPC identity changed';end if;
 if (select count(*) from public.profiles where user_id=b)<>1 or not exists(
  select 1 from public.profiles where user_id=b and label='existing self' and birth_time=time '08:11'
 ) or exists(select 1 from public.active_profiles where user_id=b) then raise exception 'existing writer data changed';end if;
end $$;
SQL
echo "PASS concurrent first-profile RPC and existing self writer: no duplicate, overwrite or partial active selection"

# New public-only risk: a non-self My Page insert is not covered by the
# unique self index. Use three fresh synthetic accounts; no real user data.
c="10000000-0000-4000-8000-000000000009"
d="10000000-0000-4000-8000-000000000010"
e="10000000-0000-4000-8000-000000000011"
psql -X -v ON_ERROR_STOP=1 <<SQL
insert into auth.users(id) values('$c'),('$d'),('$e');
insert into public.account_lifecycles values('$c',1,'ACTIVE'),('$d',1,'ACTIVE'),('$e',1,'ACTIVE');
SQL
# Diagnostic: reproduce the uncovered non-self race on the original RPC.
PGAPPNAME=conversion_nonself_uncoordinated psql -X -v ON_ERROR_STOP=1 >"$tmp/first.log" 2>&1 <<SQL &
begin;
set local role service_role;
insert into public.profiles(user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month)
 values('$c','legacy spouse','spouse','1992-01-15','08:11',true,'female','solar',false);
select pg_sleep(4);
commit;
SQL
first=$!
wait_for_lock_holder conversion_nonself_uncoordinated
psql -X -v ON_ERROR_STOP=1 <<SQL
begin;
set local role service_role;
set local lock_timeout='10s';
select public.register_conversion_first_profile('$c','new self','1990-01-15','12:11',true,'male','solar',false);
commit;
SQL
wait "$first"; first=""
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $race_check$ begin
 if (select count(*) from public.profiles where user_id='10000000-0000-4000-8000-000000000009')<>2 then
 raise exception 'expected original non-self concurrency gap not reproduced'; end if;
end $race_check$;
SQL
echo "DIAGNOSTIC original RPC does not serialize a simultaneous non-self legacy insert"
# Candidate shares the lifecycle row lock with legacy profile INSERTs.
psql -X -v ON_ERROR_STOP=1 -f docs/purchase-conversion-public-profile-lock-candidate.sql
PGAPPNAME=conversion_nonself_coordinated psql -X -v ON_ERROR_STOP=1 >"$tmp/first.log" 2>&1 <<SQL &
begin;
set local role service_role;
insert into public.profiles(user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month)
 values('$d','legacy spouse','spouse','1992-01-15','08:11',true,'female','solar',false);
select pg_sleep(4);
commit;
SQL
first=$!
wait_for_lock_holder conversion_nonself_coordinated
if psql -X -v ON_ERROR_STOP=1 >"$tmp/second.log" 2>&1 <<SQL
begin;
set local role service_role;
set local lock_timeout='10s';
select public.register_conversion_first_profile('$d','new self','1990-01-15','12:11',true,'male','solar',false);
commit;
SQL
then echo "Concurrent existing non-self writer unexpectedly bypassed first-profile check"; exit 1; fi
grep -q FIRST_PROFILE_ALREADY_EXISTS "$tmp/second.log"
wait "$first"; first=""
# Reverse ordering: first-profile wins; later legitimate non-self addition
# remains allowed and must not replace the first active self profile.
PGAPPNAME=conversion_public_rpc_first psql -X -v ON_ERROR_STOP=1 >"$tmp/first.log" 2>&1 <<SQL &
begin;
set local role service_role;
select public.register_conversion_first_profile('$e','first self','1990-01-15','12:11',true,'male','solar',false);
select pg_sleep(4);
commit;
SQL
first=$!
wait_for_lock_holder conversion_public_rpc_first
psql -X -v ON_ERROR_STOP=1 <<SQL
begin;
set local role service_role;
set local lock_timeout='10s';
insert into public.profiles(user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month)
 values('$e','later spouse','spouse','1992-01-15','08:11',true,'female','solar',false);
commit;
SQL
wait "$first"; first=""
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $race_check$
declare d uuid:='10000000-0000-4000-8000-000000000010'; e uuid:='10000000-0000-4000-8000-000000000011';
begin
 if (select count(*) from public.profiles where user_id=d)<>1
 or not exists(select 1 from public.profiles where user_id=d and label='legacy spouse' and relationship_type='spouse')
 or exists(select 1 from public.active_profiles where user_id=d)
 then raise exception 'legacy spouse modified or unexpected active profile';end if;
 if (select count(*) from public.profiles where user_id=e)<>2
 or not exists(select 1 from public.profiles p join public.active_profiles a on a.profile_id=p.id and a.user_id=p.user_id where p.user_id=e and p.label='first self' and p.birth_time=time '12:11')
 then raise exception 'reverse ordering lost first self or later legitimate spouse';end if;
end $race_check$;
drop trigger lock_conversion_profile_insert_account on public.profiles;
drop function public.lock_conversion_profile_insert_account();
SQL
echo "PASS candidate cross-writer serialization in both directions; candidate removed from fixture"

# Reuse this isolated committed fixture for the combined release rollback test.
psql -X -v ON_ERROR_STOP=1 -f scripts/purchase-conversion-release-rollback-regression.sql

# Only after the existing rollback fixture has completed, test the scoped storage candidate.
psql -X -v ON_ERROR_STOP=1 -f scripts/purchase-conversion-public-recovery-schema-regression.sql
