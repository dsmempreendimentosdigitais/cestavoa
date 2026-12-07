-- Fase B + Fase C: frete estimado, raw_text em listas, contas, trial de 7 dias, cota mensal e intenções de upgrade
alter table stores add column if not exists estimated_shipping_cents int not null default 0;
update stores set estimated_shipping_cents = 1990 where id = 'apoio' and estimated_shipping_cents = 0;
update stores set estimated_shipping_cents = 1490 where id = 'supernosso' and estimated_shipping_cents = 0;
update stores set estimated_shipping_cents = 1990 where id = 'atacadao' and estimated_shipping_cents = 0;

alter table lists add column if not exists raw_text text not null default '';

create table if not exists accounts (
  account_key text primary key,
  email text unique,
  plan text not null default 'free',
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  pix_pass_until timestamptz,
  total_saved_cents bigint not null default 0,
  comparisons_count int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists monthly_usage (
  account_key text not null,
  month_key text not null,
  comparisons_used int not null default 0,
  primary key (account_key, month_key)
);

create table if not exists upgrade_intents (
  id uuid primary key default gen_random_uuid(),
  account_key text not null,
  email text,
  plan_choice text not null,
  estimated_savings_cents int not null default 0,
  created_at timestamptz not null default now()
);
