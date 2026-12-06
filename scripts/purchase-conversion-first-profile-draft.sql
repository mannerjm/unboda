-- Candidate only. DO NOT add to automatic migrations or apply to production
-- until transactional/concurrent tests, recovery and access review pass.
-- The first named TEST account is the only intended caller via verified server action.
-- No table-wide lock, no new table, no updates of existing profiles or active rows.
-- Nullable metadata on the existing profile, not a duplicate profile table.
-- No backfill; old rows and eight-argument registration keep their old shape.
-- Do not use this candidate to create range profiles before all consumers
-- understand range precision and the versioned purchase snapshot is ready.
alter table public.profiles add column conversion_birth_provenance jsonb;
alter table public.profiles add constraint conversion_birth_provenance_valid check (
 conversion_birth_provenance is null or coalesce((
  jsonb_typeof(conversion_birth_provenance)='object'
  and conversion_birth_provenance->'version'='1'::jsonb
  and conversion_birth_provenance->>'precision' in ('range','exact','unknown')
  and conversion_birth_provenance->>'representation' in ('as-entered','confirmed-solar')
  and jsonb_typeof(conversion_birth_provenance->'originalDate')='string'
  and conversion_birth_provenance->>'originalDate' ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|30|31)$'
  and conversion_birth_provenance->>'originalCalendar' in ('solar','lunar')
  and jsonb_typeof(conversion_birth_provenance->'originalLeap')='boolean'
  and conversion_birth_provenance->>'calculationDate'=to_char(birth_date,'YYYY-MM-DD')
  and conversion_birth_provenance->>'calculationCalendar'=calendar_type
  and conversion_birth_provenance->'calculationLeap'=to_jsonb(is_leap_month)
  and (
   (conversion_birth_provenance->>'representation'='as-entered'
    and conversion_birth_provenance->>'originalDate'=to_char(birth_date,'YYYY-MM-DD')
    and conversion_birth_provenance->>'originalCalendar'=calendar_type
    and conversion_birth_provenance->'originalLeap'=to_jsonb(is_leap_month))
   or (conversion_birth_provenance->>'representation'='confirmed-solar'
    and conversion_birth_provenance->>'originalCalendar'='lunar'
    and calendar_type='solar' and not is_leap_month)
  )
  and (
   (conversion_birth_provenance->>'precision'='range'
    and birth_time_known is false and birth_time=time '12:00'
    and (conversion_birth_provenance - array['version','representation','originalDate','originalCalendar','originalLeap','calculationDate','calculationCalendar','calculationLeap','precision','rangeId','startMinute','endMinute'])='{}'::jsonb
    and jsonb_build_array(conversion_birth_provenance->'startMinute',conversion_birth_provenance->'endMinute')=
      case conversion_birth_provenance->>'rangeId'
       when 'early-zi' then '[0,90]'::jsonb when 'chou' then '[91,210]'::jsonb
       when 'yin' then '[211,330]'::jsonb when 'mao' then '[331,450]'::jsonb
       when 'chen' then '[451,570]'::jsonb when 'si' then '[571,690]'::jsonb
       when 'wu' then '[691,810]'::jsonb when 'wei' then '[811,930]'::jsonb
       when 'shen' then '[931,1050]'::jsonb when 'you' then '[1051,1170]'::jsonb
       when 'xu' then '[1171,1290]'::jsonb when 'hai' then '[1291,1410]'::jsonb
       when 'late-zi' then '[1411,1439]'::jsonb else null end)
   or (conversion_birth_provenance->>'precision' in ('exact','unknown')
    and conversion_birth_provenance->>'representation'='confirmed-solar'
    and (conversion_birth_provenance - array['version','representation','originalDate','originalCalendar','originalLeap','calculationDate','calculationCalendar','calculationLeap','precision'])='{}'::jsonb
    and ((conversion_birth_provenance->>'precision'='exact' and birth_time_known is true)
     or (conversion_birth_provenance->>'precision'='unknown' and birth_time_known is false and birth_time=time '12:00')))
  )
 ),false)
);
-- A legacy writer cannot clear/change a preserved original or change its
-- calculation identity. A later precision-aware edit transaction must
-- intentionally replace this guard, with regression tests before release.
create function public.protect_conversion_birth_provenance() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.conversion_birth_provenance is not null and
   (new.conversion_birth_provenance is distinct from old.conversion_birth_provenance
    or new.birth_date is distinct from old.birth_date
    or new.birth_time is distinct from old.birth_time
    or new.birth_time_known is distinct from old.birth_time_known
    or new.calendar_type is distinct from old.calendar_type
    or new.is_leap_month is distinct from old.is_leap_month
    or new.gender is distinct from old.gender
    or new.user_id is distinct from old.user_id)
 then raise exception 'CONVERSION_BIRTH_PROVENANCE_EDIT_REQUIRED';end if;
 if old.conversion_birth_provenance is null and new.conversion_birth_provenance is not null
 then raise exception 'CONVERSION_BIRTH_PROVENANCE_EDIT_REQUIRED';end if;
 return new;
end $$;
revoke all on function public.protect_conversion_birth_provenance() from public,anon,authenticated;
grant execute on function public.protect_conversion_birth_provenance() to service_role;
create trigger protect_conversion_birth_provenance before update on public.profiles for each row execute function public.protect_conversion_birth_provenance();

create function public.register_conversion_first_profile(
 p_user uuid,p_label text,p_date date,p_time time,p_known boolean,
 p_gender text,p_calendar text,p_leap boolean,p_provenance jsonb default null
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
 insert into public.profiles(user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month,conversion_birth_provenance)
 values(p_user,btrim(p_label),'self',p_date,p_time,p_known,p_gender,p_calendar,p_leap,p_provenance)
 returning id into v_profile;
 -- No upsert: if another writer has selected a profile, the transaction
 -- fails and the preceding insert rolls back. Existing unique self index
 -- also rejects concurrent duplicate self creation.
 insert into public.active_profiles(user_id,profile_id) values(p_user,v_profile);
 return v_profile;
end $fn$;
revoke all on function public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean,jsonb) to service_role;
