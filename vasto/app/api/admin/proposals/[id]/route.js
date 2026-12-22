import { NextResponse } from 'next/server';
import { assertSession, assertOrigin } from '@/lib/admin/auth.mjs';
import { readProposal, commitProposal } from '@/lib/admin/proposal-store.mjs';
export const runtime = 'nodejs';
export async function DELETE(request, { params }) {
  try {
    assertSession(request); assertOrigin(request);
    const proposal = await readProposal((await params).id);
    if (proposal && !proposal.revoked) await commitProposal(proposal, { ...proposal, revoked: true }, []);
    return NextResponse.json({ revoked: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return NextResponse.json({ error: error.status ? error.message : 'Não foi possível desativar a ligação.' }, { status: error.status || 503 }); }
}
