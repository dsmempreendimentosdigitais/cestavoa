-- Auth OTP por e-mail, sessões, opt-in LGPD e logs da régua automática de e-mails (CRM)
alter table accounts
  add column if not exists email_verified_at timestamptz,
  add column if not exists marketing_opt_in boolean not null default false,
  add column if not exists marketing_opt_in_at timestamptz,
  add column if not exists unsubscribe_token text unique;

create table if not exists auth_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,
  marketing_opt_in boolean not null default false,
  attempts int not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_auth_codes_email_created
  on auth_codes (email, created_at desc);

create table if not exists auth_sessions (
  token text primary key,
  account_key text not null,
  email text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists email_logs (
  id uuid primary key default gen_random_uuid(),
  account_key text not null,
  email text not null,
  campaign_key text not null,
  provider_id text,
  sent_at timestamptz not null default now(),
  unique (account_key, campaign_key)
);
