-- Candidate only. Do NOT execute against production before verified backup,
-- account isolation and explicit operator activation review. This file only
-- composes the three existing reviewed SQL candidates; no duplicate schema.
\set ON_ERROR_STOP on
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
\ir purchase-conversion-first-profile-draft.sql
\ir purchase-conversion-test-order-rail-draft.sql
\ir purchase-conversion-signup-recovery-draft.sql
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
