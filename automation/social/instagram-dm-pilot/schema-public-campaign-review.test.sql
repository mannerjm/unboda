-- Execute only in a transaction with schema-public-campaign-review.sql, then ROLLBACK.
-- All numeric IDs / hashes are synthetic; zero Meta calls, zero production changes.
do $$
begin
 if has_table_privilege('anon','public.ig_dm_public_delivery','select') or has_table_privilege('authenticated','public.ig_dm_public_delivery','select') or
    has_table_privilege('anon','public.ig_dm_public_opt_out','insert') or has_table_privilege('authenticated','public.ig_dm_public_campaign','insert') or
    has_function_privilege('anon','public.ig_dm_public_claim(text,text,text,text,text,text,timestamptz,text)','execute') or
    has_function_privilege('authenticated','public.ig_dm_public_finish(text,text,text,text,text,text,timestamptz,text,boolean)','execute') or
    has_column_privilege('service_role','public.ig_dm_public_campaign','active','insert') or
    has_column_privilege('service_role','public.ig_dm_public_campaign','active','update') or
    has_column_privilege('service_role','public.ig_dm_public_control','enabled','update') or
    exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('ig_dm_public_control','ig_dm_public_campaign','ig_dm_public_delivery','ig_dm_public_opt_out') and not c.relrowsecurity)
 then raise exception 'ACL_OR_RLS_LEAK';end if;
 if (select enabled or review_approved or hash_key_id is not null from public.ig_dm_public_control where singleton) then raise exception 'CONTROL_NOT_DEFAULT_OFF';end if;
end $$;
insert into public.ig_dm_public_campaign(account_id,media_id,job_id,artifact_sha256,product_id,keyword,landing_path,approved_at,published_at,verified_at)
values
('17841436588126954','900001','synthetic_job1',repeat('a',64),'money-saving-discipline','재물운','/paid-analysis/money-saving-discipline',clock_timestamp()-interval '2 hours',clock_timestamp()-interval '1 hour',clock_timestamp()-interval '30 minutes'),
('17841436588126954','900002','synthetic_job2',repeat('b',64),'money-contract-commitment','계약운','/paid-analysis/money-contract-commitment',clock_timestamp()-interval '2 hours',clock_timestamp()-interval '1 hour',clock_timestamp()-interval '30 minutes'),
('17841436588126954','900003','synthetic_job3',repeat('c',64),'money-saving-discipline','재물운','/paid-analysis/money-saving-discipline',clock_timestamp()-interval '2 hours',clock_timestamp()-interval '1 hour',clock_timestamp()-interval '30 minutes');
set local role service_role;
do $$
begin
 if public.ig_dm_public_claim('first','17841436588126954','900011','900001',repeat('1',64),repeat('a',64),clock_timestamp(),repeat('e',64))
 then raise exception 'DISABLED_BYPASS';end if;
 if public.ig_dm_public_opt_out_record('17841436588126954',array[repeat('1',64)],repeat('e',64)) then raise exception 'UNPINNED_KEY_ACCEPTED';end if;
end $$;
reset role;
-- Test-only activation within the uncommitted transaction. Never use in production.
update public.ig_dm_public_control set enabled=true,review_approved=true,hash_key_id=repeat('e',64);
update public.ig_dm_public_campaign set active=true where media_id in ('900001','900002');
set local role service_role;
do $$
declare a text:='17841436588126954'; h text:=repeat('1',64); h2 text:=repeat('2',64); c text:=repeat('a',64); k text:=repeat('e',64); t timestamptz;
begin
 t:=clock_timestamp();
 if public.ig_dm_public_claim('first',a,'900011','900003',h,c,t,k) then raise exception 'INACTIVE_CAMPAIGN';end if;
 if public.ig_dm_public_claim('first',a,'900011','900001',h,c,t,repeat('f',64)) then raise exception 'WRONG_KEY';end if;
 if public.ig_dm_public_claim('first',a,'900011','900001',h,c,t-interval '6 minutes',k) then raise exception 'STALE_EVENT';end if;
 if public.ig_dm_public_claim('first','900099','900011','900001',h,c,t,k) then raise exception 'FOREIGN_ACCOUNT';end if;
 if not public.ig_dm_public_claim('first',a,'900011','900001',h,c,t,k) then raise exception 'FIRST_DENIED';end if;
 if not public.ig_dm_public_can_send('first',a,'900011','900001',h,c,t,k) then raise exception 'CLAIM_NOT_SENDABLE';end if;
 if public.ig_dm_public_claim('first',a,'900011','900001',h,c,t,k) then raise exception 'DUP_COMMENT';end if;
 if public.ig_dm_public_claim('first',a,'900012','900002',h,c,t,k) then raise exception 'RECIPIENT_RATE';end if;
 if public.ig_dm_public_claim('link',a,'900011','900001',h,c,t,k) then raise exception 'LINK_BEFORE_FIRST_CONFIRM';end if;
 if not public.ig_dm_public_finish('first',a,'900011','900001',h,c,t,k,true) then raise exception 'FIRST_FINISH';end if;
 t:=clock_timestamp();
 if public.ig_dm_public_claim('link',a,'900011','900001',h2,c,t,k) then raise exception 'WRONG_RECIPIENT';end if;
 if public.ig_dm_public_claim('link',a,'900011','900001',h,repeat('b',64),t,k) then raise exception 'WRONG_CODE';end if;
 if not public.ig_dm_public_claim('link',a,'900011','900001',h,c,t,k) then raise exception 'LINK_DENIED';end if;
 if not public.ig_dm_public_can_send('link',a,'900011','900001',h,c,t,k) then raise exception 'LINK_NOT_SENDABLE';end if;
 if not public.ig_dm_public_finish('link',a,'900011','900001',h,c,t,k,true) then raise exception 'LINK_FINISH';end if;
 if public.ig_dm_public_claim('link',a,'900011','900001',h,c,t,k) then raise exception 'DUP_LINK';end if;
 if public.ig_dm_public_claim('first',a,'900021','900002',h2,c,t,k) then raise exception 'HOUR_CAP';end if;
end $$;
reset role;
update public.ig_dm_public_control set hour_budget=6,day_budget=6;
set local role service_role;
do $$
declare a text:='17841436588126954'; h2 text:=repeat('2',64); h3 text:=repeat('3',64); h4 text:=repeat('4',64); c text:=repeat('b',64); k text:=repeat('e',64); t timestamptz:=clock_timestamp();
begin
 if not public.ig_dm_public_claim('first',a,'900021','900002',h2,c,t,k) then raise exception 'FIRST2_DENIED';end if;
 if not public.ig_dm_public_opt_out_record(a,array[h2,h3],k) then raise exception 'OPTOUT_DENIED';end if;
 if not public.ig_dm_public_opt_out_record(a,array[h2,h3],k) then raise exception 'OPTOUT_REPLAY_DENIED';end if;
 if public.ig_dm_public_can_send('first',a,'900021','900002',h2,c,t,k) then raise exception 'OPTOUT_BYPASS';end if;
 if not public.ig_dm_public_finish('first',a,'900021','900002',h2,c,t,k,false) then raise exception 'UNCERTAIN_FINISH';end if;
 if public.ig_dm_public_claim('link',a,'900021','900002',h2,c,t,k) then raise exception 'UNCERTAIN_RETRY';end if;
 if public.ig_dm_public_claim('first',a,'900031','900002',h3,c,t,k) then raise exception 'FUTURE_OPTOUT_BYPASS';end if;
 if not public.ig_dm_public_claim('first',a,'900041','900002',h4,c,t,k) then raise exception 'FIRST4_DENIED';end if;
end $$;
reset role;
update public.ig_dm_public_control set enabled=false;
set local role service_role;
do $$
declare a text:='17841436588126954'; h text:=repeat('4',64); c text:=repeat('b',64); k text:=repeat('e',64); t timestamptz:=clock_timestamp();
begin
 if public.ig_dm_public_can_send('first',a,'900041','900002',h,c,t,k) then raise exception 'KILL_SWITCH_BYPASS';end if;
 if not public.ig_dm_public_finish('first',a,'900041','900002',h,c,t,k,false) then raise exception 'FINISH_AFTER_STOP';end if;
 if not public.ig_dm_public_opt_out_record(a,array[repeat('5',64)],k) then raise exception 'OPTOUT_WHILE_STOPPED';end if;
 if public.ig_dm_public_opt_out_record(a,array[repeat('6',64)],repeat('f',64)) then raise exception 'WRONG_KEY_OPTOUT';end if;
end $$;
reset role;
-- Verify bounded expiry on fixture only, without deleting the suppression records.
update public.ig_dm_public_delivery set created_at=clock_timestamp()-interval '8 days' where comment_id='900021';
delete from public.ig_dm_public_delivery where created_at<clock_timestamp()-interval '7 days';
do $$
begin
 if exists(select 1 from public.ig_dm_public_delivery where comment_id='900021') or not exists(select 1 from public.ig_dm_public_opt_out where recipient_hash=repeat('2',64)) then raise exception 'RETENTION_OR_SUPPRESSION_FAILURE';end if;
end $$;

-- The schedule exists only in this rollback-only candidate transaction.
do $$
begin
 if not exists(select 1 from cron.job where jobname='unboda_ig_dm_public_delivery_expiry_v1'
   and active and schedule='*/5 * * * *' and command like '%delete from public.ig_dm_public_delivery%')
 then raise exception 'EXPIRY_JOB_UNVERIFIED';end if;
 begin
  update public.ig_dm_public_control set hash_key_id=repeat('f',64);
  raise exception 'UNSAFE_KEY_ROTATION_ALLOWED';
 exception when check_violation then null;
 end;
 if not exists(select 1 from public.ig_dm_public_control where hash_key_id=repeat('e',64)) then raise exception 'KEY_NOT_PRESERVED';end if;
end $$;

-- New teacher receipt ledger is empty and read-only even to the service role.
do $$
begin
 if has_table_privilege('anon','public.ig_dm_public_teacher_receipt','select') or
 has_table_privilege('authenticated','public.ig_dm_public_teacher_receipt','select') or
 has_table_privilege('service_role','public.ig_dm_public_teacher_receipt','insert') or
 has_table_privilege('service_role','public.ig_dm_public_teacher_receipt','update') or
 has_table_privilege('service_role','public.ig_dm_public_teacher_receipt','delete') or
 not (select relrowsecurity from pg_class where oid='public.ig_dm_public_teacher_receipt'::regclass) or
 exists(select 1 from public.ig_dm_public_teacher_receipt) then raise exception 'TEACHER_LEDGER_ACCESS_OR_NOT_EMPTY'; end if;
end $$;
set local role service_role;
do $$
begin
 begin
  insert into public.ig_dm_public_campaign(account_id,media_id,job_id,artifact_sha256,product_id,keyword,landing_path,campaign_kind,approved_at,published_at,verified_at)
  values('17841436588126954','910001',repeat('9',64),repeat('d',64),'wealth','돈','/paid-analysis/wealth','teacher',clock_timestamp()-interval '2 hours',clock_timestamp()-interval '1 hour',clock_timestamp());
  raise exception 'UNVERIFIED_TEACHER_RECEIPT_ACCEPTED';
 exception when check_violation then null;
 end;
end $$;
reset role;
-- Operator-only synthetic receipt in transaction; public campaign remains inactive.
insert into public.ig_dm_public_teacher_receipt(job_id,account_id,brand_id,state,artifact_sha256,metricool_post_id,product_id,teacher,keyword,landing_path,media_ref_sha256,caption_sha256,approved_at,scheduled_at,scheduled_verified_at,source_verified,quality_passed,owner_approved,rights_verified,publication_authorized,source_claim_confirmed,slot_claim_confirmed)
values(repeat('9',64),'17841436588126954','7377653','VERIFIED_SCHEDULE_READBACK',repeat('d',64),'999001','wealth','금운','돈','/paid-analysis/wealth',repeat('e',64),repeat('f',64),now()-interval '2 hours',now()-interval '1 hour',now()-interval '90 minutes',true,true,true,true,true,true,true),
(repeat('8',64),'17841436588126954','7377653','VERIFIED_SCHEDULE_READBACK',repeat('7',64),'999002','compatibility-family-other','화담','관계','/special-analysis/compatibility/guide/other-family',repeat('e',64),repeat('f',64),now()-interval '2 hours',now()-interval '1 hour',now()-interval '90 minutes',true,true,true,true,true,true,true);
set local role service_role;
insert into public.ig_dm_public_campaign(account_id,media_id,job_id,artifact_sha256,product_id,keyword,landing_path,campaign_kind,approved_at,published_at,verified_at)
values('17841436588126954','910001',repeat('9',64),repeat('d',64),'wealth','돈','/paid-analysis/wealth','teacher',now()-interval '2 hours',now()-interval '1 hour',now()),
('17841436588126954','910002',repeat('8',64),repeat('7',64),'compatibility-family-other','관계','/special-analysis/compatibility/guide/other-family','teacher',now()-interval '2 hours',now()-interval '1 hour',now());
do $$
begin
 if (select count(*) from public.ig_dm_public_campaign where campaign_kind='teacher' and not active)<>2 then raise exception 'TEACHER_BINDING_NOT_INACTIVE';end if;
end $$;
reset role;
