-- Isolated, opt-in pilot outbox. All claims serialized by the singleton row.
-- Never used for public campaigns. Enrollment must be fresh and exact.
create table public.ig_dm_enrolled_pilot_switch (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into public.ig_dm_enrolled_pilot_switch(singleton,enabled) values(true,false);
create table public.ig_dm_enrolled_pilot_delivery (
 comment_id text primary key check(comment_id ~ '^[0-9]{5,30}$'),
 tester_id text not null check(tester_id ~ '^[0-9]{5,30}$'),
 media_id text not null check(media_id ~ '^[0-9]{5,30}$'),
 challenge_sha256 text not null unique check(challenge_sha256 ~ '^[a-f0-9]{64}$'),
 state text not null check(state in ('first_claimed','waiting_reply','first_uncertain','link_claimed','link_sent','link_uncertain')),
 created_at timestamptz not null default clock_timestamp(),
 sent_at timestamptz,
 link_claimed_at timestamptz,
 unique(tester_id,media_id)
);
alter table public.ig_dm_enrolled_pilot_switch enable row level security;
alter table public.ig_dm_enrolled_pilot_delivery enable row level security;
revoke all on public.ig_dm_enrolled_pilot_switch,public.ig_dm_enrolled_pilot_delivery from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.ig_dm_enrolled_pilot_switch,public.ig_dm_enrolled_pilot_delivery to service_role;
create function public.ig_dm_enrolled_pilot_claim(p_stage text,p_tester text,p_comment text,p_media text,p_digest text,p_code text,p_event_at timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare e public.instagram_dm_pilot_enrollment%rowtype; n timestamptz:=clock_timestamp(); allowed boolean; h bigint; d bigint; c bigint;
begin
 select enabled into allowed from public.ig_dm_enrolled_pilot_switch where singleton=true for update;
 if allowed is distinct from true or p_event_at is null or p_event_at>n+interval '1 minute' or p_event_at<n-interval '5 minutes' then return false; end if;
 select * into e from public.instagram_dm_pilot_enrollment where singleton=true for update;
 if not found or e.expires_at<=n or e.expected_username<>'unboda_test' or e.tester_id is null or e.comment_id is null or p_tester is distinct from e.tester_id or p_comment is distinct from e.comment_id or p_media is distinct from e.media_id or p_digest is distinct from e.challenge_sha256 or p_code is distinct from upper(left(e.challenge_sha256,8)) then return false; end if;
 select count(*) filter(where ts>=n-interval '1 hour'),count(*) into h,d
 from (select created_at as ts from public.ig_dm_enrolled_pilot_delivery where created_at>=n-interval '24 hours' union all select link_claimed_at from public.ig_dm_enrolled_pilot_delivery where link_claimed_at>=n-interval '24 hours') attempts;
 if h>=2 or d>=4 then return false; end if;
 if p_stage='first' and p_event_at=e.comment_at then
  insert into public.ig_dm_enrolled_pilot_delivery(comment_id,tester_id,media_id,challenge_sha256,state) values(e.comment_id,e.tester_id,e.media_id,e.challenge_sha256,'first_claimed') on conflict do nothing;
 elsif p_stage='link' then
  update public.ig_dm_enrolled_pilot_delivery set state='link_claimed',link_claimed_at=n where comment_id=e.comment_id and tester_id=e.tester_id and media_id=e.media_id and challenge_sha256=e.challenge_sha256 and state='waiting_reply' and sent_at<=p_event_at and sent_at>=n-interval '24 hours';
 else return false; end if;
 get diagnostics c=row_count;
 return c=1;
end $$;
revoke all on function public.ig_dm_enrolled_pilot_claim(text,text,text,text,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.ig_dm_enrolled_pilot_claim(text,text,text,text,text,text,timestamptz) to service_role;
create function public.ig_dm_enrolled_pilot_finish(p_stage text,p_comment text,p_tester text,p_confirmed boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare c bigint;
begin
 if p_stage='first' then
  update public.ig_dm_enrolled_pilot_delivery set state=case when p_confirmed is true then 'waiting_reply' else 'first_uncertain' end,sent_at=case when p_confirmed is true then clock_timestamp() else null end where comment_id=p_comment and tester_id=p_tester and state='first_claimed';
 elsif p_stage='link' then
  update public.ig_dm_enrolled_pilot_delivery set state=case when p_confirmed is true then 'link_sent' else 'link_uncertain' end where comment_id=p_comment and tester_id=p_tester and state='link_claimed';
 else return false; end if;
 get diagnostics c=row_count;
 return c=1;
end $$;
revoke all on function public.ig_dm_enrolled_pilot_finish(text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.ig_dm_enrolled_pilot_finish(text,text,text,boolean) to service_role;
-- Preserve deduplication across retries and enrollment expiry for seven days.
-- Freshness and signed-event checks prevent replay after the retention cutoff.
select cron.schedule('unboda_ig_dm_enrolled_delivery_expiry_v1','*/5 * * * *',$$delete from public.ig_dm_enrolled_pilot_delivery where created_at<clock_timestamp()-interval '7 days'$$);
