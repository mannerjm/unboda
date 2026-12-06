-- Synthetic CI database only. Never execute against production or a shared project.
\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
\ir ../supabase/migrations/002_profiles.sql
\ir ../supabase/migrations/006_active_profiles.sql
\ir ../supabase/migrations/007_active_profiles_service_role_grant.sql
\ir ../supabase/migrations/014_profiles_service_role_select_grant.sql
\ir ../supabase/migrations/015_profiles_service_role_write_grant.sql
-- Same column as 20260924010000; the unrelated guest-transfer RPC needs
-- more tables and is not part of this narrow fixture.
alter table public.profiles add column birth_time_known boolean;
create table public.account_lifecycles(user_id uuid references auth.users(id), generation integer not null, status text not null, primary key(user_id,generation));
grant select,update on public.account_lifecycles to service_role;
\ir purchase-conversion-first-profile-draft.sql
do $$
declare f text:='public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean,jsonb)';
begin
 if has_function_privilege('anon',f,'EXECUTE') or has_function_privilege('authenticated',f,'EXECUTE') or not has_function_privilege('service_role',f,'EXECUTE') then raise exception 'unexpected first-profile privileges'; end if;
end $$;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),('10000000-0000-4000-8000-000000000004'),
 ('10000000-0000-4000-8000-000000000005'),('10000000-0000-4000-8000-000000000006');
insert into public.account_lifecycles select id,1,case when id='10000000-0000-4000-8000-000000000003' then 'CLOSED' else 'ACTIVE' end from auth.users;
-- Account 4 already owns a spouse profile but has no active selection.
insert into public.profiles(user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month)
 values('10000000-0000-4000-8000-000000000004','existing spouse','spouse','1992-01-15','10:00',true,'female','solar',false);
-- Inject an active-selection failure to prove the preceding profile insert
-- rolls back; this is a failure simulation, not proof of cross-writer races.
create function public.fixture_reject_active() returns trigger language plpgsql as $$
begin
 if new.user_id='10000000-0000-4000-8000-000000000005' then raise unique_violation using message='fixture active conflict'; end if;
 return new;
end $$;
create trigger fixture_active_conflict before insert on public.active_profiles for each row execute function public.fixture_reject_active();
set local role service_role;
do $$
declare a uuid:='10000000-0000-4000-8000-000000000001'; b uuid:='10000000-0000-4000-8000-000000000002'; c uuid:='10000000-0000-4000-8000-000000000003'; d uuid:='10000000-0000-4000-8000-000000000004'; e uuid:='10000000-0000-4000-8000-000000000005'; f uuid:='10000000-0000-4000-8000-000000000006'; id_a uuid; id_b uuid;
begin
 id_a:=public.register_conversion_first_profile(a,'exact','1990-01-15','12:11',true,'male','solar',false);
 if not exists(select 1 from public.profiles p join public.active_profiles ap on ap.user_id=p.user_id and ap.profile_id=p.id where p.id=id_a and p.user_id=a and p.birth_time=time '12:11' and p.birth_time_known and p.relationship_type='self') then raise exception 'atomic exact profile missing'; end if;
 id_b:=public.register_conversion_first_profile(b,'unknown','1990-01-15','12:00',false,'female','solar',false);
 if not exists(select 1 from public.profiles p join public.active_profiles ap on ap.user_id=p.user_id and ap.profile_id=p.id where p.id=id_b and p.user_id=b and not p.birth_time_known) then raise exception 'unknown profile missing'; end if;
 begin perform public.register_conversion_first_profile(a,'changed','1991-01-15','12:20',true,'male','solar',false); raise exception 'duplicate accepted'; exception when raise_exception then if sqlerrm<>'FIRST_PROFILE_ALREADY_EXISTS' then raise; end if; end;
 begin perform public.register_conversion_first_profile(c,'closed','1990-01-15','12:00',false,'male','solar',false); raise exception 'closed accepted'; exception when raise_exception then if sqlerrm<>'FIRST_PROFILE_UNAVAILABLE' then raise; end if; end;
 begin perform public.register_conversion_first_profile(d,'existing','1990-01-15','12:00',false,'male','solar',false); raise exception 'existing accepted'; exception when raise_exception then if sqlerrm<>'FIRST_PROFILE_ALREADY_EXISTS' then raise; end if; end;
 begin perform public.register_conversion_first_profile(e,'conflict','1990-01-15','12:00',false,'male','solar',false); raise exception 'conflict accepted'; exception when unique_violation then null; end;
 begin perform public.register_conversion_first_profile(f,'invalid','1990-01-15','12:11',false,'male','solar',false); raise exception 'invalid time accepted'; exception when raise_exception then if sqlerrm<>'FIRST_PROFILE_INVALID' then raise; end if; end;
 if exists(select 1 from public.profiles where user_id in (c,e,f)) or exists(select 1 from public.active_profiles where user_id in (c,d,e,f)) then raise exception 'unexpected mutation'; end if;
 if (select count(*) from public.profiles where user_id=a)<>1 or not exists(select 1 from public.profiles where id=id_a and label='exact') or (select count(*) from public.profiles where user_id=d)<>1 then raise exception 'existing profile modified'; end if;
end $$;
reset role;
insert into auth.users values('10000000-0000-4000-8000-000000000007'),('10000000-0000-4000-8000-000000000008'),('10000000-0000-4000-8000-000000000009');
insert into public.account_lifecycles select id,1,'ACTIVE' from auth.users where id in ('10000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000009');
set local role service_role;
do $$
declare a uuid:='10000000-0000-4000-8000-000000000007'; b uuid:='10000000-0000-4000-8000-000000000008'; c uuid:='10000000-0000-4000-8000-000000000009'; p uuid; q uuid;
 r jsonb:='{"version":1,"precision":"range","representation":"as-entered","originalDate":"1990-01-15","originalCalendar":"solar","originalLeap":false,"calculationDate":"1990-01-15","calculationCalendar":"solar","calculationLeap":false,"rangeId":"wu","startMinute":691,"endMinute":810}';
 l jsonb:='{"version":1,"precision":"unknown","representation":"confirmed-solar","originalDate":"2024-02-30","originalCalendar":"lunar","originalLeap":false,"calculationDate":"2024-04-08","calculationCalendar":"solar","calculationLeap":false}';
begin
 -- The SQL layer proves structural preservation, not lunar conversion accuracy.
 p:=public.register_conversion_first_profile(a,'range','1990-01-15','12:00',false,'male','solar',false,r);
 if not exists(select 1 from public.profiles f join public.active_profiles ap on ap.profile_id=f.id and ap.user_id=f.user_id where f.id=p and not f.birth_time_known and f.birth_time=time '12:00' and f.conversion_birth_provenance=r) then raise exception 'range not preserved';end if;
 q:=public.register_conversion_first_profile(b,'lunar-original','2024-04-08','12:00',false,'female','solar',false,l);
 if not exists(select 1 from public.profiles where id=q and conversion_birth_provenance=l) then raise exception 'original lunar not preserved';end if;
 begin perform public.register_conversion_first_profile(c,'bad','1990-01-15','12:30',true,'male','solar',false,r);raise exception 'range stored as exact';exception when check_violation then null;end;
 begin perform public.register_conversion_first_profile(c,'bad','1990-01-15','12:00',false,'male','solar',false,r||'{"startMinute":690}');raise exception 'invalid range bounds accepted';exception when check_violation then null;end;
 begin perform public.register_conversion_first_profile(c,'bad','1990-01-15','12:00',false,'male','solar',false,r||'{"representativeTime":"12:30"}');raise exception 'extra field accepted';exception when check_violation then null;end;
 begin perform public.register_conversion_first_profile(c,'bad','1990-01-15','12:00',false,'male','solar',false,r-'originalDate');raise exception 'missing original accepted';exception when check_violation then null;end;
 begin update public.profiles set birth_date='1990-01-16' where id=p;raise exception 'legacy range edit accepted';exception when raise_exception then if sqlerrm<>'CONVERSION_BIRTH_PROVENANCE_EDIT_REQUIRED' then raise;end if;end;
 begin update public.profiles set conversion_birth_provenance=null where id=q;raise exception 'original lost';exception when raise_exception then if sqlerrm<>'CONVERSION_BIRTH_PROVENANCE_EDIT_REQUIRED' then raise;end if;end;
 update public.profiles set label='range renamed' where id=p;
 if not exists(select 1 from public.profiles where id=p and label='range renamed' and conversion_birth_provenance=r) then raise exception 'ordinary label edit failed';end if;
 if exists(select 1 from public.profiles where user_id=c) or exists(select 1 from public.active_profiles where user_id=c) then raise exception 'invalid input partially saved';end if;
 if not exists(select 1 from public.profiles where label='exact' and conversion_birth_provenance is null) then raise exception 'legacy row shape changed';end if;
end $$;
reset role;
rollback;
\echo PASS first-profile SQL fixture: exact, unknown, duplicate, closed account, existing profile, rollback, privileges, range/original provenance and legacy edit protection
