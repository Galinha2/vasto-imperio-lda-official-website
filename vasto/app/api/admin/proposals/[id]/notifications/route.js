import {NextResponse} from 'next/server';
import {assertSession,assertOrigin} from '@/lib/admin/auth.mjs';
import {readProposal} from '@/lib/admin/proposal-store.mjs';
import {notifyProposalAction} from '@/lib/admin/proposal-notifications.mjs';
export const runtime='nodejs';
export const maxDuration=60;
const headers={'Cache-Control':'private, no-store'};
const states=p=>Object.fromEntries(['admin','customer'].map(channel=>[channel,p.notificationDelivery?.[`accept:${channel}`]?.status||'pending']));
export async function GET(request,{params}){
 try{assertSession(request);const proposal=await readProposal((await params).id);if(!proposal?.accepted)return NextResponse.json({error:'Adjudicação não encontrada.'},{status:404});return NextResponse.json(states(proposal),{headers});}
 catch(error){return NextResponse.json({error:error.status?error.message:'Não foi possível consultar os emails.'},{status:error.status||503});}
}
export async function POST(request,{params}){
 try{
  assertSession(request);assertOrigin(request);const {channel}=await request.json();if(!['admin','customer'].includes(channel))return NextResponse.json({error:'Email inválido.'},{status:400});
  if(!['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS'].every(key=>process.env[key]))return NextResponse.json({error:'Configure o SMTP antes de enviar.'},{status:503});
  const proposal=await readProposal((await params).id);if(!proposal?.accepted)return NextResponse.json({error:'Adjudicação não encontrada.'},{status:404});
  await notifyProposalAction(null,{id:proposal.id,quotes:proposal.quotes.map(item=>item.quote)},{action:'accept',channel,retryFailed:true});
  return NextResponse.json(states(await readProposal(proposal.id)),{headers});
 }catch(error){return NextResponse.json({error:error.status?error.message:'Não foi possível enviar o email.'},{status:error.status||503});}
}
