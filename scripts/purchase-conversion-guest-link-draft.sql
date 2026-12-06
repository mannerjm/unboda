-- Staging draft only; requires guest-store draft. Never apply to production.
alter table public.purchase_preview_continuations add column linked_profile_id uuid references public.profiles(id) on delete cascade;
alter table public.purchase_preview_continuations add constraint purchase_preview_link_consistency check ((linked_profile_id is null)=(consumed_at is null));
create function public.link_purchase_preview_draft(p_id uuid,p_hash text,p_product text,p_user uuid,p_profile uuid)
returns uuid language plpgsql security invoker set search_path='' as $fn$
declare d public.purchase_preview_continuations%rowtype; b jsonb; chosen uuid; n integer; v_gender text; v_calendar text; v_time time; v_date date; v_known boolean; v_leap boolean; v_relation text; v_label text; v_status text;
begin
 if p_product not in ('wealth','money-shared-finance') then raise exception 'DRAFT_UNAVAILABLE'; end if;
 select * into d from public.purchase_preview_continuations where id=p_id and secret_hash=p_hash and product_id=p_product and claimed_by=p_user and expires_at>clock_timestamp() for update;
 if not found then raise exception 'DRAFT_UNAVAILABLE'; end if;
 select status into v_status from public.account_lifecycles where user_id=p_user order by generation desc limit 1 for update;
 if v_status is distinct from 'ACTIVE' then raise exception 'DRAFT_UNAVAILABLE'; end if;
 b:=d.birth->'calculationInput';
 if d.birth->>'representation' is distinct from 'as-entered' or d.birth->>'version' is distinct from '1' or jsonb_typeof(b->'birthTimeKnown') is distinct from 'boolean' or jsonb_typeof(b->'isLeapMonth') is distinct from 'boolean' then raise exception 'DRAFT_UNAVAILABLE'; end if;
 v_gender:=case b->>'gender' when '남성' then 'male' when '여성' then 'female' else null end;
 v_calendar:=case b->>'calendarType' when '양력' then 'solar' when '음력' then 'lunar' else null end;
 v_date:=(b->>'birthDate')::date; v_time:=(b->>'birthTime')::time; v_known:=(b->>'birthTimeKnown')::boolean; v_leap:=(b->>'isLeapMonth')::boolean; v_relation:=b->>'relationshipType'; v_label:=b->>'label';
 if v_gender is null or v_calendar is null or v_date is null or v_time is null or v_relation is null or v_relation not in ('self','spouse','child','parent','sibling','other') or v_label is null or length(trim(v_label)) not between 1 and 100 or (not v_known and v_time<>time '12:00') or (v_calendar='solar' and v_leap) then raise exception 'DRAFT_UNAVAILABLE'; end if;
 -- Staging proof uses a short table-level write lock to serialize with ordinary profile inserts.
 -- Before public release replace with a coordinated per-account locking strategy across all writers.
 lock table public.profiles in share row exclusive mode;
 if d.consumed_at is not null then
   if p_profile is not null and p_profile<>d.linked_profile_id then raise exception 'DRAFT_UNAVAILABLE'; end if;
   p_profile:=d.linked_profile_id;
 end if;
 if p_profile is not null then
   select id into chosen from public.profiles where id=p_profile and user_id=p_user and relationship_type=v_relation and birth_date=v_date and birth_time=v_time and birth_time_known=v_known and gender=v_gender and calendar_type=v_calendar and is_leap_month=v_leap;
   if chosen is null then raise exception 'DRAFT_UNAVAILABLE'; end if;
 else
   if exists(select 1 from public.profiles where user_id=p_user and relationship_type=v_relation and birth_date=v_date and birth_time=v_time and birth_time_known=v_known and gender=v_gender and calendar_type=v_calendar and is_leap_month=v_leap) then raise exception 'DRAFT_REVIEW_REQUIRED'; end if;
   select count(*) into n from public.profiles where user_id=p_user;
   if n>=10 or (v_relation='self' and exists(select 1 from public.profiles where user_id=p_user and relationship_type='self')) then raise exception 'DRAFT_REVIEW_REQUIRED'; end if;
   insert into public.profiles(user_id,label,relationship_type,birth_date,birth_time,birth_time_known,gender,calendar_type,is_leap_month) values(p_user,v_label,v_relation,v_date,v_time,v_known,v_gender,v_calendar,v_leap) returning id into chosen;
 end if;
 if d.consumed_at is null then
   update public.purchase_preview_continuations set linked_profile_id=chosen,consumed_at=clock_timestamp(),revision=revision+1 where id=d.id and expires_at>clock_timestamp();
   if not found then raise exception 'DRAFT_UNAVAILABLE'; end if;
   -- The explicit "이 사주로 결제하기" click selects this profile for checkout.
   insert into public.active_profiles(user_id,profile_id) values(p_user,chosen) on conflict(user_id) do update set profile_id=excluded.profile_id,updated_at=clock_timestamp();
 end if;
 return chosen;
end $fn$;
revoke all on function public.link_purchase_preview_draft(uuid,text,text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.link_purchase_preview_draft(uuid,text,text,uuid,uuid) to service_role;
