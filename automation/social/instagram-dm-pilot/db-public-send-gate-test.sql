-- No real auth user, support ticket, external API or notification.
do $$
declare a constant text:='17841436588126954'; m constant text:='99000000000000003'; t timestamptz:=clock_timestamp(); p text; c text; id uuid; e jsonb; plan jsonb; claim jsonb; i int; r jsonb;
begin
 insert into social_automation.ig_dm_live_campaigns(account_id,media_id,job_id,artifact_sha256,product_id,keyword,approved_at,published_at,provider_publication_evidence,active,meta_access_verified_until,meta_access_evidence,privacy_reviewed,owner_approved,rights_approved,voice_approved,public_reply_access_verified)
 values(a,m,'synthetic-send-gate','b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329','money-saving-discipline','돈',t-interval '2 hours',t-interval '1 hour','SYNTHETIC_ONLY',true,t+interval '1 hour','SYNTHETIC_ONLY',true,true,true,true,true);
 for i in 1..4 loop
  p:='9900000000000001'||i; c:='9900000000000002'||i;
  e:=jsonb_build_object('kind','comment','accountId',a,'personId',p,'mediaId',m,'commentId',c,'text','돈','eventAt',to_char((clock_timestamp()-interval '1 second') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'isTopLevel',true,'signatureVerified',true,'officialEventVerified',true);
  plan:=jsonb_build_object('accountId',a,'personId',p,'mediaId',m,'commentId',c,'productId','money-saving-discipline');
  claim:=social_automation.ig_dm_live_op('claim',jsonb_build_object('stage','first','event',e,'plan',plan,'codeSha256',repeat('a',64)));
  if claim->>'reserved' is distinct from 'true' then raise exception 'CLAIM_MISSING_%',i; end if;
  id:=(claim->>'claimId')::uuid;
  r:=social_automation.ig_dm_live_op('finish',jsonb_build_object('claimId',id,'stage','first','confirmed',false));
  if r is distinct from 'false'::jsonb then raise exception 'FINISH_WITHOUT_BEGIN'; end if;
  if i=1 then
   perform social_automation.ig_dm_live_op('suppress',jsonb_build_object('accountId',a,'personId',p,'eventId','synthetic-stop'));
   if social_automation.ig_dm_live_begin_send(id,'first',a,p,m,c) then raise exception 'SUPPRESSION_RACE'; end if;
   if not exists(select 1 from social_automation.ig_dm_live_claims where claim_id=id and cancelled_before_send_at is not null and send_started_at is null) then raise exception 'UNSENT_NOT_CANCELLED'; end if;
  elsif i=2 then
   if social_automation.ig_dm_live_begin_send(id,'first',a,'99000000000000099',m,c) then raise exception 'IDENTITY_MISMATCH'; end if;
   if social_automation.ig_dm_live_begin_send(id,'first',a,p,m,c) is distinct from true then raise exception 'BEGIN_FAILED'; end if;
   if social_automation.ig_dm_live_begin_send(id,'first',a,p,m,c) then raise exception 'DUPLICATE_BEGIN'; end if;
   r:=social_automation.ig_dm_live_erase_subject(a,p);
   if r->>'state' is distinct from 'PENDING_INFLIGHT_RECONCILIATION' then raise exception 'INFLIGHT_ERASED'; end if;
   r:=social_automation.ig_dm_live_op('finish',jsonb_build_object('claimId',id,'stage','first','confirmed',false));
   if r is distinct from 'true'::jsonb then raise exception 'FINISH_FAILED'; end if;
   if social_automation.ig_dm_live_begin_send(id,'first',a,p,m,c) then raise exception 'RETRY_UNCERTAIN'; end if;
   r:=social_automation.ig_dm_live_erase_subject(a,p);
   if r->>'state' is distinct from 'ERASED_WITH_SUPPRESSION_TOKEN' then raise exception 'ERASURE_NOT_COMPLETED'; end if;
  elsif i=3 then
   update social_automation.ig_dm_live_campaigns set active=false where account_id=a and media_id=m;
   if social_automation.ig_dm_live_begin_send(id,'first',a,p,m,c) then raise exception 'DISABLED_CAMPAIGN_SEND'; end if;
   update social_automation.ig_dm_live_campaigns set active=true where account_id=a and media_id=m;
  else
   update social_automation.ig_dm_live_claims set claimed_at=clock_timestamp()-interval '31 seconds' where claim_id=id;
   perform social_automation.ig_dm_live_retention_cleanup();
   if social_automation.ig_dm_live_begin_send(id,'first',a,p,m,c) then raise exception 'STALE_RESERVATION_SEND'; end if;
   if not exists(select 1 from social_automation.ig_dm_live_claims where claim_id=id and cancelled_before_send_at is not null and send_started_at is null) then raise exception 'STALE_NOT_CANCELLED'; end if;
  end if;
 end loop;
 if has_function_privilege('service_role','social_automation.ig_dm_live_begin_send(uuid,text,text,text,text,text)','execute') then raise exception 'API_GRANT'; end if;
end $$;
