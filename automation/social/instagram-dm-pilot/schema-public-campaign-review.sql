-- REVIEW/STAGING ONLY. No existing pilot table altered. No production apply here.
-- Campaign receipt registration is separate; every campaign and switch starts disabled.
create table public.ig_dm_public_control (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 review_approved boolean not null default false,
 hash_key_id text check(hash_key_id ~ '^[a-f0-9]{64}$'),
 hour_budget int not null default 2 check(hour_budget between 1 and 20),
 day_budget int not null default 4 check(day_budget between hour_budget and 100),
 check(not enabled or (review_approved and hash_key_id is not null))
);
insert into public.ig_dm_public_control(singleton) values(true);

create table public.ig_dm_public_campaign (
 account_id text not null check(account_id='17841436588126954'),
 media_id text not null check(media_id ~ '^[0-9]{5,30}$'),
 job_id text not null check(job_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 artifact_sha256 text not null check(artifact_sha256 ~ '^[a-f0-9]{64}$'),
 product_id text not null check(product_id ~ '^[a-z0-9-]{3,80}$'),
 campaign_kind text not null default 'legacy' check(campaign_kind in ('legacy','teacher')),
 keyword text not null check((char_length(keyword) between 2 and 20 or (campaign_kind='teacher' and keyword='돈')) and keyword !~ '[[:space:]]'),
 landing_path text not null check((campaign_kind='legacy' and landing_path ~ '^/(paid-analysis/[a-z0-9-]+|special-analysis/compatibility/[a-z0-9-]+)$') or
  (campaign_kind='teacher' and landing_path ~ '^/(paid-analysis/[a-z0-9-]+|special-analysis/compatibility/guide/[a-z0-9-]+)$')),
 approved_at timestamptz not null,
 published_at timestamptz not null check(published_at>=approved_at),
 verified_at timestamptz not null check(verified_at>=published_at),
 active boolean not null default false,
 primary key(account_id,media_id), unique(account_id,job_id), unique(account_id,artifact_sha256)
);

-- Immutable original schedule evidence for teacher reconciliation. No writer is
-- provisioned to the webhook or private-review worker. It remains empty until an
-- independently approved publisher handoff creates an exact evidence record.
create table public.ig_dm_public_teacher_receipt (
 job_id text primary key check(job_id ~ '^[a-f0-9]{64}$'),
 account_id text not null check(account_id='17841436588126954'),
 brand_id text not null check(brand_id='7377653'),
 state text not null check(state='VERIFIED_SCHEDULE_READBACK'),
 artifact_sha256 text not null unique check(artifact_sha256 ~ '^[a-f0-9]{64}$'),
 metricool_post_id text not null unique check(metricool_post_id ~ '^[1-9][0-9]{0,14}$'),
 product_id text not null check(product_id ~ '^[a-z0-9-]{3,80}$'),
 teacher text not null check(teacher in ('금운','연화','도현','온결','청온','문성','태산','화담','태운')),
 keyword text not null check(keyword in ('돈','연애','직장','사람','생활','공부','사업','관계','시기','신년')),
 landing_path text not null check(landing_path ~ '^/(paid-analysis/[a-z0-9-]+|special-analysis/compatibility/guide/[a-z0-9-]+)$'),
 media_ref_sha256 text not null check(media_ref_sha256 ~ '^[a-f0-9]{64}$'),
 caption_sha256 text not null check(caption_sha256 ~ '^[a-f0-9]{64}$'),
 approved_at timestamptz not null,
 scheduled_at timestamptz not null,
 scheduled_verified_at timestamptz not null check(approved_at<=scheduled_verified_at and scheduled_verified_at<=scheduled_at),
 source_verified boolean not null check(source_verified),
 quality_passed boolean not null check(quality_passed),
 owner_approved boolean not null check(owner_approved),
 rights_verified boolean not null check(rights_verified),
 publication_authorized boolean not null check(publication_authorized),
 source_claim_confirmed boolean not null check(source_claim_confirmed),
 slot_claim_confirmed boolean not null check(slot_claim_confirmed)
);
alter table public.ig_dm_public_teacher_receipt enable row level security;
revoke all on public.ig_dm_public_teacher_receipt from public,anon,authenticated,service_role;
grant select on public.ig_dm_public_teacher_receipt to service_role;

-- No raw sender ID, source comment/DM text, raw confirmation code or provider message ID persisted.
-- Hashed recipient remains platform data. Keep its secret/key stable; rotation must fail closed.
create table public.ig_dm_public_delivery (
 account_id text not null,
 comment_id text not null check(comment_id ~ '^[0-9]{5,30}$'),
 media_id text not null,
 recipient_hash text not null check(recipient_hash ~ '^[a-f0-9]{64}$'),
 challenge_hash text not null check(challenge_hash ~ '^[a-f0-9]{64}$'),
 state text not null check(state in ('first_claimed','waiting_reply','first_uncertain','link_claimed','link_sent','link_uncertain')),
 created_at timestamptz not null default clock_timestamp(),
 sent_at timestamptz,
 link_claimed_at timestamptz,
 primary key(account_id,comment_id),
 foreign key(account_id,media_id) references public.ig_dm_public_campaign(account_id,media_id),
 unique(account_id,media_id,recipient_hash),
 unique(account_id,recipient_hash,challenge_hash)
);
create index ig_dm_public_delivery_recipient_time on public.ig_dm_public_delivery(account_id,recipient_hash,created_at);
create index ig_dm_public_delivery_created on public.ig_dm_public_delivery(created_at);
create index ig_dm_public_delivery_link_claimed on public.ig_dm_public_delivery(link_claimed_at) where link_claimed_at is not null;

-- Suppression must survive delivery expiry. Retention/deletion and key rotation must
-- be documented and tested BEFORE any activation. No automatic opt-in reset.
create table public.ig_dm_public_opt_out (
 account_id text not null check(account_id='17841436588126954'),
 recipient_hash text not null check(recipient_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default clock_timestamp(),
 primary key(account_id,recipient_hash)
);

alter table public.ig_dm_public_control enable row level security;
alter table public.ig_dm_public_campaign enable row level security;
alter table public.ig_dm_public_delivery enable row level security;
alter table public.ig_dm_public_opt_out enable row level security;
revoke all on public.ig_dm_public_control,public.ig_dm_public_campaign,public.ig_dm_public_delivery,public.ig_dm_public_opt_out from public,anon,authenticated,service_role;
grant select on public.ig_dm_public_control,public.ig_dm_public_campaign,public.ig_dm_public_delivery,public.ig_dm_public_opt_out to service_role;
-- FOR UPDATE privilege on the non-changeable singleton only; the webhook cannot arm controls.
grant update(singleton) on public.ig_dm_public_control to service_role;
-- The trusted publisher may insert inactive receipts only, never change their binding or activate.
grant insert(account_id,media_id,job_id,artifact_sha256,product_id,keyword,landing_path,campaign_kind,approved_at,published_at,verified_at) on public.ig_dm_public_campaign to service_role;
grant insert,update on public.ig_dm_public_delivery to service_role;
grant insert on public.ig_dm_public_opt_out to service_role;

create function public.ig_dm_public_opt_out_record(p_account text,p_recipient_hashes text[],p_hash_key_id text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare ctl public.ig_dm_public_control%rowtype;
begin
 select * into ctl from public.ig_dm_public_control where singleton=true for update;
 if p_account is distinct from '17841436588126954' or ctl.hash_key_id is null or
    p_hash_key_id is distinct from ctl.hash_key_id or p_recipient_hashes is null or
    cardinality(p_recipient_hashes) not between 1 and 4096 or exists(select 1 from unnest(p_recipient_hashes) as x where x is null or x !~ '^[a-f0-9]{64}$') then return false;end if;
 insert into public.ig_dm_public_opt_out(account_id,recipient_hash) select p_account,x from unnest(p_recipient_hashes) as x on conflict do nothing;
 return true;
end $$;

-- Serialize every claim and opt-out across this account. Count attempts, not just successes.
-- Short event freshness and stricter 24h consent window; uncertain claims never reopened.
create function public.ig_dm_public_claim(p_stage text,p_account text,p_comment text,p_media text,p_recipient_hash text,p_challenge_hash text,p_event_at timestamptz,p_hash_key_id text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare ctl public.ig_dm_public_control%rowtype; n timestamptz:=clock_timestamp(); h bigint; d bigint; affected bigint;
begin
 select * into ctl from public.ig_dm_public_control where singleton=true for update;
 if ctl.enabled is distinct from true or ctl.review_approved is distinct from true or ctl.hash_key_id is null or
    p_hash_key_id is distinct from ctl.hash_key_id or p_account is distinct from '17841436588126954' or
    p_event_at is null or p_event_at>n+interval '1 minute' or p_event_at<n-interval '5 minutes' or
    p_comment is null or p_comment !~ '^[0-9]{5,30}$' or p_media is null or p_media !~ '^[0-9]{5,30}$' or
    p_recipient_hash is null or p_recipient_hash !~ '^[a-f0-9]{64}$' or p_challenge_hash is null or p_challenge_hash !~ '^[a-f0-9]{64}$' then return false;end if;
 if not exists(select 1 from public.ig_dm_public_campaign where account_id=p_account and media_id=p_media and active and published_at<=p_event_at and verified_at<=n) or
    exists(select 1 from public.ig_dm_public_opt_out where account_id=p_account and recipient_hash=p_recipient_hash) then return false;end if;
 select count(*) filter(where ts>=n-interval '1 hour'),count(*) into h,d
 from (select created_at ts from public.ig_dm_public_delivery where account_id=p_account and created_at>=n-interval '24 hours'
 union all select link_claimed_at from public.ig_dm_public_delivery where account_id=p_account and link_claimed_at>=n-interval '24 hours') attempts;
 if h>=ctl.hour_budget or d>=ctl.day_budget then return false;end if;
 if p_stage='first' then
  -- Conservative: at most one first reply per recipient per rolling 24 hours across campaigns.
  if exists(select 1 from public.ig_dm_public_delivery where account_id=p_account and recipient_hash=p_recipient_hash and created_at>=n-interval '24 hours') then return false;end if;
  insert into public.ig_dm_public_delivery(account_id,comment_id,media_id,recipient_hash,challenge_hash,state,created_at)
  values(p_account,p_comment,p_media,p_recipient_hash,p_challenge_hash,'first_claimed',n) on conflict do nothing;
 elsif p_stage='link' then
  update public.ig_dm_public_delivery set state='link_claimed',link_claimed_at=n
  where account_id=p_account and comment_id=p_comment and media_id=p_media and recipient_hash=p_recipient_hash and challenge_hash=p_challenge_hash and state='waiting_reply' and sent_at<=p_event_at and sent_at>=n-interval '24 hours';
 else return false;end if;
 get diagnostics affected=row_count;
 return affected=1;
end $$;

create function public.ig_dm_public_can_send(p_stage text,p_account text,p_comment text,p_media text,p_recipient_hash text,p_challenge_hash text,p_event_at timestamptz,p_hash_key_id text)
returns boolean language sql security invoker set search_path='' as $$
 select coalesce((
 select c.enabled and c.review_approved and c.hash_key_id=p_hash_key_id
  and p_event_at between clock_timestamp()-interval '5 minutes' and clock_timestamp()+interval '1 minute'
  and not exists(select 1 from public.ig_dm_public_opt_out o where o.account_id=p_account and o.recipient_hash=p_recipient_hash)
  and exists(select 1 from public.ig_dm_public_campaign m where m.account_id=p_account and m.media_id=p_media and m.active)
  and exists(select 1 from public.ig_dm_public_delivery d where d.account_id=p_account and d.comment_id=p_comment and d.media_id=p_media and d.recipient_hash=p_recipient_hash and d.challenge_hash=p_challenge_hash
  and ((p_stage='first' and d.state='first_claimed' and d.created_at>=clock_timestamp()-interval '5 minutes') or (p_stage='link' and d.state='link_claimed' and d.link_claimed_at>=clock_timestamp()-interval '5 minutes' and d.sent_at>=clock_timestamp()-interval '24 hours')))
 from public.ig_dm_public_control c where c.singleton=true),false)
$$;

create function public.ig_dm_public_finish(p_stage text,p_account text,p_comment text,p_media text,p_recipient_hash text,p_challenge_hash text,p_event_at timestamptz,p_hash_key_id text,p_confirmed boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare affected bigint;
begin
 -- Finish after a kill switch/opt-out so an in-flight attempt is never reopened.
 if p_stage='first' then
  update public.ig_dm_public_delivery set state=case when p_confirmed is true then 'waiting_reply' else 'first_uncertain' end,sent_at=case when p_confirmed is true then clock_timestamp() else null end
  where account_id=p_account and comment_id=p_comment and media_id=p_media and recipient_hash=p_recipient_hash and challenge_hash=p_challenge_hash and state='first_claimed';
 elsif p_stage='link' then
  update public.ig_dm_public_delivery set state=case when p_confirmed is true then 'link_sent' else 'link_uncertain' end
  where account_id=p_account and comment_id=p_comment and media_id=p_media and recipient_hash=p_recipient_hash and challenge_hash=p_challenge_hash and state='link_claimed';
 else return false;end if;
 get diagnostics affected=row_count;
 return affected=1;
end $$;

revoke all on function public.ig_dm_public_opt_out_record(text,text[],text),public.ig_dm_public_claim(text,text,text,text,text,text,timestamptz,text),public.ig_dm_public_can_send(text,text,text,text,text,text,timestamptz,text),public.ig_dm_public_finish(text,text,text,text,text,text,timestamptz,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.ig_dm_public_opt_out_record(text,text[],text),public.ig_dm_public_claim(text,text,text,text,text,text,timestamptz,text),public.ig_dm_public_can_send(text,text,text,text,text,text,timestamptz,text),public.ig_dm_public_finish(text,text,text,text,text,text,timestamptz,text,boolean) to service_role;
-- Teacher campaign registration cannot bypass original receipt provenance.
-- No external or webhook write access to the receipt ledger.
create function public.ig_dm_public_teacher_binding_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.campaign_kind='teacher' and not exists(
   select 1 from public.ig_dm_public_teacher_receipt r
   where r.job_id=new.job_id and r.account_id=new.account_id and r.artifact_sha256=new.artifact_sha256
     and r.product_id=new.product_id and r.keyword=new.keyword and r.landing_path=new.landing_path
     and r.approved_at=new.approved_at and new.published_at between r.scheduled_at-interval '1 minute' and r.scheduled_at+interval '1 hour'
 ) then raise exception 'teacher publication receipt missing or mismatched' using errcode='23514';end if;
 return new;
end $$;
revoke all on function public.ig_dm_public_teacher_binding_guard() from public,anon,authenticated,service_role;
create trigger ig_dm_public_teacher_binding_guard before insert or update on public.ig_dm_public_campaign
 for each row execute function public.ig_dm_public_teacher_binding_guard();

-- Prevent accidental key rotation from silently defeating durable suppression.
create function public.ig_dm_public_hash_key_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.hash_key_id is not null and new.hash_key_id is distinct from old.hash_key_id
 and (exists(select 1 from public.ig_dm_public_delivery) or exists(select 1 from public.ig_dm_public_opt_out)) then
  raise exception 'public DM key change requires a separately reviewed suppression migration' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function public.ig_dm_public_hash_key_guard() from public,anon,authenticated,service_role;
create trigger ig_dm_public_hash_key_guard before update of hash_key_id on public.ig_dm_public_control
 for each row execute function public.ig_dm_public_hash_key_guard();

-- Candidate scheduled retention; only apply this file after review approval for migration.
-- Staging verification wraps the complete script in a transaction that is rolled back.
-- Suppression entries intentionally survive delivery expiry.
do $$
begin
 if exists(select 1 from cron.job where jobname='unboda_ig_dm_public_delivery_expiry_v1') then
  raise exception 'existing retention job must be reviewed rather than overwritten';
 end if;
end $$;
select cron.schedule('unboda_ig_dm_public_delivery_expiry_v1','*/5 * * * *',
 $$delete from public.ig_dm_public_delivery where created_at<clock_timestamp()-interval '7 days'$$);
