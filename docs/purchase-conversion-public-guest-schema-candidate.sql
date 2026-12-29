-- PUBLIC GUEST RECOVERY SCHEMA CANDIDATE ONLY. DO NOT APPLY TO PRODUCTION.
-- Reuse existing encrypted one-row-per-user table and existing cleanup function.
-- No change to orders, TEST fingerprints, profile RPC or financial permissions.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
lock table public.conversion_signup_recoveries in access exclusive mode nowait;
do $preflight$
begin
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='conversion_signup_recoveries' and column_name='recovery_scope')
 or not exists(select 1 from pg_constraint where conrelid='public.conversion_signup_recoveries'::regclass and conname='conversion_signup_recoveries_product_id_check' and contype='c')
 or not exists(select 1 from pg_class where oid='public.conversion_signup_recoveries'::regclass and relrowsecurity)
 or to_regprocedure('public.cleanup_conversion_signup_recoveries()') is null
 or has_table_privilege('anon','public.conversion_signup_recoveries','SELECT')
 or has_table_privilege('authenticated','public.conversion_signup_recoveries','SELECT')
 or has_table_privilege('service_role','public.conversion_signup_recoveries','UPDATE')
 then raise exception 'PUBLIC_RECOVERY_SCHEMA_PRECONDITION_FAILED';end if;
end $preflight$;
alter table public.conversion_signup_recoveries add column recovery_scope text not null default 'pilot';
alter table public.conversion_signup_recoveries drop constraint conversion_signup_recoveries_product_id_check;
-- Pilot retains the original two-product constraint; public server registry
-- must validate each canonical product ID, not merely this syntax check.
alter table public.conversion_signup_recoveries add constraint conversion_signup_recoveries_scope_product_check check(
 (recovery_scope='pilot' and product_id in ('wealth','money-shared-finance'))
 or (recovery_scope='public' and product_id ~ '^[a-z0-9][a-z0-9-]{0,79}$')
);
-- Existing PK, auth FK, ciphertext and exact TTL checks remain unchanged.
-- Existing bounded cleanup removes expired/closed records regardless of scope.
commit;
-- Before activation: prove original pilot insert still succeeds without scope;
-- public and pilot signatures cannot cross; grants/RLS unchanged; cleanup capacity
-- and actual scheduler runs support expected volume; test concurrent first-profile
-- writes using existing My Page paths. Never apply this file automatically.
