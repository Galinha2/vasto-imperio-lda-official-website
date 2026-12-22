import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {proposalReview,reviewProposal} from '../lib/admin/proposal-review.mjs';
import {proposalIdentity,publicQuote} from '../lib/proposal-terms.mjs';
import {proposalAction,validateProposalAction,createProposal,submitProposal,getProposal} from '../lib/admin/proposals.mjs';
import {createSale,getSale,updateSaleWorkflow} from '../lib/admin/store.mjs';
import {readProposal,claimProposalMail} from '../lib/admin/proposal-store.mjs';
import {proposalReviewStatus} from '../lib/proposal-review-status.mjs';
process.env.ADMIN_DATA_DIR=await mkdtemp(path.join(tmpdir(),'vasto-proposal-review-'));
delete process.env.SUPABASE_URL;delete process.env.SUPABASE_SERVICE_ROLE_KEY;delete process.env.VERCEL;
const id='10000000-0000-4000-8000-000000000001';
const base={id:'a'.repeat(64),customerName:'Empresa Exemplo',nif:'123456789',subtotal:300,vat:69,total:369,issuedAt:'2026-12-22',status:'em_preparacao',paymentStatus:'por_pagar',deliveryStatus:'por_entregar',updatedAt:'2026-12-22T10:00:00.000Z',uploadedAt:'2026-12-22T10:00:00.000Z',images:[]};
const action={action:'accept',saleId:base.id,name:'Maria',email:'cliente@example.com',phone:'912 345 678',confirm:true,paymentMethod:'phased'};
const proof={id:'10000000-0000-4000-8000-000000000002',name:'comprovativo.pdf',contentType:'application/pdf',size:20,storagePath:id+'/10000000-0000-4000-8000-000000000002.pdf'};
function pending(method='phased',rows=[base]){
 const proposal={id,recipient:action.email,iban:'PT50 0170 3378 0304 0019 8612 2',quotes:rows.map(sale=>({saleId:sale.id,identity:proposalIdentity(sale),quote:publicQuote(sale)})),accepted:null};
 const result=proposalAction(proposal,rows,validateProposalAction({...action,paymentMethod:method}),'2026-12-22T10:30:00Z',proof);
 return{proposal:result.proposal,sales:rows.map(sale=>result.changes.find(change=>change.id===sale.id)?.next||sale)};
}
test('client submission keeps the budget and payment pending until the admin approves',()=>{
 const {proposal,sales}=pending();assert.equal(proposal.accepted.review.status,'pending');assert.equal(sales[0].status,'em_preparacao');assert.equal(sales[0].paymentStatus,'por_pagar');assert.equal(sales[0].saleDate,undefined);
});
test('admin approval records a confirmed sale and the verified payment modality',()=>{
 for(const method of ['phased','full']){
  const {proposal,sales}=pending(method);const result=proposalReview(proposal,sales,{decision:'approved'});
  assert.equal(result.proposal.accepted.review.status,'approved');assert.equal(result.changes[0].next.status,'confirmada');assert.equal(result.changes[0].next.paymentStatus,method==='phased'?'entrada_paga':'pago');assert.equal(result.changes[0].next.deliveryStatus,'por_entregar');assert.ok(result.changes[0].next.saleDate);
  assert.equal(proposalReview(result.proposal,result.changes.map(change=>change.next),{decision:'approved'}).repeated,true);
 }
});
test('only approval marks grouped alternatives unselected',()=>{
 const group='10000000-0000-4000-8000-000000000003';const first={...base,quoteGroupId:group};const second={...base,id:'b'.repeat(64),quoteGroupId:group};const {proposal,sales}=pending('phased',[first,second]);
 assert.equal(sales[1].quoteNotSelected,undefined);
 const result=proposalReview(proposal,sales,{decision:'approved'});assert.equal(result.changes[1].next.quoteNotSelected,true);
});
test('rejection preserves the receipt, requires a reason and allows reopening before approval',()=>{
 const {proposal,sales}=pending();assert.throws(()=>proposalReview(proposal,sales,{decision:'rejected'}),{status:400});
 const rejected=proposalReview(proposal,sales,{decision:'rejected',reason:'Valor por esclarecer.'});assert.equal(rejected.proposal.accepted.review.status,'rejected');assert.deepEqual(rejected.proposal.accepted.proof,proof);assert.equal(rejected.changes[0].next.status,'em_preparacao');
 assert.throws(()=>proposalReview(rejected.proposal,rejected.changes.map(change=>change.next),{decision:'approved'}),{status:409});
 const reopened=proposalReview(rejected.proposal,rejected.changes.map(change=>change.next),{decision:'pending'});
 const approved=proposalReview(reopened.proposal,reopened.changes.map(change=>change.next),{decision:'approved'});
 assert.throws(()=>proposalReview(approved.proposal,approved.changes.map(change=>change.next),{decision:'rejected',reason:'Alterar.'}),{status:409});
 assert.ok(approved.changes[0].next.customerNotes.some(note=>note.text.includes('Valor por esclarecer.')));
});
test('stale or changed financial details cannot be approved, but can be rejected for analysis',()=>{
 const {proposal,sales}=pending();const changed=[{...sales[0],total:400}];
 assert.throws(()=>proposalReview(proposal,changed,{decision:'approved'}),{status:409});assert.equal(proposalReview(proposal,changed,{decision:'rejected',reason:'Orçamento alterado.'}).proposal.accepted.review.status,'rejected');
});
test('local integration prevents manual bypass and reserves the final email until approval',async()=>{
 await createSale(base,Buffer.from('%PDF-fixture'));
 const created=await createProposal({saleIds:[base.id],recipient:action.email},{editableQuote:async()=>({lines:[],discount:0})});
 await submitProposal(created.proposal.id,created.token,action,{},new File(['%PDF-1.4\n%%EOF'],'comprovativo.pdf',{type:'application/pdf'}));
 assert.equal((await getSale(base.id)).status,'em_preparacao');
 await assert.rejects(updateSaleWorkflow(base.id,{status:'confirmada'}),{status:400});
 assert.equal(await claimProposalMail(created.proposal.id,'approved','customer'),null);
 const results=await Promise.all([reviewProposal(created.proposal.id,{decision:'approved'}),reviewProposal(created.proposal.id,{decision:'approved'})]);assert.equal(results.filter(result=>!result.repeated).length,1);
 assert.equal((await getSale(base.id)).status,'confirmada');assert.equal((await getSale(base.id)).paymentStatus,'entrada_paga');
 assert.ok(await claimProposalMail(created.proposal.id,'approved','customer'));assert.equal(await claimProposalMail(created.proposal.id,'approved','customer'),null);
 assert.equal((await readProposal(created.proposal.id)).accepted.review.status,'approved');
 const publicData=await getProposal(created.proposal.id,created.token);assert.equal(publicData.accepted.review.reason,undefined);
});
test('legacy adjudications keep their historical status without silently changing them',()=>{assert.equal(proposalReviewStatus({at:'2026-12-01'}),'approved');assert.equal(proposalReviewStatus(null),null);});
test.after(async()=>{await rm(process.env.ADMIN_DATA_DIR,{recursive:true,force:true});});
