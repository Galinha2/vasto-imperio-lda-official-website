"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { IoOptionsOutline } from "react-icons/io5";

const euro = value => Number(value || 0).toLocaleString("pt-PT", { style: "currency", currency: "EUR" });

export default function ProposalTermsEditor({ proposalId, terms, revoked, onSaved }) {
  const [open, setOpen] = useState(false);
  const [deliveryIncluded, setDeliveryIncluded] = useState(Boolean(terms?.deliveryIncluded));
  const [assemblyIncluded, setAssemblyIncluded] = useState(Boolean(terms?.assemblyIncluded));
  const [fullOnly, setFullOnly] = useState((terms?.paymentOptions || ["phased", "full"]).length === 1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deliveryOptions = terms?.deliveryOptions || [];
  const accepted = Boolean(terms?.accepted);
  const readOnly = accepted || revoked;
  const readOnlyMessage = accepted
    ? "Esta proposta já foi adjudicada. As condições ficam bloqueadas para preservar o que o cliente aceitou."
    : revoked
      ? "Esta ligação está desativada. Ative-a antes de alterar as opções da página."
      : "";
  const cannotRemoveIncluded = Boolean(terms?.deliveryIncluded && !deliveryOptions.length);

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/proposals/${proposalId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "terms",
          deliveryIncluded,
          assemblyIncluded,
          paymentOptions: fullOnly ? ["full"] : ["phased", "full"],
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível atualizar as opções.");
      onSaved?.(result.terms);
      setOpen(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (!terms) return null;
  return <>
    <button type="button" onClick={() => { setDeliveryIncluded(Boolean(terms.deliveryIncluded)); setAssemblyIncluded(Boolean(terms.assemblyIncluded)); setFullOnly((terms.paymentOptions || ["phased", "full"]).length === 1); setError(""); setOpen(true); }} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-[#dfe3e8] bg-white px-4 text-xs font-semibold text-[#526170] transition hover:border-[#9ec9e5] hover:bg-[#f5faff] hover:text-[#0879c0]">
      <IoOptionsOutline />Editar opções da página
    </button>
    {open && typeof document !== "undefined" && createPortal(<div className="fixed inset-0 z-[1300] flex items-center justify-center overflow-y-auto bg-[#162432]/45 p-4 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
      <form data-admin-dialog="true" role="dialog" aria-modal="true" aria-labelledby="proposal-terms-title" onSubmit={save} className="my-auto w-full max-w-xl rounded-[28px] border border-white/70 bg-white p-6 shadow-[0_24px_80px_rgba(0,0,0,.2)] sm:p-8">
        <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-[#0879c0]">Página privada do cliente</p>
        <h2 id="proposal-terms-title" className="mt-2 text-2xl font-semibold tracking-[-.04em] text-[#1d1d1f]">Editar opções de adjudicação</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#6e6e73]">As alterações ficam na mesma página e ligação. Não é enviado um novo email.</p>
        {readOnlyMessage && <p role="status" className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">{readOnlyMessage}</p>}
        <div className="mt-6 space-y-3">
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#e5e8ed] bg-[#fafbfd] p-4 text-sm">
            <input type="checkbox" checked={deliveryIncluded} disabled={busy || readOnly || cannotRemoveIncluded} onChange={event => setDeliveryIncluded(event.target.checked)} className="mt-0.5 accent-[#0879c0]" />
            <span><strong className="text-[#252a30]">Entrega incluída</strong><span className="mt-1 block text-xs leading-relaxed text-[#6e6e73]">{cannotRemoveIncluded ? "Esta página não tem modalidades de portes guardadas; não é possível retirar a oferta sem voltar a enviar uma proposta com portes." : "Indica ao cliente que o transporte está incluído no orçamento."}</span></span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#e5e8ed] bg-[#fafbfd] p-4 text-sm">
            <input type="checkbox" checked={assemblyIncluded} disabled={busy || readOnly} onChange={event => setAssemblyIncluded(event.target.checked)} className="mt-0.5 accent-[#0879c0]" />
            <span><strong className="text-[#252a30]">Montagem incluída</strong><span className="mt-1 block text-xs text-[#6e6e73]">Atualiza a indicação apresentada ao cliente.</span></span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#e5e8ed] bg-[#fafbfd] p-4 text-sm">
            <input type="checkbox" checked={fullOnly} disabled={busy || readOnly} onChange={event => setFullOnly(event.target.checked)} className="mt-0.5 accent-[#0879c0]" />
            <span><strong className="text-[#252a30]">Disponibilizar apenas pagamento total</strong><span className="mt-1 block text-xs text-[#6e6e73]">Desmarcado: o cliente pode escolher pagamento total ou faseado.</span></span>
          </label>
        </div>
        {deliveryOptions.length > 0 && <div className="mt-4 rounded-2xl border border-[#dce8f2] bg-[#f5faff] p-4 text-xs text-[#365c73]"><strong>Modalidades de entrega guardadas</strong>{deliveryOptions.map(option => <p key={option.id} className="mt-1">{option.label} · {euro(option.price)}{option.description ? ` · ${option.description}` : ""}</p>)}<p className="mt-2">Estas modalidades mantêm-se, a menos que marques entrega incluída.</p></div>}
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="mt-6 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setOpen(false)} className="min-h-11 cursor-pointer rounded-full px-5 text-sm font-medium text-[#526170] hover:bg-[#f3f5f7]">{readOnly ? "Fechar" : "Cancelar"}</button>{!readOnly && <button type="submit" disabled={busy} className="min-h-11 cursor-pointer rounded-full bg-[#0879c0] px-5 text-sm font-semibold text-white transition hover:bg-[#066aa9] disabled:cursor-wait disabled:opacity-60">{busy ? "A guardar…" : "Guardar na mesma página"}</button>}</div>
      </form>
    </div>, document.body)}
  </>;
}
