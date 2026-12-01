-- Enrollment-only retention. Does not touch existing cron jobs, customers, payments, or other tables.
-- pg_cron must be enabled and checked before running this migration.
select cron.schedule(
 'unboda_ig_dm_enrollment_expiry_v1',
 '*/5 * * * *',
 $$delete from public.instagram_dm_pilot_enrollment where expires_at <= clock_timestamp()$$
);
-- Temporary job for the pilot; unschedule after the pilot handoff.
