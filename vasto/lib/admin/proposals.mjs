import { proposalReviewStatus } from "../proposal-review-status.mjs";
import { withProposalArticleImages } from "./proposal-article-images.mjs";
import { savedProposalContact } from "../proposal-contact.mjs";
import { prepareProposalProof, saveProposalProof, removeProposalProof, publicProof } from "./proposal-proof.mjs";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { getPdf, getSaleImage, createSale, addSaleImage, getSale } from './store.mjs';
import { editableQuote } from './editable-quote.mjs';
import { parseSalePdf } from './pdf.mjs';
import { customerEmail } from './customer-email.mjs';
import { customerPhone } from './customer-phone.mjs';
import { sameQuoteCustomer } from './quote-groups.mjs';
import { proposalIdentity, publicQuote, PROPOSAL_IBAN } from '../proposal-terms.mjs';
import * as repository from './proposal-store.mjs';
import { sealProposalToken } from './proposal-link-token.mjs';
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const digest = value => createHash('sha256').update(value).digest('hex');
const dateInLisbon = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const proposalHeaders = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };

// The upload-only email editors also receive a persistent quote and private page.
export async function registerEmailQuote(attachments, email) {
  const pdfs = attachments.filter(file => file.contentType === 'application/pdf');
  if (pdfs.length !== 1) throw fail('Para incluir a página de proposta, envie um orçamento de cada vez ou utilize um grupo guardado nas vendas.');
  const parsed = await parseSalePdf(pdfs[0].content, pdfs[0].filename);
  let sale = await getSale(parsed.id);
  if (!sale) {
    try { sale = await createSale({ ...parsed, entryOrigin: 'admin', orderDetails: { email } }, pdfs[0].content); }
    catch (error) { if (error.status !== 409) throw error; sale = await getSale(parsed.id); }
  }
  if (!sale) throw fail('Não foi possível guardar a proposta.', 503);
  // Retrying an email must not append the same generated drawings again.
  const images = [...(sale.images || [])];
  for (const file of attachments.filter(file => file.contentType?.startsWith('image/'))) {
    if (images.some(image => image.sourceDigest === digest(file.content))) continue;
    images.push(await addSaleImage(sale.id, file.filename, file.contentType, file.content));
  }
  return sale.id;
}

export async function createProposal({ saleIds, recipient, deliveryIncluded = false, assemblyIncluded = false, deliveryOptions = [], paymentOptions = ['phased', 'full'] }, deps = {}) {
  if (!Array.isArray(saleIds) || !saleIds.length || saleIds.length > 20 || new Set(saleIds).size !== saleIds.length) throw fail('Selecione entre 1 e 20 orçamentos.');
  if (typeof deliveryIncluded !== 'boolean' || typeof assemblyIncluded !== 'boolean') throw fail('Confirme as condições de entrega e montagem.');
  if (!Array.isArray(paymentOptions) || !paymentOptions.length || paymentOptions.some(option => !['phased', 'full'].includes(option)) || new Set(paymentOptions).size !== paymentOptions.length) throw fail('As opções de pagamento não são válidas.');
  if (!Array.isArray(deliveryOptions) || deliveryOptions.length && (deliveryIncluded || deliveryOptions.length !== 2)) throw fail('Confirme as opções de entrega.');
  const cleanDeliveryOptions = deliveryOptions.map(option => ({ id: String(option?.id || ''), label: String(option?.label || '').trim().slice(0, 120), price: Number(option?.price), description: String(option?.description || '').trim().slice(0, 240) }));
  if (cleanDeliveryOptions.length && (!cleanDeliveryOptions.some(option => option.id === 'standard') || !cleanDeliveryOptions.some(option => option.id === 'express') || cleanDeliveryOptions.some(option => !['standard', 'express'].includes(option.id) || !option.label || !Number.isFinite(option.price) || option.price < 0 || option.price > 100000))) throw fail('As opções de entrega não são válidas.');
  if (cleanDeliveryOptions.length) {
    const standard = cleanDeliveryOptions.find(option => option.id === 'standard');
    const express = cleanDeliveryOptions.find(option => option.id === 'express');
    if (Math.abs(standard.price - Number((express.price * 0.33).toFixed(2))) > 0.001) throw fail('O valor da entrega standard deve corresponder a 33% da prioritária.');
  }
  recipient = customerEmail(recipient);
  if (!recipient) throw fail('Indique o email do cliente.');
  const quotes = [];
  let first;
  let hasManualDelivery = false;
  for (const saleId of saleIds) {
    const { record: sale, buffer } = await (deps.getPdf || getPdf)(saleId);
    if (sale.mergedInto || sale.mergeArchived) throw fail('Este orçamento já não está disponível.', 409);
    if (first && !sameQuoteCustomer(first, sale)) throw fail('Os orçamentos devem pertencer ao mesmo cliente.');
    first ||= sale;
    let editable = null;
    try { editable = await (deps.editableQuote || editableQuote)(sale, buffer); }
    catch (error) { if (error.status !== 422) throw error; /* The original PDF is still available in full. */ }
    const lines = editable?.lines || sale.quoteLines || sale.orderDetails?.artigos || [];
    if (lines.some(line => line.isPortes || /^0\./.test(String(line.refCompleta || '')) || /portes?\s*(?:de\s*)?envio|transporte\s*(?:de\s*)?entrega/i.test(String(typeof line.produto === 'string' ? line.produto : line.produto?.produto || line.descricao || '')))) hasManualDelivery = true;
    const quote = publicQuote(sale, editable);
    if (quote.total <= 0) throw fail('A proposta deve ter um valor total superior a zero.');
    quotes.push({ saleId, identity: proposalIdentity(sale), quote });
  }
  const token = randomBytes(32).toString('base64url');
  const proposalId = randomUUID();
  const effectiveDeliveryOptions = hasManualDelivery ? [] : cleanDeliveryOptions;
  const proposal = { id: proposalId, tokenHash: digest(token), createdAt: new Date().toISOString(), recipient,
    linkCiphertext: sealProposalToken(proposalId, token),
    deliveryIncluded: hasManualDelivery ? false : deliveryIncluded, assemblyIncluded, deliveryOptions: effectiveDeliveryOptions, paymentOptions, iban: PROPOSAL_IBAN, quotes, accepted: null, contact: null, revoked: false };
  await (deps.insertProposal || repository.insertProposal)(proposal);
  return { proposal, token, path: `/proposta/${proposal.id}/${token}` };
}

export async function updateProposalTerms(id, input, deps = {}) {
  const read = deps.readProposal || repository.readProposal;
  const commit = deps.commitProposal || repository.commitProposal;
  if (typeof input?.deliveryIncluded !== 'boolean' || typeof input?.assemblyIncluded !== 'boolean') throw fail('Confirme as condições de entrega e montagem.');
  const paymentOptions = input.paymentOptions;
  if (!Array.isArray(paymentOptions) || !paymentOptions.length || paymentOptions.some(option => !['phased', 'full'].includes(option)) || new Set(paymentOptions).size !== paymentOptions.length) throw fail('As opções de pagamento não são válidas.');
  for (let attempt = 0; attempt < 3; attempt++) {
    const proposal = await read(id);
    if (!proposal) throw fail('Proposta não encontrada.', 404);
    if (proposal.revoked) throw fail('Ative a ligação antes de editar as opções.', 409);
    if (proposal.accepted) throw fail('Esta proposta já foi adjudicada e não pode ser alterada.', 409);
    const existingDeliveryOptions = proposal.deliveryOptions || [];
    if (proposal.deliveryIncluded && !input.deliveryIncluded && !existingDeliveryOptions.length) throw fail('Esta proposta não tem portes definidos. Para retirar a entrega incluída, envie uma nova proposta com as modalidades de entrega calculadas.');
    const next = {
      ...proposal,
      deliveryIncluded: input.deliveryIncluded,
      deliveryOptions: input.deliveryIncluded ? [] : existingDeliveryOptions,
      assemblyIncluded: input.assemblyIncluded,
      paymentOptions: [...paymentOptions],
      termsUpdatedAt: new Date().toISOString(),
    };
    try { await commit(proposal, next, []); return next; }
    catch (error) { if (error.status !== 409 || attempt === 2) throw error; }
  }
  throw fail('A proposta foi alterada entretanto. Atualize a página.', 409);
}

// Rebase outstanding private proposal links whenever their source quote is edited.
// The customer keeps the same private URL, but it now displays the current PDF,
// articles, totals and drawings. Accepted proposals remain an immutable record.
export async function refreshProposalsForSale(sale, deps = {}) {
  const proposalIds = [...new Set([sale?.quoteProposalId, ...(sale?.quoteProposalIds || [])].filter(id => /^[0-9a-f-]{36}$/i.test(id || '')))];
  if (!proposalIds.length) return 0;
  const { record, buffer } = await (deps.getPdf || getPdf)(sale.id);
  let editable = null;
  try { editable = await (deps.editableQuote || editableQuote)(record, buffer); }
  catch (error) { if (error.status !== 422) throw error; }
  const quote = publicQuote(record, editable);
  const identity = proposalIdentity(record);
  let updatedCount = 0;
  for (const id of proposalIds) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await (deps.readProposal || repository.readProposal)(id);
      if (!current || current.revoked || current.accepted) break;
      const index = current.quotes.findIndex(item => item.saleId === sale.id);
      if (index < 0) break;
      if (isDeepStrictEqual(current.quotes[index].identity, identity) && isDeepStrictEqual(current.quotes[index].quote, quote)) break;
      const quotes = current.quotes.map((item, itemIndex) => itemIndex === index ? { ...item, identity, quote } : item);
      const next = { ...current, quotes };
      try {
        await (deps.commitProposal || repository.commitProposal)(current, next, []);
        updatedCount++;
        break;
      } catch (error) {
        if (error.status === 409 && attempt < 2) continue;
        throw error;
      }
    }
  }
  return updatedCount;
}

export async function authorizedProposal(id, token, deps = {}) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token || '')) throw fail('Esta ligação não está disponível.', 404);
  const proposal = await (deps.readProposal || repository.readProposal)(id);
  if (!proposal || !/^[a-f0-9]{64}$/.test(proposal.tokenHash || '') || !timingSafeEqual(Buffer.from(proposal.tokenHash, 'hex'), Buffer.from(digest(token), 'hex'))) throw fail('Esta ligação não está disponível.', 404);
  if (proposal.revoked) throw fail('Esta ligação foi desativada. Contacte a Vasto Império para receber uma proposta atualizada.', 410);
  return proposal;
}

export function assertCurrentProposal(proposal, sales) {
  for (const item of proposal.quotes) {
    const sale = sales.find(sale => sale.id === item.saleId);
    if (!sale || sale.mergedInto || sale.mergeArchived || !isDeepStrictEqual(item.identity, proposalIdentity(sale))) throw fail('O orçamento foi atualizado. Peça à nossa equipa uma nova ligação antes de avançar.', 409);
  }
}
export function publicProposal(proposal, sales, profile = {}) {
  const accepted = proposal.accepted ? Object.fromEntries(Object.entries(proposal.accepted).filter(([key]) => key !== 'linkCiphertext')) : null;
  return { id: proposal.id, confirmationEmailStatus: proposal.notificationDelivery?.['accept:customer']?.status || 'pending', approvalEmailStatus: proposal.notificationDelivery?.['approved:customer']?.status || 'pending', createdAt: proposal.createdAt, deliveryIncluded: proposal.deliveryIncluded, deliveryOptions: proposal.deliveryOptions || [], paymentOptions: proposal.paymentOptions || ['phased', 'full'], assemblyIncluded: proposal.assemblyIncluded,
    iban: proposal.iban, email: proposal.recipient, accepted: accepted ? { ...accepted, proof: publicProof(accepted.proof), review: { status: proposalReviewStatus(accepted), at: accepted.review?.at || null } } : null, contact: proposal.contact,
    quotes: proposal.quotes.map(item => { const sale = sales.find(sale => sale.id === item.saleId); return { ...withProposalArticleImages(item.quote), deliveryStatus: sale?.deliveryStatus || 'por_entregar', deliveryScheduledDate: sale?.deliveryScheduledDate || '', orderCancelledAt: sale?.orderCancelledAt || null, contact: savedProposalContact(sale, proposal.recipient, profile), canAccept: !sale?.orderCancelledAt && !proposal.accepted && sale?.status === 'em_preparacao' && !sale.quoteNotSelected && !sale.portalAcceptance }; }) };
}
export async function getProposal(id, token, deps = {}) {
  const proposal = await authorizedProposal(id, token, deps);
  const sales = await (deps.proposalSales || repository.proposalSales)(proposal.quotes.map(item => item.saleId));
  assertCurrentProposal(proposal, sales);
  const profile = await (deps.proposalCustomerContact || repository.proposalCustomerContact)(sales[0]);
  return publicProposal(proposal, sales, profile);
}

export function validateProposalAction(input) {
  if (!input || !['contact', 'accept'].includes(input.action) || !/^[a-f0-9]{64}$/.test(input.saleId || '')) throw fail('Escolha o orçamento e a ação pretendida.');
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 180) throw fail('Indique o seu nome, com até 180 caracteres.');
  const email = customerEmail(input.email);
  const phone = customerPhone(input.phone);
  if (!email || (input.action === 'contact' && !phone)) throw fail('Indique o email e, para pedir contacto, um número de telefone.');
  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
  if (notes.length > 2000) throw fail('As observações devem ter até 2000 caracteres.');
  if (input.action === 'accept' && (input.confirm !== true || !['phased', 'full'].includes(input.paymentMethod))) throw fail('Escolha a modalidade e confirme que pretende adjudicar o orçamento.');
  if (input.action === 'accept' && input.deliveryOptionId != null && !['standard', 'express'].includes(input.deliveryOptionId)) throw fail('Escolha uma modalidade de entrega válida.');
  return { action: input.action, saleId: input.saleId, name, email, phone, notes, ...(input.action === 'accept' ? { paymentMethod: input.paymentMethod, deliveryOptionId: String(input.deliveryOptionId || ''), proofUnavailable: input.proofUnavailable === true } : {}) };
}

// Pure transition, shared by local storage tests and the transactional cloud adapter.
export function proposalAction(proposal, sales, input, now = new Date().toISOString(), proof = null, linkCiphertext = null) {
  const selected = proposal.quotes.find(item => item.saleId === input.saleId);
  if (!selected) throw fail('Este orçamento não pertence à proposta.', 404);
  assertCurrentProposal(proposal, sales);
  if (input.action === 'accept' && proposal.accepted) {
    if (proposal.accepted.saleId !== input.saleId || proposal.accepted.paymentMethod !== input.paymentMethod || (proposal.accepted.deliveryOptionId || '') !== input.deliveryOptionId) throw fail('Esta proposta já foi adjudicada com outra seleção. Contacte a nossa equipa para alterar.', 409);
    return { proposal, changes: [], repeated: true };
  }
  if (input.action === 'contact' && proposal.contact) return { proposal, changes: [], repeated: true };
  if (input.action === 'accept' && !(proposal.paymentOptions || ['phased', 'full']).includes(input.paymentMethod)) throw fail('Esta proposta permite apenas as modalidades de pagamento indicadas.', 400);
  const sale = sales.find(sale => sale.id === input.saleId);
  if (input.action === 'accept' && (sale.status === 'confirmada' || sale.quoteNotSelected || sale.portalAcceptance)) throw fail('Este orçamento já foi confirmado ou substituído. Contacte a nossa equipa.', 409);
  if (input.action === 'accept' && sale.quoteGroupId && sales.some(other => other.id !== sale.id && other.quoteGroupId === sale.quoteGroupId && (other.status === 'confirmada' || (other.portalAcceptance && proposalReviewStatus(other.portalAcceptance) !== 'rejected')))) throw fail('Outra versão deste orçamento já foi enviada para análise ou confirmada. Contacte a nossa equipa.', 409);
  if (input.action === 'accept' && !proof && !input.proofUnavailable) throw fail('Anexe o comprovativo ou indique que não o consegue enviar para concluir a adjudicação.');
  const deliveryOption = proposal.deliveryOptions?.find(option => option.id === input.deliveryOptionId);
  if (input.action === 'accept' && proposal.deliveryOptions?.length && !deliveryOption) throw fail('Escolha uma modalidade de entrega antes de adjudicar.');
  if (input.action === 'accept' && !proposal.deliveryOptions?.length && input.deliveryOptionId) throw fail('Esta proposta não tem opções de entrega adicionais.');
  const shipping = deliveryOption?.price || 0;
  const totalCents = Math.round((selected.quote.total + shipping) * 100);
  const total = totalCents / 100;
  const depositCents = Math.round(totalCents / 3);
  const deposit = depositCents / 100;
  const balance = (totalCents - depositCents) / 100;
  const noteId = randomUUID();
  const event = { ...input, noteId, at: now, proposalId: proposal.id, ...(input.action === 'accept' ? {
    proof, proofUnavailable: !proof && input.proofUnavailable, review: { status: 'pending' }, quoteTotal: selected.quote.total, shipping, deliveryOption: deliveryOption?.label || (proposal.deliveryIncluded ? 'Entrega incluída' : ''), total, dueNow: input.paymentMethod === 'phased' ? deposit : total,
    ...(linkCiphertext ? { linkCiphertext } : {}),
    dueAfterDelivery: input.paymentMethod === 'phased' ? balance : 0,
    iban: proposal.iban, deliveryIncluded: proposal.deliveryIncluded, assemblyIncluded: proposal.assemblyIncluded,
  } : {}) };
  const noteText = input.action === 'contact'
    ? `Pedido de contacto através da proposta. ${input.name} · ${input.phone} · ${input.email}${input.notes ? `\n${input.notes}` : ''}`
    : `Adjudicação através da proposta por ${input.name} · ${input.email}${input.phone ? ` · ${input.phone}` : ''}. Modalidade: ${input.paymentMethod === 'phased' ? '1/3 na adjudicação e 2/3 após entrega' : 'pronto pagamento'}.${event.deliveryOption ? ` Entrega: ${event.deliveryOption}${event.shipping ? ` (+${event.shipping.toFixed(2)} EUR)` : ''}.` : ''} Total: ${event.total.toFixed(2)} EUR. Adjudicação em análise, aguarda aprovação da equipa. ${proof ? `Comprovativo anexado: ${proof.name}. Pagamento por verificar.` : 'Sem comprovativo anexado; cliente pediu validação da transferência diretamente no banco.'}${input.notes ? `\n${input.notes}` : ''}`;
  const updated = { ...sale, updatedAt: now, ...(input.action === 'accept' ? {
    portalAcceptance: event,
  } : { portalContactRequest: event }), customerNotes: [...(sale.customerNotes || []), {
    id: noteId, category: input.action === 'contact' ? 'contactos' : 'geral', text: noteText,
    createdAt: now, followUpDate: input.action === 'contact' ? dateInLisbon() : '',
  }] };
  const changes = [{ id: sale.id, expected: sale, next: updated }];
  return { proposal: { ...proposal, [input.action === 'accept' ? 'accepted' : 'contact']: event }, changes, repeated: false };
}

export async function submitProposal(id, token, body, deps = {}, proofFile = null, linkCiphertext = null) {
  const input = validateProposalAction(body);
  return (deps.withProposalMutation || repository.withProposalMutation)(async () => {
    let prepared = null, stored = false, claimed = false, uncertain = false;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const proposal = await authorizedProposal(id, token, deps);
        let sales = await (deps.proposalSales || repository.proposalSales)(proposal.quotes.map(item => item.saleId));
        const selected = sales.find(sale => sale.id === input.saleId);
        if (input.action === 'accept' && selected?.quoteGroupId) sales = await (deps.proposalSales || repository.proposalSales)(proposal.quotes.map(item => item.saleId), [selected.quoteGroupId]);
        if (input.action === 'accept' && !proposal.accepted && proofFile && !prepared) prepared = await (deps.prepareProposalProof || prepareProposalProof)(proofFile, proposal.id);
        const transition = proposalAction(proposal, sales, input, new Date().toISOString(), prepared?.proof, input.action === 'accept' ? linkCiphertext : null);
        if (transition.repeated) {
          claimed = stored && proposal.accepted?.proof?.storagePath === prepared?.proof.storagePath;
          return { data: publicProposal(proposal, sales), event: null };
        }
        if (prepared && !stored) { await (deps.saveProposalProof || saveProposalProof)(prepared); stored = true; }
        try { await (deps.commitProposal || repository.commitProposal)(proposal, transition.proposal, transition.changes); }
        catch (error) {
          if (error.status === 409 && attempt < 2) continue;
          // If the commit response is lost, retain the receipt: it may already be referenced.
          if (error.status !== 409) uncertain = true;
          throw error;
        }
        claimed = true;
        return { data: publicProposal(transition.proposal, transition.changes.map(change => change.next)), event: transition.proposal[input.action === 'accept' ? 'accepted' : 'contact'] };
      }
    } finally {
      if (stored && !claimed && !uncertain) {
        try { await (deps.removeProposalProof || removeProposalProof)(prepared.proof); }
        catch { console.error('[proposal-proof] Não foi possível remover um comprovativo não utilizado.'); }
      }
    }
  });
}

export async function proposalAsset(id, token, saleId, asset, deps = {}) {
  const proposal = await authorizedProposal(id, token, deps);
  if (!proposal.quotes.some(item => item.saleId === saleId)) throw fail('Documento não encontrado.', 404);
  const sales = await (deps.proposalSales || repository.proposalSales)(proposal.quotes.map(item => item.saleId));
  assertCurrentProposal(proposal, sales);
  if (asset === 'pdf') {
    const file = await (deps.getPdf || getPdf)(saleId);
    assertCurrentProposal(proposal, sales.map(sale => sale.id === saleId ? file.record : sale));
    return { buffer: file.buffer, contentType: 'application/pdf', name: 'orcamento.pdf' };
  }
  if (!proposal.quotes.find(item => item.saleId === saleId).quote.images.some(image => image.id === asset)) throw fail('Desenho não encontrado.', 404);
  const file = await (deps.getSaleImage || getSaleImage)(saleId, asset);
  assertCurrentProposal(proposal, sales.map(sale => sale.id === saleId ? file.record : sale));
  return { buffer: file.buffer, contentType: file.image.contentType, name: file.image.name };
}
