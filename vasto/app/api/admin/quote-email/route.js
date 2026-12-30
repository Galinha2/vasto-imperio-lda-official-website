import { createProposal, registerEmailQuote } from "@/lib/admin/proposals.mjs";
import { markSaleEmailSent, saveQuoteEmail } from "@/lib/admin/store.mjs";
import { quoteEmailAttachments } from "@/lib/admin/quote-email-attachments.mjs";
import { validateAttachment } from "@/lib/email/attachments.mjs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { signedEmail } from "@/lib/email/signature.mjs";
import { sendMailWithSentCopy } from "@/lib/email/send-with-sent-copy.mjs";
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { randomUUID } from "node:crypto";
import { assertSession, assertOrigin } from "@/lib/admin/auth.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request) {
  try {
    assertSession(request);
    assertOrigin(request);
    if (Number(request.headers.get("content-length")) > 4 * 1024 * 1024) return NextResponse.json({ error: "Os anexos são demasiado grandes para envio. Reduza o tamanho dos desenhos." }, { status: 413 });
    const form = await request.formData();
    const email = String(form.get("email") || "").trim();
    const subject = String(form.get("subject") || "").trim();
    const message = String(form.get("message") || "").trim();
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length > 254 || !subject || subject.length > 180 || /[\r\n]/.test(subject) || !message || message.length > 10000) return NextResponse.json({ error: "Confirme o email, o assunto e a mensagem." }, { status: 400 });
    const attachments = [];
    const id = form.get("saleId");
    const followUp = form.get("followUp") === "true";
    if (followUp && !id) return NextResponse.json({ error: "O lembrete só pode ser enviado a partir de um orçamento guardado." }, { status: 400 });
    let saleIds = [];
    let documents = [];
    if (id) {
      const selected = await quoteEmailAttachments(String(id), form.get("includeGroup") === "true");
      attachments.push(...selected.attachments);
      saleIds = selected.saleIds;
      documents = selected.documents;
    }
    const uploaded = [...(!id ? form.getAll("attachments") : []), ...form.getAll("extraAttachments")];
    if (form.getAll("extraAttachments").length > 10 || uploaded.length > 12) return NextResponse.json({ error: "Pode adicionar até 10 anexos extra por email." }, { status: 400 });
    for (const file of uploaded) {
      if (!file || typeof file.arrayBuffer !== "function") throw Object.assign(new Error("Anexo inválido."), { status: 400 });
      attachments.push(validateAttachment(file.name, Buffer.from(await file.arrayBuffer())));
    }
    if (!attachments.some((file) => file.contentType === "application/pdf") || attachments.reduce((sum, file) => sum + file.content.length, 0) > 20 * 1024 * 1024) return NextResponse.json({ error: "Confirme os anexos: é obrigatório um orçamento PDF e o limite total é 20 MB." }, { status: 400 });
    if (!["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].every((key) => process.env[key])) throw new Error("SMTP indisponível");
    const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT), secure: Number(process.env.SMTP_PORT) === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
    let proposalLink = null;
    if (form.get("includeProposal") === "true") {
      let deliveryOptions = [];
      try { deliveryOptions = JSON.parse(String(form.get("deliveryOptions") || "[]")); }
      catch { return NextResponse.json({ error: "As opções de entrega não são válidas." }, { status: 400 }); }
      let paymentOptions = ["phased", "full"];
      try { paymentOptions = JSON.parse(String(form.get("paymentOptions") || '["phased","full"]')); }
      catch { return NextResponse.json({ error: "As opções de pagamento não são válidas." }, { status: 400 }); }
      if (!id) {
        const prepared = attachments.slice(0, form.getAll("attachments").length);
        saleIds = [await registerEmailQuote(prepared, email)];
      }
      const created = await createProposal({ saleIds, recipient: email, deliveryIncluded: form.get("deliveryIncluded") === "true", assemblyIncluded: form.get("assemblyIncluded") === "true", deliveryOptions, paymentOptions }, documents.length ? { getPdf: async (saleId) => documents.find(document => document.record.id === saleId) } : {});
      const origin = process.env.NODE_ENV === "production" ? "https://www.vastoimperio.pt" : new URL(request.url).origin;
      proposalLink = { id: created.proposal.id, url: origin + created.path, count: saleIds.length };
    }
    const signatureLogo = await readFile(path.join(process.cwd(), "public", "logo.png"));
    attachments.push({ filename: "vasto-imperio.png", content: signatureLogo, contentType: "image/png", cid: "vasto-signature-logo", contentDisposition: "inline" });
    const delivery = await sendMailWithSentCopy(transporter, { from: process.env.SMTP_USER, to: email, replyTo: "geral@vastoimperio.pt", subject, ...signedEmail(message, proposalLink), attachments });
    const sentSales = [];
    const emailEventId = randomUUID();
    const attachmentNames = attachments.filter((attachment) => !attachment.cid).map((attachment) => attachment.filename);
    let trackingWarning = "";
    try { await saveQuoteEmail({id:emailEventId, sentAt:new Date().toISOString(), to:email, subject, message, followUp, attachmentNames, saleIds, messageId:delivery.messageId || '', sentCopySaved:delivery.sentCopySaved, proposalId:proposalLink?.id || null}); }
    catch { trackingWarning = "O email foi enviado, mas não foi possível guardá-lo no histórico. Não volte a enviar por esse motivo."; }
    for (const saleId of saleIds) {
      try { sentSales.push(await markSaleEmailSent(saleId, email, { followUp, subject, message, eventId: emailEventId, attachmentNames, proposalId: proposalLink?.id })); }
      catch { trackingWarning = "O email foi enviado, mas não foi possível atualizar o indicador de envio em todos os orçamentos. Não volte a enviar por esse motivo."; }
    }
    return NextResponse.json({ sentSales, trackingWarning, message: "Orçamento enviado por email.", sentCopySaved: delivery.sentCopySaved, sentCopyError: delivery.sentCopyError });
  } catch (error) {
    console.error("[admin-quote-email]", error.message);
    return NextResponse.json({ error: error.status ? error.message : "Não foi possível enviar o email. Verifique a configuração SMTP e tente novamente." }, { status: error.status || 500 });
  }
}
