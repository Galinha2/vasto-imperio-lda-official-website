import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { assertOrigin, assertSession } from '@/lib/admin/auth.mjs';
import { allCustomers } from '@/lib/admin/all-customers.mjs';
import { selectedMailingRecipients } from '@/lib/admin/customer-mailing.mjs';
import { validateAttachment } from '@/lib/email/attachments.mjs';
import { signedEmail } from '@/lib/email/signature.mjs';
import { sendMailWithSentCopy } from '@/lib/email/send-with-sent-copy.mjs';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request) {
  try {
    assertSession(request); assertOrigin(request);
    if (Number(request.headers.get('content-length')) > 4 * 1024 * 1024) throw Object.assign(new Error('Os anexos ultrapassam o limite de 3,7 MB.'), {status:413});
    const form = await request.formData();
    const subject = String(form.get('subject') || '').trim();
    const message = String(form.get('message') || '').trim();
    if (!subject || subject.length > 180 || /[\r\n]/.test(subject) || !message || message.length > 10000) throw Object.assign(new Error('Confirme o assunto e a mensagem.'), {status:400});
    let selected;
    try { selected = JSON.parse(String(form.get('recipients'))); } catch { throw Object.assign(new Error('Confirme os destinatários.'), {status:400}); }
    const recipients = selectedMailingRecipients(await allCustomers(), selected);
    const files = form.getAll('attachments');
    if (files.length > 10) throw Object.assign(new Error('Pode juntar até 10 anexos.'), {status:400});
    const attachments = [];
    for (const file of files) {
      if (typeof file?.arrayBuffer !== 'function') throw Object.assign(new Error('Anexo inválido.'), {status:400});
      attachments.push(validateAttachment(file.name, Buffer.from(await file.arrayBuffer())));
    }
    if (attachments.reduce((sum, file) => sum + file.content.length, 0) > 3.7 * 1024 * 1024) throw Object.assign(new Error('Os anexos ultrapassam o limite de 3,7 MB.'), {status:413});
    if (!['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS'].every(key => process.env[key])) throw new Error('SMTP indisponível');
    attachments.push({ filename:'vasto-imperio.png', content:await readFile(path.join(process.cwd(),'public','logo.png')), contentType:'image/png', cid:'vasto-signature-logo', contentDisposition:'inline' });
    const transporter = nodemailer.createTransport({host:process.env.SMTP_HOST, port:Number(process.env.SMTP_PORT), secure:Number(process.env.SMTP_PORT) === 465, auth:{user:process.env.SMTP_USER, pass:process.env.SMTP_PASS}, connectionTimeout:10000, greetingTimeout:10000, socketTimeout:25000});
    const delivery = await sendMailWithSentCopy(transporter, {from:process.env.SMTP_USER, to:process.env.SMTP_USER, envelope:{from:process.env.SMTP_USER, to:[process.env.SMTP_USER, ...recipients]}, replyTo:'geral@vastoimperio.pt', subject, ...signedEmail(message), attachments});
    const rejected = new Set((delivery.rejected || []).map(item => String(item.address || item).toLowerCase()));
    return NextResponse.json({sent:recipients.filter(email => !rejected.has(email)).length, rejected:[...rejected].filter(email => recipients.includes(email)), sentCopySaved:delivery.sentCopySaved});
  } catch (error) {
    return NextResponse.json({error:error.status ? error.message : 'Não foi possível confirmar o envio. Consulte os Enviados antes de tentar novamente. O servidor de email pode impor limites de destinatários.'}, {status:error.status || 500});
  }
}
