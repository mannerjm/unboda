-- No customer, mailbox, support ticket or notification fixture is created.
do $$
begin
 if social_automation.ig_dm_live_guest_intake(null,null,repeat('a',64),clock_timestamp(),'synthetic@example.invalid') is not null then raise exception 'UNAUTHORIZED_INTAKE'; end if;
 if social_automation.ig_dm_live_guest_intake(null,null,'bad',clock_timestamp(),'synthetic@example.invalid') is not null then raise exception 'BAD_DIGEST'; end if;
 if social_automation.ig_dm_live_guest_intake(null,null,repeat('a',64),clock_timestamp(),'invalid') is not null then raise exception 'BAD_EMAIL'; end if;
 if exists(select 1 from social_automation.ig_dm_live_guest_intake_receipts) then raise exception 'UNEXPECTED_RECEIPT'; end if;
 if not (select relrowsecurity from pg_class where oid='social_automation.ig_dm_live_guest_intake_receipts'::regclass) then raise exception 'RLS_MISSING'; end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) as r where has_function_privilege(r,'social_automation.ig_dm_live_guest_intake(uuid,uuid,text,timestamptz,text)','execute')) then raise exception 'EXPOSED_INTAKE'; end if;
end $$;
