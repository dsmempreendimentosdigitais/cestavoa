-- Pagamentos reais via Mercado Pago (Pix, Cartão de Crédito/Débito, Boleto) e validade do plano Pro
alter table accounts add column if not exists pro_ends_at timestamptz;

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  account_key text not null,
  email text not null,
  plan_choice text not null,
  amount_cents int not null,
  payment_method text,
  status text not null default 'pending',
  status_detail text,
  mp_payment_id text unique,
  qr_code text,
  qr_code_base64 text,
  ticket_url text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payments_account_key
  on payments (account_key, created_at desc);

create index if not exists idx_payments_status
  on payments (status, created_at desc);

-- Garante permissões completas para service_role nas tabelas (incluindo payments)
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
