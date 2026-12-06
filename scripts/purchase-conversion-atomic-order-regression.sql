\set ON_ERROR_STOP on
-- Fresh disposable database only.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
\ir ../supabase/migrations/002_profiles.sql
alter table public.profiles add column birth_time_known boolean;
create table public.active_profiles(user_id uuid primary key references auth.users(id),profile_id uuid not null references public.profiles(id),updated_at timestamptz not null default now());
create table public.account_lifecycles(user_id uuid not null,generation integer not null,status text not null,paid_eligibility_status text not null,primary key(user_id,generation));
create table public.orders(id uuid primary key default gen_random_uuid(),user_id uuid not null,profile_id uuid not null,product_id text not null,amount integer not null,status text not null,payment_provider text,analysis_edition_key text,analysis_reference_snapshot jsonb,analysis_input_snapshot jsonb);
create unique index active_order_scope on public.orders(user_id,profile_id,product_id,analysis_edition_key) where status in ('pending','paid');
create table public.entitlements(user_id uuid,profile_id uuid,resource_id text,resource_type text,analysis_edition_key text,is_active boolean,service_expires_at timestamptz);
create table public.toss_payment_records(order_id uuid primary key references public.orders(id),expected_amount int,reconciliation_status text,confirmation_started_at timestamptz,updated_at timestamptz,last_attempt_at timestamptz);
grant select,insert,update,delete on public.profiles,public.active_profiles,public.account_lifecycles,public.orders,public.entitlements,public.toss_payment_records to service_role;
\ir purchase-conversion-atomic-order-candidate.sql
insert into auth.users values ('11111111-1111-4111-8111-111111111111'),('33333333-3333-4333-8333-333333333333');
insert into public.profiles(id,user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month,updated_at) values
 ('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','self','self','1990-01-15','12:00',true,'male','solar',false,'2026-12-06T00:00:00Z'),
 ('44444444-4444-4444-8444-444444444444','11111111-1111-4111-8111-111111111111','spouse','spouse','1990-01-15','12:00',true,'male','solar',false,'2026-12-06T00:00:00Z'),
 ('55555555-5555-4555-8555-555555555555','33333333-3333-4333-8333-333333333333','foreign','self','1990-01-15','12:00',true,'male','solar',false,'2026-12-06T00:00:00Z');
insert into public.active_profiles(user_id,profile_id) values ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');
insert into public.account_lifecycles values ('11111111-1111-4111-8111-111111111111',1,'ACTIVE','VERIFIED_ADULT');
create function public.fixture_order(p_product text default 'wealth',p_profile uuid default '22222222-2222-4222-8222-222222222222',p_generation int default 1,p_time timestamptz default '2026-12-06T00:00:00Z',p_birth text default '1990-01-15') returns setof public.orders language sql security invoker as $$
 select * from public.create_conversion_pending_order_v1('11111111-1111-4111-8111-111111111111',p_profile,p_time,p_generation,p_product,9900,'YEAR:2026',
 '{"anchorDate":"2026-12-06"}',jsonb_build_object('version',1,'birthData',jsonb_build_object('birthDate',p_birth,'birthTime','12:00','birthTimeKnown',true,'calendarType','양력','isLeapMonth',false,'gender','남성')))
$$;
revoke all on function public.fixture_order(text,uuid,int,timestamptz,text) from public;
grant execute on function public.fixture_order(text,uuid,int,timestamptz,text) to service_role;
do $$begin
 if has_function_privilege('authenticated','public.create_conversion_pending_order_v1(uuid,uuid,timestamptz,integer,text,integer,text,jsonb,jsonb)','EXECUTE')
 or has_function_privilege('anon','public.create_conversion_pending_order_v1(uuid,uuid,timestamptz,integer,text,integer,text,jsonb,jsonb)','EXECUTE')
 then raise exception 'Browser RPC access';end if;
end$$;
set role service_role;
select id from public.fixture_order();
update public.toss_payment_records set reconciliation_status='synthetic_existing_state';
select id from public.fixture_order();
do $$begin
 if (select count(*) from public.orders)<>1 or (select count(*) from public.toss_payment_records)<>1
 or not exists(select 1 from public.toss_payment_records where reconciliation_status='synthetic_existing_state') then raise exception 'Duplicate/overwrite';end if;
end$$;
create function pg_temp.reject_order(statement text,expected text default 'CONVERSION_ORDER_CHANGED') returns void language plpgsql as $$
begin
 begin execute statement; exception when raise_exception then
  if sqlerrm=expected then return;end if;raise;
 end;
 raise exception 'Unexpected acceptance: %',statement;
end$$;
select pg_temp.reject_order('select * from public.fixture_order(p_generation=>2)');
select pg_temp.reject_order('select * from public.fixture_order(p_time=>''2026-12-07T00:00:00Z'')');
select pg_temp.reject_order('select * from public.fixture_order(p_birth=>''1990-01-16'')');
select pg_temp.reject_order('select * from public.fixture_order(p_product=>''career'')');
select pg_temp.reject_order('select * from public.fixture_order(p_profile=>''55555555-5555-4555-8555-555555555555'')');
update public.active_profiles set profile_id='44444444-4444-4444-8444-444444444444';
select pg_temp.reject_order('select * from public.fixture_order()');
select id from public.fixture_order(p_profile=>'44444444-4444-4444-8444-444444444444');
update public.active_profiles set profile_id='22222222-2222-4222-8222-222222222222';
update public.account_lifecycles set paid_eligibility_status='REVOKED';
select pg_temp.reject_order('select * from public.fixture_order()');
update public.account_lifecycles set paid_eligibility_status='VERIFIED_ADULT';
insert into public.entitlements values ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','wealth','paid_analysis','YEAR:2026',true,null);
select pg_temp.reject_order('select * from public.fixture_order()','CONVERSION_ALREADY_OWNED');
do $$begin
 if (select count(*) from public.orders)<>2 or (select count(*) from public.toss_payment_records)<>2 then raise exception 'Unexpected write';end if;
end$$;
reset role;
\echo PASS atomic order: exact profile lock, version, lifecycle, snapshot, ownership, duplicate scope, existing payment record preservation
