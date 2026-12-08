-- Candidate only. Do NOT execute against production before verified backup,
-- account isolation and explicit operator activation review. This file only
-- composes the three existing reviewed SQL candidates; no duplicate schema.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
do $preflight$
begin
 if current_setting('server_version_num')::int / 10000 <> 17 then
  raise exception 'CONVERSION_INSTALL_POSTGRES_VERSION_MISMATCH';
 end if;
 if to_regclass('public.conversion_signup_recoveries') is not null
 or to_regprocedure('public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean)') is not null
 or to_regprocedure('public.cleanup_conversion_signup_recoveries()') is not null
 or to_regprocedure('public.protect_conversion_test_order_route()') is not null
 or exists(select 1 from information_schema.columns where table_schema='public' and table_name='orders' and column_name='conversion_test_route_fingerprint')
 then raise exception 'CONVERSION_INSTALL_ALREADY_PRESENT_OR_PARTIAL'; end if;
 if to_regclass('public.profiles_one_self_per_user_idx') is null
 or to_regclass('public.active_profiles_pkey') is null
 or not has_table_privilege('service_role','public.profiles','INSERT')
 or not has_table_privilege('service_role','public.active_profiles','INSERT')
 or not has_table_privilege('service_role','public.account_lifecycles','SELECT')
 or not has_table_privilege('service_role','public.account_lifecycles','UPDATE')
 then raise exception 'CONVERSION_INSTALL_EXISTING_SCHEMA_UNREADY';end if;
end $preflight$;
-- Never queue a table-wide DDL lock behind active customer traffic.
lock table public.orders in access exclusive mode nowait;
-- Candidate only. DO NOT add to automatic migrations or apply to production
-- until transactional/concurrent tests, recovery and access review pass.
-- The first named TEST account is the only intended caller via verified server action.
-- No table-wide lock, no new table, no updates of existing profiles or active rows.
create function public.register_conversion_first_profile(
 p_user uuid,p_label text,p_date date,p_time time,p_known boolean,
 p_gender text,p_calendar text,p_leap boolean
) returns uuid language plpgsql security invoker set search_path='' as $fn$
declare v_status text; v_profile uuid;
begin
 if p_user is null or p_label is null or length(btrim(p_label)) not between 1 and 100
    or p_date is null or p_time is null or p_known is null or p_leap is null
    or p_gender is null or p_gender not in ('male','female')
    or p_calendar is null or p_calendar not in ('solar','lunar')
    or (p_calendar='solar' and p_leap)
    or (not p_known and p_time<>time '12:00')
    or extract(second from p_time)<>0 or p_time>=time '24:00'
 then raise exception 'FIRST_PROFILE_INVALID'; end if;
 -- Serialize this RPC for the same account, and block concurrent lifecycle
 -- closure. Existing My Page writers do not use this lock: public rollout
 -- still requires cross-writer concurrency tests. No existing row is overwritten.
 select status into v_status from public.account_lifecycles
  where user_id=p_user order by generation desc limit 1 for update;
 if v_status is distinct from 'ACTIVE' then raise exception 'FIRST_PROFILE_UNAVAILABLE'; end if;
 if exists(select 1 from public.profiles where user_id=p_user)
    or exists(select 1 from public.active_profiles where user_id=p_user)
 then raise exception 'FIRST_PROFILE_ALREADY_EXISTS'; end if;
 insert into public.profiles(user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month)
 values(p_user,btrim(p_label),'self',p_date,p_time,p_known,p_gender,p_calendar,p_leap)
 returning id into v_profile;
 -- No upsert: if another writer has selected a profile, the transaction
 -- fails and the preceding insert rolls back. Existing unique self index
 -- also rejects concurrent duplicate self creation.
 insert into public.active_profiles(user_id,profile_id) values(p_user,v_profile);
 return v_profile;
end $fn$;
revoke all on function public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean) to service_role;

-- Candidate only. Do not run in production before approval, backup and
-- deploy/rollback verification. No backfill of existing orders.
alter table public.orders add column conversion_test_route_fingerprint text;
alter table public.orders add constraint conversion_test_route_valid check (
 conversion_test_route_fingerprint is null or (
  conversion_test_route_fingerprint ~ '^[0-9a-f]{64}$'
  and payment_provider is not distinct from 'toss'
  and product_id in ('wealth','money-shared-finance')
 )
);
create function public.protect_conversion_test_order_route() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.conversion_test_route_fingerprint is not null and current_user not in ('service_role','postgres') then
   raise exception 'CONVERSION_TEST_ORDER_ROUTE_FORBIDDEN';
  end if;
  return new;
 end if;
 if new.conversion_test_route_fingerprint is distinct from old.conversion_test_route_fingerprint
 or (old.conversion_test_route_fingerprint is not null and (
  new.user_id is distinct from old.user_id or new.product_id is distinct from old.product_id
  or new.profile_id is distinct from old.profile_id or new.payment_provider is distinct from old.payment_provider
  or new.amount is distinct from old.amount or new.id is distinct from old.id
 )) then raise exception 'CONVERSION_TEST_ORDER_ROUTE_IMMUTABLE'; end if;
 return new;
end $$;
revoke all on function public.protect_conversion_test_order_route() from public,anon,authenticated;
grant execute on function public.protect_conversion_test_order_route() to service_role;
create trigger protect_conversion_test_order_route before insert or update on public.orders
 for each row execute function public.protect_conversion_test_order_route();

-- Candidate only. No production migration or cron change until reviewed.
-- One encrypted recovery per newly proved signup. No raw email or birth fields.
create table public.conversion_signup_recoveries(
 user_id uuid primary key references auth.users(id) on delete cascade,
 product_id text not null check(product_id in ('wealth','money-shared-finance')),
 bound_token text not null check(length(bound_token) between 66 and 3065 and bound_token ~ '^[A-Za-z0-9_-]+\.[0-9a-f]{64}$'),
 issued_at timestamptz not null,
 expires_at timestamptz not null check(expires_at=issued_at+interval '1 hour')
);
alter table public.conversion_signup_recoveries enable row level security;
revoke all on table public.conversion_signup_recoveries from public,anon,authenticated,service_role;
grant select,insert,delete on table public.conversion_signup_recoveries to service_role;
create index conversion_signup_recoveries_expiry_idx on public.conversion_signup_recoveries(expires_at);
-- Bounded cleanup, callable by a trusted existing DB scheduler only.
create function public.cleanup_conversion_signup_recoveries() returns integer
language plpgsql security invoker set search_path='' as $$
declare removed integer;
begin
 -- No UPDATE privilege is needed. Concurrent deletion is idempotent;
 -- the scheduler must use one job, and the bounded batch may briefly wait.
 -- Latest CLOSED lifecycle also purges the temporary record, even when
 -- Auth retains a tombstone. No lifecycle row is normal before verification.
 delete from public.conversion_signup_recoveries r
 where (r.expires_at<=now() or (select l.status from public.account_lifecycles l where l.user_id=r.user_id order by l.generation desc limit 1)='CLOSED')
 and r.user_id in (
  select c.user_id from public.conversion_signup_recoveries c
  where c.expires_at<=now() or (select l.status from public.account_lifecycles l where l.user_id=c.user_id order by l.generation desc limit 1)='CLOSED'
  order by c.expires_at,c.user_id limit 100
 );
 get diagnostics removed=row_count;
 return removed;
end $$;
revoke all on function public.cleanup_conversion_signup_recoveries() from public,anon,authenticated,service_role;
grant execute on function public.cleanup_conversion_signup_recoveries() to service_role;
-- Proposed schedule, NOT enabled here: existing pg_cron every 5 minutes,
-- invoking public.cleanup_conversion_signup_recoveries(). Verify scheduler
-- permission, actual run, retention and account closure behavior before flags.

do $postflight$
begin
 if not exists(select 1 from pg_class where oid='public.conversion_signup_recoveries'::regclass and relrowsecurity)
 or has_table_privilege('anon','public.conversion_signup_recoveries','SELECT')
 or has_table_privilege('authenticated','public.conversion_signup_recoveries','SELECT')
 or has_table_privilege('service_role','public.conversion_signup_recoveries','UPDATE')
 or not has_table_privilege('service_role','public.conversion_signup_recoveries','INSERT')
 or not has_table_privilege('service_role','public.conversion_signup_recoveries','DELETE')
 or has_function_privilege('anon','public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean)','EXECUTE')
 or has_function_privilege('authenticated','public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean)','EXECUTE')
 or not has_function_privilege('service_role','public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean)','EXECUTE')
 or not exists(select 1 from pg_trigger where tgrelid='public.orders'::regclass and tgname='protect_conversion_test_order_route' and tgenabled='O')
 or exists(select 1 from public.orders where conversion_test_route_fingerprint is not null)
 then raise exception 'CONVERSION_INSTALL_POSTFLIGHT_FAILED';end if;
end $postflight$;
commit;
-- No schedule installation, account designation or feature flags here.
