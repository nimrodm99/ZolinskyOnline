-- Zolinsky public supermarket price transparency schema
-- IMPORTANT: Contains PUBLIC price catalog data ONLY.
-- NEVER create tables for users, accounts, emails, or shopping lists.

create extension if not exists pg_trgm;

create table if not exists public.store_prices (
  id bigserial primary key,
  store_key text not null,
  item_code text not null,
  item_name text not null,
  manufacturer text not null default '',
  unit_qty text not null default '',
  unit_measure text not null default '',
  price numeric(10, 2) not null check (price >= 0),
  updated_at timestamptz not null default now(),
  constraint store_prices_store_item_unique unique (store_key, item_code)
);

create index if not exists store_prices_store_key_idx
  on public.store_prices (store_key);

create index if not exists store_prices_item_name_trgm_idx
  on public.store_prices using gin (item_name gin_trgm_ops);

create table if not exists public.catalog_sync_meta (
  store_key text primary key,
  store_label text not null,
  item_count integer not null default 0,
  synced_at timestamptz not null default now(),
  source_status text not null default 'ok'
);

-- Strict Row Level Security: public read-only access; writes only via service_role CLI/CI.
alter table public.store_prices enable row level security;
alter table public.catalog_sync_meta enable row level security;

drop policy if exists "Public read store_prices" on public.store_prices;
create policy "Public read store_prices"
  on public.store_prices
  for select
  using (true);

drop policy if exists "Public read catalog_sync_meta" on public.catalog_sync_meta;
create policy "Public read catalog_sync_meta"
  on public.catalog_sync_meta
  for select
  using (true);
