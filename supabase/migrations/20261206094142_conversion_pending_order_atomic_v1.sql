-- Verified in disposable CI and applied to existing staging as 20261206094142.
-- Production deployment remains gated on release review and TEST checkout.
-- The caller is the authenticated server's service-role client, after
-- verifying the named sandbox account, signed checkout and current price.
-- This function does not contact Toss or authorize a payment.
begin;
create function public.create_conversion_pending_order_v1(
 p_user_id uuid,p_profile_id uuid,p_profile_updated_at timestamptz,
 p_generation integer,p_product_id text,p_amount integer,p_edition text,
 p_reference jsonb,p_input jsonb
) returns setof public.orders
language plpgsql security invoker set search_path = ''
as $$
declare
 p public.profiles%rowtype;
 a public.active_profiles%rowtype;
 l public.account_lifecycles%rowtype;
 o public.orders%rowtype;
 expected jsonb;
begin
 if p_product_id is null or p_product_id not in ('wealth','money-shared-finance')
    or p_amount is null or p_amount<=0 or p_edition is null or p_edition !~ '^YEAR:[0-9]{4}$'
    or p_profile_updated_at is null or p_generation is null then
  raise exception 'CONVERSION_ORDER_CHANGED';
 end if;
 -- Lock the latest lifecycle and selection until this transaction commits.
 select * into l from public.account_lifecycles where user_id=p_user_id
   order by generation desc limit 1 for update;
 if not found or l.generation<>p_generation or l.status<>'ACTIVE' or l.paid_eligibility_status<>'VERIFIED_ADULT' then
  raise exception 'CONVERSION_ORDER_CHANGED';
 end if;
 select * into a from public.active_profiles where user_id=p_user_id for update;
 if not found or a.profile_id is distinct from p_profile_id then raise exception 'CONVERSION_ORDER_CHANGED'; end if;
 select * into p from public.profiles where id=p_profile_id and user_id=p_user_id for update;
 if not found or p.updated_at is distinct from p_profile_updated_at or p.birth_time_known is null then
  raise exception 'CONVERSION_ORDER_CHANGED';
 end if;
 -- Reject future range rows without needing their review-only columns to exist.
 if to_jsonb(p)->>'birth_time_precision' is not null then raise exception 'CONVERSION_ORDER_CHANGED'; end if;
 expected:=jsonb_build_object('version',1,'birthData',jsonb_build_object(
  'birthDate',to_char(p.birth_date,'YYYY-MM-DD'),'birthTime',left(p.birth_time::text,5),
  'birthTimeKnown',p.birth_time_known,'calendarType',case p.calendar_type when 'solar' then '양력' else '음력' end,
  'isLeapMonth',p.is_leap_month,'gender',case p.gender when 'male' then '남성' else '여성' end));
 if p_input is distinct from expected then raise exception 'CONVERSION_ORDER_CHANGED'; end if;
 if exists(select 1 from public.entitlements e where e.user_id=p_user_id and e.profile_id=p_profile_id
  and e.resource_id=p_product_id and e.resource_type='paid_analysis' and e.analysis_edition_key=p_edition
  and e.is_active and (e.service_expires_at is null or e.service_expires_at>now())) then
  raise exception 'CONVERSION_ALREADY_OWNED';
 end if;
 -- Existing partial unique index is the authoritative concurrent-order barrier.
 insert into public.orders(user_id,profile_id,product_id,amount,status,payment_provider,analysis_edition_key,analysis_reference_snapshot,analysis_input_snapshot)
 values(p_user_id,p_profile_id,p_product_id,p_amount,'pending','toss',p_edition,p_reference,p_input)
 on conflict do nothing returning * into o;
 if not found then
  select * into o from public.orders where user_id=p_user_id and profile_id=p_profile_id and product_id=p_product_id
   and analysis_edition_key=p_edition and status in ('pending','paid') for update;
  if not found or o.status<>'pending' or o.payment_provider is distinct from 'toss' or o.amount is distinct from p_amount
   or o.analysis_input_snapshot is distinct from p_input or o.analysis_reference_snapshot is distinct from p_reference then
   raise exception 'CONVERSION_ORDER_CHANGED';
  end if;
 end if;
 -- Initialize only once. Do not overwrite an existing provider record or
 -- restart an in-progress reconciliation on a repeated checkout request.
 insert into public.toss_payment_records(order_id,expected_amount,reconciliation_status,confirmation_started_at,updated_at,last_attempt_at)
 values(o.id,o.amount,'confirmation_started',now(),now(),now())
 on conflict(order_id) do nothing;
 return next o;
end;
$$;
revoke all on function public.create_conversion_pending_order_v1(uuid,uuid,timestamptz,integer,text,integer,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.create_conversion_pending_order_v1(uuid,uuid,timestamptz,integer,text,integer,text,jsonb,jsonb) to service_role;
commit;
