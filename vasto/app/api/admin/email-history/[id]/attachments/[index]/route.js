import { NextResponse } from 'next/server';
import { assertSession } from '@/lib/admin/auth.mjs';
import { getQuoteEmail } from '@/lib/admin/store.mjs';
import { downloadSentAttachment } from '@/lib/email/send-with-sent-copy.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function GET(request, { params }) {
  try {
    assertSession(request);
    const { id, index } = await params;
    if (!/^\d{1,2}$/.test(index)) return NextResponse.json({error:'Anexo inválido.'},{status:400});
    const email = await getQuoteEmail(id);
    if (!email?.messageId || !email.sentCopySaved) return NextResponse.json({error:'A cópia do anexo não está disponível.'},{status:404});
    const attachment = await downloadSentAttachment(email.messageId, Number(index));
    return new Response(attachment.content, {headers:{'Content-Type':attachment.contentType, 'Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`, 'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff', 'Content-Security-Policy':"default-src 'none'; sandbox"}});
  } catch (error) { return NextResponse.json({error:error.status ? error.message : 'Não foi possível obter o anexo da pasta Enviados. Confirme se existe uma cópia e se o ficheiro tem até 4 MB.'},{status:error.status || 502}); }
}
