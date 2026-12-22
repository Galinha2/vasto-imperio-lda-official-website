import {NextResponse} from 'next/server';
import {assertSession,assertOrigin} from '@/lib/admin/auth.mjs';
import {reviewProposal} from '@/lib/admin/proposal-review.mjs';
import {notifyProposalAction} from '@/lib/admin/proposal-notifications.mjs';
import {readProposal} from '@/lib/admin/proposal-store.mjs';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request,{params}){
 try{
  assertSession(request);assertOrigin(request);
  const {decision,reason}=await request.json();
  const result=await reviewProposal((await params).id,{decision,reason});
  if(decision==='approved'&&result.proposal.accepted.review?.status==='approved'){
   try{await notifyProposalAction(null,{id:result.proposal.id,quotes:result.proposal.quotes.map(item=>item.quote)},{action:'approved'});}catch{console.error('[proposal-review] A encomenda foi aceite, mas o email requer verificação.');}
  }
  let latest=result.proposal;
  try{latest=await readProposal(result.proposal.id)||latest;}catch{console.error('[proposal-review] Não foi possível atualizar o estado do email.');}
  return NextResponse.json({sale:result.sale,sales:result.sales,approvalEmailStatus:latest.notificationDelivery?.['approved:customer']?.status||'pending'},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return NextResponse.json({error:error.status?error.message:'Não foi possível analisar a adjudicação.'},{status:error.status||503});}
}
