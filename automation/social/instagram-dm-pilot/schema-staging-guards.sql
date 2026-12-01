-- Staging-only pilot. Never apply to production until reviewed.
-- Disabled by default; no external calls or triggers.
create table public.instagram_dm_pilot_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into public.instagram_dm_pilot_control(singleton,enabled) values(true,false);
create table public.instagram_dm_pilot_campaigns (
  media_id text primary key check(media_id ~ '^[0-9]{5,30}$'),
  tester_id text not null check(tester_id ~ '^[0-9]{5,30}$'),
  product_id text not null check(product_id='money-saving-discipline'),
  reply_code text not null unique check(reply_code ~ '^[A-Z0-9]{6,12}$'),
  active boolean not null default false
);
create table public.instagram_dm_pilot_deliveries (
  comment_id text primary key check(comment_id ~ '^[0-9]{5,30}$'),
  media_id text not null references public.instagram_dm_pilot_campaigns(media_id),
  tester_id text not null check(tester_id ~ '^[0-9]{5,30}$'),
  recipient_id text check(recipient_id ~ '^[0-9]{5,30}$'),
  first_message_id text unique,
  link_message_id text unique,
  state text not null check(state in ('first_claimed','waiting_reply','first_uncertain','link_claimed','link_sent','link_uncertain')),
  created_at timestamptz not null default clock_timestamp(),
  sent_at timestamptz,
  link_claimed_at timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  unique(media_id,tester_id)
);
alter table public.instagram_dm_pilot_control enable row level security;
alter table public.instagram_dm_pilot_campaigns enable row level security;
alter table public.instagram_dm_pilot_deliveries enable row level security;
revoke all on public.instagram_dm_pilot_control,public.instagram_dm_pilot_campaigns,public.instagram_dm_pilot_deliveries from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.instagram_dm_pilot_control,public.instagram_dm_pilot_campaigns,public.instagram_dm_pilot_deliveries to service_role;
-- All claim operations serialize on the singleton. Count attempts, including uncertain sends.
create function public.ig_dm_pilot_claim(p_stage text,p_comment text,p_media text,p_person text,p_code text,p_event_at timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v_enabled boolean; v_campaign public.instagram_dm_pilot_campaigns%rowtype; v_now timestamptz:=clock_timestamp(); v_hour bigint; v_day bigint; v_rows bigint;
begin
  select enabled into v_enabled from public.instagram_dm_pilot_control where singleton=true for update;
  if v_enabled is distinct from true or p_event_at is null or p_event_at>v_now+interval '1 minute' or p_event_at<v_now-interval '1 hour' then return false; end if;
  select * into v_campaign from public.instagram_dm_pilot_campaigns where media_id=p_media and active=true for share;
  if not found or p_code is distinct from v_campaign.reply_code then return false; end if;
  select count(*) filter(where at>=v_now-interval '1 hour'),count(*) into v_hour,v_day
  from (select created_at as at from public.instagram_dm_pilot_deliveries where created_at>=v_now-interval '24 hours'
  union all select link_claimed_at from public.instagram_dm_pilot_deliveries where link_claimed_at>=v_now-interval '24 hours') attempts;
  if v_hour>=2 or v_day>=4 then return false; end if;
  if p_stage='first' and p_person=v_campaign.tester_id then
    insert into public.instagram_dm_pilot_deliveries(comment_id,media_id,tester_id,state) values(p_comment,p_media,p_person,'first_claimed') on conflict do nothing;
  elsif p_stage='link' then
    update public.instagram_dm_pilot_deliveries set state='link_claimed',link_claimed_at=v_now,updated_at=v_now
    where comment_id=p_comment and media_id=p_media and tester_id=v_campaign.tester_id and recipient_id=p_person and state='waiting_reply' and sent_at>=v_now-interval '7 days' and p_event_at>=sent_at;
  else return false; end if;
  get diagnostics v_rows=row_count;
  return v_rows=1;
end $$;
revoke all on function public.ig_dm_pilot_claim(text,text,text,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.ig_dm_pilot_claim(text,text,text,text,text,timestamptz) to service_role;
-- A claimed send never reopens. Only a confirmed first response may permit a later link.
create function public.ig_dm_pilot_finish(p_comment text,p_stage text,p_confirmed boolean,p_recipient text,p_message text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v_rows bigint;
begin
 if p_confirmed is true and (p_message is null or length(p_message) not between 1 and 512 or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$') then return false; end if;
 if p_stage='first' then
   update public.instagram_dm_pilot_deliveries set state=case when p_confirmed is true then 'waiting_reply' else 'first_uncertain' end,
   recipient_id=case when p_confirmed is true then p_recipient else null end,
   first_message_id=case when p_confirmed is true then p_message else null end,
   sent_at=case when p_confirmed is true then clock_timestamp() else null end,updated_at=clock_timestamp()
   where comment_id=p_comment and state='first_claimed';
 elsif p_stage='link' then
   update public.instagram_dm_pilot_deliveries set state=case when p_confirmed is true then 'link_sent' else 'link_uncertain' end,
   link_message_id=case when p_confirmed is true then p_message else null end,updated_at=clock_timestamp()
   where comment_id=p_comment and state='link_claimed' and (p_confirmed is not true or recipient_id=p_recipient);
 else return false; end if;
 get diagnostics v_rows=row_count;
 return v_rows=1;
end $$;
revoke all on function public.ig_dm_pilot_finish(text,text,boolean,text,text) from public,anon,authenticated,service_role;
grant execute on function public.ig_dm_pilot_finish(text,text,boolean,text,text) to service_role;
-- Before activation: implement retention and reconciler, permission probe, and transport.
