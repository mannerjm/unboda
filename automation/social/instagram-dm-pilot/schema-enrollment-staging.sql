-- Dedicated staging-first registration, not a live delivery migration.
-- No row is created automatically. Activate only for a user-authorized test account.
create table public.instagram_dm_pilot_enrollment (
  singleton boolean primary key default true check(singleton),
  challenge_sha256 text not null check(challenge_sha256 ~ '^[a-f0-9]{64}$'),
  expected_username text not null check(expected_username ~ '^[a-z0-9._]{1,30}$'),
  issued_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  tester_id text check(tester_id ~ '^[0-9]{5,30}$'),
  dm_at timestamptz,
  comment_id text check(comment_id ~ '^[0-9]{5,30}$'),
  media_id text check(media_id ~ '^[0-9]{5,30}$'),
  comment_at timestamptz,
  check(expires_at>issued_at and expires_at<=issued_at+interval '20 minutes'),
  check((tester_id is null)=(dm_at is null)),
  check((comment_id is null)=(media_id is null) and (comment_id is null)=(comment_at is null)),
  check(comment_id is null or tester_id is not null)
);
alter table public.instagram_dm_pilot_enrollment enable row level security;
revoke all on public.instagram_dm_pilot_enrollment from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.instagram_dm_pilot_enrollment to service_role;
create function public.ig_dm_enrollment_capture(p_kind text,p_person text,p_digest text,p_username text,p_comment text,p_media text,p_event_at timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v public.instagram_dm_pilot_enrollment%rowtype; n timestamptz:=clock_timestamp();
begin
 if p_person is null or p_person !~ '^[0-9]{5,30}$' or p_event_at is null or p_event_at>n+interval '1 minute' or p_event_at<n-interval '5 minutes' then return false; end if;
 select * into v from public.instagram_dm_pilot_enrollment where singleton=true for update;
 if not found or v.expires_at<=n or p_event_at<v.issued_at then return false; end if;
 if p_kind='dm' and v.tester_id is null and p_digest=v.challenge_sha256 and p_username is null and p_comment is null and p_media is null then
   update public.instagram_dm_pilot_enrollment set tester_id=p_person,dm_at=p_event_at where singleton=true;
   return true;
 elsif p_kind='comment' and v.tester_id=p_person and v.comment_id is null and p_username=v.expected_username and p_digest is null and p_event_at>=v.dm_at and p_comment ~ '^[0-9]{5,30}$' and p_media ~ '^[0-9]{5,30}$' then
   update public.instagram_dm_pilot_enrollment set comment_id=p_comment,media_id=p_media,comment_at=p_event_at where singleton=true;
   return true;
 end if;
 return false;
end $$;
revoke all on function public.ig_dm_enrollment_capture(text,text,text,text,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.ig_dm_enrollment_capture(text,text,text,text,text,text,timestamptz) to service_role;
-- No raw text, tokens or usernames from unrelated customers stored.
-- Before production activation, configure separate automatic cleanup or an explicit
-- deletion gate and confirm it; do not keep enrollment records after pilot handoff.
