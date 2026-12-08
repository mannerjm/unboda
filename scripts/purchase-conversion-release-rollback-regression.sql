-- Uses the committed synthetic first-profile fixture only; invoked by guarded CI script.
\set ON_ERROR_STOP on
create table public.orders(id uuid primary key,user_id uuid not null,profile_id uuid not null,product_id text not null,payment_provider text,amount integer not null,status text not null);
insert into public.orders values('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000007','30000000-0000-4000-8000-000000000001','career','toss',9900,'paid');
-- The prior concurrency fixture installed only the RPC. Remove that
-- synthetic function, keeping the successful profile/active rows intact.
drop function public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean);
\ir purchase-conversion-release-install-draft.sql
do $$ begin
 if not exists(select 1 from public.orders where product_id='career' and amount=9900 and status='paid' and conversion_test_route_fingerprint is null)
 or not exists(select 1 from public.profiles p join public.active_profiles a on a.user_id=p.user_id and a.profile_id=p.id where p.label='first exact' and p.birth_time=time '12:11')
 then raise exception 'install changed existing legacy order/profile';end if;
end $$;
\echo PASS atomic candidate install on PostgreSQL 17 with legacy rows preserved

-- Simulate an already completed TEST payment, and check rollback refusal.
begin;
insert into public.orders values('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000007','30000000-0000-4000-8000-000000000001','wealth','toss',9900,'canceled',repeat('a',64));
savepoint before_rollback;
\set ON_ERROR_STOP off
\ir purchase-conversion-release-rollback-draft.sql
\if :ERROR
\else
 \echo ERROR rollback unexpectedly succeeded with marked order
 \quit 1
\endif
\set ON_ERROR_STOP on
rollback to before_rollback;
do $$ begin
 if not exists(select 1 from public.orders where conversion_test_route_fingerprint=repeat('a',64) and status='canceled') or to_regclass('public.conversion_signup_recoveries') is null then raise exception 'rollback lost marked order protection';end if;
end $$;
rollback;
-- Simulate a retained encrypted signup before a rollback.
begin;
insert into public.conversion_signup_recoveries values('10000000-0000-4000-8000-000000000007','wealth','fixture.'||repeat('b',64),now(),now()+interval '1 hour');
savepoint before_rollback;
\set ON_ERROR_STOP off
\ir purchase-conversion-release-rollback-draft.sql
\if :ERROR
\else
 \echo ERROR rollback unexpectedly succeeded with retained recovery
 \quit 1
\endif
\set ON_ERROR_STOP on
rollback to before_rollback;
do $$ begin if (select count(*) from public.conversion_signup_recoveries)<>1 then raise exception 'rollback lost recovery';end if;end $$;
rollback;
-- No pilot order/recovery records: remove only candidate objects. Preserve
-- the already created profile and existing legacy order.
\ir purchase-conversion-release-rollback-draft.sql
do $$ begin
 if to_regclass('public.conversion_signup_recoveries') is not null
 or to_regprocedure('public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean)') is not null
 or exists(select 1 from information_schema.columns where table_schema='public' and table_name='orders' and column_name='conversion_test_route_fingerprint')
 or not exists(select 1 from public.orders where product_id='career' and amount=9900 and status='paid')
 or not exists(select 1 from public.profiles p join public.active_profiles a on a.user_id=p.user_id and a.profile_id=p.id where p.label='first exact' and p.birth_time=time '12:11')
 then raise exception 'rollback object or legacy preservation failed';end if;
end $$;
\echo PASS combined candidate rollback: blocked by any marked order or recovery, legacy order and profile retained
