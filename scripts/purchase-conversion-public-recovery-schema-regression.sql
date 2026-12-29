-- Existing committed ephemeral fixture only, AFTER original rollback test.
\set ON_ERROR_STOP on
\ir purchase-conversion-signup-recovery-draft.sql
-- Simulate a row written by the old application before the new scope exists.
insert into public.conversion_signup_recoveries(user_id,product_id,bound_token,issued_at,expires_at)
 values('10000000-0000-4000-8000-000000000007','wealth','fixture.'||repeat('a',64),now(),now()+interval '1 hour');
\ir ../docs/purchase-conversion-public-guest-schema-candidate.sql
begin;
do $$ begin
 if not exists(select 1 from public.conversion_signup_recoveries where user_id='10000000-0000-4000-8000-000000000007' and recovery_scope='pilot')
 or has_table_privilege('anon','public.conversion_signup_recoveries','SELECT')
 or has_table_privilege('authenticated','public.conversion_signup_recoveries','SELECT')
 or has_table_privilege('service_role','public.conversion_signup_recoveries','UPDATE')
 then raise exception 'migration changed old row or privileges';end if;
end $$;
set local role service_role;
-- New public rows can be written for canonical single-profile product IDs.
insert into public.conversion_signup_recoveries(user_id,product_id,recovery_scope,bound_token,issued_at,expires_at) values
 ('10000000-0000-4000-8000-000000000008','career','public','fixture.'||repeat('b',64),now()-interval '2 hours',now()-interval '1 hour'),
 ('10000000-0000-4000-8000-000000000009','new-year-fortune','public','fixture.'||repeat('c',64),now(),now()+interval '1 hour');
do $$ begin
 begin
 insert into public.conversion_signup_recoveries(user_id,product_id,bound_token,issued_at,expires_at) values('10000000-0000-4000-8000-000000000010','career','fixture.'||repeat('d',64),now(),now()+interval '1 hour');
 raise exception 'pilot product allowlist widened';
 exception when check_violation then null;end;
 begin
 insert into public.conversion_signup_recoveries(user_id,product_id,recovery_scope,bound_token,issued_at,expires_at) values('10000000-0000-4000-8000-000000000010','career','invalid','fixture.'||repeat('d',64),now(),now()+interval '1 hour');
 raise exception 'invalid scope accepted';
 exception when check_violation then null;end;
 begin
 insert into public.conversion_signup_recoveries(user_id,product_id,recovery_scope,bound_token,issued_at,expires_at) values('10000000-0000-4000-8000-000000000010','career','public','fixture.'||repeat('d',64),now(),now()+interval '2 hours');
 raise exception 'extended retention accepted';
 exception when check_violation then null;end;
 begin
 insert into public.conversion_signup_recoveries(user_id,product_id,recovery_scope,bound_token,issued_at,expires_at) values('10000000-0000-4000-8000-000000000007','career','public','fixture.'||repeat('d',64),now(),now()+interval '1 hour');
 raise exception 'cross-scope duplicate accepted';
 exception when unique_violation then null;end;
 if public.cleanup_conversion_signup_recoveries()<>1 then raise exception 'public expiry cleanup failed';end if;
 if (select count(*) from public.conversion_signup_recoveries)<>2 then raise exception 'unexpired recovery removed';end if;
end $$;
reset role;
-- Exercise the unchanged cleanup batch ceiling with synthetic data only.
with inserted as (insert into auth.users(id) select gen_random_uuid() from generate_series(1,101) returning id)
insert into public.conversion_signup_recoveries(user_id,product_id,recovery_scope,bound_token,issued_at,expires_at)
 select id,'career','public','fixture.'||repeat('e',64),now()-interval '2 hours',now()-interval '1 hour' from inserted;
set local role service_role;
do $$ begin
 if public.cleanup_conversion_signup_recoveries()<>100 then raise exception 'unexpected cleanup batch size';end if;
 if (select count(*) from public.conversion_signup_recoveries where expires_at<=now())<>1 then raise exception 'unexpected expired remainder';end if;
 if public.cleanup_conversion_signup_recoveries()<>1 then raise exception 'second cleanup batch did not clear remainder';end if;
 if (select count(*) from public.conversion_signup_recoveries)<>2 then raise exception 'unexpired rows lost';end if;
end $$;
rollback;
\echo PASS public scope migration, unchanged pilot compatibility, least privilege, duplicate/TTL checks and bounded two-batch cleanup
