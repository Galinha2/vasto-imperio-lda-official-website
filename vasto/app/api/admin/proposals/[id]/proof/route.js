import { NextResponse } from 'next/server';
import { assertSession } from '@/lib/admin/auth.mjs';
import { readProposal } from '@/lib/admin/proposal-store.mjs';
import { readProposalProof } from '@/lib/admin/proposal-proof.mjs';
import { proposalHeaders } from '@/lib/admin/proposals.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request, { params }) {
  try {
    assertSession(request);
    const proposal = await readProposal((await params).id);
    const { proof, buffer } = await readProposalProof(proposal?.accepted?.proof);
    const name = encodeURIComponent(proof.name).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16)}`);
    return new Response(new Uint8Array(buffer), { headers: { ...proposalHeaders, 'Content-Type': proof.contentType, 'Content-Length': String(buffer.length),
      'Content-Disposition': `attachment; filename="comprovativo"; filename*=UTF-8''${name}`, 'Content-Security-Policy': 'sandbox',
    } });
  } catch (error) { return NextResponse.json({ error: error.status ? error.message : 'Não foi possível consultar o comprovativo.' }, { status: error.status || 503, headers: proposalHeaders }); }
}
