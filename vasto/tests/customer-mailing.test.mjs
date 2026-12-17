import test from 'node:test';
import assert from 'node:assert/strict';
import { mailingRecipients, selectedMailingRecipients } from '../lib/admin/customer-mailing.mjs';
const customers = [{name:'A',email:' A@site.pt '},{name:'B',email:'a@site.pt'},{name:'C',email:'c@site.pt'},{email:'bad'},{email:''},{email:'x@site.pt,y@site.pt'}];
test('mailing excludes invalid addresses and deduplicates without case sensitivity', () => {
  assert.deepEqual(mailingRecipients(customers), [{name:'A',email:'a@site.pt'},{name:'C',email:'c@site.pt'}]);
});
test('only saved selected recipients can be sent and duplicates are removed', () => {
  assert.deepEqual(selectedMailingRecipients(customers,['c@site.pt','c@site.pt']), ['c@site.pt']);
  for (const value of [[],null,['unknown@site.pt'],['bad'],[{}]]) assert.throws(() => selectedMailingRecipients(customers,value), {status:400});
});
test('BCC recipients stay in the SMTP envelope and out of message headers', async () => {
  const { default: nodemailer } = await import('nodemailer');
  const compose = nodemailer.createTransport({streamTransport:true, buffer:true});
  const compiled = await compose.sendMail({from:'sender@site.pt',to:'sender@site.pt',envelope:{from:'sender@site.pt',to:['sender@site.pt','a@site.pt','c@site.pt']},subject:'Natal',text:'Boas Festas'});
  assert.deepEqual(compiled.envelope.to, ['sender@site.pt','a@site.pt','c@site.pt']);
  assert.doesNotMatch(compiled.message.toString(), /^Bcc:|a@site.pt|c@site.pt/m);
});
