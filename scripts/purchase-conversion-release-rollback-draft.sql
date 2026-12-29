-- Candidate ONLY. Run as a single transaction after disabling all new pilot
-- flags, stopping the one cleanup schedule and draining in-flight requests.
-- NEVER remove the rail or roll back the marked-order-aware application if
-- even a canceled/refunded marked order exists. No customer data deletion.
-- No CASCADE, no force, no repair/backfill, no automatic production execution.
do $rollback$
declare scheduled boolean;
begin
 perform set_config('lock_timeout','2s',true);
 perform set_config('statement_timeout','10s',true);
 if to_regclass('cron.job') is not null then
  execute 'select exists(select 1 from cron.job where jobname=$1)' into scheduled using 'conversion-signup-recovery-cleanup';
  if scheduled then raise exception 'CONVERSION_ROLLBACK_SCHEDULE_PRESENT';end if;
 end if;
 -- Require the complete installed candidate. A partial install needs
 -- individual operator review, never an unconditional IF EXISTS cascade.
 lock table public.orders in access exclusive mode nowait;
 lock table public.conversion_signup_recoveries in access exclusive mode nowait;
 if exists(select 1 from public.orders where conversion_test_route_fingerprint is not null) then
  raise exception 'CONVERSION_ROLLBACK_MARKED_ORDER_EXISTS';
 end if;
 if exists(select 1 from public.conversion_signup_recoveries) then
  raise exception 'CONVERSION_ROLLBACK_RECOVERY_EXISTS';
 end if;
 drop trigger protect_conversion_test_order_route on public.orders;
 alter table public.orders drop constraint conversion_test_route_valid;
 alter table public.orders drop column conversion_test_route_fingerprint;
 drop function public.protect_conversion_test_order_route();
 drop function public.cleanup_conversion_signup_recoveries();
 drop table public.conversion_signup_recoveries;
 drop function public.register_conversion_first_profile(uuid,text,date,time,boolean,text,text,boolean);
end $rollback$;
