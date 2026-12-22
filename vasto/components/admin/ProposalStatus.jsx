'use client';
import { useState } from 'react';
import { IoCheckmarkCircleOutline, IoCallOutline, IoLinkOutline } from 'react-icons/io5';
import { proposalCurrency as money } from '@/lib/proposal-terms.mjs';
export default function ProposalStatus({ sale }) {
  const [busy, setBusy] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [error, setError] = useState('');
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
  const accepted = sale.portalAcceptance;
  const contact = sale.portalContactRequest;
  if (!accepted && !contact && !sale.quoteProposalId) return null;
  return <div className="mt-2 space-y-2 text-[10px]">
    {accepted && <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-2.5 leading-relaxed text-emerald-800"><strong className="flex items-center gap-1"><IoCheckmarkCircleOutline />Adjudicado na página da proposta</strong><span>{accepted.name} · {accepted.paymentMethod === 'phased' ? 'Faseado (1/3 + 2/3)' : 'Pronto pagamento'} · {money.format(accepted.dueNow)} na adjudicação</span>{accepted.proof && <a className="mt-1 block font-semibold underline" href={`/api/admin/proposals/${accepted.proposalId}/proof`}>Descarregar comprovativo · {accepted.proof.name}</a>}<span className="block">Transferência por verificar · {new Date(accepted.at).toLocaleDateString('pt-PT')}</span></div>}
    {contact && <div className="rounded-xl border border-orange-100 bg-orange-50 p-2.5 leading-relaxed text-orange-800"><strong className="flex items-center gap-1"><IoCallOutline />Cliente pediu contacto</strong><a className="block hover:underline" href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}>{contact.name} · {contact.phone}</a><span>{contact.email}</span>{contact.notes && <p className="mt-1 whitespace-pre-wrap">{contact.notes}</p>}<span className="block text-orange-600">Guardado também nas notas de contacto.</span></div>}
    {sale.quoteProposalId && <button type="button" disabled={busy || revoked} onClick={revoke} className="flex cursor-pointer items-center gap-1 text-slate-400 hover:text-red-600 disabled:cursor-default"><IoLinkOutline />{busy ? 'A desativar…' : revoked ? 'Ligações da proposta desativadas' : 'Desativar ligações da proposta'}</button>}
    {error && <p role="alert" className="text-red-600">{error}</p>}
  </div>;
}
