-- BEGIN; run fixture setup; install exact retention and subject erasure SQL; run assertions; ROLLBACK.
-- Stale in-flight fixture; prepare before adding retention triggers.
do $$
declare a constant text:='17841436588126954'; m constant text:='99000000000000003'; p constant text:='99000000000000002';
begin
 if exists(select 1 from social_automation.ig_dm_live_campaigns) then raise exception 'EMPTY_REQUIRED'; end if;
 insert into social_automation.ig_dm_live_campaigns(account_id,media_id,job_id,artifact_sha256,product_id,keyword,approved_at,published_at,provider_publication_evidence,active)
 values(a,m,'synthetic-old-inflight','b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329','money-saving-discipline','돈',now()-interval '10 days',now()-interval '9 days','SYNTHETIC_ONLY',false);
 insert into social_automation.ig_dm_live_claims(account_id,media_id,person_id,comment_id,stage,outcome,claimed_at,code_sha256) values(a,m,p,'99000000000000004','first','claimed',now()-interval '8 days',repeat('a',64)),(a,m,'99000000000000005','99000000000000006','first','uncertain',now()-interval '8 days',repeat('b',64));
end $$;
-- INSERT EXACT db-public-retention.sql AND db-public-subject-erasure.sql HERE
do $$ begin
 perform social_automation.ig_dm_live_retention_cleanup();
 if (select count(*) from social_automation.ig_dm_live_claims where outcome='claimed')<>1 then raise exception 'UNRECONCILED_CLAIM_ERASED'; end if;
 if exists(select 1 from social_automation.ig_dm_live_claims where outcome='uncertain') then raise exception 'RECONCILED_CLAIM_NOT_ERASED'; end if;
end $$;