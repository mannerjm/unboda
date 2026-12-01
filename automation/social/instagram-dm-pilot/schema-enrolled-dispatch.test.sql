begin;
set local role service_role;
do $$
declare t timestamptz:=clock_timestamp(); digest text:='abcdef12'||repeat('a',56); e text:='ABCDEF12';
begin
 if has_table_privilege('anon','public.ig_dm_enrolled_pilot_delivery','select') or has_table_privilege('authenticated','public.ig_dm_enrolled_pilot_delivery','insert') or has_function_privilege('anon','public.ig_dm_enrolled_pilot_claim(text,text,text,text,text,text,timestamptz)','execute') or has_function_privilege('authenticated','public.ig_dm_enrolled_pilot_finish(text,text,text,boolean)','execute') then raise exception 'permission leak';end if;
 if (select enabled from public.ig_dm_enrolled_pilot_switch) then raise exception 'default enabled';end if;
 insert into public.instagram_dm_pilot_enrollment(challenge_sha256,expected_username,issued_at,expires_at,tester_id,dm_at,comment_id,media_id,comment_at) values(digest,'unboda_test',t-interval '1 minute',t+interval '10 minutes','990001',t-interval '30 seconds','990002','990003',t);
 if public.ig_dm_enrolled_pilot_claim('first','990001','990002','990003',digest,e,t) then raise exception 'disabled bypass';end if;
 update public.ig_dm_enrolled_pilot_switch set enabled=true;
 if public.ig_dm_enrolled_pilot_claim('first','990099','990002','990003',digest,e,t) then raise exception 'wrong tester';end if;
 if public.ig_dm_enrolled_pilot_claim('first','990001','990004','990003',digest,e,t) then raise exception 'wrong comment';end if;
 if public.ig_dm_enrolled_pilot_claim('first','990001','990002','990003',digest,'11111111',t) then raise exception 'wrong code';end if;
 if public.ig_dm_enrolled_pilot_claim('link','990001','990002','990003',digest,e,t) then raise exception 'link before send';end if;
 if not public.ig_dm_enrolled_pilot_claim('first','990001','990002','990003',digest,e,t) then raise exception 'first claim denied';end if;
 if public.ig_dm_enrolled_pilot_claim('first','990001','990002','990003',digest,e,t) then raise exception 'duplicate first';end if;
 if public.ig_dm_enrolled_pilot_claim('link','990001','990002','990003',digest,e,clock_timestamp()) then raise exception 'link before finish';end if;
 if not public.ig_dm_enrolled_pilot_finish('first','990002','990001',true) then raise exception 'finish first failed';end if;
 if public.ig_dm_enrolled_pilot_claim('link','990001','990002','990003',digest,e,t) then raise exception 'reply predates send';end if;
 if not public.ig_dm_enrolled_pilot_claim('link','990001','990002','990003',digest,e,clock_timestamp()) then raise exception 'link claim denied';end if;
 if not public.ig_dm_enrolled_pilot_finish('link','990002','990001',false) then raise exception 'uncertain finish denied';end if;
 if public.ig_dm_enrolled_pilot_claim('link','990001','990002','990003',digest,e,clock_timestamp()) then raise exception 'retry allowed';end if;
 if (select state from public.ig_dm_enrolled_pilot_delivery where comment_id='990002')<>'link_uncertain' then raise exception 'uncertain not retained';end if;
 delete from public.instagram_dm_pilot_enrollment;
 insert into public.instagram_dm_pilot_enrollment(challenge_sha256,expected_username,issued_at,expires_at,tester_id,dm_at,comment_id,media_id,comment_at) values(repeat('b',64),'unboda_test',t-interval '1 minute',t+interval '10 minutes','990001',t-interval '30 seconds','990004','990005',t);
 if public.ig_dm_enrolled_pilot_claim('first','990001','990004','990005',repeat('b',64),'BBBBBBBB',t) then raise exception 'hourly cap bypass';end if;
end $$;
select 'PASS: grants, disabled, enrollment, recipient, code, first/link sequence, dedup, uncertain state, hourly cap' as result;
rollback;