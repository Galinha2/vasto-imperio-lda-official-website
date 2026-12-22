import { NextResponse } from 'next/server';
import { proposalAsset, proposalHeaders } from '@/lib/admin/proposals.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request, { params }) {
  try {
    const { id, token, saleId, asset } = await params;
    const file = await proposalAsset(id, token, saleId, asset);
    const filename = encodeURIComponent(file.name).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16)}`);
    return new Response(new Uint8Array(file.buffer), { headers: { ...proposalHeaders, 'Content-Type': file.contentType, 'Content-Length': String(file.buffer.length),
      'Content-Disposition': `${new URL(request.url).searchParams.get('download') === '1' ? 'attachment' : 'inline'}; filename="documento"; filename*=UTF-8''${filename}`, 'Content-Security-Policy': 'sandbox',
    } });
  } catch (error) { return NextResponse.json({ error: error.status ? error.message : 'Documento indisponível.' }, { status: error.status || 503, headers: proposalHeaders }); }
}
