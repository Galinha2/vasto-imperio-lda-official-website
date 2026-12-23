create table if not exists public.admin_evoracks_catalog (
  id text primary key check (id = 'current'),
  record jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.admin_evoracks_catalog enable row level security;
revoke all on public.admin_evoracks_catalog from anon, authenticated;
grant select, insert, update on public.admin_evoracks_catalog to service_role;
