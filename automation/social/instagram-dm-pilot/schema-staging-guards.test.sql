-- Run on staging only. All fake data and switch changes roll back.
begin;
set local role service_role;
do $$
begin
 if (select enabled from public.instagram_dm_pilot_control) then raise exception 'control unexpectedly enabled'; end if;
 if has_table_privilege('anon','public.instagram_dm_pilot_deliveries','select') or has_table_privilege('authenticated','public.instagram_dm_pilot_deliveries','select') or has_function_privilege('anon','public.ig_dm_pilot_claim(text,text,text,text,text,timestamptz)','execute') or has_function_privilege('authenticated','public.ig_dm_pilot_finish(text,text,boolean,text,text)','execute') then raise exception 'permission leak'; end if;
 insert into public.instagram_dm_pilot_campaigns(media_id,tester_id,product_id,reply_code,active) values ('990001','990002','money-saving-discipline','TEST01',true),('990011','990002','money-saving-discipline','TEST02',true);
 if public.ig_dm_pilot_claim('first','990003','990001','990002','TEST01',clock_timestamp()) then raise exception 'disabled bypass'; end if;
 update public.instagram_dm_pilot_control set enabled=true;
 if public.ig_dm_pilot_claim('first','990003','990001','990099','TEST01',clock_timestamp()) then raise exception 'tester bypass'; end if;
 if public.ig_dm_pilot_claim('first','990003','990001','990002','WRONG1',clock_timestamp()) then raise exception 'code bypass'; end if;
 if public.ig_dm_pilot_claim('first','990003','990001','990002','TEST01',clock_timestamp()-interval '2 hours') then raise exception 'stale bypass'; end if;
 if not public.ig_dm_pilot_claim('first','990003','990001','990002','TEST01',clock_timestamp()) then raise exception 'first claim failed'; end if;
 if public.ig_dm_pilot_claim('first','990003','990001','990002','TEST01',clock_timestamp()) then raise exception 'duplicate comment'; end if;
 if public.ig_dm_pilot_claim('first','990004','990001','990002','TEST01',clock_timestamp()) then raise exception 'duplicate person/media'; end if;
 if public.ig_dm_pilot_claim('link','990003','990001','990005','TEST01',clock_timestamp()) then raise exception 'link before first confirmation'; end if;
 if not public.ig_dm_pilot_finish('990003','first',true,'990005','fake_message_1') then raise exception 'first finish failed'; end if;
 if public.ig_dm_pilot_claim('link','990003','990001','990099','TEST01',clock_timestamp()) then raise exception 'wrong recipient'; end if;
 if not public.ig_dm_pilot_claim('link','990003','990001','990005','TEST01',clock_timestamp()) then raise exception 'link claim failed'; end if;
 if not public.ig_dm_pilot_finish('990003','link',false,null,null) then raise exception 'uncertain finish failed'; end if;
 if public.ig_dm_pilot_claim('link','990003','990001','990005','TEST01',clock_timestamp()) then raise exception 'retry after uncertain'; end if;
 if public.ig_dm_pilot_claim('first','990013','990011','990002','TEST02',clock_timestamp()) then raise exception 'hourly budget bypass'; end if;
 update public.instagram_dm_pilot_deliveries set created_at=clock_timestamp()-interval '2 hours',link_claimed_at=clock_timestamp()-interval '2 hours';
 if not public.ig_dm_pilot_claim('first','990013','990011','990002','TEST02',clock_timestamp()) then raise exception 'hourly budget recovery'; end if;
 if not public.ig_dm_pilot_finish('990013','first',true,'990005','fake_message_2') then raise exception 'second finish failed'; end if;
 if not public.ig_dm_pilot_claim('link','990013','990011','990005','TEST02',clock_timestamp()) then raise exception 'second link claim failed'; end if;
 if not public.ig_dm_pilot_finish('990013','link',true,'990005','fake_message_3') then raise exception 'link success failed'; end if;
 update public.instagram_dm_pilot_deliveries set created_at=clock_timestamp()-interval '2 hours',link_claimed_at=clock_timestamp()-interval '2 hours';
 insert into public.instagram_dm_pilot_campaigns(media_id,tester_id,product_id,reply_code,active) values ('990021','990002','money-saving-discipline','TEST03',true);
 if public.ig_dm_pilot_claim('first','990023','990021','990002','TEST03',clock_timestamp()) then raise exception 'daily budget bypass'; end if;
end $$;
select 'PASS: service role, disabled, tester, code, time, dedup, consent sequence, recipient, uncertain, hourly and rolling daily limits' as result;
rollback;
