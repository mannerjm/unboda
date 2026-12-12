-- Locked staging candidate. Proposed 7-day campaign window and 7-day claim retention.
-- Requires owner/privacy approval before production use. No scheduler/grants here.
-- Expired campaigns keep non-customer media identity to prevent replay after erasure.
create function social_automation.ig_dm_live_retention_campaign_guard()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if tg_op='UPDATE' then
  if (new.account_id,new.media_id,new.job_id,new.artifact_sha256,new.published_at)
     is distinct from (old.account_id,old.media_id,old.job_id,old.artifact_sha256,old.published_at) then
   raise exception 'IG_DM_CAMPAIGN_IDENTITY_IMMUTABLE';
  end if;
 end if;
 if new.active and new.published_at<=clock_timestamp()-interval '7 days' then
  raise exception 'IG_DM_CAMPAIGN_EXPIRED';
 end if;
 return new;
end $$;
create trigger ig_dm_live_retention_campaign_guard before insert or update on social_automation.ig_dm_live_campaigns
for each row execute function social_automation.ig_dm_live_retention_campaign_guard();

create function social_automation.ig_dm_live_retention_claim_guard()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 -- Same account-wide lock as existing claim/finish/suppress RPC.
 perform pg_advisory_xact_lock(928341,112027);
 if not exists(select 1 from social_automation.ig_dm_live_campaigns c
  where c.account_id=new.account_id and c.media_id=new.media_id
  and c.active and c.published_at>clock_timestamp()-interval '7 days') then
  return null; -- INSERT RETURNING yields no reservation, so no send.
 end if;
 return new;
end $$;
create trigger ig_dm_live_retention_claim_guard before insert on social_automation.ig_dm_live_claims
for each row execute function social_automation.ig_dm_live_retention_claim_guard();

create function social_automation.ig_dm_live_retention_cleanup()
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare t timestamptz; retired integer; erased integer;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'IG_DM_RETENTION_ISOLATION'; end if;
 perform pg_advisory_xact_lock(928341,112027);
 t:=clock_timestamp();
 update social_automation.ig_dm_live_campaigns set active=false
  where active and published_at<=t-interval '7 days';
 get diagnostics retired=row_count;
 -- No erasure while a campaign could accept another claim. Keep recent
 -- confirmations/uncertain reservations for their remaining retention period.
 delete from social_automation.ig_dm_live_claims q using social_automation.ig_dm_live_campaigns c
  where q.account_id=c.account_id and q.media_id=c.media_id and not c.active
  and c.published_at<=t-interval '7 days'
  and greatest(q.claimed_at,q.confirmed_at)<=t-interval '7 days';
 get diagnostics erased=row_count;
 -- Suppression intentionally untouched until a lawful retention/deletion design
 -- is approved; deleting opt-outs here could cause future unwanted messages.
 return jsonb_build_object('campaignsRetired',retired,'claimsErased',erased);
end $$;
revoke all on function social_automation.ig_dm_live_retention_campaign_guard(),social_automation.ig_dm_live_retention_claim_guard(),social_automation.ig_dm_live_retention_cleanup() from public,anon,authenticated,service_role;
