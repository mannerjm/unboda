-- STAGING SYNTHETIC REVIEW ONLY. No real customer/account IDs or live dispatch.
-- Do not apply to production. Existing tester pilot tables remain unchanged.
-- This is a review script, not a production migration.
begin;
create table social_automation.ig_dm_review_claims (
  account_id text not null check (account_id='99000000000000001'),
  person_id text not null check (person_id ~ '^99[0-9]{15}$' and person_id<>account_id),
  media_id text not null check (media_id ~ '^99[0-9]{15}$'),
  comment_id text not null check (comment_id ~ '^99[0-9]{15}$'),
  stage text not null check (stage in ('first','link')),
  outcome text not null default 'claimed' check (outcome in ('claimed','confirmed','uncertain')),
  claimed_at timestamptz not null default clock_timestamp(),
  primary key(account_id,comment_id,stage)
);
create unique index ig_dm_review_one_first_per_media_person
 on social_automation.ig_dm_review_claims(account_id,media_id,person_id) where stage='first';
create index ig_dm_review_claim_budget on social_automation.ig_dm_review_claims(account_id,claimed_at);
create table social_automation.ig_dm_review_suppression (
  account_id text not null check(account_id='99000000000000001'),
  person_id text not null check(person_id ~ '^99[0-9]{15}$' and person_id<>account_id),
  suppressed_at timestamptz not null default clock_timestamp(),
  primary key(account_id,person_id)
);
alter table social_automation.ig_dm_review_claims enable row level security;
alter table social_automation.ig_dm_review_suppression enable row level security;
revoke all on social_automation.ig_dm_review_claims,social_automation.ig_dm_review_suppression from public,anon,authenticated,service_role;
create function social_automation.ig_dm_review_claim(p_account text,p_person text,p_media text,p_comment text,p_stage text)
returns text language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare
 t timestamptz;
 h integer;
 d integer;
 u integer;
 firsts integer;
begin
 if p_account is distinct from '99000000000000001' or p_person is null or p_person !~ '^99[0-9]{15}$' or p_person=p_account or p_stage is null or p_stage not in ('first','link','stop') then
  return 'BLOCKED_FIXTURE_ONLY';
 end if;
 if current_setting('transaction_isolation') <> 'read committed' then return 'BLOCKED_ISOLATION'; end if;
 -- All decisions and stop requests for the fixture account serialize on the same transaction lock.
 perform pg_advisory_xact_lock(928341,112026);
 t:=clock_timestamp();
 if p_stage='stop' then
  insert into social_automation.ig_dm_review_suppression(account_id,person_id)
   values(p_account,p_person) on conflict do nothing;
  return 'REVIEW_OPTOUT_RECORDED_NO_SEND';
 end if;
 if p_media is null or p_media !~ '^99[0-9]{15}$' or p_comment is null or p_comment !~ '^99[0-9]{15}$' then return 'BLOCKED_FIXTURE_ONLY'; end if;
 if exists(select 1 from social_automation.ig_dm_review_suppression where account_id=p_account and person_id=p_person) then return 'BLOCKED_SUPPRESSED'; end if;
 if exists(select 1 from social_automation.ig_dm_review_claims where account_id=p_account and comment_id=p_comment and stage=p_stage) then return 'BLOCKED_DUPLICATE'; end if;
 select count(*) filter(where claimed_at>t-interval '1 hour'), count(*),
 count(*) filter(where person_id=p_person), count(*) filter(where person_id=p_person and stage='first')
 into h,d,u,firsts from social_automation.ig_dm_review_claims
 where account_id=p_account and claimed_at>t-interval '24 hours';
 if h>=10 or d>=30 or u>=2 then return 'BLOCKED_RATE_LIMIT'; end if;
 if p_stage='first' then
  if firsts>=1 or exists(select 1 from social_automation.ig_dm_review_claims where account_id=p_account and media_id=p_media and person_id=p_person and stage='first') then return 'BLOCKED_FIRST_LIMIT'; end if;
 else
  -- Only an existing confirmed first claim can permit a synthetic follow-up.
  -- Real consent, reply-code verification, campaign and permission gates must
  -- be checked by a future trusted adapter; this function cannot authorize sends.
  if not exists(select 1 from social_automation.ig_dm_review_claims where account_id=p_account and person_id=p_person and media_id=p_media and comment_id=p_comment and stage='first' and outcome='confirmed' and claimed_at>t-interval '7 days') then return 'BLOCKED_NO_CONFIRMED_FIRST'; end if;
 end if;
 insert into social_automation.ig_dm_review_claims(account_id,person_id,media_id,comment_id,stage)
 values(p_account,p_person,p_media,p_comment,p_stage) on conflict do nothing;
 if not found then return 'BLOCKED_DUPLICATE'; end if;
 return case p_stage when 'first' then 'REVIEW_FIRST_RESERVED_NO_SEND' else 'REVIEW_LINK_RESERVED_NO_SEND' end;
end $$;
revoke all on function social_automation.ig_dm_review_claim(text,text,text,text,text) from public,anon,authenticated,service_role;
comment on function social_automation.ig_dm_review_claim(text,text,text,text,text) is 'Synthetic fixture-only, no send authorization. No grants to API roles. Never wire to webhook.';
commit;
