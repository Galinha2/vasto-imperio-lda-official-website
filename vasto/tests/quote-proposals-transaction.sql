-- Teste de integração: executar apenas numa base PostgreSQL temporária.
-- Requer quote-proposals.sql e admin_sales numa base de testes.
begin;
insert into public.admin_sales(id, record) values ('proposal-test-a', '{"version":1}'), ('proposal-test-b', '{"version":1}');
insert into public.admin_quote_proposals(id, token_hash, record) values ('00000000-0000-4000-8000-000000000001', repeat('a',64), '{"version":1}');
do $$
declare result boolean;
begin
  result := public.commit_quote_proposal('00000000-0000-4000-8000-000000000001', '{"version":1}', '{"version":2}', '[{"id":"proposal-test-a","expected":{"version":1},"next":{"version":2}},{"id":"proposal-test-b","expected":{"version":0},"next":{"version":2}}]');
  if result then raise exception 'Stale sale must reject the transaction'; end if;
  if (select record from public.admin_sales where id='proposal-test-a') <> '{"version":1}'::jsonb then raise exception 'Partial sale write'; end if;
  if (select record from public.admin_quote_proposals where id='00000000-0000-4000-8000-000000000001') <> '{"version":1}'::jsonb then raise exception 'Partial proposal write'; end if;
  result := public.commit_quote_proposal('00000000-0000-4000-8000-000000000001', '{"version":1}', '{"version":2}', '[{"id":"proposal-test-a","expected":{"version":1},"next":{"version":2}},{"id":"proposal-test-b","expected":{"version":1},"next":{"version":2}}]');
  if not result then raise exception 'Valid commit failed'; end if;
  if (select count(*) from public.admin_sales where id in ('proposal-test-a','proposal-test-b') and record = '{"version":2}'::jsonb) <> 2 then raise exception 'Missing sale changes'; end if;
  result := public.commit_quote_proposal('00000000-0000-4000-8000-000000000001', '{"version":1}', '{"version":3}', '[]');
  if result then raise exception 'Replay accepted'; end if;
end;
$$;
set local role anon;
do $$
begin
  begin
    perform public.commit_quote_proposal('00000000-0000-4000-8000-000000000001', '{}', '{}', '[]');
    raise exception 'Public role may not mutate proposals';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.admin_quote_proposals;
    raise exception 'Public role may not read proposals';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
