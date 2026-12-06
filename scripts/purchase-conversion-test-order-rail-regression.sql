-- Ephemeral synthetic PostgreSQL only. No production data or network.
\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create table public.orders(id uuid primary key,user_id uuid not null,profile_id uuid not null,product_id text not null,payment_provider text,amount integer not null,status text not null);
grant select,insert,update on public.orders to service_role,authenticated;
insert into public.orders values('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','career','toss',9900,'paid');
\ir purchase-conversion-test-order-rail-draft.sql
set local role service_role;
insert into public.orders values('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','wealth','toss',9900,'pending',repeat('a',64));
update public.orders set status='paid' where id='10000000-0000-4000-8000-000000000002';
update public.orders set status='canceled' where id='10000000-0000-4000-8000-000000000001';
do $$
begin
 begin update public.orders set conversion_test_route_fingerprint=null where id='10000000-0000-4000-8000-000000000002'; raise exception 'unexpected marker removal'; exception when raise_exception then if sqlerrm<>'CONVERSION_TEST_ORDER_ROUTE_IMMUTABLE' then raise;end if;end;
 begin update public.orders set amount=1 where id='10000000-0000-4000-8000-000000000002'; raise exception 'unexpected order change'; exception when raise_exception then if sqlerrm<>'CONVERSION_TEST_ORDER_ROUTE_IMMUTABLE' then raise;end if;end;
 begin update public.orders set conversion_test_route_fingerprint=repeat('a',64) where id='10000000-0000-4000-8000-000000000001'; raise exception 'unexpected backfill'; exception when raise_exception then if sqlerrm<>'CONVERSION_TEST_ORDER_ROUTE_IMMUTABLE' then raise;end if;end;
 begin insert into public.orders values('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','career','toss',9900,'pending',repeat('a',64)); raise exception 'unexpected product'; exception when check_violation then null;end;
 if not exists(select 1 from public.orders where status='paid' and conversion_test_route_fingerprint=repeat('a',64)) then raise exception 'marker lost';end if;
 if not exists(select 1 from public.orders where status='canceled' and conversion_test_route_fingerprint is null) then raise exception 'legacy changed';end if;
end $$;
reset role;
set local role authenticated;
do $$ begin
 begin insert into public.orders values('10000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','wealth','toss',9900,'pending',repeat('a',64)); raise exception 'unexpected client marker'; exception when raise_exception then if sqlerrm<>'CONVERSION_TEST_ORDER_ROUTE_FORBIDDEN' then raise;end if;end;
end $$;
reset role;
rollback;
\echo PASS immutable TEST order rail and legacy preservation
