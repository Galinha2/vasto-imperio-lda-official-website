import { NextResponse } from 'next/server';
import { assertSession, assertOrigin } from '@/lib/admin/auth.mjs';
import { markProposalContactHandled } from '@/lib/admin/proposal-store.mjs';
export const runtime = 'nodejs';
export async function POST(request, {params}) {
  try { assertSession(request); assertOrigin(request); const { at } = await request.json(); return NextResponse.json({sale:await markProposalContactHandled((await params).id,at)},{headers:{'Cache-Control':'no-store'}}); }
  catch(error){return NextResponse.json({error:error.status?error.message:'Não foi possível concluir o pedido de contacto.'},{status:error.status||503});}
}
