-- Review candidate only; apply after db-public-retention.sql and db-public-subject-erasure.sql.
-- No grants to API roles. Requires separately reviewed dedicated server runtime.
-- Existing support ticket, operator identity and audit schema are reused.
create table social_automation.ig_dm_live_deletion_requests(
 ticket_id uuid primary key references public.support_requests(id) on delete restrict,
 state text not null check(state in ('waiting','verified','pending','completed','expired')),
 code_sha256 text unique check(code_sha256 ~ '^[a-f0-9]{64}$'),
 person_id text check(person_id ~ '^[0-9]{5,30}$' and person_id<>'17841436588126954'),
 issued_at timestamptz not null,
 expires_at timestamptz not null check(expires_at>issued_at),
 verified_at timestamptz,
 completed_at timestamptz,
 check((state='waiting' and code_sha256 is not null and person_id is null and verified_at is null and completed_at is null)
 or (state in ('verified','pending') and code_sha256 is null and person_id is not null and verified_at is not null and completed_at is null)
 or (state in ('completed','expired') and code_sha256 is null and person_id is null and verified_at is null and completed_at is not null))
);
alter table social_automation.ig_dm_live_deletion_requests enable row level security;
revoke all on social_automation.ig_dm_live_deletion_requests from public,anon,authenticated,service_role;

-- Server must independently check AAL2, dedicated approver and same-origin.
-- Lock the actual operator and ticket during each privileged write so concurrent
-- revocation or ticket reassignment cannot invalidate the authorization check.
create function social_automation.ig_dm_live_deletion_authorize(p_operator uuid,p_auth uuid,p_ticket uuid)
returns boolean language plpgsql volatile security invoker set search_path=pg_catalog as $$
begin
 perform 1 from public.operator_roles where id=p_operator and auth_user_id=p_auth
 and role='CS_OPERATOR' and is_active and revoked_at is null for share;
 if not found then return false; end if;
 perform 1 from public.support_requests where id=p_ticket and category='PRIVACY_ACCOUNT'
 and status='IN_REVIEW' and order_id is null for share;
 return found;
end $$;
create function social_automation.ig_dm_live_deletion_audit(p_operator uuid,p_auth uuid,p_ticket uuid,p_reason text)
returns void language plpgsql volatile security invoker set search_path=pg_catalog as $$
begin
 if p_reason not in ('IG_DELETION_CHALLENGE_ISSUED','IG_DELETION_PENDING_RECONCILIATION','IG_DELETION_DB_ERASED') then raise exception 'INVALID_AUDIT_REASON'; end if;
 insert into public.operator_audit_events(operator_id,operator_auth_user_id,action,target_type,target_reference_hash,outcome,correlation_id,reason)
 values(p_operator,p_auth,'SUPPORT_REQUEST_UPDATE','SUPPORT_REQUEST',encode(sha256(convert_to(p_ticket::text,'UTF8')),'hex'),'SUCCESS',gen_random_uuid(),p_reason);
end $$;
create function social_automation.ig_dm_live_deletion_operator(p_action text,p_operator uuid,p_auth uuid,p_ticket uuid)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare q social_automation.ig_dm_live_deletion_requests%rowtype; t timestamptz; code text; r jsonb;
begin
 if current_setting('transaction_isolation')<>'read committed' or coalesce(p_action,'') not in ('issue','status','execute') then return null; end if;
 perform pg_advisory_xact_lock(928341,112027);
 if not social_automation.ig_dm_live_deletion_authorize(p_operator,p_auth,p_ticket) then return null; end if;
 t:=clock_timestamp();
 select * into q from social_automation.ig_dm_live_deletion_requests where ticket_id=p_ticket;
 if q.state in ('waiting','verified') and q.expires_at<=t then
  update social_automation.ig_dm_live_deletion_requests set state='expired',code_sha256=null,person_id=null,verified_at=null,completed_at=t where ticket_id=p_ticket;
  q.state:='expired';
 end if;
 if p_action='status' then return jsonb_build_object('state',coalesce(q.state,'NOT_ISSUED')); end if;
 if p_action='issue' then
  if q.state is not null and q.state<>'expired' then return null; end if;
  if (select count(*) from social_automation.ig_dm_live_deletion_requests where state in ('waiting','verified','pending') and (state='pending' or expires_at>t))>=100 then return null; end if;
  code:=encode(extensions.gen_random_bytes(16),'hex');
  insert into social_automation.ig_dm_live_deletion_requests(ticket_id,state,code_sha256,issued_at,expires_at)
  values(p_ticket,'waiting',encode(sha256(convert_to(code,'UTF8')),'hex'),t,t+interval '30 minutes')
  on conflict(ticket_id) do update set state='waiting',code_sha256=excluded.code_sha256,issued_at=excluded.issued_at,expires_at=excluded.expires_at,person_id=null,verified_at=null,completed_at=null
  where ig_dm_live_deletion_requests.state='expired';
  if not found then return null; end if;
  perform social_automation.ig_dm_live_deletion_audit(p_operator,p_auth,p_ticket,'IG_DELETION_CHALLENGE_ISSUED');
  return jsonb_build_object('state','WAITING_FOR_SIGNED_DM','challenge','운보다 삭제 '||code,'expiresAt',t+interval '30 minutes');
 end if;
 if q.state='completed' then return jsonb_build_object('state','ALREADY_DB_ERASED'); end if;
 if q.state is null or q.state not in ('verified','pending') then return null; end if;
 r:=social_automation.ig_dm_live_erase_subject('17841436588126954',q.person_id);
 if r->>'state'='PENDING_INFLIGHT_RECONCILIATION' then
  if q.state<>'pending' then
   update social_automation.ig_dm_live_deletion_requests set state='pending' where ticket_id=p_ticket;
   perform social_automation.ig_dm_live_deletion_audit(p_operator,p_auth,p_ticket,'IG_DELETION_PENDING_RECONCILIATION');
  end if;
  return jsonb_build_object('state','PENDING_INFLIGHT_RECONCILIATION');
 end if;
 if r->>'state' is distinct from 'ERASED_WITH_SUPPRESSION_TOKEN' then raise exception 'UNVERIFIED_ERASURE'; end if;
 update social_automation.ig_dm_live_deletion_requests set state='completed',person_id=null,verified_at=null,completed_at=t where ticket_id=p_ticket;
 perform social_automation.ig_dm_live_deletion_audit(p_operator,p_auth,p_ticket,'IG_DELETION_DB_ERASED');
 -- No support resolution, email, or claim about data held outside this database.
 return jsonb_build_object('state','DB_ERASED_WITH_SUPPRESSION_TOKEN');
end $$;
create function social_automation.ig_dm_live_deletion_capture(p_account text,p_person text,p_digest text,p_event_at timestamptz)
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
 and s.category='PRIVACY_ACCOUNT' and s.status='IN_REVIEW' and s.order_id is null for share of s;
 if not found then return false; end if;
 update social_automation.ig_dm_live_deletion_requests set state='verified',code_sha256=null,person_id=p_person,verified_at=t,expires_at=t+interval '24 hours' where ticket_id=ticket;
 tok:=social_automation.ig_dm_live_subject_token(p_account,p_person);
 insert into social_automation.ig_dm_live_suppression(account_id,subject_token) values(p_account,tok) on conflict do nothing;
 return true;
end $$;
-- This helper is intended to be called by the existing retention entry point.
-- Unresolved pending cases deliberately remain until operator reconciliation.
create function social_automation.ig_dm_live_deletion_expire()
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare t timestamptz; n integer; removed integer;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'DELETION_ISOLATION'; end if;
 perform pg_advisory_xact_lock(928341,112027);
 t:=clock_timestamp();
 update social_automation.ig_dm_live_deletion_requests set state='expired',code_sha256=null,person_id=null,verified_at=null,completed_at=t
 where state in ('waiting','verified') and expires_at<=t;
 get diagnostics n=row_count;
 delete from social_automation.ig_dm_live_deletion_requests q where q.state in ('completed','expired') and q.completed_at<=t-interval '7 days'
 and exists(select 1 from public.support_requests s where s.id=q.ticket_id and s.status='RESOLVED');
 get diagnostics removed=row_count;
 return jsonb_build_object('expired',n,'removed',removed);
end $$;
revoke all on function social_automation.ig_dm_live_deletion_authorize(uuid,uuid,uuid),social_automation.ig_dm_live_deletion_audit(uuid,uuid,uuid,text),social_automation.ig_dm_live_deletion_operator(text,uuid,uuid,uuid),social_automation.ig_dm_live_deletion_capture(text,text,text,timestamptz),social_automation.ig_dm_live_deletion_expire() from public,anon,authenticated,service_role;
