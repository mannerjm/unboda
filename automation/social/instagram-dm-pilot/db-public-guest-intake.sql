-- Review candidate: nonmember email intake into existing support_requests.
-- No auth user creation, no raw mailbox text, no public API grants.
-- Requires a trusted mailbox lookup and existing operator MFA/approver checks.
create table social_automation.ig_dm_live_guest_intake_receipts(
 source_digest text primary key check(source_digest ~ '^[a-f0-9]{64}$'),
 ticket_id uuid not null unique references public.support_requests(id) on delete restrict,
 received_at timestamptz not null
);
alter table social_automation.ig_dm_live_guest_intake_receipts enable row level security;
revoke all on social_automation.ig_dm_live_guest_intake_receipts from public,anon,authenticated,service_role;
create function social_automation.ig_dm_live_guest_intake(p_operator uuid,p_auth uuid,p_source_digest text,p_received_at timestamptz,p_contact_email text)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog as $$
declare t timestamptz; ticket uuid; email text; prior record;
begin
 if current_setting('transaction_isolation')<>'read committed' then return null; end if;
 if coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$' or p_received_at is null then return null; end if;
 email:=lower(btrim(p_contact_email));
 if email is null or length(email)>254 or email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$' then return null; end if;
 perform pg_advisory_xact_lock(928341,112027);
 perform 1 from public.operator_roles where id=p_operator and auth_user_id=p_auth and role='CS_OPERATOR' and is_active and revoked_at is null for share;
 if not found then return null; end if;
 t:=clock_timestamp();
 if p_received_at>t or p_received_at<t-interval '7 days' then return null; end if;
 select r.ticket_id,s.contact_email,s.user_id,s.category,s.order_id,r.received_at into prior
 from social_automation.ig_dm_live_guest_intake_receipts r join public.support_requests s on s.id=r.ticket_id
 where r.source_digest=p_source_digest;
 if found then
  if prior.contact_email is distinct from email or prior.received_at is distinct from p_received_at or prior.user_id is not null or prior.order_id is not null or prior.category is distinct from 'PRIVACY_ACCOUNT' then return null; end if;
  return jsonb_build_object('state','ALREADY_REGISTERED','ticketId',prior.ticket_id);
 end if;
 -- Existing notification trigger will enqueue only the usual OWNER_NEW_REQUEST.
 -- Do not invoke delivery here; no automatic response or verification code email.
 insert into public.support_requests(user_id,contact_email,category,message,order_id,status)
 values(null,email,'PRIVACY_ACCOUNT','Instagram 자동 안내 데이터 삭제 요청 (이메일 접수). 본인 확인 전 삭제 금지.',null,'OPEN') returning id into ticket;
 insert into social_automation.ig_dm_live_guest_intake_receipts(source_digest,ticket_id,received_at) values(p_source_digest,ticket,p_received_at);
 insert into public.operator_audit_events(operator_id,operator_auth_user_id,action,target_type,target_reference_hash,outcome,correlation_id,reason)
 values(p_operator,p_auth,'SUPPORT_REQUEST_UPDATE','SUPPORT_REQUEST',encode(sha256(convert_to(ticket::text,'UTF8')),'hex'),'SUCCESS',gen_random_uuid(),'IG_GUEST_EMAIL_INTAKE');
 return jsonb_build_object('state','REGISTERED','ticketId',ticket);
end $$;
revoke all on function social_automation.ig_dm_live_guest_intake(uuid,uuid,text,timestamptz,text) from public,anon,authenticated,service_role;
-- Receipt retention: review alongside support ticket retention. Never delete a
-- receipt while its source is still admissible. No scheduler or deletion here.
-- Guest completion must use the reviewed manual email response path, not the
-- existing member-only login-link notification. No changes to those triggers.
