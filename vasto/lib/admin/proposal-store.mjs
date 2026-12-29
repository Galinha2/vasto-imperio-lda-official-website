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

export async function recordProposalView(id, now = new Date().toISOString()) {
  return withProposalMutation(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const proposal = await readProposal(id);
      if (!proposal || proposal.revoked) return null;
      const previous = proposal.viewTracking || {};
      const lastViewedAt = Date.parse(previous.lastViewedAt || "") || 0;
      if (Date.parse(now) - lastViewedAt < 60_000) return previous;
      const next = {
        ...proposal,
        viewTracking: {
          firstViewedAt: previous.firstViewedAt || now,
          lastViewedAt: now,
          viewCount: (Number(previous.viewCount) || 0) + 1,
        },
      };
      try {
        await commitProposal(proposal, next, []);
        return next.viewTracking;
      } catch (error) {
        if (error.status !== 409 || attempt === 2) throw error;
      }
    }
    return null;
  });
}

// Read only this customer's profile; consult earlier quotes only for missing contact data.
export async function proposalCustomerContact(sale) {
  const { sameQuoteCustomer } = await import('./quote-groups.mjs');
  const { listCustomerProfiles } = await import('./store.mjs');
  const hasNif = /^\d{9}$/.test(sale.nif || '');
  const match = other => hasNif ? other.nif === sale.nif : sameQuoteCustomer(sale, other);
  let profiles;
  if (storageMode() === 'cloud') {
    const value = hasNif ? sale.nif : `"${String(sale.customerName || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    profiles = await cloud(`admin_customers?record->>${hasNif ? 'nif' : 'name'}=eq.${encodeURIComponent(value)}&select=record&order=updated_at.desc&limit=1`).catch(() => []);
  } else profiles = (await listCustomerProfiles()).filter(row => match({ ...row.record, customerName: row.record.name }));
  const profile = profiles?.[0]?.record || {};
  const result = { ...profile };
  const details = sale.orderDetails || {};
  if ((result.phone || details.telefone || sale.customerPhone) && (result.email || details.email)) return result;
  let related;
  if (storageMode() === 'cloud') {
    const value = hasNif ? sale.nif : `"${String(sale.customerName || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    related = await cloud(`admin_sales?record->>${hasNif ? 'nif' : 'customerName'}=eq.${encodeURIComponent(value)}&select=phone:record->>customerPhone,storedPhone:record->orderDetails->>telefone,email:record->orderDetails->>email&order=uploaded_at.desc&limit=10`);
  } else related = (await listSales()).filter(match).map(row => ({ phone: row.customerPhone, details: row.orderDetails }));
  for (const previous of related) { result.phone ||= previous.details?.telefone || previous.storedPhone || previous.phone || ''; result.email ||= previous.details?.email || previous.email || ''; }
  return result;
}

export async function markProposalContactHandled(id, requestedAt) {
  return withProposalMutation(async () => {
    const [sale] = await proposalSales([id]);
    if (!sale?.portalContactRequest || sale.portalContactRequest.at !== requestedAt) throw fail('O pedido de contacto foi alterado. Atualize a página.', 409);
    if (sale.portalContactRequest.handledAt) return sale;
    const now = new Date().toISOString();
    const contact = sale.portalContactRequest;
    const next = { ...sale, updatedAt: now, portalContactRequest: { ...contact, handledAt: now }, customerNotes: (sale.customerNotes || []).map(note => note.id === contact.noteId || (!contact.noteId && note.createdAt === contact.at && note.category === 'contactos') ? { ...note, followUpCompletedAt: now } : note) };
    if (storageMode() === 'cloud') {
      const rows = await cloud(`admin_sales?id=eq.${id}&record->>updatedAt=eq.${encodeURIComponent(sale.updatedAt)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ record: next }) });
      if (!rows.length) throw fail('O orçamento foi alterado. Atualize a página.', 409);
    } else await writeJson(path.join(directory(), `${id}.json`), next);
    return next;
  });
}

export async function claimProposalMail(id, action, channel, retryFailed = false) {
  return withProposalMutation(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const proposal = await readProposal(id);
      if (!proposal || !(action === 'contact' ? proposal.contact : proposal.accepted)) return null;
      if (action === 'accept' && proposal.accepted?.review?.status !== 'pending') return null;
      if (action === 'approved' && (channel !== 'customer' || proposal.accepted?.review?.status !== 'approved')) return null;
      const key = `${action}:${channel}`, previous = proposal.notificationDelivery?.[key];
      if (previous && previous.status !== 'pending' && !(previous.status === 'failed' && retryFailed)) return null;
      const claim = { status: 'sending', attemptId: randomUUID(), at: new Date().toISOString() };
      const next = {...proposal, notificationDelivery:{...proposal.notificationDelivery,[key]:claim}};
      try { await commitProposal(proposal,next,[]); return claim; } catch(error){if(error.status!==409||attempt===2)throw error;}
    }
  });
}
export async function finishProposalMail(id, action, channel, claim, status, messageId = '') {
  return withProposalMutation(async () => {
    for (let attempt=0;attempt<3;attempt++) {
      const proposal=await readProposal(id),key=`${action}:${channel}`;
      if(proposal?.notificationDelivery?.[key]?.attemptId!==claim.attemptId || proposal.notificationDelivery[key].status!=='sending')return;
      const next={...proposal,notificationDelivery:{...proposal.notificationDelivery,[key]:{...claim,status,finishedAt:new Date().toISOString(),messageId}}};
      try{await commitProposal(proposal,next,[]);return;}catch(error){if(error.status!==409||attempt===2)throw error;}
    }
  });
}
