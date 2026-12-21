-- Executar no SQL Editor do projeto Supabase.
-- Apenas o backend com service_role pode aceder aos registos e aos PDFs.
create table if not exists public.admin_sales (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  record jsonb not null,
  uploaded_at timestamptz not null default now()
);

create index if not exists admin_sales_uploaded_at_idx on public.admin_sales (uploaded_at desc);
alter table public.admin_sales drop constraint if exists valid_sale_status;

update public.admin_sales
set record = record || jsonb_build_object(
  'status', case
    when record->>'status' = 'em_preparacao' then 'em_preparacao'
    else 'confirmada'
  end,
  'paymentStatus', coalesce(record->>'paymentStatus', case record->>'status'
    when 'entrada_paga' then 'entrada_paga'
    when 'paga_por_entregar' then 'pago'
    when 'resolvida' then 'pago'
    else 'por_pagar'
  end),
  'deliveryStatus', coalesce(record->>'deliveryStatus', case record->>'status'
    when 'entregue' then 'entregue'
    when 'resolvida' then 'entregue'
    else 'por_entregar'
  end)
)
where record->>'status' not in ('em_preparacao', 'confirmada')
   or record->>'paymentStatus' is null
   or record->>'deliveryStatus' is null;

alter table public.admin_sales add constraint valid_sale_status check (
  record->>'status' in ('em_preparacao', 'confirmada')
  and record->>'paymentStatus' in ('por_pagar', 'entrada_paga', 'pago')
  and record->>'deliveryStatus' in ('por_entregar', 'entregue')
);
alter table public.admin_sales enable row level security;
revoke all on public.admin_sales from anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.admin_sales to service_role;

create table if not exists public.admin_commission_settings (
  id text primary key check (id = 'global'),
  commission_rate numeric(5, 2) not null default 15 check (commission_rate >= 0 and commission_rate <= 100),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_monthly_commissions (
  year integer not null check (year between 2000 and 9999),
  month integer not null check (month between 1 and 12),
  paid boolean not null default false,
  paid_at date,
  commission_rate numeric(5, 2) check (commission_rate >= 0 and commission_rate <= 100),
  updated_at timestamptz not null default now(),
  primary key (year, month),
  check ((paid and paid_at is not null) or (not paid and paid_at is null))
);

alter table public.admin_monthly_commissions
  add column if not exists commission_rate numeric(5, 2) check (commission_rate >= 0 and commission_rate <= 100);

alter table public.admin_monthly_commissions
  add column if not exists paid_amount numeric(12, 2) check (paid_amount >= 0);

alter table public.admin_commission_settings enable row level security;
alter table public.admin_monthly_commissions enable row level security;
revoke all on public.admin_commission_settings, public.admin_monthly_commissions from anon, authenticated;
grant select, insert, update on public.admin_commission_settings, public.admin_monthly_commissions to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sales-pdfs', 'sales-pdfs', false, 6291456, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 6291456,
  allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

-- Numeração persistente e atómica dos orçamentos.
create table if not exists public.admin_quote_counter (
  id text primary key check (id = 'global'),
  value bigint not null check (value >= 0)
);
alter table public.admin_quote_counter enable row level security;
revoke all on public.admin_quote_counter from anon, authenticated;
grant select, insert, update on public.admin_quote_counter to service_role;

create or replace function public.reserve_quote_number()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  next_number bigint;
begin
  insert into public.admin_quote_counter (id, value)
  select 'global', greatest(count(*), coalesce(max(case
    when record->>'quoteNumber' ~ '^[0-9]{1,9}$' then (record->>'quoteNumber')::bigint
    else 0 end), 0))
  from public.admin_sales
  where coalesce(record->>'mergedInto', '') = ''
    and coalesce(record->>'mergeArchived', 'false') <> 'true'
  on conflict (id) do nothing;

  update public.admin_quote_counter set value = value + 1
  where id = 'global' returning value into next_number;
  return next_number;
end;
$$;
revoke all on function public.reserve_quote_number() from public, anon, authenticated;
grant execute on function public.reserve_quote_number() to service_role;
