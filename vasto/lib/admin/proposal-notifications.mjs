import nodemailer from 'nodemailer';
import sharp from 'sharp';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {sendMailWithSentCopy} from '../email/send-with-sent-copy.mjs';
import {proposalConfirmationEmail} from '../email/proposal-confirmation.mjs';
import {notifyAdminPush} from './push.mjs';
import {readProposal,claimProposalMail,finishProposalMail} from './proposal-store.mjs';
import {readProposalProof} from './proposal-proof.mjs';
import {openProposalToken} from './proposal-link-token.mjs';

// Claims prevent duplicate emails after double-clicks or a retried HTTP response.
// A failed internal notification never prevents the separate customer confirmation.
export async function notifyProposalAction(event, dto, deps = {}) {
  const env=deps.env||process.env;
  const action=deps.action||event?.action;
  if(!['accept','contact','approved'].includes(action))return {};
  if(event){try{await(deps.push||notifyAdminPush)({type:'sale',id:`${dto.id}-${action}`,saleId:event.saleId,title:action==='accept'?'Adjudicação para análise · Vasto Império':'Contacto solicitado · Vasto Império',body:`${dto.quotes.find(q=>q.saleId===event.saleId)?.customerName}: ${action==='accept'?'adjudicou a proposta':'pediu para ser contactado'}.`});}catch{console.error('[proposal-notification] O aviso push falhou.');}}
  if(!['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS'].every(key=>env[key]))return {};
  const stored=await(deps.readProposal||readProposal)(dto.id);
  const received=action==='contact'?stored?.contact:stored?.accepted;
  if(!received)return {};
  if(action==='accept'&&received.review?.status!=='pending')return Object.fromEntries(['admin','customer'].map(channel=>[channel,stored.notificationDelivery?.[`accept:${channel}`]||{status:'obsolete'}]));
  if(action==='approved'&&received.review?.status!=='approved')return {};
  const proposalUrl=deps.proposalUrl||(action==='approved'&&received.linkCiphertext?`https://www.vastoimperio.pt/proposta/${stored.id}/${openProposalToken(stored.id,received.linkCiphertext)}`:'');
  const requested=action==='approved'?['customer']:deps.channel?[deps.channel]:action==='accept'?['admin','customer']:['admin'];
  const channels=requested.filter(channel=>{const state=stored.notificationDelivery?.[`${action}:${channel}`]?.status;return !state||state==='pending'||(state==='failed'&&deps.retryFailed);});
  const statuses=Object.fromEntries(requested.filter(channel=>!channels.includes(channel)).map(channel=>[channel,stored.notificationDelivery[`${action}:${channel}`]]));
  if(!channels.length)return statuses;
  const transport=deps.transport||nodemailer.createTransport({host:env.SMTP_HOST,port:Number(env.SMTP_PORT),secure:Number(env.SMTP_PORT)===465,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000});
  const attachments=[];
  const logo=await(deps.readLogo||(()=>readFile(path.join(process.cwd(),'public','logo.png'))))();
  attachments.push({filename:'vasto-imperio.png',content:logo,contentType:'image/png',cid:'vasto-signature-logo',contentDisposition:'inline'});
  let preview=false;
  if(action==='accept'&&received.proof){
    const {buffer,proof}=await(deps.readProof||readProposalProof)(received.proof);
    attachments.push({filename:proof.name,content:buffer,contentType:proof.contentType,contentDisposition:'attachment'});
    if(proof.contentType.startsWith('image/')){
      try{const content=await sharp(buffer).rotate().resize({width:1100,withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:85}).toBuffer();attachments.push({filename:'comprovativo-preview.jpg',content,contentType:'image/jpeg',cid:'vasto-proof-preview',contentDisposition:'inline'});preview=true;}catch{/* The original remains attached even if a preview cannot be generated. */}
    }
  }
  await Promise.all(channels.map(async audience=>{
    const key=`${action}:${audience}`;
    try{
      const claim=await(deps.claim||claimProposalMail)(dto.id,action,audience,!!deps.retryFailed);
      if(!claim){statuses[audience]=stored.notificationDelivery?.[key]||{status:'sending'};return;}
      try{
        const body=proposalConfirmationEmail({...received,action},dto,audience,{preview,proposalUrl});
        const quote=dto.quotes.find(q=>q.saleId===received.saleId);
        const suffix=quote?.number?` · #${quote.number}`:'';
        const delivery=await(deps.send||sendMailWithSentCopy)(transport,{from:env.SMTP_USER,to:audience==='admin'?(env.RECEIVER_EMAIL||'geral@vastoimperio.pt'):received.email,replyTo:audience==='admin'?received.email:'geral@vastoimperio.pt',subject:audience==='customer'?action==='approved'?`Encomenda aceite${suffix} · A iniciar preparação`:`Adjudicação recebida${suffix} · Em análise`:`${action==='accept'?'Adjudicação para análise':'Contacto solicitado'}${suffix} · Vasto Império`,...body,attachments:audience==='customer'&&action==='accept'?attachments.filter(file=>file.cid!=='vasto-proof-preview'):attachments});
        if(Array.isArray(delivery.accepted)&&!delivery.accepted.length)throw Object.assign(new Error('Destinatário recusado.'),{responseCode:550});
        await(deps.finish||finishProposalMail)(dto.id,action,audience,claim,'sent',delivery.messageId||'');
        statuses[audience]={status:'sent'};
      }catch(error){
        const status=Number(error.responseCode)>=400||['EAUTH','ECONNECTION','ENOTFOUND','ECONNREFUSED'].includes(error.code)?'failed':'unknown';
        await(deps.finish||finishProposalMail)(dto.id,action,audience,claim,status);
        statuses[audience]={status};
        console.error('[proposal-notification]',audience,status);
      }
    }catch{statuses[audience]={status:'unknown'};console.error('[proposal-notification] Não foi possível atualizar o estado do email.');}
  }));
  return statuses;
}
