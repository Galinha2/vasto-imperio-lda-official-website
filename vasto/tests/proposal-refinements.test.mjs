import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import nodemailer from 'nodemailer';
import sharp from 'sharp';
import {savedProposalContact,pendingProposalContact} from '../lib/proposal-contact.mjs';
import {createSale,getSale,saveCustomerProfile} from '../lib/admin/store.mjs';
import {proposalCustomerContact,markProposalContactHandled,readProposal,commitProposal,claimProposalMail,finishProposalMail} from '../lib/admin/proposal-store.mjs';
import {createProposal,getProposal} from '../lib/admin/proposals.mjs';
import {notifyProposalAction} from '../lib/admin/proposal-notifications.mjs';
import {proposalConfirmationEmail} from '../lib/email/proposal-confirmation.mjs';
process.env.ADMIN_DATA_DIR=await mkdtemp(path.join(tmpdir(),'vasto-proposal-refinements-'));
delete process.env.SUPABASE_URL;delete process.env.SUPABASE_SERVICE_ROLE_KEY;delete process.env.VERCEL;
const sale={id:'a'.repeat(64),customerName:'Empresa Exemplo',nif:'123456789',status:'em_preparacao',paymentStatus:'por_pagar',deliveryStatus:'por_entregar',subtotal:1202.87,vat:276.66,total:1479.53,issuedAt:'2026-12-22',updatedAt:'2026-12-22T10:00:00.000Z',uploadedAt:'2026-12-22T10:00:00.000Z',orderDetails:{email:'geral@example.com'}};
const pdf=Buffer.from('%PDF-1.4\n%%EOF');
const receipt={id:'10000000-0000-4000-8000-000000000001',name:'comprovativo.pdf',contentType:'application/pdf',size:pdf.length,storagePath:'10000000-0000-4000-8000-000000000002/10000000-0000-4000-8000-000000000001.pdf'};
const event={action:'accept',review:{status:'pending'},saleId:sale.id,name:'Maria <script>',email:'maria@example.com',phone:'+351 912 345 678',paymentMethod:'phased',total:1479.53,dueNow:493.18,dueAfterDelivery:986.35,notes:'Ligar de manhã.',proof:receipt,at:'2026-12-22T10:00:00.000Z'};
const dto={id:'10000000-0000-4000-8000-000000000002',quotes:[{saleId:sale.id,customerName:sale.customerName,number:'1234'}]};
const env={SMTP_HOST:'smtp.example.com',SMTP_PORT:'465',SMTP_USER:'vendas@example.com',SMTP_PASS:'test-password',RECEIVER_EMAIL:'geral@example.com'};
async function mailHarness(options={}){
 const states={},messages=[];let reads=0;
 const stored={accepted:{...event,...options.event},contact:{...event,action:'contact'},notificationDelivery:states};
 const deps={env,transport:{},push:async()=>{},readProposal:async()=>stored,readLogo:async()=>Buffer.from('logo'),readProof:async proof=>{reads++;return{proof,buffer:options.image||pdf};},claim:async(id,action,channel,retry)=>{const key=`${action}:${channel}`;if(states[key]&&!(states[key].status==='failed'&&retry))return null;const claim={attemptId:channel,status:'sending'};states[key]=claim;return claim;},finish:async(id,action,channel,claim,status)=>{states[`${action}:${channel}`]={...claim,status};},send:async(transport,message)=>{messages.push(message);if(options.failAdmin&&message.to===env.RECEIVER_EMAIL)throw Object.assign(new Error('auth refused'),{code:'EAUTH'});return{accepted:[message.to],messageId:'test-message',sentCopySaved:false};}};
 return{deps,states,messages,stored,get reads(){return reads;}};
}
test('saved fields are prefilled, and the intended email recipient remains the contact email',()=>{
 assert.deepEqual(savedProposalContact({...sale,customerPhone:'912 111 222'},'destinatario@example.com',{name:'Empresa Exemplo',phone:'912 333 444',email:'outro@example.com'}),{name:'Empresa Exemplo',phone:'912 333 444',email:'destinatario@example.com'});
 assert.equal(savedProposalContact(sale).phone,'');
});
test('profile contact data is matched by NIF, with fallback to other quotes of that customer',async()=>{
 await createSale(sale,pdf);
 await createSale({...sale,id:'b'.repeat(64),orderDetails:{email:'previous@example.com',telefone:'912 222 333'}},pdf);
 await saveCustomerProfile('10000000-0000-4000-8000-000000000005',{name:sale.customerName,nif:'999999999',phone:'999 999 999',email:'wrong@example.com'});
 assert.equal((await proposalCustomerContact(sale)).phone,'912 222 333');
 await saveCustomerProfile('10000000-0000-4000-8000-000000000006',{name:sale.customerName,nif:sale.nif,phone:'912 444 555',email:'profile@example.com'});
 assert.equal((await proposalCustomerContact(sale)).phone,'912 444 555');
 const created=await createProposal({saleIds:[sale.id],recipient:'destinatario@example.com'},{editableQuote:async()=>({lines:[],discount:0})});
 const data=await getProposal(created.proposal.id,created.token);
 assert.equal(data.quotes[0].contact.phone,'912 444 555');assert.equal(data.quotes[0].contact.email,'destinatario@example.com');
 assert.equal(data.quotes[0].contact.originalKey,undefined);
});
test('a requested contact remains highlighted until handled, while the original request is preserved',async()=>{
 const contact={...event,action:'contact',noteId:'contact-note'};
 const row={...sale,id:'c'.repeat(64),portalContactRequest:contact,customerNotes:[{id:'contact-note',category:'contactos',createdAt:event.at,text:'Contactar cliente'}]};
 await createSale(row,pdf);assert.equal(pendingProposalContact(row),true);
 const handled=await markProposalContactHandled(row.id,event.at);
 assert.equal(pendingProposalContact(handled),false);assert.equal(handled.customerNotes[0].text,'Contactar cliente');assert.ok(handled.customerNotes[0].followUpCompletedAt);
 assert.equal((await getSale(row.id)).portalContactRequest.name,event.name);
 assert.equal(pendingProposalContact({...row,portalContactRequest:{...contact,noteId:undefined},customerNotes:[{...row.customerNotes[0],followUpCompletedAt:'2026-12-23'}]}),false);
});
test('mail claims serialize parallel attempts, preserve sent status and require explicit retry of failures',async()=>{
 const created=await createProposal({saleIds:[sale.id],recipient:'cliente@example.com'},{editableQuote:async()=>({lines:[],discount:0})});
 const original=await readProposal(created.proposal.id);await commitProposal(original,{...original,accepted:event},[]);
 const claims=await Promise.all([claimProposalMail(original.id,'accept','customer'),claimProposalMail(original.id,'accept','customer')]);
 assert.equal(claims.filter(Boolean).length,1);const claim=claims.find(Boolean);
 await finishProposalMail(original.id,'accept','customer',claim,'sent','message-id');
 await finishProposalMail(original.id,'accept','customer',claim,'unknown');
 assert.equal((await readProposal(original.id)).notificationDelivery['accept:customer'].status,'sent');
 assert.equal(await claimProposalMail(original.id,'accept','customer',true),null);
 const internal=await claimProposalMail(original.id,'accept','admin');await finishProposalMail(original.id,'accept','admin',internal,'failed');
 assert.equal(await claimProposalMail(original.id,'accept','admin'),null);assert.ok(await claimProposalMail(original.id,'accept','admin',true));
});
test('customer confirmations contain the correct invoice timing and escape editable contact data',()=>{
 const phased=proposalConfirmationEmail({...event,action:'approved'},dto,'customer');
 assert.ok(phased.text.includes('após a liquidação do último pagamento'));
 assert.ok(phased.html.includes('Maria &lt;script&gt;'));assert.ok(!phased.html.includes('Maria <script>'));
 const full=proposalConfirmationEmail({...event,action:'approved',paymentMethod:'full',dueNow:1479.53,dueAfterDelivery:0},dto,'customer');
 assert.ok(full.text.includes('Enviaremos a sua fatura após esta confirmação.'));
 assert.ok(!full.text.includes('após a liquidação do último pagamento'));
});
test('both emails contain the original PDF receipt and customer confirmation is not sent to another company contact',async()=>{
 const h=await mailHarness();const statuses=await notifyProposalAction(event,dto,{...h.deps,proposalUrl:'https://www.vastoimperio.pt/proposta/test'});
 assert.equal(statuses.customer.status,'sent');assert.equal(statuses.admin.status,'sent');assert.equal(h.messages.length,2);assert.equal(h.reads,1);
 assert.ok(h.messages.some(message=>message.to===event.email));assert.ok(h.messages.some(message=>message.to===env.RECEIVER_EMAIL));
 for(const message of h.messages){const attachment=message.attachments.find(file=>file.contentDisposition==='attachment');assert.deepEqual(attachment.content,pdf);assert.equal(attachment.filename,'comprovativo.pdf');const compiled=await nodemailer.createTransport({streamTransport:true,buffer:true}).sendMail(message);const mime=compiled.message.toString();assert.ok(mime.includes('Content-Type: application/pdf'));assert.ok(mime.includes('Content-Disposition: attachment;'));assert.ok(!message.html.includes('/api/admin/proposals/'));}
 await notifyProposalAction(null,dto,{...h.deps,action:'accept'});assert.equal(h.messages.length,2);assert.equal(h.reads,1,'already sent confirmations must not reload the bank receipt');
});
test('image receipts are attached to the acknowledgement and shown inline in the internal review email',async()=>{
 const image=await sharp({create:{width:12,height:12,channels:3,background:'white'}}).png().toBuffer();
 const h=await mailHarness({image,event:{proof:{...receipt,name:'comprovativo.png',contentType:'image/png'}}});
 await notifyProposalAction(event,dto,h.deps);
 for(const message of h.messages){if(message.to===env.RECEIVER_EMAIL){assert.ok(message.html.includes('cid:vasto-proof-preview'));assert.ok(message.attachments.some(file=>file.cid==='vasto-proof-preview'));}assert.ok(message.attachments.some(file=>file.filename==='comprovativo.png'&&file.contentDisposition==='attachment'));}
});
test('customer confirmation still sends if the internal email fails, without resending accepted messages on copy failure',async()=>{
 const h=await mailHarness({failAdmin:true});const status=await notifyProposalAction(event,dto,h.deps);
 assert.equal(status.admin.status,'failed');assert.equal(status.customer.status,'sent');
 await notifyProposalAction(null,dto,{...h.deps,action:'accept'});assert.equal(h.messages.length,2);
});
test('receipt acknowledgement never announces acceptance and the final mail is gated by admin approval',async()=>{
 const h=await mailHarness({event:{review:{status:'pending'}}});
 await notifyProposalAction(event,dto,h.deps);
 const acknowledgement=h.messages.find(message=>message.to===event.email);
 assert.ok(acknowledgement.subject.includes('Em análise'));
 assert.ok(acknowledgement.text.includes('Vamos analisar os dados enviados'));
 assert.ok(!acknowledgement.text.includes('A sua encomenda foi aceite'));
 await notifyProposalAction(null,dto,{...h.deps,action:'approved'});
 assert.equal(h.messages.length,2,'there must be no final acceptance email before approval');
 h.stored.accepted.review={status:'approved',at:'2026-12-23T10:00:00Z'};
 await notifyProposalAction(null,dto,{...h.deps,action:'approved'});
 assert.equal(h.messages.length,3);const approval=h.messages[2];
 assert.equal(approval.to,event.email);assert.ok(approval.subject.includes('Encomenda aceite'));
 assert.ok(approval.text.includes('estamos a começar a prepará-la'));assert.ok(approval.text.includes('combinar a data'));
 assert.equal(approval.attachments.filter(file=>file.contentDisposition==='attachment').length,0);
 await notifyProposalAction(null,dto,{...h.deps,action:'approved'});assert.equal(h.messages.length,3);
 await notifyProposalAction(null,dto,{...h.deps,action:'accept',retryFailed:true});assert.equal(h.messages.length,3,'no stale acknowledgement after approval');
});
test('contact requests send an internal notification only',async()=>{
 const h=await mailHarness();await notifyProposalAction({...event,action:'contact'},dto,h.deps);
 assert.equal(h.messages.length,1);assert.equal(h.messages[0].to,env.RECEIVER_EMAIL);assert.equal(h.messages[0].attachments.filter(file=>file.contentDisposition==='attachment').length,0);
});
test.after(async()=>{await rm(process.env.ADMIN_DATA_DIR,{recursive:true,force:true});});
