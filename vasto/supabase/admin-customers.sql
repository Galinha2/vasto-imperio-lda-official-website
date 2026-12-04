-- Executar uma vez no SQL Editor do projeto Supabase.
create table if not exists public.admin_customers (
  id uuid primary key,
  record jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.admin_customers enable row level security;
revoke all on public.admin_customers from anon, authenticated;
grant select, insert, update on public.admin_customers to service_role;
