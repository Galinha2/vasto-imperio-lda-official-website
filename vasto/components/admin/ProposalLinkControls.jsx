"use client";

import { useEffect, useMemo, useState } from "react";
import { IoLinkOutline, IoOpenOutline } from "react-icons/io5";
import ProposalTermsEditor from "./ProposalTermsEditor";

export default function ProposalLinkControls({ sale }) {
  const proposalIds = useMemo(() => [...new Set([...(sale.quoteProposalIds || []), sale.quoteProposalId, sale.portalAcceptance?.proposalId].filter(Boolean))], [sale.quoteProposalIds, sale.quoteProposalId, sale.portalAcceptance?.proposalId]);
  const pageProposalId = sale.portalAcceptance?.proposalId || sale.quoteProposalId;
  const [statuses, setStatuses] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loaded = proposalIds.length > 0 && proposalIds.every((id) => statuses[id]);
  const revoked = loaded && proposalIds.every((id) => statuses[id].revoked);

  useEffect(() => {
    if (!proposalIds.length) return undefined;
    let active = true;
    Promise.all(proposalIds.map(async (id) => {
      const response = await fetch(`/api/admin/proposals/${id}?resource=admin-status`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível consultar a ligação.");
      return [id, result];
    })).then((entries) => { if (active) setStatuses(Object.fromEntries(entries)); })
      .catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [proposalIds]);

  async function updateLinks() {
    if (!loaded || busy) return;
    const nextRevoked = !revoked;
    setBusy(true);
    setError("");
    try {
      const entries = await Promise.all(proposalIds.map(async (id) => {
        const response = await fetch(`/api/admin/proposals/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "links", revoked: nextRevoked }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Não foi possível atualizar as ligações.");
        return [id, { revoked: result.revoked, available: statuses[id]?.available }];
      }));
      setStatuses((current) => ({ ...current, ...Object.fromEntries(entries) }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (!proposalIds.length) return null;
  const pageAvailable = pageProposalId && statuses[pageProposalId]?.available;
  const pageRevoked = pageProposalId && statuses[pageProposalId]?.revoked;
  const viewTracking = pageProposalId && statuses[pageProposalId]?.viewTracking;
  const lastViewed = viewTracking?.lastViewedAt ? new Date(viewTracking.lastViewedAt).toLocaleString("pt-PT", { dateStyle: "medium", timeStyle: "short" }) : "";

  return (
    <section className="mb-5 rounded-2xl border border-[#dce7ef] bg-white p-4 shadow-[0_4px_18px_rgba(27,58,79,.04)] sm:p-5" aria-label="Ligações da proposta">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[#252a30]"><IoLinkOutline className="text-[#0879c0]" />Acesso do cliente</h3>
          <p className="mt-1 text-xs text-[#737b85]">Página privada e ligação da proposta</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {pageAvailable && !pageRevoked && <a href={`/api/admin/proposals/${pageProposalId}?resource=customer-page`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#0879c0] px-4 text-xs font-semibold text-white transition hover:bg-[#066aa9]"><IoOpenOutline />Ver página de adjudicação</a>}
          {pageAvailable && <ProposalTermsEditor proposalId={pageProposalId} terms={statuses[pageProposalId]?.terms} revoked={pageRevoked} onSaved={terms => setStatuses(current => ({ ...current, [pageProposalId]: { ...current[pageProposalId], terms } }))} />}
          <button type="button" disabled={!loaded || busy} onClick={updateLinks} className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-xs font-semibold transition disabled:cursor-wait disabled:opacity-50 ${revoked ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100" : "border-[#dfe3e8] bg-white text-[#526170] hover:border-red-200 hover:bg-red-50 hover:text-red-700"}`}>
            <IoLinkOutline />{busy ? (revoked ? "A ativar…" : "A desativar…") : !loaded ? "A consultar…" : revoked ? "Ativar ligação" : "Desativar ligação"}
          </button>
        </div>
      </div>
      {loaded && <p className={`mt-3 flex items-center gap-1.5 text-[11px] ${viewTracking?.lastViewedAt ? "text-emerald-700" : "text-[#86868b]"}`} role="status">
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${viewTracking?.lastViewedAt ? "bg-emerald-500" : "bg-[#b8bec5]"}`} />
        {viewTracking?.lastViewedAt ? `Cliente abriu a página · ${lastViewed}${viewTracking.viewCount > 1 ? ` · ${viewTracking.viewCount} acessos` : ""}` : "Ainda não há nenhuma abertura registada"}
      </p>}
      {!loaded && !error && <p className="mt-3 text-[11px] text-[#86868b]">A consultar o estado da ligação…</p>}
      {loaded && (!pageAvailable || pageRevoked) && <p className="mt-3 text-[11px] text-[#737b85]">{!pageAvailable ? "A página privada não está disponível nesta versão. Reenvie a proposta para criar uma nova ligação." : "Ligação desativada. Ative-a para permitir novamente o acesso do cliente."}</p>}
      {error && <p role="alert" className="mt-3 text-xs text-red-600">{error}</p>}
    </section>
  );
}
