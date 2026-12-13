-- Passo D+: métricas de acesso, avaliações com estrelas dos usuários e caixa de suporte/sugestões
create table if not exists page_visits (
  id uuid primary key default gen_random_uuid(),
  path text not null default '/',
  client_id text,
  referrer text,
  created_at timestamptz not null default now()
);

create index if not exists idx_page_visits_created_at
  on page_visits (created_at desc);

create table if not exists site_reviews (
  id uuid primary key default gen_random_uuid(),
  account_key text not null,
  email text not null,
  author_name text,
  rating int not null check (rating between 1 and 5),
  comment text,
  approved boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_site_reviews_created_at
  on site_reviews (created_at desc);

create table if not exists support_messages (
  id uuid primary key default gen_random_uuid(),
  account_key text,
  email text not null,
  name text,
  category text not null default 'duvida',
  message text not null,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_support_messages_created_at
  on support_messages (created_at desc);
