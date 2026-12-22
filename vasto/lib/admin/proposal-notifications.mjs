import nodemailer from 'nodemailer';
import { signedEmail } from '../email/signature.mjs';
import { sendMailWithSentCopy } from '../email/send-with-sent-copy.mjs';
import { proposalCurrency as money } from '../proposal-terms.mjs';
import { notifyAdminPush } from './push.mjs';

// A notification failure never rolls back the customer's recorded decision.
export async function notifyProposalAction(event, proposal, deps = {}) {
  if (!event) return;
  const accepted = event.action === 'accept';
  const quote = proposal.quotes.find(quote => quote.saleId === event.saleId);
  const label = quote?.number ? `Orçamento #${quote.number}` : 'Orçamento';
  const message = `${accepted ? 'Nova adjudicação' : 'Pedido de contacto'} · ${label}\n\nCliente: ${quote?.customerName || ''}\nNome: ${event.name}\nEmail: ${event.email}\nTelefone: ${event.phone || 'Não indicado'}\n${accepted ? `\nModalidade: ${event.paymentMethod === 'phased' ? 'Faseado (1/3 + 2/3)' : 'Pronto pagamento'}\nTotal: ${money.format(event.total)}\nNa adjudicação: ${money.format(event.dueNow)}\nApós entrega: ${money.format(event.dueAfterDelivery)}\nComprovativo: ${event.proof?.name || "Não anexado"}\nPagamento por verificar.\n` : ''}${event.notes ? `\nObservações: ${event.notes}\n` : ''}\nConsultar no painel: https://www.vastoimperio.pt/admin?orcamento=${event.saleId}`;
  try {
    await (deps.push || notifyAdminPush)({ type: 'sale', id: `${proposal.id}-${event.action}`, saleId: event.saleId, title: accepted ? 'Nova adjudicação · Vasto Império' : 'Pedido de contacto · Vasto Império', body: `${quote?.customerName}: ${accepted ? 'adjudicou a proposta' : 'pediu para ser contactado'}.` });
  } catch { console.error('[proposal-notification] Não foi possível enviar a notificação push.'); }
  try {
    if (!["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].every(key => process.env[key])) return;
    const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT), secure: Number(process.env.SMTP_PORT) === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
    await (deps.send || sendMailWithSentCopy)(transport, { from: process.env.SMTP_USER, to: process.env.RECEIVER_EMAIL || 'geral@vastoimperio.pt', replyTo: event.email,
      subject: `${accepted ? 'Adjudicação' : 'Pedido de contacto'} · ${label}`, ...(() => { const body = signedEmail(message); return { ...body, html: body.html.replaceAll("cid:vasto-signature-logo", "https://www.vastoimperio.pt/logo.png") }; })(),
    });
  } catch { console.error('[proposal-notification] A resposta está guardada no admin, mas o aviso por email falhou.'); }
}
