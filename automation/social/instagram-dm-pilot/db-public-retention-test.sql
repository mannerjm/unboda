-- Execute: BEGIN; fixture setup; db-public-retention.sql; assertions; ROLLBACK.
-- This test is split at the marker; never execute against production.
-- Run only inside an explicit rollback transaction on empty staging.
do $$ begin
 if exists(select 1 from social_automation.ig_dm_live_campaigns) or exists(select 1 from social_automation.ig_dm_live_claims) or exists(select 1 from social_automation.ig_dm_live_suppression) then raise exception 'REQUIRES_EMPTY_STAGING'; end if;
end $$;
insert into social_automation.ig_dm_live_campaigns(account_id,media_id,job_id,artifact_sha256,product_id,keyword,approved_at,published_at,provider_publication_evidence,active,meta_access_verified_until,meta_access_evidence,privacy_reviewed,owner_approved,rights_approved,voice_approved,public_reply_access_verified)
values('17841436588126954','99000000000000003','synthetic-retention-only','b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329','money-saving-discipline','돈',now()-interval '10 days',now()-interval '9 days','SYNTHETIC_FIXTURE_NOT_REAL_PUBLICATION',true,now()+interval '1 day','SYNTHETIC_ONLY',true,true,true,true,true);
insert into social_automation.ig_dm_live_claims(account_id,media_id,person_id,comment_id,stage,outcome,claimed_at,confirmed_at,provider_message_id,code_sha256)
values
('17841436588126954','99000000000000003','99000000000000002','99000000000000004','first','confirmed',now()-interval '9 days',now()-interval '8 days','synthetic-message',repeat('a',64)),
('17841436588126954','99000000000000003','99000000000000005','99000000000000006','first','uncertain',now()-interval '8 days',null,null,repeat('b',64)),
('17841436588126954','99000000000000003','99000000000000007','99000000000000008','first','confirmed',now()-interval '8 days',now()-interval '1 day','synthetic-recent',repeat('c',64));
insert into social_automation.ig_dm_live_suppression(account_id,person_id) values('17841436588126954','99000000000000002');

-- INSERT EXACT db-public-retention.sql HERE BEFORE ASSERTIONS
do $$
declare r jsonb; e jsonb; p jsonb; q jsonb; blocked boolean:=false;
begin
 e:=jsonb_build_object('kind','comment','accountId','17841436588126954','personId','99000000000000009','mediaId','99000000000000003','commentId','99000000000000010','text','돈','eventAt',to_char((clock_timestamp()-interval '1 second') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'isTopLevel',true,'signatureVerified',true,'officialEventVerified',true);
 p:=jsonb_build_object('accountId','17841436588126954','personId','99000000000000009','mediaId','99000000000000003','commentId','99000000000000010','productId','money-saving-discipline');
 q:=jsonb_build_object('stage','first','event',e,'plan',p,'codeSha256',repeat('d',64));
 if social_automation.ig_dm_live_op('claim',q) is not null then raise exception 'EXPIRED_CLAIM_BEFORE_CLEANUP'; end if;
 r:=social_automation.ig_dm_live_retention_cleanup();
 if r is distinct from '{"campaignsRetired":1,"claimsErased":2}'::jsonb then raise exception 'CLEANUP_COUNTS %',r; end if;
 if (select count(*) from social_automation.ig_dm_live_claims)<>1 or not exists(select 1 from social_automation.ig_dm_live_claims where provider_message_id='synthetic-recent') then raise exception 'RECENT_CONFIRMATION_ERASED'; end if;
 if (select count(*) from social_automation.ig_dm_live_suppression)<>1 then raise exception 'SUPPRESSION_ERASED'; end if;
 if social_automation.ig_dm_live_op('claim',q) is not null then raise exception 'REPLAY_AFTER_CLEANUP'; end if;
 if social_automation.ig_dm_live_op('claim',jsonb_set(jsonb_set(jsonb_set(jsonb_set(q,'{event,personId}','"99000000000000005"'),'{event,commentId}','"99000000000000006"'),'{plan,personId}','"99000000000000005"'),'{plan,commentId}','"99000000000000006"')) is not null then raise exception 'EXACT_ERASED_UNCERTAIN_REPLAY'; end if;

 begin
  update social_automation.ig_dm_live_campaigns set active=true;
 exception when raise_exception then
  if sqlerrm<>'IG_DM_CAMPAIGN_EXPIRED' then raise; end if; blocked:=true;
 end;
 if not blocked then raise exception 'REACTIVATION_ALLOWED'; end if;
 blocked:=false;
 begin
  update social_automation.ig_dm_live_campaigns set published_at=clock_timestamp();
 exception when raise_exception then
  if sqlerrm<>'IG_DM_CAMPAIGN_IDENTITY_IMMUTABLE' then raise; end if; blocked:=true;
 end;
 if not blocked then raise exception 'PUBLISHED_AT_REWRITE_ALLOWED'; end if;
 if social_automation.ig_dm_live_retention_cleanup() is distinct from '{"campaignsRetired":0,"claimsErased":0}'::jsonb then raise exception 'CLEANUP_NOT_IDEMPOTENT'; end if;
 if has_function_privilege('anon','social_automation.ig_dm_live_retention_cleanup()','execute') or has_function_privilege('authenticated','social_automation.ig_dm_live_retention_cleanup()','execute') or has_function_privilege('service_role','social_automation.ig_dm_live_retention_cleanup()','execute') then raise exception 'EXPOSED_CLEANUP'; end if;
end $$;
