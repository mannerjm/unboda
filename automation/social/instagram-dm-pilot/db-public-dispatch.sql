-- Operational candidate, staging-only until separately approved. Not an activation.
-- Existing tester/fixture tables and functions are deliberately untouched.
create table social_automation.ig_dm_live_campaigns (
 account_id text not null check(account_id='17841436588126954'),
 media_id text not null check(media_id ~ '^[0-9]{15,30}$'),
 job_id text not null check(job_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 artifact_sha256 text not null check(artifact_sha256='b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329'),
 product_id text not null check(product_id='money-saving-discipline'),
 keyword text not null check(keyword='돈'),
 approved_at timestamptz not null,
 published_at timestamptz not null check(published_at>=approved_at),
 provider_publication_evidence text not null check(length(provider_publication_evidence) between 10 and 500),
 active boolean not null default false,
 meta_access_verified_until timestamptz,
 meta_access_evidence text,
 privacy_reviewed boolean not null default false,
 owner_approved boolean not null default false,
 rights_approved boolean not null default false,
 voice_approved boolean not null default false,
 public_reply_access_verified boolean not null default false,
 primary key(account_id,media_id), unique(account_id,artifact_sha256), unique(account_id,job_id),
 check(not active or (meta_access_verified_until is not null and meta_access_evidence is not null and privacy_reviewed and owner_approved and rights_approved and voice_approved))
);
create table social_automation.ig_dm_live_claims (
 claim_id uuid not null default gen_random_uuid() unique,
 account_id text not null,
 media_id text not null,
 person_id text not null check(person_id ~ '^[0-9]{5,30}$' and person_id<>account_id),
 comment_id text not null check(comment_id ~ '^[0-9]{5,30}$'),
 stage text not null check(stage in ('first','link','public_reply')),
 outcome text not null default 'claimed' check(outcome in ('claimed','confirmed','uncertain')),
 claimed_at timestamptz not null default clock_timestamp(),
 confirmed_at timestamptz,
 provider_message_id text check(length(provider_message_id) between 1 and 512),
 code_sha256 text,
 primary key(account_id,comment_id,stage),
 foreign key(account_id,media_id) references social_automation.ig_dm_live_campaigns(account_id,media_id),
 check((stage='first' and code_sha256 is not null and code_sha256 ~ '^[a-f0-9]{64}$') or (stage<>'first' and code_sha256 is null)),
 check((outcome='confirmed' and confirmed_at is not null and provider_message_id is not null) or (outcome<>'confirmed' and confirmed_at is null and provider_message_id is null)),
 unique(account_id,stage,provider_message_id)
);
create unique index ig_dm_live_first_per_media_person on social_automation.ig_dm_live_claims(account_id,media_id,person_id) where stage='first';
create index ig_dm_live_budget on social_automation.ig_dm_live_claims(account_id,claimed_at);
create index ig_dm_live_person on social_automation.ig_dm_live_claims(account_id,person_id,claimed_at);
create table social_automation.ig_dm_live_suppression (
 account_id text not null check(account_id='17841436588126954'),
 person_id text not null check(person_id ~ '^[0-9]{5,30}$' and person_id<>account_id),
 suppressed_at timestamptz not null default clock_timestamp(),
 primary key(account_id,person_id)
);
alter table social_automation.ig_dm_live_campaigns enable row level security;
alter table social_automation.ig_dm_live_claims enable row level security;
alter table social_automation.ig_dm_live_suppression enable row level security;
revoke all on social_automation.ig_dm_live_campaigns,social_automation.ig_dm_live_claims,social_automation.ig_dm_live_suppression from public,anon,authenticated,service_role;
-- No grant to API roles in this staging review. Server RPC connection remains locked.
create function social_automation.ig_dm_live_op(p_op text,p_data jsonb)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare
 a constant text:='17841436588126954';
 e jsonb:=case when p_op in ('context','claim') then p_data->'event' else p_data end;
 p jsonb:=p_data->'plan';
 c social_automation.ig_dm_live_campaigns%rowtype;
 f social_automation.ig_dm_live_claims%rowtype;
 r social_automation.ig_dm_live_claims%rowtype;
 person text:=e->>'personId';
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
   where account_id=a and claim_id=(p_data->>'claimId')::uuid and stage=st and outcome='claimed';
  return to_jsonb(found);
 end if;
 if e->>'accountId' is distinct from a or person is null or person !~ '^[0-9]{5,30}$' or person=a then return null; end if;
 if p_op='suppress' then
  if coalesce(length(e->>'eventId'),0) not between 1 and 512 then return 'false'::jsonb; end if;
  insert into social_automation.ig_dm_live_suppression(account_id,person_id) values(a,person) on conflict do nothing;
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
   'historyComplete',jsonb_array_length(ledger)<=10000,'ledger',ledger,'recipientOptedOut',exists(select 1 from social_automation.ig_dm_live_suppression where account_id=a and person_id=person),'pending',pending,'firstDelivery',first_delivery,'publicReplyHistory',reply_history,'publicReplyHistoryComplete',jsonb_array_length(reply_history)<=10000);
 end if;
 -- Claim checks independently repeat the decision under the shared lock.
 if not c.active or c.meta_access_verified_until is null or c.meta_access_verified_until<=t or coalesce(length(c.meta_access_evidence),0)=0 or not(c.privacy_reviewed and c.owner_approved and c.rights_approved and c.voice_approved) or c.published_at>event_time or e->>'officialEventVerified' is distinct from 'true' then return null; end if;
 if st is null or st not in ('first','link','public_reply') or p->>'accountId' is distinct from a or p->>'personId' is distinct from person or p->>'mediaId' is distinct from mid or p->>'commentId' is distinct from cid then return null; end if;
 if exists(select 1 from social_automation.ig_dm_live_suppression where account_id=a and person_id=person) or exists(select 1 from social_automation.ig_dm_live_claims where account_id=a and comment_id=cid and stage=st) then return null; end if;
 if st in ('first','public_reply') and (e->>'kind' is distinct from 'comment' or btrim(normalize(coalesce(e->>'text',''),NFKC))<>c.keyword) then return null; end if;
 if st='link' and (e->>'kind' is distinct from 'message' or p->>'productId' is distinct from c.product_id or p->>'link' is distinct from ('https://unboda.kr/paid-analysis/money-saving-discipline?utm_source=instagram&utm_medium=dm&utm_campaign=reel_'||mid)) then return null; end if;
 if st='first' and (p->>'productId' is distinct from c.product_id or coalesce(p_data->>'codeSha256','') !~ '^[a-f0-9]{64}$') then return null; end if;
 if st='public_reply' and (not c.public_reply_access_verified or p->>'text' is distinct from '댓글 감사합니다! DM을 확인해 주세요 😊') then return null; end if;
 select count(*) filter(where claimed_at>t-interval '1 hour'),count(*),count(*) filter(where person_id=person),count(*) filter(where person_id=person and stage='first')
 into h,d,u,firsts from social_automation.ig_dm_live_claims where account_id=a and claimed_at>t-interval '24 hours' and ((st='public_reply' and stage='public_reply') or (st<>'public_reply' and stage in ('first','link')));
 if h>=10 or d>=30 or u>=(case when st='public_reply' then 1 else 2 end) then return null; end if;
 if st='first' and (firsts>=1 or exists(select 1 from social_automation.ig_dm_live_claims where account_id=a and media_id=mid and person_id=person and stage='first')) then return null; end if;
 if st<>'first' and not exists(select 1 from social_automation.ig_dm_live_claims where account_id=a and person_id=person and media_id=mid and comment_id=cid and stage='first' and outcome='confirmed' and ((st='link' and code_sha256=codehash and confirmed_at between t-interval '7 days' and event_time) or (st='public_reply' and confirmed_at between event_time and t and confirmed_at>t-interval '5 minutes'))) then return null; end if;
 insert into social_automation.ig_dm_live_claims(account_id,person_id,media_id,comment_id,stage,code_sha256)
 values(a,person,mid,cid,st,case when st='first' then p_data->>'codeSha256' else null end) on conflict do nothing returning * into r;
 if not found then return null; end if;
 return jsonb_build_object('reserved',true,'stage',st,'claimId',r.claim_id,'accountId',a,'personId',person,'mediaId',mid,'commentId',cid);
end $$;
revoke all on function social_automation.ig_dm_live_op(text,jsonb) from public,anon,authenticated,service_role;
comment on function social_automation.ig_dm_live_op(text,jsonb) is 'Staging candidate, no API role grants, no active campaigns. Requires trusted signed ingress and separate owner/Meta/privacy approval before live deployment.';
