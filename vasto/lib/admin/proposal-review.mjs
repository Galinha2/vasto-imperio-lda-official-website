import {randomUUID} from 'node:crypto';
import {assertCurrentProposal} from './proposals.mjs';
import {proposalReviewStatus} from '../proposal-review-status.mjs';
import * as repository from './proposal-store.mjs';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const lisbonDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function proposalReview(proposal,sales,{decision,reason=''},now=new Date().toISOString()) {
  if(!['approved','rejected','pending'].includes(decision)||typeof reason!=='string'||reason.length>1500)throw fail('Indique uma decisão válida.');
  reason=reason.trim();
  if(decision==='rejected'&&!reason)throw fail('Indique o motivo para não aprovar a adjudicação.');
  const acceptance=proposal.accepted;
  if(!acceptance)throw fail('Adjudicação não encontrada.',404);
  const sale=sales.find(sale=>sale.id===acceptance.saleId);
  if(!sale||sale.portalAcceptance?.proposalId!==proposal.id)throw fail('O orçamento foi alterado. Atualize a página.',409);
  const status=proposalReviewStatus(acceptance);
  if(status===decision)return{proposal,changes:[],repeated:true};
  if(status==='approved')throw fail('Esta encomenda já foi aceite. A decisão não pode ser alterada aqui.',409);
  if(status==='rejected'&&decision==='approved')throw fail('Reabra primeiro a análise desta adjudicação.',409);
  if(decision==='approved'){
    const selected=proposal.quotes.find(item=>item.saleId===sale.id);
    if(!selected)throw fail('Este orçamento não pertence à proposta.',409);
    assertCurrentProposal({...proposal,quotes:[selected]},sales);
    if(!acceptance.proof&&!acceptance.proofUnavailable)throw fail('Não existe comprovativo nem indicação para validar o pagamento diretamente no banco.',409);
    if(sale.quoteGroupId&&sales.some(other=>other.id!==sale.id&&other.quoteGroupId===sale.quoteGroupId&&other.status==='confirmada'))throw fail('Outra versão deste orçamento já foi confirmada.',409);
  }
  const review={status:decision,at:now,reason};
  const reviewed={...acceptance,review};
  const note={id:randomUUID(),category:'geral',text:decision==='approved'?`Adjudicação aprovada pela equipa. ${acceptance.proof?'Comprovativo verificado.':'Transferência confirmada diretamente na conta bancária.'} Encomenda aceite para preparação.`:decision==='rejected'?`Adjudicação não aprovada: ${reason}`:'Análise da adjudicação reaberta.',createdAt:now,followUpDate:''};
  const nextSale={...sale,updatedAt:now,portalAcceptance:reviewed,customerNotes:[...(sale.customerNotes||[]),note],...(decision==='approved'?{status:'confirmada',quoteNotSelected:false,saleDate:sale.saleDate||lisbonDate(),paymentStatus:sale.paymentStatus==='pago'?'pago':acceptance.paymentMethod==='full'?'pago':'entrada_paga'}:{})};
  const changes=[{id:sale.id,expected:sale,next:nextSale}];
  if(decision==='approved'&&sale.quoteGroupId){for(const sibling of sales.filter(other=>other.id!==sale.id&&other.quoteGroupId===sale.quoteGroupId))changes.push({id:sibling.id,expected:sibling,next:{...sibling,status:'em_preparacao',quoteNotSelected:true,updatedAt:now}});}
  return{proposal:{...proposal,accepted:reviewed},changes,repeated:false};
}
export async function reviewProposal(id,input,deps={}){
  return(deps.withProposalMutation||repository.withProposalMutation)(async()=>{
    for(let attempt=0;attempt<3;attempt++){
      const proposal=await(deps.readProposal||repository.readProposal)(id);
      if(!proposal?.accepted)throw fail('Adjudicação não encontrada.',404);
      let sales=await(deps.proposalSales||repository.proposalSales)([proposal.accepted.saleId]);
      const selected=sales[0];
      if(selected?.quoteGroupId)sales=await(deps.proposalSales||repository.proposalSales)([selected.id],[selected.quoteGroupId]);
      const result=proposalReview(proposal,sales,input);
      if(!result.repeated){try{await(deps.commitProposal||repository.commitProposal)(proposal,result.proposal,result.changes);}catch(error){if(error.status===409&&attempt<2)continue;throw error;}}
      const rows=result.repeated?sales:result.changes.map(change=>change.next);
      return{sale:rows.find(sale=>sale.id===proposal.accepted.saleId),sales:rows,proposal:result.proposal,repeated:result.repeated};
    }
  });
}
