import { NextResponse } from 'next/server';
import { assertOrigin } from '@/lib/admin/auth.mjs';
import { authorizedProposal, getProposal, submitProposal, proposalHeaders } from '@/lib/admin/proposals.mjs';
import { recordProposalView } from '@/lib/admin/proposal-store.mjs';
import { notifyProposalAction } from '@/lib/admin/proposal-notifications.mjs';
import { sealProposalToken } from '@/lib/admin/proposal-link-token.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const errorResponse = error => NextResponse.json({ error: error.status ? error.message : 'Não foi possível abrir a proposta. Tente novamente ou contacte a Vasto Império.' }, { status: error.status || 503, headers: proposalHeaders });
export async function GET(request, { params }) {
  try { const { id, token } = await params; return NextResponse.json(await getProposal(id, token), { headers: proposalHeaders }); }
  catch (error) { return errorResponse(error); }
}
export async function POST(request, { params }) {
  try {
    assertOrigin(request);
    let raw, proofFile = null;
    if (request.headers.get('content-type')?.includes('multipart/form-data')) {
      if (Number(request.headers.get('content-length')) > 3.2 * 1024 * 1024) return NextResponse.json({ error: 'O comprovativo deve ter até 3 MB.' }, { status: 413, headers: proposalHeaders });
      const form = await request.formData();
      raw = String(form.get('payload') || '');
      if (form.getAll('proof').length > 1) return NextResponse.json({ error: 'Anexe apenas um comprovativo.' }, { status: 400, headers: proposalHeaders });
      proofFile = form.get('proof');
    } else raw = await request.text();
    if (raw.length > 8000) return NextResponse.json({ error: 'Pedido demasiado longo.' }, { status: 413, headers: proposalHeaders });
    let body; try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400, headers: proposalHeaders }); }
    const { id, token } = await params;
    if (body.action === 'view') {
      await authorizedProposal(id, token);
      const view = await recordProposalView(id);
      return NextResponse.json({ ok: true, viewCount: view?.viewCount || 0 }, { headers: proposalHeaders });
    }
    const linkCiphertext = body.action === 'accept' ? sealProposalToken(id, token) : null;
    const result = await submitProposal(id, token, body, {}, proofFile, linkCiphertext);
    try {
      const delivery = await notifyProposalAction(result.event, result.data, { action: body.action, proposalUrl: `https://www.vastoimperio.pt/proposta/${id}/${token}` });
      if (delivery.customer) result.data.confirmationEmailStatus = delivery.customer.status;
    } catch { console.error('[proposal-notification] A resposta está guardada; não foi possível preparar os emails.'); }
    return NextResponse.json(result.data, { headers: proposalHeaders });
  } catch (error) { return errorResponse(error); }
}
