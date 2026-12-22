import { NextResponse } from "next/server";
import { assertSession, assertOrigin } from "@/lib/admin/auth.mjs";
import { updateSaleWorkflow, deleteSale, listSales, getSale } from "@/lib/admin/store.mjs";
import { signedEmail } from "@/lib/email/signature.mjs";
import { sendMailWithSentCopy } from "@/lib/email/send-with-sent-copy.mjs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    assertSession(request);
    const { id } = await params;
    const sale = await getSale(id);
    if (!sale || sale.mergedInto || sale.mergeArchived) return NextResponse.json({ error: 'Orçamento não encontrado.' }, { status: 404 });
    return NextResponse.json({ sale }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return NextResponse.json({ error: error.status ? error.message : 'Não foi possível consultar o orçamento.' }, { status: error.status || 500 }); }
}

export async function PATCH(request, { params }) {
  try {
    assertSession(request);
    assertOrigin(request);
    const { id } = await params;
    const updates = await request.json();
    const previousSale = updates.deliveryScheduledDate || updates.notifyCustomerOfCancellation ? await getSale(id) : null;
    const sale = await updateSaleWorkflow(id, updates);
    let deliveryNotice;
    if (updates.deliveryScheduledDate && updates.deliveryScheduledDate !== previousSale?.deliveryScheduledDate) {
      const email = String(sale.orderDetails?.email || sale.emailSentTo || "").trim();
      if (!email) deliveryNotice = { status: "no_email" };
      else if (!["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].every((key) => process.env[key])) deliveryNotice = { status: "failed" };
      else {
        try {
          const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT), secure: Number(process.env.SMTP_PORT) === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
          const formattedDate = new Intl.DateTimeFormat("pt-PT", { dateStyle: "long", timeZone: "Europe/Lisbon" }).format(new Date(`${updates.deliveryScheduledDate}T12:00:00Z`));
          const quoteRef = sale.quoteNumber ? `#${sale.quoteNumber}` : `#${sale.id.slice(0, 8)}`;
          const dateChanged = Boolean(previousSale?.deliveryScheduledDate);
          const subject = `${dateChanged ? "Atualização da data de entrega" : "Data de entrega confirmada"} · Orçamento ${quoteRef}`;
          const message = `<p>Olá${sale.customerName ? `, ${sale.customerName}` : ""},</p><p>${dateChanged ? `A data de entrega da sua encomenda (${quoteRef}) foi alterada. A nova data confirmada é` : `Confirmamos que a data de entrega da sua encomenda (${quoteRef}) ficou marcada para`} <strong>${formattedDate}</strong>.</p><p>Se precisar de esclarecer alguma questão, responda a este email ou contacte-nos através de <a href="tel:+351928348117">+351 928 348 117</a>.</p><p>Obrigado pela confiança.</p>`;
          const signatureLogo = await readFile(path.join(process.cwd(), "public", "logo.png"));
          await sendMailWithSentCopy(transporter, { from: process.env.SMTP_USER, to: email, replyTo: "geral@vastoimperio.pt", subject, ...signedEmail(message), attachments: [{ filename: "vasto-imperio.png", content: signatureLogo, contentType: "image/png", cid: "vasto-signature-logo", contentDisposition: "inline" }] });
          deliveryNotice = { status: "sent", email };
        } catch (error) {
          console.error("[admin-delivery-date-email]", error.message);
          deliveryNotice = { status: "failed" };
        }
      }
    }
    let cancellationNotice;
    if (updates.notifyCustomerOfCancellation === true && previousSale?.status === "confirmada" && sale.status !== "confirmada") {
      const email = String(sale.orderDetails?.email || sale.emailSentTo || "").trim();
      if (!email) cancellationNotice = { status: "no_email" };
      else if (!["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].every((key) => process.env[key])) cancellationNotice = { status: "failed" };
      else {
        try {
          const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT), secure: Number(process.env.SMTP_PORT) === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
          const quoteRef = sale.quoteNumber ? `#${sale.quoteNumber}` : `#${sale.id.slice(0, 8)}`;
          const message = `<p>Olá${sale.customerName ? `, ${sale.customerName}` : ""},</p><p>Informamos que a encomenda associada ao orçamento ${quoteRef} foi cancelada e já não se encontra em processamento.</p><p>Se esta alteração não corresponder ao que esperava ou precisar de algum esclarecimento, responda a este email ou contacte-nos através de <a href="tel:+351928348117">+351 928 348 117</a>.</p><p>Com os melhores cumprimentos,<br>Vasto Império Lda.</p>`;
          const signatureLogo = await readFile(path.join(process.cwd(), "public", "logo.png"));
          await sendMailWithSentCopy(transporter, { from: process.env.SMTP_USER, to: email, replyTo: "geral@vastoimperio.pt", subject: `Aviso de cancelamento da encomenda · Orçamento ${quoteRef}`, ...signedEmail(message), attachments: [{ filename: "vasto-imperio.png", content: signatureLogo, contentType: "image/png", cid: "vasto-signature-logo", contentDisposition: "inline" }] });
          cancellationNotice = { status: "sent", email };
        } catch (error) {
          console.error("[admin-order-cancellation-email]", error.message);
          cancellationNotice = { status: "failed" };
        }
      }
    }
    return NextResponse.json({ sale, ...(deliveryNotice ? { deliveryNotice } : {}), ...(cancellationNotice ? { cancellationNotice } : {}), ...(updates.status && sale.quoteGroupId ? { sales: await listSales() } : {}) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return NextResponse.json({ error: error.status ? error.message : "Não foi possível atualizar o estado." }, { status: error.status || 500 }); }
}

export async function DELETE(request, { params }) {
  try {
    assertSession(request);
    assertOrigin(request);
    const { id } = await params;
    await deleteSale(id);
    return NextResponse.json({ deleted: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error.status ? error.message : "Não foi possível eliminar o orçamento." }, { status: error.status || 500 });
  }
}
