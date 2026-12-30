"use client";
import { salePdfUrl } from "@/lib/admin/sale-pdf-url.mjs";
import styles from "./QuoteEmailButton.module.css";
import { polishEmailMessage } from "@/lib/email/polish-message.mjs";
import { attachmentAccept, attachmentType } from "@/lib/email/attachments.mjs";
import { quoteFilename, quoteImageKind } from "@/lib/quote-filenames.mjs";
import { emailSignature } from "@/lib/email/signature.mjs";
import { quoteFollowUpDraft } from "@/lib/admin/quote-follow-up.mjs";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { IoSparklesOutline, IoMailOutline } from "react-icons/io5";
import AdminEmailSendingOverlay from "./AdminEmailSendingOverlay";
import { playSuccessCue, prepareSuccessCue } from "@/lib/ui/send-cue.mjs";
import { calculateEvoracksFreight } from "@/lib/evoracks-freight.mjs";

export default function QuoteEmailButton({ prepare, sale, groupSales, compact = false, menuItem = false, inlineAction = false, initialEmail = "", followUp = false }) {
  const draftKey = `admin-quote-email:${followUp ? "follow-up" : "quote"}:${sale?.id || `new-${String(initialEmail).trim().toLowerCase() || "manual"}`}`;
  const [includeProposal, setIncludeProposal] = useState(true);
  const [deliveryIncluded, setDeliveryIncluded] = useState(false);
  const [assemblyIncluded, setAssemblyIncluded] = useState(false);
  const [fullPaymentOnly, setFullPaymentOnly] = useState(false);
  const [includeGroup, setIncludeGroup] = useState(false);
  const selectedSales = sale ? (includeGroup && groupSales?.length > 1 ? groupSales : [sale]) : [];
  const [sentRecordIds, setSentRecordIds] = useState([]);
  const emailWasSent = Boolean(sale?.emailSentAt || (sale && sentRecordIds.includes(sale.id)));
  const hasManualDelivery = selectedSales.some((item) => (item.quoteLines || item.orderDetails?.artigos || []).some((line) => line.isPortes || /^0\./.test(String(line.refCompleta || "")) || /portes?\s*(?:de\s*)?envio|transporte\s*(?:de\s*)?entrega/i.test(String(typeof line.produto === "string" ? line.produto : line.produto?.produto || line.descricao || ""))));
  useEffect(() => {
    const update = (event) => setSentRecordIds((current) => [...new Set([...current, ...(event.detail?.sales || []).filter((item) => item.emailSentAt).map((item) => item.id)])]);
    window.addEventListener("admin:email-sent", update);
    return () => window.removeEventListener("admin:email-sent", update);
  }, []);
  const [open, setOpen] = useState(false);
  const [improving, setImproving] = useState(false);
  const [originalMessage, setOriginalMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [extraAttachments, setExtraAttachments] = useState([]);
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("Orçamento · Vasto Império");
  const [message, setMessage] = useState("Bom dia,\n\nSegue em anexo o nosso orçamento e os desenhos disponíveis para a sua apreciação.\n\nEstamos disponíveis para qualquer esclarecimento.");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [previews, setPreviews] = useState([]);
  const [deliveryContext, setDeliveryContext] = useState(null);
  const [existingProposal, setExistingProposal] = useState(null);
  const [proposalEditBlocked, setProposalEditBlocked] = useState(false);
  const [proposalEditBlockMessage, setProposalEditBlockMessage] = useState("");
  const deliveryLines = selectedSales.flatMap((item) => item.quoteLines || item.orderDetails?.artigos || []).filter((line) => !line.isPortes && (line.supplierCode || /^3\./.test(String(line.refCompleta || ""))));
  const deliveryWeightKg = deliveryLines.reduce((sum, line) => sum + (Number(line.peso) || 0) * (Number(line.unidades) || 0), 0);
  const expressPrice = calculateEvoracksFreight(deliveryWeightKg, deliveryContext?.shippingRates || []);
  const deliveryOptions = Number.isFinite(expressPrice) && expressPrice > 0 ? [
    { id: "standard", label: "Entrega standard", price: Number((expressPrice * 0.33).toFixed(2)), description: "O prazo de entrega poderá estender-se até 15 dias." },
    { id: "express", label: "Entrega prioritária por transportadora", price: expressPrice, description: "Expedição prioritária através da transportadora EVORACKS." },
  ] : [];
  useEffect(() => {
    if (!open || sent) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify({ email, subject, message, includeProposal, deliveryIncluded, assemblyIncluded, fullPaymentOnly, includeGroup, savedAt: new Date().toISOString() }));
    } catch { /* Draft remains in the open composer if browser storage is unavailable. */ }
  }, [open, sent, draftKey, email, subject, message, includeProposal, deliveryIncluded, assemblyIncluded, fullPaymentOnly, includeGroup]);
  useEffect(() => {
    if (!open) { setPreviews([]); return; }
    const files = [...(!sale ? attachments : []), ...extraAttachments.map((file) => ({ blob: file, name: file.name }))].map(({ blob, name }) => ({ name, type: attachmentType(name) || blob.type, url: URL.createObjectURL(blob) }));
    const saved = selectedSales.flatMap((sale, index) => [
      { name: (selectedSales.length > 1 ? `${index + 1} - ` : "") + quoteFilename(sale), type: "application/pdf", url: salePdfUrl(sale) },
      ...(sale.images || []).map((image) => ({ name: (selectedSales.length > 1 ? `${index + 1} - ` : "") + quoteFilename(sale, quoteImageKind(image), image.contentType === "image/png" ? "png" : image.contentType === "image/webp" ? "webp" : "jpg", (sale.images || []).indexOf(image) + 1), type: image.contentType, url: `/api/admin/sales/${sale.id}/images/${image.id}` })),
    ]);
    setPreviews([...saved, ...files]);
    return () => files.forEach((file) => URL.revokeObjectURL(file.url));
  }, [open, attachments, extraAttachments, sale, groupSales, includeGroup]);

  function addAttachments(event) {
    const selected = [...event.target.files];
    event.target.value = "";
    setError("");
    if (extraAttachments.length + selected.length > 10) { setError("Pode juntar até 10 anexos extra."); return; }
    if (selected.some((file) => !attachmentType(file.name) || !file.size)) { setError("Escolha ficheiros PDF, JPG, PNG, WebP, Word, Excel, TXT, CSV ou ZIP não vazios."); return; }
    const total = [...extraAttachments, ...selected].reduce((sum, file) => sum + file.size, 0) + (!sale ? attachments.reduce((sum, file) => sum + file.blob.size, 0) : 0);
    if (total > 3.7 * 1024 * 1024) { setError("Os ficheiros a carregar não podem ultrapassar 3,7 MB no total. O orçamento e os desenhos já guardados nas vendas não contam para este limite."); return; }
    setExtraAttachments((current) => [...current, ...selected]);
  }

  async function start() {
    setOriginalMessage(null); setOpen(true); setBusy(true); setError(""); setSent(false); setAttachments([]); setDeliveryContext(sale && !followUp && !hasManualDelivery ? { loading: true } : null);
    setExistingProposal(null); setProposalEditBlocked(false); setProposalEditBlockMessage("");
    let savedDraft = null;
    try { savedDraft = JSON.parse(localStorage.getItem(draftKey) || "null"); } catch { savedDraft = null; }
    if (savedDraft && typeof savedDraft === "object") {
      setIncludeProposal(savedDraft.includeProposal !== false);
      setDeliveryIncluded(Boolean(savedDraft.deliveryIncluded));
      setAssemblyIncluded(Boolean(savedDraft.assemblyIncluded));
      setFullPaymentOnly(Boolean(savedDraft.fullPaymentOnly));
      setIncludeGroup(Boolean(savedDraft.includeGroup));
      setEmail(typeof savedDraft.email === "string" ? savedDraft.email : "");
      setSubject(typeof savedDraft.subject === "string" ? savedDraft.subject : "Orçamento · Vasto Império");
      setMessage(typeof savedDraft.message === "string" ? savedDraft.message : "");
    } else {
      setIncludeProposal(true); setDeliveryIncluded(false); setAssemblyIncluded(false); setFullPaymentOnly(false); setIncludeGroup(false);
      setEmail(initialEmail || sale?.orderDetails?.email || "");
      const draft = followUp && sale ? quoteFollowUpDraft(sale) : { subject: "Orçamento · Vasto Império", message: "Bom dia,\n\nSegue em anexo o nosso orçamento e os desenhos disponíveis para a sua apreciação.\n\nEstamos disponíveis para qualquer esclarecimento." };
      setSubject(draft.subject);
      setMessage(draft.message);
      setExtraAttachments([]);
    }
    let editingExistingProposal = false;
    const linkedProposalId = !followUp && sale ? (sale.portalAcceptance?.proposalId || sale.quoteProposalId) : "";
    if (linkedProposalId) {
      try {
        const response = await fetch(`/api/admin/proposals/${linkedProposalId}?resource=admin-status`, { cache: "no-store" });
        const result = await response.json();
        if (response.ok && result.available && !result.revoked && !result.terms?.accepted) {
          editingExistingProposal = true;
          setExistingProposal({ id: linkedProposalId, terms: result.terms });
          setDeliveryIncluded(Boolean(result.terms.deliveryIncluded));
          setAssemblyIncluded(Boolean(result.terms.assemblyIncluded));
          setFullPaymentOnly((result.terms.paymentOptions || ["phased", "full"]).length === 1);
        } else if (result.terms?.accepted) {
          setProposalEditBlocked(true);
          setProposalEditBlockMessage("Esta proposta já foi adjudicada. As opções ficam bloqueadas para preservar as condições aceites.");
          setIncludeProposal(false);
        } else {
          setProposalEditBlocked(true);
          setProposalEditBlockMessage(result.revoked ? "A ligação está desativada. Ative-a no orçamento antes de editar ou enviar esta página." : "Não foi possível carregar a página existente. Atualize o admin antes de enviar para evitar criar outra ligação.");
          setIncludeProposal(false);
        }
      } catch {
        setProposalEditBlocked(true);
        setProposalEditBlockMessage("Não foi possível carregar a página existente. Atualize o admin antes de enviar para evitar criar outra ligação.");
        setIncludeProposal(false);
      }
    }
    if (sale && !followUp && hasManualDelivery) setDeliveryIncluded(false);
    if (sale && !followUp && !hasManualDelivery) {
      try {
        let response = await fetch(`/api/admin/sales/${sale.id}?deliveryDistance=1`, { cache: "no-store" });
        let context = await response.json();
        if (!response.ok && response.status === 422 && /^\d{9}$/.test(String(sale.nif || ""))) {
          const nifResponse = await fetch(`/api/nifs?nif=${encodeURIComponent(sale.nif)}`, { cache: "no-store" });
          const customer = nifResponse.ok ? await nifResponse.json() : null;
          const address = String(customer?.morada || customer?.codigoPostal || "").trim();
          if (address) {
            response = await fetch(`/api/admin/sales/${sale.id}?deliveryDistance=1&address=${encodeURIComponent(address)}&addressSource=${encodeURIComponent(customer?.source || "nif")}`, { cache: "no-store" });
            context = await response.json();
          }
        }
        if (!response.ok) throw Object.assign(new Error(context.error || "Não foi possível calcular a zona de entrega."), { deliveryContext: context });
        setDeliveryContext(context);
        if (!editingExistingProposal) {
          if (context.withinRadius) setDeliveryIncluded(true);
          else if (!savedDraft) setDeliveryIncluded(false);
        }
      } catch (failure) { setDeliveryContext({ ...(failure.deliveryContext || {}), loading: false, error: failure.message }); }
    }
    try { if (!sale) setAttachments(await prepare()); }
    catch (failure) { setError(failure.message || "Não foi possível preparar os anexos."); }
    finally { setBusy(false); }
  }
  async function improveMessage() {
    if (improving || busy || !message.trim()) return;
    const original = message;
    setImproving(true); setError("");
    try {
      const improved = polishEmailMessage(original);
      setOriginalMessage(original); setMessage(improved);
    } catch (failure) { setError(failure.message); }
    finally { setImproving(false); }
  }
  async function send(event) {
    event.preventDefault(); prepareSuccessCue(); setBusy(true); setSending(true); setError("");
    try {
      if (includeProposal && sale && !followUp && !existingProposal && !hasManualDelivery && !deliveryIncluded) {
        if (deliveryContext?.withinRadius === true) throw new Error("A morada está dentro dos 50 km de uma sede. Confirme se quer incluir a entrega gratuita.");
        if (deliveryContext?.withinRadius !== false) throw new Error("Não foi possível confirmar a zona de entrega. Confirme a morada ou marque a entrega como incluída.");
        if (!deliveryOptions.length) throw new Error("Não foi possível calcular os dois portes. Confirme os pesos dos artigos e atualize a tabela EVORACKS.");
      }
      const payload = new FormData();
      if (includeProposal) { payload.append("includeProposal", "true"); payload.append("deliveryIncluded", String(deliveryIncluded && !hasManualDelivery)); payload.append("assemblyIncluded", String(assemblyIncluded)); payload.append("paymentOptions", JSON.stringify(fullPaymentOnly ? ["full"] : ["phased", "full"])); }
      if (includeProposal && existingProposal) payload.append("proposalId", existingProposal.id);
      if (includeProposal && sale && !hasManualDelivery && !deliveryIncluded && deliveryOptions.length) payload.append("deliveryOptions", JSON.stringify(deliveryOptions));
      payload.append("email", email); payload.append("subject", subject); payload.append("message", message);
      if (sale) { payload.append("saleId", sale.id); if (includeGroup) payload.append("includeGroup", "true"); if (followUp) payload.append("followUp", "true"); }
      else attachments.forEach(({ blob, name }) => payload.append("attachments", blob, name));
      extraAttachments.forEach((file) => payload.append("extraAttachments", file, file.name));
      if (extraAttachments.reduce((sum, file) => sum + file.size, 0) + (!sale ? attachments.reduce((sum, file) => sum + file.blob.size, 0) : 0) > 3.7 * 1024 * 1024) throw new Error("Os anexos ultrapassam o limite de envio. Guarde nas vendas e envie a partir desse registo.");
      const response = await fetch("/api/admin/quote-email", { method: "POST", body: payload });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível enviar.");
      try { localStorage.removeItem(draftKey); } catch { /* The successful send still closes the draft in memory. */ }
      playSuccessCue();
      setSent(true);
      window.dispatchEvent(new CustomEvent("admin:email-sent", { detail: { sales: result.sentSales || [] } }));
      if (result.trackingWarning) setError(result.trackingWarning);
      if (result.sentCopySaved === false) setError(`O email foi enviado ao cliente. ${result.sentCopyError || "Não foi possível guardar a cópia em Enviados."} Não volte a enviar o email.`);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); setSending(false); }
  }
  function closeComposer() {
    if (!sent) {
      try { localStorage.setItem(draftKey, JSON.stringify({ email, subject, message, includeProposal, deliveryIncluded, assemblyIncluded, fullPaymentOnly, includeGroup, savedAt: new Date().toISOString() })); } catch { /* Ignore unavailable browser storage. */ }
    }
    setOpen(false);
  }
  return <>
    <button type="button" onClick={start} title={followUp ? "Preparar lembrete de seguimento para o cliente" : emailWasSent ? "Orçamento já enviado por email. Clique para enviar novamente." : "Enviar orçamento por email"} aria-label={followUp ? "Relembrar cliente sobre o orçamento" : "Enviar orçamento por email"} className={`${emailWasSent && !followUp ? "quote-email-sent " : ""}${inlineAction ? "inline-flex h-9 min-w-[56px] flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-orange-200 bg-orange-50 px-2.5 text-xs font-semibold text-orange-700 transition hover:bg-orange-100" : menuItem ? "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs text-[#424245] hover:bg-[#f5f5f7]" : compact ? "grid h-8 w-8 cursor-pointer place-items-center rounded-full text-[#86868b] hover:bg-orange-50 hover:text-orange-600" : "inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-5 text-sm font-semibold text-orange-700 hover:bg-orange-100"}`}>{!inlineAction && <IoMailOutline />}{inlineAction ? (followUp ? "Relembrar" : "Email") : !compact && (followUp ? "Relembrar cliente" : "Enviar por email")}</button>
    {open && createPortal(<div className={styles.overlay}><form onSubmit={send} data-admin-dialog="true" role="dialog" aria-modal="true" aria-busy={sending} aria-label="Enviar orçamento por email" className={styles.dialog}>
      {sending && <AdminEmailSendingOverlay title={followUp ? "A enviar o seguimento" : "A enviar o email ao cliente"} text="Estamos a enviar a mensagem, o orçamento e os desenhos disponíveis." />}
      <header className={styles.header}><span className={styles.headerIcon}><IoMailOutline aria-hidden="true" /></span><div><p>COMUNICAÇÃO COM O CLIENTE</p><h2>{followUp ? "Relembrar cliente" : "Enviar orçamento por email"}</h2><span>{followUp ? "Mensagem de seguimento preparada. Reveja antes de enviar." : "Reveja a mensagem e os anexos antes de enviar."}</span></div></header>
      {sent ? <p role="status" className="text-sm text-emerald-700">Email enviado com o orçamento e os desenhos disponíveis.</p> : <div className={styles.columns}>
      <div className={styles.editor}>
        {groupSales?.length > 1 && <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50/60 p-4 text-sm"><input type="checkbox" checked={includeGroup} onChange={(event) => setIncludeGroup(event.target.checked)} className="mt-1 accent-orange-600" /><span><strong>Enviar grupo completo ({groupSales.length} orçamentos)</strong><span className="mt-1 block text-xs text-gray-500">Inclui todos os PDFs e desenhos deste grupo num único email. Confirme os anexos na pré-visualização.</span></span></label>}
        <section className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50/40 p-4" aria-label="Página privada da proposta">
          <label className="flex cursor-pointer items-start gap-3 text-sm"><input type="checkbox" checked={includeProposal} disabled={busy || proposalEditBlocked} onChange={(event) => setIncludeProposal(event.target.checked)} className="mt-1 accent-orange-600" /><span><strong>Incluir botão para consultar e adjudicar</strong><span className="mt-1 block text-xs leading-relaxed text-gray-500">O cliente pode ver o orçamento e os desenhos, pedir contacto ou adjudicar com {fullPaymentOnly ? "pagamento total" : "pagamento faseado (1/3 + 2/3) ou total"}. IBAN: PT50 0170 3378 0304 0019 8612 2.</span></span></label>
          {proposalEditBlocked && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">{proposalEditBlockMessage}</p>}
          {includeProposal && <div className="space-y-3 border-t border-orange-100 pt-3">
            {existingProposal && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs leading-relaxed text-emerald-900"><strong>Esta proposta já tem uma página privada.</strong> As opções abaixo serão atualizadas nessa mesma ligação; não será criada outra página.</div>}
            {existingProposal?.terms?.deliveryOptions?.length > 0 && <div className="rounded-xl border border-[#dce8f2] bg-[#f5faff] p-3 text-xs leading-relaxed text-[#365c73]"><strong>Portes atualmente guardados nesta página</strong>{existingProposal.terms.deliveryOptions.map(option => <p key={option.id} className="mt-1">{option.label} · {new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(option.price)}{option.description ? ` · ${option.description}` : ""}</p>)}<p className="mt-1">Estes valores mantêm-se, salvo se escolher entrega incluída.</p></div>}
            {sale && !followUp && !hasManualDelivery && <div className="rounded-xl border border-[#dce8f2] bg-[#f5faff] p-3 text-xs leading-relaxed text-[#365c73]">
              {deliveryContext?.loading ? <p>A verificar a distância e os portes…</p> : deliveryContext?.error ? <p className="text-amber-800">{deliveryContext.error} Pode confirmar manualmente se a entrega fica incluída.</p> : deliveryContext?.withinRadius ? <p>A morada fica a {deliveryContext.distances?.map((base) => `${base.distanceKm.toLocaleString("pt-PT", { maximumFractionDigits: 1 })} km de ${base.name}`).join(" e ")}. Está dentro dos 50 km de uma sede.</p> : deliveryContext?.withinRadius === false ? <><p>A morada fica fora dos 50 km das duas sedes. Peso EVORACKS considerado: {deliveryWeightKg.toLocaleString("pt-PT", { maximumFractionDigits: 2 })} kg.</p>{deliveryOptions.length ? <div className="mt-2 grid gap-1.5 sm:grid-cols-2">{deliveryOptions.map((option) => <div key={option.id} className="rounded-lg border border-[#dce8f2] bg-white px-3 py-2"><strong>{option.label} · {new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(option.price)}</strong><span className="mt-0.5 block text-[11px] text-[#6e6e73]">{option.description}</span></div>)}</div> : <p className="mt-1 text-amber-800">Não foi possível calcular os portes por peso. Confirme se a tabela EVORACKS e os pesos dos artigos estão atualizados.</p>}</> : <p>Não foi possível classificar a zona de entrega.</p>}
              {deliveryContext?.addressSource && deliveryContext?.matchedAddress && <p className="mt-1 text-[10px] text-[#6e6e73]">{deliveryContext.locationPrecision === "postal_code" ? "Localização aproximada pelo código postal" : "Morada localizada"} {deliveryContext.addressSource === "orcamento" ? "no orçamento" : deliveryContext.addressSource === "ficha" ? "na ficha do cliente" : deliveryContext.addressSource === "historico" ? "no histórico do cliente" : "através do NIF"}: {deliveryContext.matchedAddress}</p>}
              {deliveryContext?.customerAddressSaved === true && <p className="mt-1 text-[10px] font-medium text-emerald-700">Morada fiscal confirmada no orçamento e guardada na ficha do cliente.</p>}
              {deliveryContext?.customerAddressSaved === false && <p className="mt-1 text-[10px] font-medium text-red-700">A morada foi encontrada no orçamento, mas não foi possível guardá-la na ficha do cliente.</p>}
              <p className="mt-1 text-[10px] text-[#6e6e73]">Distâncias aproximadas em linha reta desde o centro de cada localidade.</p>
            </div>}
            <div className="flex flex-wrap gap-4 text-xs">{!hasManualDelivery && <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={deliveryIncluded} disabled={busy} onChange={(event) => setDeliveryIncluded(event.target.checked)} className="accent-orange-600" />{deliveryContext?.withinRadius ? "Confirmo: entrega gratuita incluída (até 50 km)" : "Oferecer entrega gratuita neste orçamento"}</label>}<label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={assemblyIncluded} disabled={busy} onChange={(event) => setAssemblyIncluded(event.target.checked)} className="accent-orange-600" />Confirmo: montagem incluída</label></div>
            <label className="flex cursor-pointer items-start gap-2 text-xs"><input type="checkbox" checked={fullPaymentOnly} disabled={busy} onChange={(event) => setFullPaymentOnly(event.target.checked)} className="mt-0.5 accent-orange-600" /><span><strong>Disponibilizar apenas pagamento total</strong><span className="mt-0.5 block text-[11px] text-[#6e6e73]">Sem esta opção, o cliente pode escolher pagamento faseado ou total.</span></span></label>
            {includeProposal && sale && !hasManualDelivery && !deliveryIncluded && deliveryContext?.withinRadius === false && deliveryOptions.length > 0 && <p className="text-[11px] leading-relaxed text-[#365c73]">As duas modalidades aparecem na página privada e o cliente escolhe uma ao adjudicar. A entrega standard custa 33% da tarifa EVORACKS e poderá demorar até 15 dias; a prioritária usa a tarifa integral.</p>}
            <p className="text-[11px] leading-relaxed text-gray-500">Estas indicações só aparecem na página se as assinalar. Os valores e descontos são retirados de cada orçamento. {!sale && "O orçamento e os desenhos preparados serão também guardados nas vendas."} Os anexos extra seguem apenas no email.</p>
            <p className="text-[11px] leading-relaxed text-gray-500">Estas indicações só aparecem na página se as assinalar. Os valores e descontos são retirados de cada orçamento. {!sale && "O orçamento e os desenhos preparados serão também guardados nas vendas."} Os anexos extra seguem apenas no email.</p>
            <div className="rounded-xl bg-white p-3"><span className="inline-flex rounded-lg bg-orange-600 px-4 py-2.5 text-xs font-semibold text-white">Ver orçamento e adjudicar →</span><p className="mt-2 text-[10px] text-gray-400">Pré-visualização do botão incluído automaticamente no email.</p></div>
          </div>}
        </section>
        <label className="block text-sm">Email do cliente<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="email-compose-field mt-1 w-full rounded-2xl border p-3" /></label>
        <label className="block text-sm">Assunto<input required maxLength={180} value={subject} onChange={(event) => setSubject(event.target.value)} className="email-compose-field mt-1 w-full rounded-2xl border p-3" /></label>
        <label className="block text-sm">Mensagem<textarea disabled={improving} required maxLength={10000} rows={7} value={message} onChange={(event) => setMessage(event.target.value)} className="email-compose-field mt-1 w-full rounded-2xl border p-3" /></label>
        <div className="flex flex-wrap items-center gap-3"><button type="button" disabled={busy || improving || !message.trim()} onClick={improveMessage} className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-purple-200 bg-purple-50 px-4 py-2 text-xs font-semibold text-purple-700 transition hover:bg-purple-100 disabled:cursor-default disabled:opacity-50"><IoSparklesOutline aria-hidden="true" />{improving ? "A melhorar…" : "Melhorar texto"}</button>{originalMessage !== null && <button type="button" disabled={busy || improving} onClick={() => { setMessage(originalMessage); setOriginalMessage(null); }} className="cursor-pointer text-xs text-gray-500 hover:text-gray-800">Repor texto anterior</button>}<span role="status" className="text-xs text-gray-500">{improving ? "A rever a mensagem…" : originalMessage !== null ? "Texto melhorado. Reveja antes de enviar." : ""}</span></div>
        <section data-admin-document="true" aria-label="Assinatura do email" className="rounded-2xl border border-[#e5e5e7] bg-white p-4"><p className="text-xs text-[#86868b]">Assinatura incluída automaticamente</p><div dangerouslySetInnerHTML={{ __html: emailSignature("/logo.png") }} /></section>
      </div>
      <aside aria-label="Anexos do email" className={styles.attachments}>
        <p className="text-xs text-gray-500">{busy ? "A preparar/enviar…" : sale ? `Anexos: ${selectedSales.length} orçamento(s) PDF e ${selectedSales.reduce((sum, item) => sum + (item.images?.length || 0), 0)} desenho(s) guardado(s).` : `Anexos: ${attachments.map((file) => file.name).join(", ") || "indisponíveis"}`}</p>
        <section className="space-y-3 rounded-2xl border border-dashed border-orange-200 bg-orange-50/40 p-4">
          <label className={`inline-flex items-center rounded-full border border-orange-200 bg-white px-4 py-2 text-xs font-semibold text-orange-700 ${busy ? "opacity-50" : "cursor-pointer hover:bg-orange-50"}`}>Adicionar imagens ou anexos<input type="file" multiple accept={attachmentAccept} disabled={busy} onChange={addAttachments} className="sr-only" /></label>
          <p className="text-xs leading-relaxed text-[#86868b]">Até 10 ficheiros extra · PDF, imagens, Word, Excel, TXT, CSV ou ZIP · 3,7 MB por carregamento. Seguem apenas neste email.</p>
          {extraAttachments.map((file, index) => <div key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 text-xs"><span className="min-w-0 truncate">{file.name} <span className="text-[#86868b]">({(file.size / 1024).toFixed(0)} KB)</span></span><button type="button" disabled={busy} onClick={() => setExtraAttachments((current) => current.filter((_, i) => i !== index))} className="cursor-pointer text-red-600">Remover</button></div>)}
        </section>
        {!!previews.length && <section aria-label="Pré-visualização dos anexos" className="space-y-4 rounded-2xl border border-[#e5e5e7] bg-[#f8f8fa] p-4">
          <div><h3 className="text-sm font-semibold text-[#1d1d1f]">Confirmar anexos</h3><p className="mt-1 text-xs text-[#86868b]">Estes são os ficheiros que seguem com o email.</p></div>
          {previews.map((file) => <div key={file.url} className="overflow-hidden rounded-xl border border-[#e5e5e7] bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-[#e5e5e7] px-3 py-2"><span className="min-w-0 truncate text-xs font-medium text-[#424245]">{file.name}</span><a href={file.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-semibold text-orange-600">Abrir</a></div>
            {file.type === "application/pdf" ? <iframe src={file.url} title={`Pré-visualização de ${file.name}`} className="h-[440px] w-full border-0" /> : file.type?.startsWith("image/") ? <img src={file.url} alt={`Desenho anexado: ${file.name}`} className="max-h-[400px] w-full bg-white object-contain p-3" /> : <p className="p-4 text-xs text-[#86868b]">Documento anexado. Clique em Abrir para consultar.</p>}
          </div>)}
        </section>}

      </aside>
      </div>}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className={styles.footer}><button type="button" disabled={busy || improving} onClick={closeComposer} className="cursor-pointer rounded-full px-5 py-3 text-sm disabled:opacity-50">Fechar</button>{!sent && <button disabled={busy || improving || (!sale && !attachments.length)} className="cursor-pointer rounded-full bg-orange-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Aguarde…" : "Enviar email"}</button>}</div>
    </form></div>, document.body)}
  </>;
}
