-- Review-only integration: run after existing retention, subject erasure,
-- deletion request and guest intake candidates. No production grants/schedule.
-- Restrict this release to verified email intake cases only; generic member
-- privacy requests must not be mistaken for Instagram deletion requests.
create or replace function social_automation.ig_dm_live_deletion_authorize(p_operator uuid,p_auth uuid,p_ticket uuid)
returns boolean language plpgsql volatile security invoker set search_path=pg_catalog as $$
begin
 perform 1 from public.operator_roles where id=p_operator and auth_user_id=p_auth
 and role='CS_OPERATOR' and is_active and revoked_at is null for share;
 if not found then return false; end if;
 perform 1 from public.support_requests where id=p_ticket and category='PRIVACY_ACCOUNT'
 and status='IN_REVIEW' and order_id is null and user_id is null
 and exists(select 1 from social_automation.ig_dm_live_guest_intake_receipts r where r.ticket_id=p_ticket) for share;
 return found;
end $$;

create or replace function social_automation.ig_dm_live_deletion_capture(p_account text,p_person text,p_digest text,p_event_at timestamptz)
returns boolean language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare t timestamptz; ticket uuid; tok text;
begin
 if current_setting('transaction_isolation')<>'read committed' then return false; end if;
 if p_account is distinct from '17841436588126954' or coalesce(p_person,'') !~ '^[0-9]{5,30}$' or p_person=p_account or coalesce(p_digest,'') !~ '^[a-f0-9]{64}$' or p_event_at is null then return false; end if;
 perform pg_advisory_xact_lock(928341,112027);
 t:=clock_timestamp();
 if p_event_at>t or p_event_at<t-interval '5 minutes' then return false; end if;
 select q.ticket_id into ticket from social_automation.ig_dm_live_deletion_requests q join public.support_requests s on s.id=q.ticket_id
 where q.state='waiting' and q.code_sha256=p_digest and q.issued_at<=p_event_at and q.expires_at>t
 and s.category='PRIVACY_ACCOUNT' and s.status='IN_REVIEW' and s.order_id is null and s.user_id is null
 and exists(select 1 from social_automation.ig_dm_live_guest_intake_receipts r where r.ticket_id=q.ticket_id) for share of s;
 if not found then return false; end if;
 update social_automation.ig_dm_live_deletion_requests set state='verified',code_sha256=null,person_id=p_person,verified_at=t,expires_at=t+interval '24 hours' where ticket_id=ticket;
 tok:=social_automation.ig_dm_live_subject_token(p_account,p_person);
 insert into social_automation.ig_dm_live_suppression(account_id,subject_token) values(p_account,tok) on conflict do nothing;
 return true;
end $$;

create or replace function social_automation.ig_dm_live_retention_cleanup()
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare t timestamptz; retired integer; erased integer; requests jsonb; receipts integer;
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

revoke all on function social_automation.ig_dm_live_deletion_authorize(uuid,uuid,uuid),social_automation.ig_dm_live_deletion_capture(text,text,text,timestamptz) from public,anon,authenticated,service_role;
