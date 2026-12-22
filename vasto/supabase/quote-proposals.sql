-- Executar no SQL Editor antes de publicar a página de propostas.
-- Ligações privadas: apenas o backend pode ler ou alterar propostas.
create table if not exists public.admin_quote_proposals (
  id uuid primary key,
  token_hash text not null check (token_hash ~ '^[a-f0-9]{64}$'),
  record jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.admin_quote_proposals enable row level security;
revoke all on public.admin_quote_proposals from anon, authenticated;
grant select, insert, update on public.admin_quote_proposals to service_role;

-- Serializa cliques repetidos e atualiza os estados/notas junto com o recibo.
-- CAS impede que uma resposta do cliente substitua uma edição feita no admin.
create or replace function public.commit_quote_proposal(p_id uuid, p_expected jsonb, p_next jsonb, p_sales jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare current_proposal jsonb; change jsonb; current_sale jsonb;
begin
  select record into current_proposal from public.admin_quote_proposals where id = p_id for update;
  if current_proposal is null or current_proposal <> p_expected then return false; end if;
  for change in select value from jsonb_array_elements(p_sales) order by value->>'id' loop
    select record into current_sale from public.admin_sales where id = change->>'id' for update;
    if current_sale is null or current_sale <> change->'expected' then return false; end if;
  end loop;
  for change in select value from jsonb_array_elements(p_sales) loop
    update public.admin_sales set record = change->'next' where id = change->>'id';
  end loop;
  update public.admin_quote_proposals set record = p_next where id = p_id;
  return true;
end;
$$;
revoke all on function public.commit_quote_proposal(uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.commit_quote_proposal(uuid, jsonb, jsonb, jsonb) to service_role;
-- Os comprovativos bancários ficam separados dos desenhos e só o admin os descarrega.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proposal-proofs', 'proposal-proofs', false, 3145728, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';
