-- Run only on the synthetic staging review tables. Everything rolls back.
begin;
do $$
declare
 a constant text:='99000000000000001';
 p constant text:='99000000000000002';
 m constant text:='99000000000000003';
 c constant text:='99000000000000004';
 q constant text:='99000000000000005';
 n integer;
 v text;
begin
 if exists(select 1 from social_automation.ig_dm_review_claims) or exists(select 1 from social_automation.ig_dm_review_suppression) then raise exception 'REVIEW_TABLES_NOT_EMPTY'; end if;
 if social_automation.ig_dm_review_claim('17841436588126954',p,m,c,'first')<>'BLOCKED_FIXTURE_ONLY' then raise exception 'REAL_ACCOUNT_NOT_BLOCKED'; end if;
 if social_automation.ig_dm_review_claim(a,p,m,c,'first')<>'REVIEW_FIRST_RESERVED_NO_SEND' then raise exception 'FIRST_REVIEW'; end if;
 if social_automation.ig_dm_review_claim(a,p,m,c,'first')<>'BLOCKED_DUPLICATE' then raise exception 'DUPLICATE_FIRST'; end if;
 if social_automation.ig_dm_review_claim(a,p,q,q,'first')<>'BLOCKED_FIRST_LIMIT' then raise exception 'CROSS_MEDIA_LIMIT'; end if;
 if social_automation.ig_dm_review_claim(a,p,m,c,'link')<>'BLOCKED_NO_CONFIRMED_FIRST' then raise exception 'UNCONFIRMED_LINK'; end if;
 update social_automation.ig_dm_review_claims set outcome='confirmed' where account_id=a and comment_id=c and stage='first';
 if social_automation.ig_dm_review_claim(a,p,m,c,'link')<>'REVIEW_LINK_RESERVED_NO_SEND' then raise exception 'CONFIRMED_LINK'; end if;
 if social_automation.ig_dm_review_claim(a,p,m,c,'link')<>'BLOCKED_DUPLICATE' then raise exception 'DUPLICATE_LINK'; end if;
 if social_automation.ig_dm_review_claim(a,p,q,q,'first')<>'BLOCKED_RATE_LIMIT' then raise exception 'RECIPIENT_CAP'; end if;
 if social_automation.ig_dm_review_claim(a,p,null,null,'stop')<>'REVIEW_OPTOUT_RECORDED_NO_SEND' then raise exception 'OPTOUT'; end if;
 if social_automation.ig_dm_review_claim(a,p,q,q,'first')<>'BLOCKED_SUPPRESSED' then raise exception 'SUPPRESSION'; end if;
 if social_automation.ig_dm_review_claim(a,p,null,null,'stop')<>'REVIEW_OPTOUT_RECORDED_NO_SEND' then raise exception 'OPTOUT_REPLAY'; end if;
 if (select count(*) from social_automation.ig_dm_review_suppression)<>1 then raise exception 'OPTOUT_DUPLICATE'; end if;
 -- No customer data: these fixtures exist only in this rollback transaction.
 delete from social_automation.ig_dm_review_claims where account_id=a;
 for n in 1..10 loop
  v:=social_automation.ig_dm_review_claim(a,'99'||lpad((100+n)::text,15,'0'),'99'||lpad((200+n)::text,15,'0'),'99'||lpad((300+n)::text,15,'0'),'first');
  if v<>'REVIEW_FIRST_RESERVED_NO_SEND' then raise exception 'HOURLY_FILL % %',n,v;end if;
 end loop;
 update social_automation.ig_dm_review_claims set outcome='uncertain' where account_id=a;
 if social_automation.ig_dm_review_claim(a,q,q,q,'first')<>'BLOCKED_RATE_LIMIT' then raise exception 'UNCERTAIN_COUNTS'; end if;
 update social_automation.ig_dm_review_claims set claimed_at=clock_timestamp()-interval '2 hours' where account_id=a;
 for n in 11..30 loop
  insert into social_automation.ig_dm_review_claims(account_id,person_id,media_id,comment_id,stage,outcome,claimed_at)
  values(a,'99'||lpad((100+n)::text,15,'0'),'99'||lpad((200+n)::text,15,'0'),'99'||lpad((300+n)::text,15,'0'),'first','uncertain',clock_timestamp()-interval '2 hours');
 end loop;
 if social_automation.ig_dm_review_claim(a,q,q,q,'first')<>'BLOCKED_RATE_LIMIT' then raise exception 'DAILY_CAP'; end if;
 update social_automation.ig_dm_review_claims set claimed_at=clock_timestamp()-interval '25 hours' where account_id=a;
 if social_automation.ig_dm_review_claim(a,'99'||lpad('101',15,'0'),'99'||lpad('201',15,'0'),q,'first')<>'BLOCKED_FIRST_LIMIT' then raise exception 'DURABLE_MEDIA_REPLAY'; end if;
 if social_automation.ig_dm_review_claim(a,q,q,q,'first')<>'REVIEW_FIRST_RESERVED_NO_SEND' then raise exception 'ROLLING_WINDOW_RESET'; end if;
 if has_function_privilege('anon','social_automation.ig_dm_review_claim(text,text,text,text,text)','execute') or has_function_privilege('authenticated','social_automation.ig_dm_review_claim(text,text,text,text,text)','execute') or has_function_privilege('service_role','social_automation.ig_dm_review_claim(text,text,text,text,text)','execute') then raise exception 'API_FUNCTION_EXPOSED'; end if;
 if has_table_privilege('anon','social_automation.ig_dm_review_claims','select') or has_table_privilege('authenticated','social_automation.ig_dm_review_claims','select') or has_table_privilege('service_role','social_automation.ig_dm_review_claims','insert') or has_table_privilege('service_role','social_automation.ig_dm_review_suppression','insert') then raise exception 'API_TABLE_EXPOSED'; end if;
end $$;
select 'SYNTHETIC_DB_POLICY_TESTS_PASSED' as result;
rollback;
