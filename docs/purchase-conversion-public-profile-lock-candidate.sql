-- Candidate only; no production migration or change to existing first-profile RPC.
-- Coordinate existing profile INSERT writers with the lifecycle row already
-- locked by register_conversion_first_profile. No row updates or new grants.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
lock table public.profiles in share row exclusive mode nowait;
do $preflight$
begin
 if to_regprocedure('public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean)') is null
 or not has_table_privilege('service_role','public.account_lifecycles','SELECT')
 or not has_table_privilege('service_role','public.account_lifecycles','UPDATE')
 or has_table_privilege('authenticated','public.profiles','INSERT')
 or has_table_privilege('anon','public.profiles','INSERT')
 then raise exception 'PUBLIC_PROFILE_LOCK_PRECONDITION_FAILED';end if;
end $preflight$;
create function public.lock_conversion_profile_insert_account() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v_status text;
begin
 -- Do not wait while a legacy guest transfer may already hold a guest row
 -- needed by account closure. NOWAIT aborts the contender (SQLSTATE 55P03)
 -- instead of introducing an opposite-order blocking edge.
 -- Existing accounts without a lifecycle row retain legacy behavior.
 select status into v_status from public.account_lifecycles where user_id=new.user_id
 order by generation desc limit 1 for update nowait;
 if found and v_status is distinct from 'ACTIVE' then
  raise exception 'PROFILE_INSERT_ACCOUNT_INACTIVE';
 end if;
 return new;
end $$;
revoke all on function public.lock_conversion_profile_insert_account() from public,anon,authenticated,service_role;
grant execute on function public.lock_conversion_profile_insert_account() to service_role;
create trigger lock_conversion_profile_insert_account before insert on public.profiles
 for each row execute function public.lock_conversion_profile_insert_account();
commit;
-- Do not install until all existing profile creation paths and lock ordering
-- (including guest transfer and account closure) are reviewed and tested.
-- Contention is a retryable failed INSERT, never an automatic retry or partial
-- profile/guest transfer. Inactive lifecycle rejects new profile INSERTs.
-- Candidate rollback: drop trigger, then function; never drop existing RPC.
