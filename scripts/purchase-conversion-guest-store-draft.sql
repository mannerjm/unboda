-- DRAFT ONLY. Validate in rollback transaction in unboda-staging before any migration.
-- Do not apply to production. No automated cleanup job is installed by this draft.
create table public.purchase_preview_continuations (
 id uuid primary key,
 secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
 product_id text not null check (product_id in ('wealth','money-shared-finance')),
 birth jsonb not null check (jsonb_typeof(birth)='object' and octet_length(birth::text)<=4096),
 created_at timestamptz not null,
 expires_at timestamptz not null check (expires_at=created_at+interval '30 minutes'),
 claimed_by uuid references auth.users(id) on delete cascade,
 revision integer not null default 0 check (revision>=0),
 consumed_at timestamptz,
 check ((claimed_by is null and revision=0 and consumed_at is null) or (claimed_by is not null and revision>=1)),
 check (consumed_at is null or (consumed_at>=created_at and consumed_at<expires_at))
);
create index purchase_preview_continuations_expiry_idx on public.purchase_preview_continuations(expires_at);
alter table public.purchase_preview_continuations enable row level security;
revoke all on public.purchase_preview_continuations from public, anon, authenticated, service_role;
grant select,insert,update,delete on public.purchase_preview_continuations to service_role;
-- No browser policies. Before enabling runtime, install and verify bounded expiry deletion,
-- abuse/rate limiting, protected deployment, and account deletion/retention handling.
