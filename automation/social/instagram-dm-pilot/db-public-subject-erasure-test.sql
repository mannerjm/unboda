-- Synthetic empty staging, rollback only; no Graph calls.
do $$
declare a constant text:='17841436588126954'; p constant text:='99000000000000002'; other constant text:='99000000000000005'; m constant text:='99000000000000003'; c constant text:='99000000000000004'; t timestamptz:=clock_timestamp(); e jsonb; plan jsonb; q jsonb; v jsonb; id text; x jsonb;
begin
 if exists(select 1 from social_automation.ig_dm_live_campaigns) or exists(select 1 from social_automation.ig_dm_live_claims) or exists(select 1 from social_automation.ig_dm_live_suppression) then raise exception 'EMPTY_FIXTURES_REQUIRED'; end if;
 insert into social_automation.ig_dm_live_campaigns(account_id,media_id,job_id,artifact_sha256,product_id,keyword,approved_at,published_at,provider_publication_evidence,active,meta_access_verified_until,meta_access_evidence,privacy_reviewed,owner_approved,rights_approved,voice_approved,public_reply_access_verified)
 values(a,m,'synthetic-erasure','b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329','money-saving-discipline','돈',t-interval '2 hours',t-interval '1 hour','SYNTHETIC_FIXTURE_ONLY',true,t+interval '1 hour','SYNTHETIC',true,true,true,true,true);
 e:=jsonb_build_object('kind','comment','accountId',a,'personId',p,'mediaId',m,'commentId',c,'text','돈','eventAt',to_char((t-interval '1 second') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'isTopLevel',true,'signatureVerified',true,'officialEventVerified',true);
 plan:=jsonb_build_object('accountId',a,'personId',p,'mediaId',m,'commentId',c,'productId','money-saving-discipline');
 q:=jsonb_build_object('stage','first','event',e,'plan',plan,'codeSha256',repeat('a',64));
 v:=social_automation.ig_dm_live_op('claim',q); id:=v->>'claimId';
 if id is null then raise exception 'INITIAL_CLAIM'; end if;
 x:=social_automation.ig_dm_live_erase_subject(a,p);
 if x->>'state' is distinct from 'PENDING_INFLIGHT_RECONCILIATION' then raise exception 'PENDING_NOT_PROTECTED'; end if;
 if social_automation.ig_dm_live_op('claim',q) is not null then raise exception 'REPLAY_PENDING'; end if;
 if social_automation.ig_dm_live_op('context',jsonb_build_object('event',e))->>'recipientOptedOut' is distinct from 'true' then raise exception 'SUPPRESSION_NOT_VISIBLE'; end if;
 if social_automation.ig_dm_live_op('finish',jsonb_build_object('claimId',id,'stage','first','confirmed',false)) is distinct from 'true'::jsonb then raise exception 'RECONCILE_UNCERTAIN'; end if;
 insert into social_automation.ig_dm_live_claims(account_id,media_id,person_id,comment_id,stage,outcome,code_sha256) values(a,m,other,'99000000000000006','first','uncertain',repeat('b',64));
 x:=social_automation.ig_dm_live_erase_subject(a,p);
 if x is distinct from '{"state":"ERASED_WITH_SUPPRESSION_TOKEN","erased":1}'::jsonb then raise exception 'ERASE_COUNTS'; end if;
 if exists(select 1 from social_automation.ig_dm_live_claims where person_id=p) or not exists(select 1 from social_automation.ig_dm_live_claims where person_id=other) then raise exception 'SUBJECT_ISOLATION'; end if;
 if (select sum(attempts) from social_automation.ig_dm_live_erased_budget)<>1 then raise exception 'BUDGET_LOST'; end if;
 if social_automation.ig_dm_live_erase_subject(a,p)->>'erased' is distinct from '0' then raise exception 'NOT_IDEMPOTENT'; end if;
 if social_automation.ig_dm_live_op('claim',q) is not null then raise exception 'REPLAY_AFTER_ERASURE'; end if;
 if social_automation.ig_dm_live_op('claim',jsonb_set(jsonb_set(q,'{event,commentId}','"99000000000000007"'),'{plan,commentId}','"99000000000000007"')) is not null then raise exception 'NEW_COMMENT_RECONTACT'; end if;
 if (select count(*) from social_automation.ig_dm_live_suppression where subject_token=social_automation.ig_dm_live_subject_token(a,p))<>1 then raise exception 'TOKEN_MISSING'; end if;
 if social_automation.ig_dm_live_subject_token(a,p)=social_automation.ig_dm_live_subject_token(a,other) then raise exception 'TOKEN_COLLISION'; end if;
 if social_automation.ig_dm_live_op('suppress',jsonb_build_object('accountId',a,'personId',other,'eventId','synthetic-stop')) is distinct from 'true'::jsonb then raise exception 'STOP_FAILED'; end if;
 -- Count erased attempts against account limits even when the person row is gone.
 update social_automation.ig_dm_live_erased_budget set attempts=9;
 q:=jsonb_set(jsonb_set(jsonb_set(jsonb_set(q,'{event,personId}','"99000000000000008"'),'{plan,personId}','"99000000000000008"'),'{event,commentId}','"99000000000000009"'),'{plan,commentId}','"99000000000000009"');
 if social_automation.ig_dm_live_op('claim',q) is not null then raise exception 'ACCOUNT_BUDGET_BYPASS'; end if;
 update social_automation.ig_dm_live_erased_budget set bucket_end=t-interval '25 hours';
 perform social_automation.ig_dm_live_retention_cleanup();
 if exists(select 1 from social_automation.ig_dm_live_erased_budget) then raise exception 'BUDGET_NOT_PRUNED'; end if;
 if has_function_privilege('anon','social_automation.ig_dm_live_erase_subject(text,text)','execute') or has_function_privilege('authenticated','social_automation.ig_dm_live_erase_subject(text,text)','execute') or has_function_privilege('service_role','social_automation.ig_dm_live_erase_subject(text,text)','execute') or has_table_privilege('service_role','social_automation.ig_dm_live_subject_key','select') then raise exception 'PRIVILEGES_EXPOSED'; end if;
end $$;
select 'V3_SUBJECT_ERASURE_ROLLBACK_PASSED' result;
