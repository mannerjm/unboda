-- Review only: after integrated retention; no public API grants.
do $$ begin
 if exists(select 1 from social_automation.ig_dm_live_claims) or exists(select 1 from social_automation.ig_dm_live_campaigns where active) then raise exception 'SEND_GATE_REQUIRES_EMPTY_LOCKED_LEDGER'; end if;
end $$;
alter table social_automation.ig_dm_live_claims add column event_at timestamptz, add column send_started_at timestamptz, add column cancelled_before_send_at timestamptz;
alter table social_automation.ig_dm_live_claims add constraint ig_dm_live_send_gate_consistency check(
 (send_started_at is null or (event_at is not null and send_started_at>=claimed_at))
 and (cancelled_before_send_at is null or (send_started_at is null and outcome='uncertain' and cancelled_before_send_at>=claimed_at))
 and (outcome<>'confirmed' or send_started_at is not null)
);
create function social_automation.ig_dm_live_begin_send(p_claim uuid,p_stage text,p_account text,p_person text,p_media text,p_comment text)
returns boolean language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare q social_automation.ig_dm_live_claims%rowtype; c social_automation.ig_dm_live_campaigns%rowtype; t timestamptz;
begin
 if current_setting('transaction_isolation')<>'read committed' or p_account is distinct from '17841436588126954' then return false; end if;
 perform pg_advisory_xact_lock(928341,112027);
 t:=clock_timestamp();
 select * into q from social_automation.ig_dm_live_claims where claim_id=p_claim and account_id=p_account and stage=p_stage and person_id=p_person and media_id=p_media and comment_id=p_comment;
 if not found then return false; end if;
 if q.outcome<>'claimed' or q.send_started_at is not null then return false; end if;
 select * into c from social_automation.ig_dm_live_campaigns where account_id=q.account_id and media_id=q.media_id for share;
 if not found then return false; end if;
 if not c.active or c.published_at<=t-interval '7 days' or c.meta_access_verified_until is null or c.meta_access_verified_until<=t or coalesce(length(c.meta_access_evidence),0)=0 or not(c.privacy_reviewed and c.owner_approved and c.rights_approved and c.voice_approved) or (p_stage='public_reply' and not c.public_reply_access_verified) or q.claimed_at>t or q.claimed_at<=t-interval '30 seconds' or q.event_at is null or q.event_at>t or q.event_at<=t-interval '5 minutes' or exists(select 1 from social_automation.ig_dm_live_suppression where account_id=q.account_id and subject_token=social_automation.ig_dm_live_subject_token(q.account_id,q.person_id)) then
  update social_automation.ig_dm_live_claims set outcome='uncertain',cancelled_before_send_at=t where claim_id=p_claim and outcome='claimed' and send_started_at is null;
  return false;
 end if;
 update social_automation.ig_dm_live_claims set send_started_at=t where claim_id=p_claim and outcome='claimed' and send_started_at is null;
 return found;
end $$;
create function social_automation.ig_dm_live_cancel_unsent()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform pg_advisory_xact_lock(928341,112027);
 update social_automation.ig_dm_live_claims q set outcome='uncertain',cancelled_before_send_at=clock_timestamp()
 where q.account_id=new.account_id and q.outcome='claimed' and q.send_started_at is null
 and social_automation.ig_dm_live_subject_token(q.account_id,q.person_id)=new.subject_token;
 return new;
end $$;
create trigger ig_dm_live_cancel_unsent after insert on social_automation.ig_dm_live_suppression for each row execute function social_automation.ig_dm_live_cancel_unsent();
revoke all on function social_automation.ig_dm_live_cancel_unsent(),social_automation.ig_dm_live_begin_send(uuid,text,text,text,text,text) from public,anon,authenticated,service_role;
create or replace function social_automation.ig_dm_live_op(p_op text,p_data jsonb)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare
 a constant text:='17841436588126954';
 e jsonb:=case when p_op in ('context','claim') then p_data->'event' else p_data end;
 p jsonb:=p_data->'plan';
 c social_automation.ig_dm_live_campaigns%rowtype;
 f social_automation.ig_dm_live_claims%rowtype;
 r social_automation.ig_dm_live_claims%rowtype;
 person text:=e->>'personId';
 person_token text;
 st text:=p_data->>'stage';
 cid text; mid text; codehash text; rawcode text;
 t timestamptz; event_time timestamptz;
 h int; d int; u int; firsts int; n int;
 ctx jsonb; ledger jsonb; reply_history jsonb; pending jsonb; first_delivery jsonb;
begin
 if p_op not in ('context','claim','finish','suppress') or p_data is null or jsonb_typeof(p_data)<>'object' then return null; end if;
 if current_setting('transaction_isolation')<>'read committed' then return null; end if;
 -- Serialize all mutations, including suppression, for the one owned account.
 if p_op<>'context' then perform pg_advisory_xact_lock(928341,112027); end if;
 t:=clock_timestamp();
 if p_op='finish' then
  if st is null or st not in ('first','link','public_reply') or coalesce(p_data->>'claimId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or jsonb_typeof(p_data->'confirmed') is distinct from 'boolean' then return 'false'::jsonb; end if;
  if p_data->>'confirmed'='true' and (coalesce(length(p_data->>'providerMessageId'),0) not between 1 and 512 or (st='public_reply' and p_data->>'providerMessageId' !~ '^[0-9]{5,30}$')) then return 'false'::jsonb; end if;
  update social_automation.ig_dm_live_claims set
   outcome=case when p_data->>'confirmed'='true' then 'confirmed' else 'uncertain' end,
   confirmed_at=case when p_data->>'confirmed'='true' then t else null end,
   provider_message_id=case when p_data->>'confirmed'='true' then p_data->>'providerMessageId' else null end
   where account_id=a and claim_id=(p_data->>'claimId')::uuid and stage=st and outcome='claimed' and send_started_at is not null;
  return to_jsonb(found);
 end if;
 if e->>'accountId' is distinct from a or person is null or person !~ '^[0-9]{5,30}$' or person=a then return null; end if;
 person_token:=social_automation.ig_dm_live_subject_token(a,person);
 if p_op='suppress' then
  if coalesce(length(e->>'eventId'),0) not between 1 and 512 then return 'false'::jsonb; end if;
  insert into social_automation.ig_dm_live_suppression(account_id,subject_token) values(a,person_token) on conflict do nothing;
  return 'true'::jsonb;
 end if;
 if e->>'signatureVerified' is distinct from 'true' or e->>'kind' not in ('comment','message') or coalesce(e->>'eventAt','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$' then return null; end if;
 event_time:=(e->>'eventAt')::timestamptz;
 if event_time>t or event_time<t-interval '5 minutes' then return null; end if;
 if e->>'kind'='comment' then
  cid:=e->>'commentId';mid:=e->>'mediaId';
  if coalesce(cid,'') !~ '^[0-9]{5,30}$' or coalesce(mid,'') !~ '^[0-9]{15,30}$' or e->>'isTopLevel' is distinct from 'true' then return null; end if;
 else
  rawcode:=btrim(normalize(coalesce(e->>'text',''),NFKC));
  if rawcode !~ '^확인[[:blank:]]+[a-fA-F0-9]{8}$' then return null; end if;
  codehash:=encode(sha256(convert_to(upper(right(rawcode,8)),'UTF8')),'hex');
  select * into f from social_automation.ig_dm_live_claims
   where account_id=a and person_id=person and stage='first' and outcome='confirmed' and code_sha256=codehash and confirmed_at between t-interval '7 days' and event_time
   order by confirmed_at desc limit 1;
  if not found then return null; end if;
  cid:=f.comment_id;mid:=f.media_id;
 end if;
 select * into c from social_automation.ig_dm_live_campaigns where account_id=a and media_id=mid;
 if not found then return null; end if;
 if p_op='context' then
  select coalesce(jsonb_agg(jsonb_build_object('accountId',account_id,'personId',person_id,'mediaId',media_id,'commentId',comment_id,'stage',stage,'outcome',outcome,'claimedAt',to_char(claimed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),'[]'::jsonb)
   into ledger from (select * from social_automation.ig_dm_live_claims where account_id=a and stage in ('first','link') and claimed_at>=t-interval '24 hours' order by claimed_at desc limit 10001) q;
  select coalesce(jsonb_agg(jsonb_build_object('accountId',account_id,'personId',person_id,'commentId',comment_id,'outcome',outcome,'claimedAt',to_char(claimed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),'[]'::jsonb)
   into reply_history from (select * from social_automation.ig_dm_live_claims where account_id=a and stage='public_reply' and (claimed_at>=t-interval '24 hours' or comment_id=cid) limit 10001) q;
  select * into f from social_automation.ig_dm_live_claims where account_id=a and comment_id=cid and media_id=mid and person_id=person and stage='first' and outcome='confirmed';
  if found then
   first_delivery:=jsonb_build_object('state','confirmed','providerResponseVerified',true,'accountId',a,'personId',person,'commentId',cid,'mediaId',mid,'artifactSha256',c.artifact_sha256,'messageId',f.provider_message_id,'confirmedAt',to_char(f.confirmed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
   if not exists(select 1 from social_automation.ig_dm_live_claims where account_id=a and comment_id=cid and stage='link') then
    pending:=jsonb_build_object('state','waiting_reply','recipientId',person,'accountId',a,'mediaId',mid,'productId',c.product_id,'artifactSha256',c.artifact_sha256,'commentId',cid,'sentAt',to_char(f.confirmed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'codeSha256',f.code_sha256);
   end if;
  end if;
  return jsonb_build_object(
   'gates',jsonb_build_object('globalEnabled',c.active,'metaAccessVerified',coalesce(c.meta_access_verified_until>t and length(c.meta_access_evidence)>0,false),'privacyReviewed',c.privacy_reviewed,'ownerApproved',c.owner_approved,'rightsApproved',c.rights_approved,'voiceApproved',c.voice_approved,'publicCommentReplyAccessVerified',c.public_reply_access_verified),
   'approval',jsonb_build_object('state','approved','qualityPassed',c.voice_approved,'jobId',c.job_id,'artifactSha256',c.artifact_sha256,'productId',c.product_id,'keyword',c.keyword,'approvedAt',to_char(c.approved_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
   'receipt',jsonb_build_object('state','published','platform','instagram','source','verified-publisher','accountId',a,'mediaId',mid,'jobId',c.job_id,'artifactSha256',c.artifact_sha256,'productId',c.product_id,'publishedAt',to_char(c.published_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
   'campaign',jsonb_build_object('accountId',a,'mediaId',mid,'jobId',c.job_id,'artifactSha256',c.artifact_sha256,'productId',c.product_id,'keyword',c.keyword,'landingPath','/paid-analysis/money-saving-discipline','publishedAt',to_char(c.published_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'active',c.active),
   'historyComplete',jsonb_array_length(ledger)<=10000,'ledger',ledger,'recipientOptedOut',exists(select 1 from social_automation.ig_dm_live_suppression where account_id=a and subject_token=person_token),'pending',pending,'firstDelivery',first_delivery,'publicReplyHistory',reply_history,'publicReplyHistoryComplete',jsonb_array_length(reply_history)<=10000);
 end if;
 -- Claim checks independently repeat the decision under the shared lock.
 if not c.active or c.meta_access_verified_until is null or c.meta_access_verified_until<=t or coalesce(length(c.meta_access_evidence),0)=0 or not(c.privacy_reviewed and c.owner_approved and c.rights_approved and c.voice_approved) or c.published_at>event_time or e->>'officialEventVerified' is distinct from 'true' then return null; end if;
 if st is null or st not in ('first','link','public_reply') or p->>'accountId' is distinct from a or p->>'personId' is distinct from person or p->>'mediaId' is distinct from mid or p->>'commentId' is distinct from cid then return null; end if;
 if exists(select 1 from social_automation.ig_dm_live_suppression where account_id=a and subject_token=person_token) or exists(select 1 from social_automation.ig_dm_live_claims where account_id=a and comment_id=cid and stage=st) then return null; end if;
 if st in ('first','public_reply') and (e->>'kind' is distinct from 'comment' or btrim(normalize(coalesce(e->>'text',''),NFKC))<>c.keyword) then return null; end if;
 if st='link' and (e->>'kind' is distinct from 'message' or p->>'productId' is distinct from c.product_id or p->>'link' is distinct from ('https://unboda.kr/paid-analysis/money-saving-discipline?utm_source=instagram&utm_medium=dm&utm_campaign=reel_'||mid)) then return null; end if;
 if st='first' and (p->>'productId' is distinct from c.product_id or coalesce(p_data->>'codeSha256','') !~ '^[a-f0-9]{64}$') then return null; end if;
 if st='public_reply' and (not c.public_reply_access_verified or p->>'text' is distinct from '댓글 감사합니다! DM을 확인해 주세요 😊') then return null; end if;
 select count(*) filter(where claimed_at>t-interval '1 hour'),count(*),count(*) filter(where person_id=person),count(*) filter(where person_id=person and stage='first')
 into h,d,u,firsts from social_automation.ig_dm_live_claims where account_id=a and claimed_at>t-interval '24 hours' and ((st='public_reply' and stage='public_reply') or (st<>'public_reply' and stage in ('first','link')));
 select h+coalesce(sum(attempts) filter(where bucket_end>t-interval '1 hour'),0),d+coalesce(sum(attempts),0)
 into h,d from social_automation.ig_dm_live_erased_budget
 where account_id=a and bucket_end>t-interval '24 hours' and category=case when st='public_reply' then 'reply' else 'dm' end;
 if h>=10 or d>=30 or u>=(case when st='public_reply' then 1 else 2 end) then return null; end if;
 if st='first' and (firsts>=1 or exists(select 1 from social_automation.ig_dm_live_claims where account_id=a and media_id=mid and person_id=person and stage='first')) then return null; end if;
 if st<>'first' and not exists(select 1 from social_automation.ig_dm_live_claims where account_id=a and person_id=person and media_id=mid and comment_id=cid and stage='first' and outcome='confirmed' and ((st='link' and code_sha256=codehash and confirmed_at between t-interval '7 days' and event_time) or (st='public_reply' and confirmed_at between event_time and t and confirmed_at>t-interval '5 minutes'))) then return null; end if;
 insert into social_automation.ig_dm_live_claims(account_id,person_id,media_id,comment_id,stage,code_sha256,event_at)
 values(a,person,mid,cid,st,case when st='first' then p_data->>'codeSha256' else null end,event_time) on conflict do nothing returning * into r;
 if not found then return null; end if;
 return jsonb_build_object('reserved',true,'stage',st,'claimId',r.claim_id,'accountId',a,'personId',person,'mediaId',mid,'commentId',cid);
end $$;
revoke all on function social_automation.ig_dm_live_op(text,jsonb) from public,anon,authenticated,service_role;


create or replace function social_automation.ig_dm_live_retention_cleanup()
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare t timestamptz; retired integer; erased integer; requests jsonb; receipts integer;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'IG_DM_RETENTION_ISOLATION'; end if;
 perform pg_advisory_xact_lock(928341,112027);
 t:=clock_timestamp();
 update social_automation.ig_dm_live_claims set outcome='uncertain',cancelled_before_send_at=t where outcome='claimed' and send_started_at is null and claimed_at<=t-interval '30 seconds';
 update social_automation.ig_dm_live_campaigns set active=false
  where active and published_at<=t-interval '7 days';
 get diagnostics retired=row_count;
 -- No erasure while a campaign could accept another claim. Keep recent
 -- confirmations/uncertain reservations for their remaining retention period.
 delete from social_automation.ig_dm_live_claims q using social_automation.ig_dm_live_campaigns c
  where q.account_id=c.account_id and q.media_id=c.media_id and not c.active
  and c.published_at<=t-interval '7 days'
  and q.outcome<>'claimed'
  and greatest(q.claimed_at,q.confirmed_at)<=t-interval '7 days';
 get diagnostics erased=row_count;
 -- Suppression intentionally untouched until a lawful retention/deletion design
 -- is approved; deleting opt-outs here could cause future unwanted messages.
 delete from social_automation.ig_dm_live_erased_budget where bucket_end<=t-interval '24 hours';
 -- Prune an intake receipt only after the same source cannot be admitted again,
 -- the case is resolved and a completed/expired deletion workflow was pruned.
 -- Never prune a receipt for a waiting, verified or pending request.
 requests:=social_automation.ig_dm_live_deletion_expire();
 if jsonb_typeof(requests) is distinct from 'object' then raise exception 'DELETION_EXPIRY_UNVERIFIED'; end if;
 delete from social_automation.ig_dm_live_guest_intake_receipts r
 using public.support_requests s
 where r.ticket_id=s.id and s.status='RESOLVED'
 and r.received_at<t-interval '7 days'
 and not exists(select 1 from social_automation.ig_dm_live_deletion_requests q where q.ticket_id=r.ticket_id);
 get diagnostics receipts=row_count;
 return jsonb_build_object('campaignsRetired',retired,'claimsErased',erased,'deletionRequests',requests,'guestReceiptsRemoved',receipts);
end $$;


revoke all on function social_automation.ig_dm_live_retention_cleanup() from public,anon,authenticated,service_role;
-- Local admission is not an atomic external HTTP send. A later opt-out
-- remains pending while a started send is unresolved. Never resend.
