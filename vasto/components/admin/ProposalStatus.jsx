'use client';
import { pendingProposalContact } from '@/lib/proposal-contact.mjs';
import { useState } from 'react';
import { IoCheckmarkCircleOutline, IoCallOutline, IoLinkOutline } from 'react-icons/io5';
import { proposalCurrency as money } from '@/lib/proposal-terms.mjs';
export default function ProposalStatus({ sale, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [error, setError] = useState('');
  const [mailStates, setMailStates] = useState(null);
  const [mailBusy, setMailBusy] = useState(false);
  async function loadMailStates(channel = '') {
    if(mailBusy)return; setMailBusy(true);setError('');
    try {const response=await fetch(`/api/admin/proposals/${sale.portalAcceptance.proposalId}/notifications`,channel?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channel})}:{cache:'no-store'});const result=await response.json();if(!response.ok)throw new Error(result.error);setMailStates(result);}
    catch(failure){setError(failure.message);}finally{setMailBusy(false);}
  }
  async function handled() {
    setBusy(true); setError('');
    try { const response = await fetch(`/api/admin/sales/${sale.id}/proposal-contact`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({at:sale.portalContactRequest.at})}); const result=await response.json(); if(!response.ok)throw new Error(result.error); onSaved?.(result.sale); }
    catch(failure){setError(failure.message);} finally{setBusy(false);}
  }
  async function revoke() {
    setBusy(true); setError('');
    try {
      for (const id of new Set([...(sale.quoteProposalIds || []), sale.quoteProposalId].filter(Boolean))) {
        const response = await fetch(`/api/admin/proposals/${id}`, { method: 'DELETE' });
        if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'Não foi possível desativar.'); }
      }
      setRevoked(true);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  const mailLabels={pending:'Por enviar',sending:'Envio iniciado · por confirmar',sent:'Aceite pelo servidor de email',failed:'O envio falhou',unknown:'Resultado por confirmar · consulte Enviados antes de repetir'};
  const accepted = sale.portalAcceptance;
  const contact = sale.portalContactRequest;
  if (!accepted && !contact && !sale.quoteProposalId) return null;
  return <div className="mt-2 space-y-2 text-[10px]">
    {accepted && <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-2.5 leading-relaxed text-emerald-800"><strong className="flex items-center gap-1"><IoCheckmarkCircleOutline />Adjudicado na página da proposta</strong><span>{accepted.name} · {accepted.paymentMethod === 'phased' ? 'Faseado (1/3 + 2/3)' : 'Pronto pagamento'} · {money.format(accepted.dueNow)} na adjudicação</span>{accepted.proof && <a className="mt-1 block font-semibold underline" href={`/api/admin/proposals/${accepted.proposalId}/proof`}>Descarregar comprovativo · {accepted.proof.name}</a>}<span className="block">Transferência por verificar · {new Date(accepted.at).toLocaleDateString('pt-PT')}</span><details className="mt-2 border-t border-emerald-100 pt-2" onToggle={event=>{if(event.currentTarget.open&&!mailStates)loadMailStates();}}><summary className="cursor-pointer font-semibold">Emails de confirmação</summary>{mailBusy&&<p>A consultar/enviar…</p>}{mailStates&&Object.entries(mailStates).map(([channel,status])=><div key={channel} className="mt-2"><span>{channel==='customer'?'Cliente':'Aviso interno'}: {mailLabels[status]||status}</span>{['failed','pending'].includes(status)&&<button type="button" disabled={mailBusy} onClick={()=>loadMailStates(channel)} className="ml-2 cursor-pointer underline">{status==='pending'?'Enviar':'Tentar novamente'}</button>}</div>)}</details></div>}
    {contact && <div className="rounded-xl border border-orange-100 bg-orange-50 p-2.5 leading-relaxed text-orange-800"><strong className="flex items-center gap-1"><IoCallOutline />{pendingProposalContact(sale) ? "CONTACTO SOLICITADO" : "Contacto tratado"}</strong><a className="block hover:underline" href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}>{contact.name} · {contact.phone}</a><span>{contact.email}</span>{contact.notes && <p className="mt-1 whitespace-pre-wrap">{contact.notes}</p>}<span className="block text-orange-600">Guardado também nas notas de contacto.</span>{pendingProposalContact(sale) && <button type="button" onClick={handled} disabled={busy} className="mt-2 cursor-pointer rounded-full border border-orange-200 bg-white px-3 py-1 font-semibold">{busy ? "A guardar…" : "Marcar como contactado"}</button>}</div>}
    {sale.quoteProposalId && <button type="button" disabled={busy || revoked} onClick={revoke} className="flex cursor-pointer items-center gap-1 text-slate-400 hover:text-red-600 disabled:cursor-default"><IoLinkOutline />{busy ? 'A desativar…' : revoked ? 'Ligações da proposta desativadas' : 'Desativar ligações da proposta'}</button>}
    {error && <p role="alert" className="text-red-600">{error}</p>}
  </div>;
}
