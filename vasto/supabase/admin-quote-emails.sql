-- Executar uma vez no SQL Editor do projeto Supabase.
create table if not exists public.admin_quote_emails (
  id uuid primary key,
  sent_at timestamptz not null,
  record jsonb not null
);
create index if not exists admin_quote_emails_sent_at_idx on public.admin_quote_emails (sent_at desc);
alter table public.admin_quote_emails enable row level security;
revoke all on public.admin_quote_emails from anon, authenticated;
grant select, insert on public.admin_quote_emails to service_role;
