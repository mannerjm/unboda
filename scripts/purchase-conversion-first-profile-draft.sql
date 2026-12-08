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
