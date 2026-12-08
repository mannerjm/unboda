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

# Reuse this isolated committed fixture for the combined release rollback test.
psql -X -v ON_ERROR_STOP=1 -f scripts/purchase-conversion-release-rollback-regression.sql
