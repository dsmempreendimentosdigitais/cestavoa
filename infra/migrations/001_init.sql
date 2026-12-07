-- cestavoa MVP schema (Postgres / Supabase + pgvector)
create extension if not exists vector;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  phone text unique not null,
  email text,
  cep text,
  plan text not null default 'free',
  created_at timestamptz not null default now()
);

create table if not exists stores (
  id text primary key,
  name text not null,
  group_name text not null,
  platform text not null,
  base_url text not null,
  checkout_base_url text,
  sales_channel text not null default '1',
  search_mode text not null default 'catalog-system',
  min_order_cents int not null default 0,
  shipping_note text,
  active boolean not null default true
);

create table if not exists canonical_products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,
  unit text,
  size text,
  embedding vector(1536)
);

create table if not exists store_products (
  id uuid primary key default gen_random_uuid(),
  store_id text not null references stores(id),
  canonical_id uuid references canonical_products(id),
  sku_id text not null,
  seller_id text not null,
  brand text,
  price_cents int not null,
  available boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists price_history (
  id bigserial primary key,
  store_product_id uuid not null references store_products(id) on delete cascade,
  price_cents int not null,
  captured_at timestamptz not null default now()
);

create table if not exists lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  name text not null,
  is_recurring boolean not null default false,
  recur_day int,
  created_at timestamptz not null default now()
);

create table if not exists list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references lists(id) on delete cascade,
  raw_text text not null,
  qty int not null default 1,
  canonical_id uuid references canonical_products(id),
  preferred_brand text
);

create table if not exists user_brand_prefs (
  user_id uuid not null references users(id) on delete cascade,
  term text not null,
  brand text not null,
  primary key (user_id, term)
);

create table if not exists match_feedback (
  id bigserial primary key,
  user_id uuid references users(id) on delete set null,
  raw_text text not null,
  store_id text not null references stores(id),
  wrong_sku text not null,
  correct_sku text,
  created_at timestamptz not null default now()
);

create table if not exists comparisons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete set null,
  cep text not null,
  raw_text text not null,
  result_json jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists cart_links (
  code text primary key,
  comparison_id uuid not null references comparisons(id) on delete cascade,
  store_id text not null references stores(id),
  target_url text not null,
  clicks int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists processed_webhook_messages (
  message_id text primary key,
  received_at timestamptz not null default now()
);

create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null,
  status text not null,
  renews_at timestamptz
);

create table if not exists referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references users(id) on delete cascade,
  referred_id uuid not null references users(id) on delete cascade,
  rewarded boolean not null default false,
  created_at timestamptz not null default now()
);

-- Seed MVP (3 lojas VTEX em BH) + v2 (2 lojas VipCommerce inativas)
insert into stores
  (id, name, group_name, platform, base_url, checkout_base_url, sales_channel, search_mode, min_order_cents, shipping_note, active)
values
  ('apoio', 'Apoio Entrega', 'Grupo Super Nosso', 'vtex', 'https://www.apoioentrega.com', null, '5', 'catalog-system', 0, 'Frete e pedido mínimo confirmados no checkout', true),
  ('supernosso', 'Super Nosso', 'Grupo Super Nosso', 'vtex', 'https://www.supernosso.com', null, '1', 'intelligent-search', 0, 'Frete e pedido mínimo confirmados no checkout', true),
  ('atacadao', 'Atacadão', 'Grupo Carrefour Brasil', 'vtex', 'https://www.atacadao.com.br', 'https://secure.atacadao.com.br', '1', 'intelligent-search', 0, 'Atende CPF/CNPJ em BH; frete e pedido mínimo confirmados no checkout', true),
  ('verdemar', 'Verdemar', 'Grupo Verdemar', 'vipcommerce', 'https://www.verdemaratevoce.com.br', null, '1', 'catalog-system', 0, 'Previsto para v2 (VipCommerce)', false),
  ('villefort', 'Villefort Entrega', 'Grupo Villefort', 'vipcommerce', 'https://www.villefortentrega.com.br', null, '1', 'catalog-system', 0, 'Previsto para v2 (VipCommerce)', false)
on conflict (id) do update set
  name = excluded.name,
  group_name = excluded.group_name,
  platform = excluded.platform,
  base_url = excluded.base_url,
  checkout_base_url = excluded.checkout_base_url,
  sales_channel = excluded.sales_channel,
  search_mode = excluded.search_mode,
  min_order_cents = excluded.min_order_cents,
  shipping_note = excluded.shipping_note,
  active = excluded.active;
