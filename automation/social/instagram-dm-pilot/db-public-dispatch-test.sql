-- Synthetic rollback transaction only. Never create real campaigns from these fixtures.
do $$
declare
 a constant text:='17841436588126954';
 person constant text:='99000000000000002';
 mid constant text:='99000000000000003';
 cid constant text:='99000000000000004';
 e jsonb; p jsonb; q jsonb; v jsonb; ctx jsonb;
 t timestamptz:=clock_timestamp();
 event_at text:=to_char((t-interval '2 seconds') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 hash text:=encode(sha256(convert_to('ABCD1234','UTF8')),'hex');
begin
 if exists(select 1 from social_automation.ig_dm_live_campaigns) or exists(select 1 from social_automation.ig_dm_live_claims) or exists(select 1 from social_automation.ig_dm_live_suppression) then raise exception 'REVIEW_REQUIRES_EMPTY_TABLES'; end if;
 if has_function_privilege('anon','social_automation.ig_dm_live_op(text,jsonb)','execute') or has_function_privilege('authenticated','social_automation.ig_dm_live_op(text,jsonb)','execute') or has_function_privilege('service_role','social_automation.ig_dm_live_op(text,jsonb)','execute') then raise exception 'API_GRANTS_EXPOSED'; end if;
 e:=jsonb_build_object('kind','comment','accountId',a,'personId',person,'mediaId',mid,'commentId',cid,'text','돈','eventAt',event_at,'isTopLevel',true,'signatureVerified',true,'officialEventVerified',true);
 p:=jsonb_build_object('accountId',a,'personId',person,'mediaId',mid,'commentId',cid,'productId','money-saving-discipline');
 q:=jsonb_build_object('stage','first','event',e,'plan',p,'codeSha256',hash);
 if social_automation.ig_dm_live_op('claim',q) is not null then raise exception 'MISSING_CAMPAIGN'; end if;
 insert into social_automation.ig_dm_live_campaigns(account_id,media_id,job_id,artifact_sha256,product_id,keyword,approved_at,published_at,provider_publication_evidence)
 values(a,mid,'synthetic-rollback-only','b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329','money-saving-discipline','돈',t-interval '2 hours',t-interval '1 hour','SYNTHETIC_FIXTURE_NOT_REAL_PUBLICATION');
 ctx:=social_automation.ig_dm_live_op('context',jsonb_build_object('event',e));
 if ctx->'gates'->>'globalEnabled' is distinct from 'false' or social_automation.ig_dm_live_op('claim',q) is not null then raise exception 'INACTIVE_GATE'; end if;
 -- Fixtures only, rolled back; no API roles can access this transaction.
 update social_automation.ig_dm_live_campaigns set active=true,meta_access_verified_until=t+interval '1 hour',meta_access_evidence='SYNTHETIC_ONLY',privacy_reviewed=true,owner_approved=true,rights_approved=true,voice_approved=true,public_reply_access_verified=true where media_id=mid;
 if social_automation.ig_dm_live_op('claim',jsonb_set(q,'{event,officialEventVerified}','false')) is not null then raise exception 'UNVERIFIED_EVENT'; end if;
 if social_automation.ig_dm_live_op('claim',jsonb_set(q,'{event,text}','"돈 주세요"')) is not null then raise exception 'WRONG_KEYWORD'; end if;
 v:=social_automation.ig_dm_live_op('claim',q);
 if v->>'reserved' is distinct from 'true' or v->>'stage' is distinct from 'first' then raise exception 'FIRST_CLAIM %',v; end if;
 if social_automation.ig_dm_live_op('claim',q) is not null then raise exception 'DUPLICATE_FIRST'; end if;
 if social_automation.ig_dm_live_op('claim',jsonb_build_object('stage','public_reply','event',e,'plan',p||jsonb_build_object('text','댓글 감사합니다! DM을 확인해 주세요 😊'))) is not null then raise exception 'PREMATURE_PUBLIC_REPLY'; end if;
 if social_automation.ig_dm_live_op('finish',jsonb_build_object('claimId',v->>'claimId','stage','first','confirmed',true,'providerMessageId','synthetic-first-message')) is distinct from 'true'::jsonb then raise exception 'FINISH_FIRST'; end if;
 ctx:=social_automation.ig_dm_live_op('context',jsonb_build_object('event',e));
 if ctx->'firstDelivery'->>'state' is distinct from 'confirmed' or ctx->'pending'->>'codeSha256' is distinct from hash or jsonb_array_length(ctx->'ledger')<>1 then raise exception 'CONTEXT_PROJECTION'; end if;
 v:=social_automation.ig_dm_live_op('claim',jsonb_build_object('stage','public_reply','event',e,'plan',p||jsonb_build_object('text','댓글 감사합니다! DM을 확인해 주세요 😊')));
 if v->>'reserved' is distinct from 'true' then raise exception 'PUBLIC_REPLY_CLAIM'; end if;
 if social_automation.ig_dm_live_op('finish',jsonb_build_object('claimId',v->>'claimId','stage','public_reply','confirmed',false)) is distinct from 'true'::jsonb then raise exception 'UNCERTAIN_REPLY_FINISH'; end if;
 if social_automation.ig_dm_live_op('claim',jsonb_build_object('stage','public_reply','event',e,'plan',p||jsonb_build_object('text','댓글 감사합니다! DM을 확인해 주세요 😊'))) is not null then raise exception 'UNCERTAIN_REPLY_REPLAY'; end if;
 -- Make confirmed_at slightly older than a new inbound synthetic confirmation.
 update social_automation.ig_dm_live_claims set confirmed_at=clock_timestamp()-interval '1 second' where comment_id=cid and stage='first';
 e:=jsonb_build_object('kind','message','accountId',a,'personId',person,'messageId','synthetic-inbound','text','확인 ABCD1234','eventAt',to_char((clock_timestamp()-interval '100 milliseconds') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'signatureVerified',true,'officialEventVerified',true);
 p:=p||jsonb_build_object('link','https://unboda.kr/paid-analysis/money-saving-discipline?utm_source=instagram&utm_medium=dm&utm_campaign=reel_'||mid);
 q:=jsonb_build_object('stage','link','event',e,'plan',p);
 if social_automation.ig_dm_live_op('claim',jsonb_set(q,'{event,text}','"확인 ABCD0000"')) is not null then raise exception 'BAD_CODE'; end if;
 if social_automation.ig_dm_live_op('claim',jsonb_set(q,'{plan,link}','"https://example.invalid"')) is not null then raise exception 'BAD_LINK'; end if;
 ctx:=social_automation.ig_dm_live_op('context',jsonb_build_object('event',e));
 if ctx->'pending'->>'commentId' is distinct from cid then raise exception 'CONFIRMATION_CONTEXT'; end if;
 v:=social_automation.ig_dm_live_op('claim',q);
 if v->>'reserved' is distinct from 'true' then raise exception 'LINK_CLAIM'; end if;
 if social_automation.ig_dm_live_op('finish',jsonb_build_object('claimId',v->>'claimId','stage','link','confirmed',true,'providerMessageId','synthetic-link-message')) is distinct from 'true'::jsonb then raise exception 'FINISH_LINK'; end if;
 if social_automation.ig_dm_live_op('claim',q) is not null then raise exception 'DUPLICATE_LINK'; end if;
 if social_automation.ig_dm_live_op('suppress',jsonb_build_object('accountId',a,'personId',person,'eventId','synthetic-stop')) is distinct from 'true'::jsonb then raise exception 'SUPPRESSION'; end if;
 ctx:=social_automation.ig_dm_live_op('context',jsonb_build_object('event',e));
 if ctx->>'recipientOptedOut' is distinct from 'true' or ctx->'pending' is distinct from 'null'::jsonb then raise exception 'SUPPRESSED_CONTEXT'; end if;
 if (select count(*) from social_automation.ig_dm_live_claims)<>3 then raise exception 'CLAIM_COUNT'; end if;
end $$;
select 'V3_DB_DISPATCH_ATOMIC_FIXTURES_PASSED' as result;
