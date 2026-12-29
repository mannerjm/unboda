-- REVIEW ONLY. Do not apply until Meta permissions, privacy review, and staging DB approval.
-- No connection to payment, account or report tables.
create table public.instagram_dm_pilot_campaigns (
  media_id text primary key check (media_id ~ '^[0-9]{5,30}$'),
  product_id text not null,
  keyword text not null check (char_length(keyword) between 1 and 30),
  reply_code text not null unique check (reply_code ~ '^[A-Z0-9]{6,12}$'),
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.instagram_dm_pilot_deliveries (
  comment_id text primary key,
  media_id text not null references public.instagram_dm_pilot_campaigns(media_id),
  commenter_id text not null,
  recipient_id text,
  reply_code text not null,
  product_id text not null,
  link text not null,
  state text not null check (state in ('first_claimed','waiting_reply','first_uncertain','link_claimed','link_sent','link_uncertain')),
  first_message_id text,
  link_message_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(media_id,commenter_id),
  unique(recipient_id,reply_code)
);
alter table public.instagram_dm_pilot_campaigns enable row level security;
alter table public.instagram_dm_pilot_deliveries enable row level security;
revoke all on public.instagram_dm_pilot_campaigns,public.instagram_dm_pilot_deliveries from public,anon,authenticated;
grant select,insert,update,delete on public.instagram_dm_pilot_campaigns,public.instagram_dm_pilot_deliveries to service_role;
-- Retention: operator must configure bounded deletion of inactive pilot rows before public launch.
