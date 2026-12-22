import { isDeepStrictEqual } from "node:util";
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { storageMode, getSale, listSales } from './store.mjs';
const fail = (message, status = 503) => Object.assign(new Error(message), { status });
const directory = () => path.resolve(process.env.ADMIN_DATA_DIR || '.admin-data');
const validId = id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id || '');
async function cloud(resource, options = {}) {
  const response = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${resource}`, { ...options, cache: 'no-store', headers: {
    apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', ...options.headers,
  } });
  if (!response.ok) {
    if (response.status === 409) throw fail('A proposta foi alterada entretanto. Atualize a página.', 409);
    throw fail('Não foi possível aceder às propostas. Confirme a execução de supabase/quote-proposals.sql no Supabase.');
  }
  const body = await response.text();
  return body.trim() ? JSON.parse(body) : null;
}
async function writeJson(file, record) {
  await mkdir(directory(), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(record), { mode: 0o600 });
  await rename(temporary, file);
}
export async function insertProposal(proposal) {
  if (storageMode() === 'cloud') await cloud('admin_quote_proposals', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ id: proposal.id, token_hash: proposal.tokenHash, record: proposal }) });
  else await writeJson(path.join(directory(), `proposal-${proposal.id}.json`), proposal);
}
export async function readProposal(id) {
  if (!validId(id)) throw fail('Esta ligação não está disponível.', 404);
  if (storageMode() === 'cloud') return (await cloud(`admin_quote_proposals?id=eq.${id}&select=record&limit=1`))?.[0]?.record || null;
  try { return JSON.parse(await readFile(path.join(directory(), `proposal-${id}.json`), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
export async function proposalSales(ids, groupIds = []) {
  if (ids.some(id => !/^[a-f0-9]{64}$/.test(id)) || groupIds.some(id => !validId(id))) throw fail('Orçamento inválido.', 400);
  if (storageMode() === 'cloud') {
    const filters = [`id.in.(${ids.join(',')})`, ...groupIds.map(id => `record->>quoteGroupId.eq.${id}`)];
    return (await cloud(`admin_sales?or=(${filters.join(',')})&select=record&limit=2000`)).map(row => row.record);
  }
  if (groupIds.length) return (await listSales({ includeArchived: true })).filter(sale => ids.includes(sale.id) || groupIds.includes(sale.quoteGroupId));
  return (await Promise.all(ids.map(id => getSale(id)))).filter(Boolean);
}
// All sale changes and the action receipt commit in a single transaction on Supabase.
// The development adapter serializes mutations; production uses row locks plus CAS.
let mutation = Promise.resolve();
export function withProposalMutation(operation) {
  const next = mutation.then(operation);
  mutation = next.catch(() => {});
  return next;
}
export async function commitProposal(expected, next, changes) {
  if (storageMode() === 'cloud') {
    const committed = await cloud('rpc/commit_quote_proposal', { method: 'POST', body: JSON.stringify({ p_id: expected.id, p_expected: expected, p_next: next, p_sales: changes }) });
    if (!committed) throw fail('A proposta foi alterada entretanto. Atualize a página.', 409);
    return;
  }
  const current = await readProposal(expected.id);
  if (!isDeepStrictEqual(current, expected)) throw fail('A proposta foi alterada entretanto. Atualize a página.', 409);
  for (const change of changes) {
    const sale = await getSale(change.id);
    if (!isDeepStrictEqual(sale, change.expected)) throw fail('O orçamento foi alterado entretanto.', 409);
  }
  for (const change of changes) await writeJson(path.join(directory(), `${change.id}.json`), change.next);
  await writeJson(path.join(directory(), `proposal-${expected.id}.json`), next);
}
