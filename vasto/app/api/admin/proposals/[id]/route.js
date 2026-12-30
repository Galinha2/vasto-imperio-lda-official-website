import { NextResponse } from 'next/server';
import { assertSession, assertOrigin } from '@/lib/admin/auth.mjs';
import { readProposal, commitProposal } from '@/lib/admin/proposal-store.mjs';
import { notifyProposalAction } from '@/lib/admin/proposal-notifications.mjs';
import { reviewProposal } from '@/lib/admin/proposal-review.mjs';
import { readProposalProof } from '@/lib/admin/proposal-proof.mjs';
import { proposalHeaders, updateProposalTerms } from '@/lib/admin/proposals.mjs';
import { openProposalToken } from '@/lib/admin/proposal-link-token.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const noStore = { 'Cache-Control': 'private, no-store' };
const notificationStates = (proposal) => ({
  ...Object.fromEntries(['admin', 'customer'].map((channel) => [channel,
    !['sent', 'sending', 'unknown'].includes(proposal.notificationDelivery?.[`accept:${channel}`]?.status) && proposal.accepted?.review?.status !== 'pending'
      ? 'obsolete'
      : proposal.notificationDelivery?.[`accept:${channel}`]?.status || 'pending',
  ])),
  approval: !proposal.accepted?.review
    ? 'legacy'
    : proposal.accepted.review.status === 'approved'
      ? proposal.notificationDelivery?.['approved:customer']?.status || 'pending'
      : 'awaiting_review',
});

export async function GET(request, { params }) {
  try {
    assertSession(request);
    const { id } = await params;
    const resource = new URL(request.url).searchParams.get('resource');
    const proposal = await readProposal(id);
    if (resource === 'customer-page') {
      const sealedToken = proposal?.linkCiphertext || proposal?.accepted?.linkCiphertext;
      if (!proposal || proposal.revoked || !sealedToken) {
        return NextResponse.json({ error: 'A página privada desta adjudicação não está disponível.' }, { status: 404, headers: noStore });
      }
      const token = openProposalToken(proposal.id, sealedToken);
      return NextResponse.redirect(new URL(`/proposta/${proposal.id}/${token}?adminPreview=1`, request.url), { status: 303, headers: noStore });
    }
    if (resource === 'proof') {
      const { proof, buffer } = await readProposalProof(proposal?.accepted?.proof);
      const name = encodeURIComponent(proof.name).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);
      return new Response(new Uint8Array(buffer), { headers: {
        ...proposalHeaders,
        'Content-Type': proof.contentType,
        'Content-Length': String(buffer.length),
        'Content-Disposition': `attachment; filename="comprovativo"; filename*=UTF-8''${name}`,
        'Content-Security-Policy': 'sandbox',
      } });
    }
    if (resource === 'notifications') {
      if (!proposal?.accepted) return NextResponse.json({ error: 'Adjudicação não encontrada.' }, { status: 404 });
      return NextResponse.json(notificationStates(proposal), { headers: noStore });
    }
    if (resource === 'admin-status') {
      if (!proposal) return NextResponse.json({ error: 'Proposta não encontrada.' }, { status: 404, headers: noStore });
      return NextResponse.json({ revoked: Boolean(proposal.revoked), available: Boolean(proposal.linkCiphertext || proposal.accepted?.linkCiphertext), viewTracking: proposal.viewTracking || null, terms: { deliveryIncluded: Boolean(proposal.deliveryIncluded), deliveryOptions: proposal.deliveryOptions || [], assemblyIncluded: Boolean(proposal.assemblyIncluded), paymentOptions: proposal.paymentOptions || ['phased','full'], accepted: Boolean(proposal.accepted) } }, { headers: noStore });
    }
    return NextResponse.json({ error: 'Ação da proposta inválida.' }, { status: 404, headers: noStore });
  } catch (error) {
    const resource = new URL(request.url).searchParams.get('resource');
    const fallback = resource === 'proof' ? 'Não foi possível consultar o comprovativo.' : resource === 'customer-page' ? 'Não foi possível abrir a página privada da adjudicação.' : 'Não foi possível consultar os emails.';
    return NextResponse.json({ error: error.status ? error.message : fallback }, { status: error.status || 503, headers: proposalHeaders });
  }
}

export async function POST(request, { params }) {
  try {
    assertSession(request);
    assertOrigin(request);
    const { id } = await params;
    const body = await request.json();
    if (body.action === 'review') {
      const result = await reviewProposal(id, { decision: body.decision, reason: body.reason });
      if (body.decision === 'approved' && result.proposal.accepted.review?.status === 'approved') {
        try { await notifyProposalAction(null, { id: result.proposal.id, quotes: result.proposal.quotes.map((item) => item.quote) }, { action: 'approved' }); }
        catch { console.error('[proposal-review] A encomenda foi aceite, mas o email requer verificação.'); }
      }
      let latest = result.proposal;
      try { latest = await readProposal(result.proposal.id) || latest; }
      catch { console.error('[proposal-review] Não foi possível atualizar o estado do email.'); }
      return NextResponse.json({ sale: result.sale, sales: result.sales, approvalEmailStatus: latest.notificationDelivery?.['approved:customer']?.status || 'pending' }, { headers: noStore });
    }
    if (body.action === 'notification') {
      const { channel } = body;
      if (!['admin', 'customer', 'approval'].includes(channel)) return NextResponse.json({ error: 'Email inválido.' }, { status: 400 });
      if (!['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'].every((key) => process.env[key])) return NextResponse.json({ error: 'Configure o SMTP antes de enviar.' }, { status: 503 });
      const proposal = await readProposal(id);
      if (!proposal?.accepted) return NextResponse.json({ error: 'Adjudicação não encontrada.' }, { status: 404 });
      if (channel === 'approval' && proposal.accepted.review?.status !== 'approved') return NextResponse.json({ error: 'Aprove primeiro a adjudicação.' }, { status: 409 });
      await notifyProposalAction(null, { id: proposal.id, quotes: proposal.quotes.map((item) => item.quote) }, { action: channel === 'approval' ? 'approved' : 'accept', channel: channel === 'approval' ? 'customer' : channel, retryFailed: true });
      return NextResponse.json(notificationStates(await readProposal(proposal.id)), { headers: noStore });
    }
    if (body.action === 'links') {
      if (typeof body.revoked !== 'boolean') return NextResponse.json({ error: 'Estado das ligações inválido.' }, { status: 400, headers: noStore });
      const proposal = await readProposal(id);
      if (!proposal) return NextResponse.json({ error: 'Proposta não encontrada.' }, { status: 404, headers: noStore });
      if (proposal.revoked !== body.revoked) await commitProposal(proposal, { ...proposal, revoked: body.revoked }, []);
      return NextResponse.json({ revoked: body.revoked }, { headers: noStore });
    }
    if (body.action === 'terms') {
      const proposal = await updateProposalTerms(id, body);
      return NextResponse.json({ terms: { deliveryIncluded: proposal.deliveryIncluded, deliveryOptions: proposal.deliveryOptions || [], assemblyIncluded: proposal.assemblyIncluded, paymentOptions: proposal.paymentOptions || ['phased','full'] } }, { headers: noStore });
    }
    return NextResponse.json({ error: 'Ação da proposta inválida.' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error.status ? error.message : 'Não foi possível analisar a adjudicação ou enviar o email.' }, { status: error.status || 503 });
  }
}

export async function DELETE(request, { params }) {
  try {
    assertSession(request); assertOrigin(request);
    const proposal = await readProposal((await params).id);
    if (proposal && !proposal.revoked) await commitProposal(proposal, { ...proposal, revoked: true }, []);
    return NextResponse.json({ revoked: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return NextResponse.json({ error: error.status ? error.message : 'Não foi possível desativar a ligação.' }, { status: error.status || 503 }); }
}
