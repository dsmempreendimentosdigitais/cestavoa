-- Rastreamento de origem de tráfego e campanhas (Meta Ads, Google Ads, Orgânico, Parceiros)
alter table page_visits
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists utm_content text,
  add column if not exists utm_term text;

create index if not exists idx_page_visits_utm_source
  on page_visits (utm_source, created_at desc);
