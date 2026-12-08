-- Candidate only. No production migration or cron change until reviewed.
-- One encrypted recovery per newly proved signup. No raw email or birth fields.
create table public.conversion_signup_recoveries(
 user_id uuid primary key references auth.users(id) on delete cascade,
 product_id text not null check(product_id in ('wealth','money-shared-finance')),
 bound_token text not null check(length(bound_token) between 66 and 3065 and bound_token ~ '^[A-Za-z0-9_-]+\.[0-9a-f]{64}$'),
 issued_at timestamptz not null,
 expires_at timestamptz not null check(expires_at=issued_at+interval '1 hour')
);
alter table public.conversion_signup_recoveries enable row level security;
revoke all on table public.conversion_signup_recoveries from public,anon,authenticated,service_role;
grant select,insert,delete on table public.conversion_signup_recoveries to service_role;
create index conversion_signup_recoveries_expiry_idx on public.conversion_signup_recoveries(expires_at);
-- Bounded cleanup, callable by a trusted existing DB scheduler only.
create function public.cleanup_conversion_signup_recoveries() returns integer
language plpgsql security invoker set search_path='' as $$
declare removed integer;
begin
 -- No UPDATE privilege is needed. Concurrent deletion is idempotent;
 -- the scheduler must use one job, and the bounded batch may briefly wait.
 -- Latest CLOSED lifecycle also purges the temporary record, even when
 -- Auth retains a tombstone. No lifecycle row is normal before verification.
 delete from public.conversion_signup_recoveries r
 where (r.expires_at<=now() or (select l.status from public.account_lifecycles l where l.user_id=r.user_id order by l.generation desc limit 1)='CLOSED')
 and r.user_id in (
  select c.user_id from public.conversion_signup_recoveries c
  where c.expires_at<=now() or (select l.status from public.account_lifecycles l where l.user_id=c.user_id order by l.generation desc limit 1)='CLOSED'
  order by c.expires_at,c.user_id limit 100
 );
 get diagnostics removed=row_count;
 return removed;
end $$;
revoke all on function public.cleanup_conversion_signup_recoveries() from public,anon,authenticated,service_role;
grant execute on function public.cleanup_conversion_signup_recoveries() to service_role;
-- Proposed schedule, NOT enabled here: existing pg_cron every 5 minutes,
-- invoking public.cleanup_conversion_signup_recoveries(). Verify scheduler
-- permission, actual run, retention and account closure behavior before flags.
