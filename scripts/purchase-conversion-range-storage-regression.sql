\set ON_ERROR_STOP on
-- Disposable PostgreSQL fixture. Never run on a shared or production database.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
\ir ../supabase/migrations/002_profiles.sql
-- The production birth_time_known column is nullable. The later transfer RPC
-- migration depends on many unrelated tables; reproduce only that column here.
alter table public.profiles add column birth_time_known boolean;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;
insert into auth.users values
 ('123e4567-e89b-42d3-a456-426614174010'),
 ('123e4567-e89b-42d3-a456-426614174011');
insert into public.profiles(id,user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month)
values
 ('123e4567-e89b-42d3-a456-426614174020','123e4567-e89b-42d3-a456-426614174010','exact','self','1990-01-01','08:10',true,'male','solar',false),
 ('123e4567-e89b-42d3-a456-426614174021','123e4567-e89b-42d3-a456-426614174010','unknown','other','1990-01-01','12:00',false,'male','solar',false),
 ('123e4567-e89b-42d3-a456-426614174022','123e4567-e89b-42d3-a456-426614174011','legacy','self','1990-01-01','09:10',null,'female','solar',false);
create temp table before_range as select id,to_jsonb(p) as original from public.profiles p;
\ir purchase-conversion-range-storage-candidate.sql

do $$
begin
 if exists(select 1 from before_range b join public.profiles p using(id) where not (to_jsonb(p) @> b.original))
    or (select count(*) from public.profiles)<>3
    or exists(select 1 from public.profiles where birth_time_precision is not null)
 then raise exception 'Existing profile was changed'; end if;
end $$;

insert into public.profiles(user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month,
 birth_time_precision,birth_range_id,birth_range_start_minute,birth_range_end_minute,birth_range_preview_minute,
 birth_range_original_date,birth_range_original_calendar,birth_range_original_leap,birth_range_representation,birth_range_natal_consistency)
select '123e4567-e89b-42d3-a456-426614174010',r.id,'other','1990-01-01','12:00',false,'male','solar',false,
 'range',r.id,r.first,r.last,(r.first+r.last)/2,'1990-01-01','solar',false,'as-entered','variable'
from (values ('early-zi',0,90),('chou',91,210),('yin',211,330),('mao',331,450),('chen',451,570),
 ('si',571,690),('wu',691,810),('wei',811,930),('shen',931,1050),('you',1051,1170),
 ('xu',1171,1290),('hai',1291,1410),('late-zi',1411,1439)) r(id,first,last);
do $$
begin
 if (select count(*) from public.profiles where birth_time_precision='range')<>13 then raise exception 'Range count'; end if;
 if (select sum(birth_range_end_minute-birth_range_start_minute+1) from public.profiles where birth_time_precision='range')<>1440
 then raise exception 'Minute coverage'; end if;
end $$;

create function pg_temp.reject_range_update(statement text) returns void language plpgsql as $$
begin
 begin
  execute statement;
 exception when check_violation then return;
 end;
 raise exception 'Unexpected acceptance: %',statement;
end $$;

select pg_temp.reject_range_update(format('update public.profiles set %s where label=%L', mutation, 'wu'))
from unnest(array[
 'birth_time_known=true','birth_time_known=null','birth_time=time ''12:30''',
 'birth_time_precision=null','birth_time_precision=''exact''','birth_range_id=null',
 'birth_range_id=''unknown''','birth_range_start_minute=690','birth_range_end_minute=811',
 'birth_range_preview_minute=751','birth_range_original_date=null',
 'birth_range_original_date=''1990-01-02''','birth_range_original_calendar=''lunar''',
 'birth_range_original_leap=true','birth_range_representation=null',
 'birth_range_natal_consistency=null','birth_range_natal_consistency=''exact''',
 'birth_date=date ''1990-01-02'''
]) mutation;
select pg_temp.reject_range_update('update public.profiles set birth_range_id=''wu'' where label=''exact''');

-- Existing browser write restrictions and owner-scoped read isolation survive.
set role authenticated;
select set_config('request.jwt.claim.sub','123e4567-e89b-42d3-a456-426614174011',false);
do $$
begin
 if (select count(*) from public.profiles)<>1
 or exists(select 1 from public.profiles where birth_time_precision='range')
 then raise exception 'Cross-owner range read'; end if;
 begin
  update public.profiles set birth_time_precision='range' where label='legacy';
  raise exception 'Authenticated write accepted';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;

-- Converted lunar representation is kept separately, not silently overwritten.
-- Astronomy equivalence remains the application validator's job.
update public.profiles set birth_range_original_date='2024-02-30',
 birth_range_original_calendar='lunar',birth_range_representation='confirmed-solar',
 birth_date='2024-04-08' where label='wu';
do $$
begin
 if not exists(select 1 from public.profiles where label='wu' and birth_range_original_date='2024-02-30'
  and birth_range_representation='confirmed-solar' and birth_time_known is false)
 then raise exception 'Original lunar representation lost'; end if;
end $$;
\echo PASS isolated PostgreSQL: legacy rows, 13 ranges/1440 minutes, invalid range rejection, owner read isolation, browser write denial
