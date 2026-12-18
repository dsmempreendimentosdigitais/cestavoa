-- Catálogo canônico deduplicado com imagens reais e menor preço dos supermercados de BH
create table if not exists catalog_products (
  id text primary key,
  name text not null,
  unit text not null,
  category text not null,
  list_line text not null,
  search_query text not null,
  image_url text,
  min_price_cents int,
  max_price_cents int,
  best_store_name text,
  sample_brand text,
  sample_name text,
  unit_price_label text,
  discount_percent int,
  available_stores jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default now()
);

create index if not exists idx_catalog_products_category
  on catalog_products (category, name);

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
