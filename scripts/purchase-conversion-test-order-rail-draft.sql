-- Candidate only. Do not run in production before approval, backup and
-- deploy/rollback verification. No backfill of existing orders.
alter table public.orders add column conversion_test_route_fingerprint text;
alter table public.orders add constraint conversion_test_route_valid check (
 conversion_test_route_fingerprint is null or (
  conversion_test_route_fingerprint ~ '^[0-9a-f]{64}$'
  and payment_provider is not distinct from 'toss'
  and product_id in ('wealth','money-shared-finance')
 )
);
create function public.protect_conversion_test_order_route() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.conversion_test_route_fingerprint is not null and current_user not in ('service_role','postgres') then
   raise exception 'CONVERSION_TEST_ORDER_ROUTE_FORBIDDEN';
  end if;
  return new;
 end if;
 if new.conversion_test_route_fingerprint is distinct from old.conversion_test_route_fingerprint
 or (old.conversion_test_route_fingerprint is not null and (
  new.user_id is distinct from old.user_id or new.product_id is distinct from old.product_id
  or new.profile_id is distinct from old.profile_id or new.payment_provider is distinct from old.payment_provider
  or new.amount is distinct from old.amount or new.id is distinct from old.id
 )) then raise exception 'CONVERSION_TEST_ORDER_ROUTE_IMMUTABLE'; end if;
 return new;
end $$;
revoke all on function public.protect_conversion_test_order_route() from public,anon,authenticated;
grant execute on function public.protect_conversion_test_order_route() to service_role;
create trigger protect_conversion_test_order_route before insert or update on public.orders
 for each row execute function public.protect_conversion_test_order_route();
