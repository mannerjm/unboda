-- STAGING ONLY. Apply after guest-store and guest-link drafts, never via production CI.
-- Protected pilot global budget; no IP or additional personal data collected.
create function public.insert_purchase_preview_staging(p_id uuid,p_hash text,p_product text,p_birth jsonb,p_created timestamptz,p_expires timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $fn$
declare n integer; t timestamptz:=clock_timestamp();
begin
 if p_created is null or p_expires is null or abs(extract(epoch from t-p_created))>60 or p_expires<>p_created+interval '30 minutes' then return false; end if;
 if p_product not in ('wealth','money-shared-finance') or p_birth->>'representation' is distinct from 'as-entered' then return false;end if;
 perform pg_advisory_xact_lock(712061206,1);
 select count(*) into n from public.purchase_preview_continuations;
 if n>=100 then return false;end if;
 select count(*) into n from public.purchase_preview_continuations where created_at>t-interval '1 minute';
 if n>=20 then return false;end if;
 insert into public.purchase_preview_continuations(id,secret_hash,product_id,birth,created_at,expires_at)
 values(p_id,p_hash,p_product,p_birth,p_created,p_expires);
 return true;
end $fn$;
revoke all on function public.insert_purchase_preview_staging(uuid,text,text,jsonb,timestamptz,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.insert_purchase_preview_staging(uuid,text,text,jsonb,timestamptz,timestamptz) to service_role;
-- Expired rows are unreadable after 30 minutes; physical removal on next successful five-minute run.
select cron.schedule('purchase-preview-staging-expiry','*/5 * * * *',
 'delete from public.purchase_preview_continuations where expires_at <= clock_timestamp()');
