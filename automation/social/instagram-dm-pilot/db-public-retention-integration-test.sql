-- New integrated entry point only. No customer, auth, support or mail fixture.
do $$
declare t timestamptz:=clock_timestamp(); r jsonb;
begin
 if exists(select 1 from social_automation.ig_dm_live_campaigns) or exists(select 1 from social_automation.ig_dm_live_claims) or exists(select 1 from social_automation.ig_dm_live_suppression) or exists(select 1 from social_automation.ig_dm_live_deletion_requests) or exists(select 1 from social_automation.ig_dm_live_guest_intake_receipts) then raise exception 'EMPTY_STAGING_REQUIRED'; end if;
 if position('ig_dm_live_guest_intake_receipts' in pg_get_functiondef('social_automation.ig_dm_live_deletion_authorize(uuid,uuid,uuid)'::regprocedure))=0 or position('ig_dm_live_guest_intake_receipts' in pg_get_functiondef('social_automation.ig_dm_live_deletion_capture(text,text,text,timestamptz)'::regprocedure))=0 then raise exception 'INTAKE_SCOPE_NOT_BOUND'; end if;
 insert into social_automation.ig_dm_live_erased_budget(account_id,category,bucket_end,attempts) values('17841436588126954','dm',t-interval '25 hours',1),('17841436588126954','dm',t-interval '2 hours',2);
 r:=social_automation.ig_dm_live_retention_cleanup();
 if r is distinct from '{"campaignsRetired":0,"claimsErased":0,"deletionRequests":{"expired":0,"removed":0},"guestReceiptsRemoved":0}'::jsonb then raise exception 'INTEGRATION_RESULT'; end if;
 if (select count(*) from social_automation.ig_dm_live_erased_budget)<>1 or (select sum(attempts) from social_automation.ig_dm_live_erased_budget)<>2 then raise exception 'AGGREGATE_CLEANUP'; end if;
 if social_automation.ig_dm_live_retention_cleanup() is distinct from r then raise exception 'NON_IDEMPOTENT_CLEANUP'; end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) as role_name cross join unnest(array['social_automation.ig_dm_live_retention_cleanup()','social_automation.ig_dm_live_deletion_authorize(uuid,uuid,uuid)','social_automation.ig_dm_live_deletion_capture(text,text,text,timestamptz)']) as proc where has_function_privilege(role_name,proc,'execute')) then raise exception 'EXPOSED_INTEGRATION'; end if;
end $$;
