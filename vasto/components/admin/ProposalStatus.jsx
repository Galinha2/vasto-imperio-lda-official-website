'use client';
import { proposalReviewStatus } from '@/lib/proposal-review-status.mjs';
import { pendingProposalContact } from '@/lib/proposal-contact.mjs';
import { useEffect, useState } from 'react';
import { IoCheckmarkCircleOutline, IoCallOutline, IoLinkOutline, IoOpenOutline } from 'react-icons/io5';
import { proposalCurrency as money } from '@/lib/proposal-terms.mjs';
import { playSuccessCue, prepareSuccessCue } from '@/lib/ui/send-cue.mjs';
export default function ProposalStatus({ sale, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [linkStatuses, setLinkStatuses] = useState({});
  const [linksBusy, setLinksBusy] = useState(false);
  const [error, setError] = useState('');
  const [mailStates, setMailStates] = useState(null);
  const [mailBusy, setMailBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  async function review(decision) {
    if(busy)return;if(decision==='approved')prepareSuccessCue();setBusy(true);setError('');
    try{const response=await fetch(`/api/admin/proposals/${sale.portalAcceptance.proposalId}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'review',decision,reason:decision==='rejected'?rejectReason:''})});const result=await response.json();if(!response.ok)throw new Error(result.error);if(decision==='approved'&&result.approvalEmailStatus==='sent')playSuccessCue();onSaved?.(result.sale,result.sales);setRejectOpen(false);setRejectReason('');setMailStates(null);}
    catch(failure){setError(failure.message);}finally{setBusy(false);}
  }
  async function loadMailStates(channel = '') {
    if(mailBusy)return; setMailBusy(true);setError('');
    try {if(channel)prepareSuccessCue();const response=await fetch(`/api/admin/proposals/${sale.portalAcceptance.proposalId}${channel?'':'?resource=notifications'}`,channel?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'notification',channel})}:{cache:'no-store'});const result=await response.json();if(!response.ok)throw new Error(result.error);if(channel&&result[channel]==='sent')playSuccessCue();setMailStates(result);}
    catch(failure){setError(failure.message);}finally{setMailBusy(false);}
  }
  async function handled() {
    setBusy(true); setError('');
    try { const response = await fetch(`/api/admin/sales/${sale.id}/proposal-contact`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({at:sale.portalContactRequest.at})}); const result=await response.json(); if(!response.ok)throw new Error(result.error); onSaved?.(result.sale); }
    catch(failure){setError(failure.message);} finally{setBusy(false);}
  }
  const accepted = sale.portalAcceptance;
  const contact = sale.portalContactRequest;
  const pageProposalId = accepted?.proposalId || sale.quoteProposalId;
  const proposalIdsKey = [...new Set([...(sale.quoteProposalIds || []), sale.quoteProposalId, accepted?.proposalId].filter(Boolean))].join(',');
  useEffect(() => {
    const ids = proposalIdsKey ? proposalIdsKey.split(',') : [];
    if (!ids.length) return undefined;
    let active = true;
    Promise.all(ids.map(async (id) => {
      const response = await fetch(`/api/admin/proposals/${id}?resource=admin-status`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível consultar as ligações.');
      return [id, result];
    })).then((entries) => { if (active) setLinkStatuses(Object.fromEntries(entries)); })
      .catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [proposalIdsKey]);
  const proposalIds = proposalIdsKey ? proposalIdsKey.split(',') : [];
  const linksStatusLoaded = proposalIds.length > 0 && proposalIds.every((id) => linkStatuses[id]);
  const linksRevoked = linksStatusLoaded && proposalIds.every((id) => linkStatuses[id].revoked);
  async function setLinksRevoked(nextRevoked) {
    if (linksBusy || !proposalIds.length) return;
    setLinksBusy(true); setError('');
    try {
      const entries = await Promise.all(proposalIds.map(async (id) => {
        const response = await fetch(`/api/admin/proposals/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'links', revoked: nextRevoked }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Não foi possível atualizar as ligações.');
        return [id, { revoked: result.revoked, available: linkStatuses[id]?.available }];
      }));
      setLinkStatuses((current) => ({ ...current, ...Object.fromEntries(entries) }));
    } catch (failure) { setError(failure.message); }
    finally { setLinksBusy(false); }
  }
  const mailLabels={pending:'Por enviar',sending:'Envio iniciado · por confirmar',sent:'Aceite pelo servidor de email',failed:'O envio falhou',unknown:'Resultado por confirmar · consulte Enviados antes de repetir',awaiting_review:'Só após aprovação da adjudicação',legacy:'Adjudicação do fluxo anterior',obsolete:'Etapa encerrada · sem novo agradecimento'};
  const reviewStatus = proposalReviewStatus(accepted);
  if (!accepted && !contact && !sale.quoteProposalId) return null;
  return <div className="mt-2 space-y-2 text-[10px]">
    {pageProposalId && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sky-900"><span className="inline-flex items-center gap-1.5 font-semibold"><IoOpenOutline aria-hidden="true" />Página privada de adjudicação</span>{!linksStatusLoaded ? <span className="text-[9px] text-slate-600">A verificar ligação…</span> : !linkStatuses[pageProposalId]?.available ? <span className="text-[9px] text-slate-600">Ligação antiga indisponível · reenvie a proposta para criar uma nova</span> : linkStatuses[pageProposalId]?.revoked ? <span className="text-[9px] text-slate-600">Ligação desativada · ative para abrir</span> : <a href={`/api/admin/proposals/${pageProposalId}?resource=customer-page`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center rounded-full bg-[#0879c0] px-3 font-semibold text-white transition hover:bg-[#066aa9]">Ver página de atualizações do cliente ↗</a>}</div>}
    {accepted && <div className={`rounded-xl border p-3 leading-relaxed ${reviewStatus==='pending'?'border-amber-200 bg-amber-50 text-amber-900':reviewStatus==='rejected'?'border-red-200 bg-red-50 text-red-800':'border-emerald-100 bg-emerald-50 text-emerald-800'}`}><strong className="flex items-center gap-1"><IoCheckmarkCircleOutline />{reviewStatus==='pending'?'ADJUDICAÇÃO EM ANÁLISE':reviewStatus==='rejected'?'ADJUDICAÇÃO NÃO APROVADA':'ENCOMENDA ACEITE'}</strong><span>{accepted.name} · {accepted.paymentMethod === 'phased' ? 'Faseado (1/3 + 2/3)' : 'Pronto pagamento'} · {money.format(accepted.dueNow)} na adjudicação</span>{accepted.proof && <a className="mt-1 block font-semibold underline" href={`/api/admin/proposals/${accepted.proposalId}?resource=proof`}>Descarregar comprovativo · {accepted.proof.name}</a>}<span className="block">{reviewStatus==='approved'&&accepted.review?.at?(accepted.proof?'Transferência validada pelo comprovativo':'Transferência validada no banco'):reviewStatus==='rejected'?'Necessita de esclarecimento':accepted.proof?'Comprovativo por verificar':'Cliente pediu confirmação do pagamento no banco'} · {new Date(accepted.at).toLocaleDateString('pt-PT')}</span>
      {reviewStatus==='pending'&&<div className="mt-3 border-t border-amber-200 pt-3"><p>{accepted.proof?'Ao confirmar o comprovativo, o orçamento passa a confirmado pelo cliente.':'Confirme primeiro se o pagamento entrou na conta bancária.'} O pagamento fica automaticamente como “Pago” (totalidade) ou “Entrada paga” (1/3). O cliente recebe a confirmação e o início da preparação.</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={()=>review('approved')} className="min-h-10 cursor-pointer rounded-full bg-emerald-700 px-4 py-2 font-semibold text-white">{busy?'A guardar…':accepted.proof?'Confirmar comprovativo e aceitar encomenda':'Confirmar pagamento no banco e aceitar encomenda'}</button><button type="button" disabled={busy} onClick={()=>setRejectOpen(current=>!current)} className="min-h-10 cursor-pointer rounded-full border border-red-200 bg-white px-3 py-2 font-semibold text-red-700">Não aprovar</button></div>{rejectOpen&&<div className="mt-3"><label className="block">Motivo interno<textarea rows={3} maxLength={1500} value={rejectReason} onChange={event=>setRejectReason(event.target.value)} className="mt-1 block w-full rounded-lg border border-amber-200 bg-white p-2" /></label><button type="button" disabled={busy||!rejectReason.trim()} onClick={()=>review('rejected')} className="mt-2 min-h-9 cursor-pointer rounded-full bg-red-700 px-3 py-2 font-semibold text-white disabled:opacity-40">Confirmar não aprovação</button></div>}</div>}
      {reviewStatus==='rejected'&&<div className="mt-2"><p className="whitespace-pre-wrap">Motivo: {accepted.review?.reason}</p><button type="button" disabled={busy} onClick={()=>review('pending')} className="mt-2 min-h-9 cursor-pointer rounded-full border border-red-200 bg-white px-3 py-2 font-semibold">Voltar a analisar</button></div>}<details className="mt-2 border-t border-emerald-100 pt-2" onToggle={event=>{if(event.currentTarget.open&&!mailStates)loadMailStates();}}><summary className="cursor-pointer font-semibold">Emails de confirmação</summary>{mailBusy&&<p>A consultar/enviar…</p>}{mailStates&&Object.entries(mailStates).map(([channel,status])=><div key={channel} className="mt-2"><span>{channel==='approval'?'Aceitação da encomenda':channel==='customer'?'Receção do pedido':'Aviso interno'}: {mailLabels[status]||status}</span>{['failed','pending'].includes(status)&&<button type="button" disabled={mailBusy} onClick={()=>loadMailStates(channel)} className="ml-2 cursor-pointer underline">{status==='pending'?'Enviar':'Tentar novamente'}</button>}</div>)}</details></div>}
    {contact && <div className="rounded-xl border border-orange-100 bg-orange-50 p-2.5 leading-relaxed text-orange-800"><strong className="flex items-center gap-1"><IoCallOutline />{pendingProposalContact(sale) ? "CONTACTO SOLICITADO" : "Contacto tratado"}</strong><a className="block hover:underline" href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}>{contact.name} · {contact.phone}</a><span>{contact.email}</span>{contact.notes && <p className="mt-1 whitespace-pre-wrap">{contact.notes}</p>}<span className="block text-orange-600">Guardado também nas notas de contacto.</span>{pendingProposalContact(sale) && <button type="button" onClick={handled} disabled={busy} className="mt-2 cursor-pointer rounded-full border border-orange-200 bg-white px-3 py-1 font-semibold">{busy ? "A guardar…" : "Marcar como contactado"}</button>}</div>}
    {proposalIds.length > 0 && <button type="button" disabled={linksBusy || !linksStatusLoaded} onClick={() => setLinksRevoked(!linksRevoked)} className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 font-semibold transition disabled:cursor-wait disabled:opacity-50 ${linksRevoked ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' : 'border-slate-200 bg-white text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700'}`}><IoLinkOutline />{linksBusy ? (linksRevoked ? 'A ativar…' : 'A desativar…') : !linksStatusLoaded ? 'A consultar ligações…' : linksRevoked ? 'Ativar ligações da proposta' : 'Desativar ligações da proposta'}</button>}
    {error && <p role="alert" className="text-red-600">{error}</p>}
  </div>;
}
