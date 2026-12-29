begin;
set local role service_role;
do $$
declare t timestamptz:=clock_timestamp(); digest text:=repeat('a',64);
begin
 if has_table_privilege('anon','public.instagram_dm_pilot_enrollment','select') or has_table_privilege('authenticated','public.instagram_dm_pilot_enrollment','insert') or has_function_privilege('anon','public.ig_dm_enrollment_capture(text,text,text,text,text,text,timestamptz)','execute') or has_function_privilege('authenticated','public.ig_dm_enrollment_capture(text,text,text,text,text,text,timestamptz)','execute') then raise exception 'permission leak'; end if;
 if public.ig_dm_enrollment_capture('dm','990001',digest,null,null,null,t) then raise exception 'unenrolled bypass'; end if;
 insert into public.instagram_dm_pilot_enrollment(challenge_sha256,expected_username,issued_at,expires_at) values(digest,'unboda_test',t-interval '1 minute',t+interval '10 minutes');
 if public.ig_dm_enrollment_capture('comment','990001',null,'unboda_test','990002','990003',t) then raise exception 'comment before challenge'; end if;
 if public.ig_dm_enrollment_capture('dm','990001',repeat('b',64),null,null,null,t) then raise exception 'wrong challenge'; end if;
 if public.ig_dm_enrollment_capture('dm','990001',digest,null,null,null,t-interval '6 minutes') then raise exception 'stale challenge'; end if;
 if not public.ig_dm_enrollment_capture('dm','990001',digest,null,null,null,t) then raise exception 'valid dm rejected'; end if;
 if public.ig_dm_enrollment_capture('dm','990099',digest,null,null,null,t) then raise exception 'challenge replay'; end if;
 if public.ig_dm_enrollment_capture('comment','990099',null,'unboda_test','990002','990003',t) then raise exception 'wrong sender'; end if;
 if public.ig_dm_enrollment_capture('comment','990001',null,'other','990002','990003',t) then raise exception 'wrong username'; end if;
 if not public.ig_dm_enrollment_capture('comment','990001',null,'unboda_test','990002','990003',t) then raise exception 'valid comment rejected'; end if;
 if public.ig_dm_enrollment_capture('comment','990001',null,'unboda_test','990004','990003',t) then raise exception 'overwrite'; end if;
 delete from public.instagram_dm_pilot_enrollment;
 insert into public.instagram_dm_pilot_enrollment(challenge_sha256,expected_username,issued_at,expires_at) values(digest,'unboda_test',t-interval '19 minutes',t-interval '1 minute');
 if public.ig_dm_enrollment_capture('dm','990001',digest,null,null,null,t) then raise exception 'expired bypass'; end if;
end $$;
select 'PASS: restricted grants, no row, DM proof, time window, replay, exact tester, first comment only, expired challenge' as result;
rollback;