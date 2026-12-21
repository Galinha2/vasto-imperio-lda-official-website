-- Executar antes de publicar a opção de pagamentos parciais.
-- NULL preserva o comportamento dos meses antigos assinalados como pagos.
alter table public.admin_monthly_commissions
  add column if not exists paid_amount numeric(12, 2) check (paid_amount >= 0);

notify pgrst, 'reload schema';
