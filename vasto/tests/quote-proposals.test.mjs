import { prepareProposalProof, readProposalProof } from "../lib/admin/proposal-proof.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { paymentAmounts, publicQuote, proposalIdentity } from '../lib/proposal-terms.mjs';
import { createProposal, getProposal, authorizedProposal, proposalAction, submitProposal, proposalAsset, validateProposalAction, registerEmailQuote } from '../lib/admin/proposals.mjs';
import { createSale, getSale, deleteSale, updateSaleWorkflow, markSaleEmailSent } from '../lib/admin/store.mjs';
import { readProposal, commitProposal } from '../lib/admin/proposal-store.mjs';
import { signedEmail } from '../lib/email/signature.mjs';
import { proposalEmailLink } from '../lib/email/proposal-link.mjs';
const require = createRequire(import.meta.url);
const { jsPDF } = require('jspdf');
process.env.ADMIN_DATA_DIR = await mkdtemp(path.join(tmpdir(), 'vasto-proposals-'));
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; delete process.env.VERCEL;
const sale = { id: 'a'.repeat(64), customerName: 'Empresa Exemplo', nif: '123456789', total: 1479.53, subtotal: 1202.87, vat: 276.66, issuedAt: '2026-12-22', status: 'em_preparacao', paymentStatus: 'por_pagar', deliveryStatus: 'por_entregar', images: [], updatedAt: '2026-12-22T09:00:00.000Z' };
const contact = { action: 'contact', saleId: sale.id, name: 'Maria', email: 'maria@example.com', phone: '+351 912 345 678', notes: 'Ligar de manhã.' };
const acceptance = { ...contact, action: 'accept', confirm: true, paymentMethod: 'phased' };
const proofBytes = Buffer.from('%PDF-1.4\n%%EOF');
const proofFile = () => new File([proofBytes], 'comprovativo.pdf', {type:'application/pdf'});
const fixtureProof = {id:'a3276e10-dcee-40c3-85f4-a7b9c9b88522',storagePath:'a3276e10-dcee-40c3-85f4-a7b9c9b88520/a3276e10-dcee-40c3-85f4-a7b9c9b88522.pdf',name:'comprovativo.pdf',contentType:'application/pdf',size:proofBytes.length,uploadedAt:'2026-12-22T09:00:00.000Z'};
const transitionWithProof = (proposal, sales, input) => proposalAction(proposal, sales, input, undefined, fixtureProof);
const submitWithProof = (id, token, body, deps = {}) => submitProposal(id, token, body, deps, proofFile());
const proposalFor = (records = [sale]) => ({ id: 'a3276e10-dcee-40c3-85f4-a7b9c9b88520', iban: 'PT50 0170 3378 0304 0019 8612 2', recipient: 'maria@example.com', deliveryIncluded: true, assemblyIncluded: false, quotes: records.map(record => ({ saleId: record.id, identity: proposalIdentity(record), quote: publicQuote(record) })), accepted: null, contact: null });

test('payment splits exactly match the example and never lose a cent', () => {
 assert.deepEqual(paymentAmounts(1479.53), { total: 1479.53, deposit: 493.18, balance: 986.35 });
 for (const cents of [1, 2, 3, 10, 100, 147953, 999999999]) {
  const split = paymentAmounts(cents / 100);
  assert.equal(Math.round(split.deposit * 100) + Math.round(split.balance * 100), cents);
 }
 assert.throws(() => paymentAmounts(NaN));
});
test('discount display uses the actual line rates and excludes delivery', () => {
 const lines = [{ produto: 'Rack', unidades: 1, preco: 100, total: 100 }, { produto: 'Portes', unidades: 1, preco: 30, total: 30, isPortes: true }];
 const quote = publicQuote(sale, { lines, discount: 10 });
 assert.equal(quote.discountPercent, 10); assert.equal(quote.discountValue, 10);
 assert.equal(quote.articles[0].net, 90); assert.equal(quote.articles[1].net, 30);
 const variable = publicQuote(sale, { lines: [...lines, { produto: 'Outro', unidades: 1, preco: 100, total: 100, discountPercent: 0 }], discount: 10 });
 assert.equal(variable.discountPercent, null);
 assert.equal(publicQuote(sale).discountValue, 0);
});
test('public DTO omits internal notes and malformed actions are rejected', () => {
 const quote = publicQuote({ ...sale, customerNotes: [{text:'Privado'}], tokenHash: 'secret' });
 assert.equal(quote.customerNotes, undefined); assert.equal(quote.tokenHash, undefined);
 for (const input of [{}, { ...acceptance, confirm: false }, { ...acceptance, paymentMethod: 'other' }, { ...contact, phone: '' }, { ...contact, email: 'bad' }, { ...contact, notes: 'x'.repeat(2001) }]) assert.throws(() => validateProposalAction(input), {status:400});
});
test('request contact and acceptance preserve payment and delivery states and are idempotent', () => {
 const proposal = proposalFor();
 const requested = transitionWithProof(proposal, [sale], validateProposalAction(contact));
 assert.equal(requested.changes[0].next.status, 'em_preparacao');
 assert.equal(requested.changes[0].next.customerNotes[0].category, 'contactos');
 assert.ok(requested.changes[0].next.customerNotes[0].followUpDate);
 const accepted = transitionWithProof(requested.proposal, [requested.changes[0].next], validateProposalAction(acceptance));
 assert.equal(accepted.changes[0].next.status, 'em_preparacao');
 assert.equal(accepted.proposal.accepted.review.status, 'pending');
 assert.equal(accepted.changes[0].next.saleDate, undefined);
 assert.equal(accepted.changes[0].next.paymentStatus, 'por_pagar');
 assert.equal(accepted.changes[0].next.deliveryStatus, 'por_entregar');
 assert.equal(accepted.proposal.accepted.dueNow, 493.18);
 assert.equal(accepted.proposal.accepted.dueAfterDelivery, 986.35);
 assert.equal(accepted.proposal.accepted.deliveryIncluded, true);
 assert.equal(transitionWithProof(accepted.proposal, [accepted.changes[0].next], validateProposalAction(acceptance)).repeated, true);
 assert.throws(() => transitionWithProof(accepted.proposal, [accepted.changes[0].next], validateProposalAction({...acceptance,paymentMethod:'full'})), {status:409});
});
test('submitting one version reserves the request without excluding alternatives before admin approval', () => {
 const group = 'a3276e10-dcee-40c3-85f4-a7b9c9b88521';
 const first = {...sale, quoteGroupId:group};
 const second = {...sale, id:'b'.repeat(64), total:2000, quoteGroupId:group};
 const result = transitionWithProof(proposalFor([first,second]), [first,second], validateProposalAction({...acceptance,paymentMethod:'full'}));
 assert.equal(result.proposal.accepted.total,1479.53);
 assert.equal(result.proposal.accepted.dueNow,1479.53);
 assert.equal(result.changes.length,1);
 assert.equal(second.quoteNotSelected,undefined);
 assert.equal(result.proposal.accepted.review.status,'pending');
});
test('revised totals, drawings, deleted quotes and quotes outside the proposal cannot be accepted', () => {
 const proposal = proposalFor();
 for (const records of [[],[{...sale,total:2000}],[{...sale,quoteRevision:1}],[{...sale,images:[{id:'new'}]}]]) assert.throws(()=>transitionWithProof(proposal,records,validateProposalAction(acceptance)),{status:409});
 assert.throws(()=>transitionWithProof(proposal,[sale],validateProposalAction({...acceptance,saleId:'b'.repeat(64)})),{status:404});
});
test('private URLs require the matching token and revocation immediately removes access', async () => {
 let stored;
 const created = await createProposal({ saleIds:[sale.id], recipient:'maria@example.com' }, {getPdf:async()=>({record:sale,buffer:Buffer.from('fixture')}),editableQuote:async()=>{throw Object.assign(new Error('no lines'),{status:422});},insertProposal:async p=>{stored=p;}});
 assert.equal(created.token.length,43);
 assert.equal(stored.deliveryIncluded,false); assert.equal(stored.assemblyIncluded,false);
 assert.equal(stored.token,undefined); assert.notEqual(stored.tokenHash,created.token);
 const deps={readProposal:async()=>structuredClone(stored),proposalSales:async()=>[sale]};
 const dto=await getProposal(stored.id,created.token,deps);
 assert.equal(dto.tokenHash,undefined); assert.equal(dto.quotes[0].identity,undefined);
 await assert.rejects(authorizedProposal(stored.id,'x'.repeat(43),deps),{status:404});
 stored.revoked=true;
 await assert.rejects(getProposal(stored.id,created.token,deps),{status:410});
});
test('local persistence saves the decision once, keeps PDFs private and records admin references', async () => {
 await createSale(sale,Buffer.from('%PDF-fixture'));
 const {proposal,token}=await createProposal({saleIds:[sale.id],recipient:'maria@example.com',deliveryIncluded:true},{editableQuote:async()=>({lines:[],discount:0})});
 await markSaleEmailSent(sale.id,'maria@example.com',{proposalId:proposal.id});
 assert.equal((await getSale(sale.id)).quoteProposalId,proposal.id);
 const results=await Promise.all([submitWithProof(proposal.id,token,acceptance),submitWithProof(proposal.id,token,acceptance)]);
 assert.equal(results.filter(result=>result.event).length,1);
 assert.equal((await getSale(sale.id)).customerNotes.length,1);
 assert.equal((await getSale(sale.id)).paymentStatus,'por_pagar');
 const storedProof=(await readProposal(proposal.id)).accepted.proof;
 assert.deepEqual((await readProposalProof(storedProof)).buffer,proofBytes);
 assert.equal(results[0].data.accepted.proof.storagePath,undefined);
 const pdf=await proposalAsset(proposal.id,token,sale.id,'pdf');
 assert.equal(pdf.buffer.toString(),'%PDF-fixture');
 await assert.rejects(proposalAsset(proposal.id,token,'b'.repeat(64),'pdf'),{status:404});
 await assert.rejects(proposalAsset(proposal.id,token,sale.id,'not-an-image'),{status:404});
 const stored=await readProposal(proposal.id);
 await commitProposal(stored,{...stored,revoked:true},[]);
 await assert.rejects(getProposal(proposal.id,token),{status:410});
 await deleteSale(sale.id);
});
test('unsaved email editor registers its PDF and drawings without duplicating them on retry', async () => {
 const doc=new jsPDF();
 doc.setProperties({subject:'VASTO_SALES_V1:'+Buffer.from(JSON.stringify(sale)).toString('base64')});
 const image=await sharp({create:{width:8,height:8,channels:3,background:'white'}}).png().toBuffer();
 const files=[{filename:'orcamento.pdf',content:Buffer.from(doc.output('arraybuffer')),contentType:'application/pdf'},{filename:'desenho.png',content:image,contentType:'image/png'}];
 const id=await registerEmailQuote(files,'cliente@example.com');
 assert.equal(await registerEmailQuote(files,'cliente@example.com'),id);
 const saved=await getSale(id);
 assert.equal(saved.images.length,1); assert.equal(saved.status,'em_preparacao');
 assert.equal(saved.orderDetails.email,'cliente@example.com');
 const second=await sharp({create:{width:8,height:8,channels:3,background:'orange'}}).png().toBuffer();
 await registerEmailQuote([...files,{filename:'desenho-3d.png',content:second,contentType:'image/png'}],'cliente@example.com');
 assert.equal((await getSale(id)).images.length,2);
 await deleteSale(id);
});
test('cloud adapter commits receipt and sale changes together, retries CAS and suppresses duplicate events', async () => {
 const previousFetch = globalThis.fetch;
 let stored, rawSale = structuredClone(sale), conflicts = 1, commits = 0, uploads = 0;
 process.env.SUPABASE_URL = 'https://test-project.supabase.co';
 process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';
 globalThis.fetch = async (url, options) => {
  assert.equal(options.headers.apikey, 'test-service-role');
  const parsed = new URL(url);
  if (parsed.pathname.startsWith('/storage/v1/object/proposal-proofs/')) { uploads++; return Response.json({Key:'test'}); }
  if (parsed.pathname === '/rest/v1/admin_quote_proposals') {
   if (options.method === 'POST') { stored = JSON.parse(options.body).record; return new Response(null, {status:201}); }
   return Response.json([{record: stored}]);
  }
  if (parsed.pathname === '/rest/v1/admin_sales') return Response.json([{record:rawSale}]);
  if (parsed.pathname === '/rest/v1/rpc/commit_quote_proposal') {
   const payload = JSON.parse(options.body);
   assert.deepEqual(payload.p_sales[0].expected, rawSale);
   if (conflicts-- > 0) return Response.json(false);
   commits++;
   stored = payload.p_next; rawSale = payload.p_sales[0].next;
   return Response.json(true);
  }
  assert.fail('Unexpected endpoint');
 };
 try {
  const created = await createProposal({saleIds:[sale.id],recipient:'maria@example.com'}, {getPdf:async()=>({record:sale,buffer:Buffer.from('fixture')}),editableQuote:async()=>({lines:[],discount:0})});
  assert.ok((await submitWithProof(created.proposal.id,created.token,acceptance)).event);
  assert.equal((await submitWithProof(created.proposal.id,created.token,acceptance)).event,null);
  assert.equal(commits,1); assert.equal(uploads,1);
  assert.equal(rawSale.status,'em_preparacao');assert.equal(rawSale.portalAcceptance.review.status,'pending'); assert.equal(rawSale.paymentStatus,'por_pagar');
  assert.equal(stored.accepted.dueNow,493.18);
 } finally { globalThis.fetch = previousFetch; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; }
});
test('new acceptance requires a receipt and does not trust a forged receipt from JSON', async () => {
 assert.throws(()=>proposalAction(proposalFor(),[sale],validateProposalAction({...acceptance,proof:fixtureProof})),{status:400});
 const created=await createProposal({saleIds:[sale.id],recipient:'maria@example.com'},{getPdf:async()=>({record:sale,buffer:Buffer.from('fixture')}),editableQuote:async()=>({lines:[],discount:0}),insertProposal:async()=>{}});
 await assert.rejects(submitProposal(created.proposal.id,created.token,acceptance,{readProposal:async()=>created.proposal,proposalSales:async()=>[sale]}),{status:400});
});
test('failed uploads cannot confirm a quote, and abandoned CAS uploads are cleaned up', async () => {
 let proposal;
 const created=await createProposal({saleIds:[sale.id],recipient:'maria@example.com'},{getPdf:async()=>({record:sale,buffer:Buffer.from('fixture')}),editableQuote:async()=>({lines:[],discount:0}),insertProposal:async p=>{proposal=p;}});
 const base={readProposal:async()=>proposal,proposalSales:async()=>[sale]};
 let commits=0, uploads=0, removed=0;
 await assert.rejects(submitProposal(created.proposal.id,created.token,acceptance,{...base,saveProposalProof:async()=>{throw Object.assign(new Error('upload failed'),{status:503});},commitProposal:async()=>{commits++;}},proofFile()),{status:503});
 assert.equal(commits,0);
 await assert.rejects(submitProposal(created.proposal.id,created.token,acceptance,{...base,saveProposalProof:async()=>{uploads++;},removeProposalProof:async()=>{removed++;},commitProposal:async()=>{commits++;throw Object.assign(new Error('conflict'),{status:409});}},proofFile()),{status:409});
 assert.equal(uploads,1); assert.equal(commits,3); assert.equal(removed,1);
 removed=0;
 await assert.rejects(submitProposal(created.proposal.id,created.token,acceptance,{...base,saveProposalProof:async()=>{},removeProposalProof:async()=>{removed++;},commitProposal:async()=>{throw Object.assign(new Error('response lost'),{status:503});}},proofFile()),{status:503});
 assert.equal(removed,0,'a lost commit response must not delete a potentially committed receipt');
});
test('receipt validation checks bytes, size and image format rather than the supplied MIME type', async () => {
 const id=proposalFor().id;
 assert.equal((await prepareProposalProof(proofFile(),id)).proof.contentType,'application/pdf');
 assert.equal((await prepareProposalProof(new File([proofBytes],'bank.exe'),id)).proof.name,'bank.pdf');
 const image=await sharp({create:{width:10,height:10,channels:3,background:'white'}}).png().toBuffer();
 assert.equal((await prepareProposalProof(new File([image],'receipt.png',{type:'text/plain'}),id)).proof.contentType,'image/png');
 for(const invalid of [new File(['<html>bad</html>'],'receipt.pdf',{type:'application/pdf'}),new File([''],'receipt.pdf'),new File(['%PDF-invalid'],'receipt.pdf')])await assert.rejects(prepareProposalProof(invalid,id),{status:400});
 await assert.rejects(prepareProposalProof({size:4*1024*1024,arrayBuffer:async()=>{throw new Error('must not read oversized file');}},id),{status:413});
});
test('email includes an HTML button and plain-text fallback before the signature', () => {
 const url='https://www.vastoimperio.pt/proposta/id/token';
 const body=signedEmail('Bom dia,\nSegue o orçamento.',{url,count:1});
 assert.ok(body.text.includes(url)); assert.ok(body.html.includes(`href="${url}"`));
 assert.ok(body.html.indexOf('Ver orçamento e adjudicar')<body.html.indexOf('Com os melhores cumprimentos'));
 assert.ok(proposalEmailLink(url,2).text.includes('escolher orçamento'));
 assert.ok(proposalEmailLink('https://example.com/"<').html.includes('&quot;&lt;'));
});
test.after(async()=>{await rm(process.env.ADMIN_DATA_DIR,{recursive:true,force:true});});
