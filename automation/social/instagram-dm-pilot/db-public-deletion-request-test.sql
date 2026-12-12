-- Empty staging, rollback only. No auth account, support ticket, notification, or customer creation.
do $$
declare a constant text:='17841436588126954'; p constant text:='99000000000000002'; t timestamptz:=clock_timestamp();
begin
 if social_automation.ig_dm_live_deletion_operator('issue',null,null,null) is not null then raise exception 'UNAUTHENTICATED_ISSUE'; end if;
 if social_automation.ig_dm_live_deletion_operator('execute',null,null,null) is not null then raise exception 'UNAUTHENTICATED_EXECUTE'; end if;
 if social_automation.ig_dm_live_deletion_operator('status',null,null,null) is not null then raise exception 'UNAUTHENTICATED_STATUS'; end if;
 if social_automation.ig_dm_live_deletion_operator('unknown',null,null,null) is not null then raise exception 'UNKNOWN_ACTION'; end if;
 if social_automation.ig_dm_live_deletion_capture(a,p,repeat('a',64),t) then raise exception 'UNKNOWN_PROOF'; end if;
 if social_automation.ig_dm_live_deletion_capture(a,p,repeat('a',64),t-interval '6 minutes') then raise exception 'STALE_PROOF'; end if;
 if social_automation.ig_dm_live_deletion_capture(a,a,repeat('a',64),t) then raise exception 'SELF_PROOF'; end if;
 if social_automation.ig_dm_live_deletion_capture(p,a,repeat('a',64),t) then raise exception 'WRONG_ACCOUNT'; end if;
 if social_automation.ig_dm_live_deletion_expire() is distinct from '{"expired":0,"removed":0}'::jsonb then raise exception 'EMPTY_EXPIRY'; end if;
 if exists(select 1 from social_automation.ig_dm_live_deletion_requests) or exists(select 1 from social_automation.ig_dm_live_suppression) then raise exception 'UNEXPECTED_WRITE'; end if;
 if not (select relrowsecurity from pg_class where oid='social_automation.ig_dm_live_deletion_requests'::regclass) then raise exception 'RLS_MISSING'; end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) as role_name cross join unnest(array['social_automation.ig_dm_live_deletion_operator(text,uuid,uuid,uuid)','social_automation.ig_dm_live_deletion_capture(text,text,text,timestamptz)','social_automation.ig_dm_live_deletion_expire()']) as proc where has_function_privilege(role_name,proc,'execute')) then raise exception 'EXPOSED_RPC'; end if;
end $$;
select 'V3_DELETION_LOCKED_NEGATIVE_ROLLBACK_PASSED' result;
