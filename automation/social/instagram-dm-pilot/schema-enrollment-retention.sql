-- Enrollment-only retention. Does not touch existing cron jobs, customers, payments, or other tables.
-- Supabase-managed pg_cron; enable if absent. No external network or new paid service.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
 'unboda_ig_dm_enrollment_expiry_v1',
 '*/5 * * * *',
 $$delete from public.instagram_dm_pilot_enrollment where expires_at <= clock_timestamp()$$
);
-- Temporary job for the pilot; unschedule after the pilot handoff.
