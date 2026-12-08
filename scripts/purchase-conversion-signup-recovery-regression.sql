-- Isolated ephemeral synthetic PostgreSQL only.
\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002'),('10000000-0000-4000-8000-000000000003');
create table public.account_lifecycles(user_id uuid references auth.users(id),generation integer not null,status text not null,primary key(user_id,generation));
grant select on public.account_lifecycles to service_role;
insert into auth.users values('10000000-0000-4000-8000-000000000004'),('10000000-0000-4000-8000-000000000005');
insert into public.account_lifecycles values
 ('10000000-0000-4000-8000-000000000004',1,'CLOSED'),
 ('10000000-0000-4000-8000-000000000005',1,'CLOSED'),
 ('10000000-0000-4000-8000-000000000005',2,'ACTIVE');
\ir purchase-conversion-signup-recovery-draft.sql
do $$
begin
 if has_table_privilege('anon','public.conversion_signup_recoveries','SELECT') or has_table_privilege('authenticated','public.conversion_signup_recoveries','SELECT') or has_table_privilege('service_role','public.conversion_signup_recoveries','UPDATE') or has_function_privilege('authenticated','public.cleanup_conversion_signup_recoveries()','EXECUTE') then raise exception 'unexpected recovery privileges';end if;
end $$;
set local role service_role;
insert into public.conversion_signup_recoveries values
 ('10000000-0000-4000-8000-000000000001','wealth','fixture.'||repeat('a',64),now(),now()+interval '1 hour'),
 ('10000000-0000-4000-8000-000000000002','money-shared-finance','fixture.'||repeat('b',64),now()-interval '2 hours',now()-interval '1 hour'),
 ('10000000-0000-4000-8000-000000000004','wealth','fixture.'||repeat('d',64),now(),now()+interval '1 hour'),
 ('10000000-0000-4000-8000-000000000005','wealth','fixture.'||repeat('e',64),now(),now()+interval '1 hour');
do $$
begin
 begin insert into public.conversion_signup_recoveries values('10000000-0000-4000-8000-000000000001','money-shared-finance','fixture.'||repeat('c',64),now(),now()+interval '1 hour'); raise exception 'duplicate accepted';exception when unique_violation then null;end;
 begin insert into public.conversion_signup_recoveries values('10000000-0000-4000-8000-000000000003','wealth','fixture.'||repeat('c',64),now(),now()+interval '2 hours'); raise exception 'extended ttl accepted';exception when check_violation then null;end;
 if public.cleanup_conversion_signup_recoveries()<>2 then raise exception 'expiry or closed-account cleanup failed';end if;
 if (select count(*) from public.conversion_signup_recoveries)<>2
 or not exists(select 1 from public.conversion_signup_recoveries where user_id='10000000-0000-4000-8000-000000000001')
 or not exists(select 1 from public.conversion_signup_recoveries where user_id='10000000-0000-4000-8000-000000000005') then raise exception 'unverified or latest active recovery deleted';end if;
end $$;
reset role;
delete from auth.users where id='10000000-0000-4000-8000-000000000001';
do $$ begin if exists(select 1 from public.conversion_signup_recoveries where user_id='10000000-0000-4000-8000-000000000001') then raise exception 'auth deletion cascade failed';end if;end $$;
rollback;
\echo PASS signup recovery SQL: role restrictions, one row, fixed TTL, expiry and latest closed lifecycle cleanup, auth deletion cascade
