"use client";
import { useEffect, useRef, useState } from "react";
import { useEvoracksCatalog } from "./useEvoracksCatalog";
import { calculateEvoracksFreight } from "@/lib/evoracks-freight.mjs";

const euro = (value) => Number(value || 0).toLocaleString("pt-PT", { style: "currency", currency: "EUR" });

export default function EvoracksCatalogImport() {
  const catalog = useEvoracksCatalog();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [weightForEstimate, setWeightForEstimate] = useState("");
  const [history, setHistory] = useState([]);
  const [pendingRevert, setPendingRevert] = useState(null);
  useEffect(() => setHistory(catalog.history || []), [catalog.history]);
  const changedMatches = (preview?.matches || []).filter((item) => item.changedPrice || item.changedWeight);
  const unchangedMatches = (preview?.matches || []).filter((item) => !item.changedPrice && !item.changedWeight);
  const ratesToShow = preview?.shipping || catalog.shipping;
  const estimatedFreight = calculateEvoracksFreight(weightForEstimate, ratesToShow);

  async function submit(action) {
    if (!file || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const form = new FormData(); form.append("resource", "evoracks-import"); form.append("pdf", file); form.append("action", action);
      if (action === "apply") form.append("selectedAdditions", JSON.stringify(selected));
      const response = await fetch("/api/admin/sales", { method: "POST", body: form, cache: "no-store" });
      const responseText = await response.text();
      let body;
      try { body = responseText ? JSON.parse(responseText) : {}; }
      catch { throw new Error(`O servidor respondeu sem dados válidos (HTTP ${response.status}). Tente novamente.`); }
      if (!response.ok) throw new Error(body.error || "A importação falhou.");
      if (action === "preview") {
        setPreview(body.preview);
        setSelected(body.preview.additions.map((item) => item.key));
        setNotice("Pré-visualização pronta. Confirme as referências antes de aplicar.");
      } else {
        const latest = await catalog.refresh();
        setHistory(latest.history || []);
        setNotice(`Catálogo atualizado: ${body.totals.matched} artigos revistos, ${selected.length} referências novas e tabela de portes guardada.`);
        setPreview(null); setFile(null); if (inputRef.current) inputRef.current.value = "";
      }
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  async function revert(entry) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const form = new FormData();
      form.append("resource", "evoracks-import"); form.append("action", "revert"); form.append("historyId", entry.id);
      const response = await fetch("/api/admin/sales", { method: "POST", body: form, cache: "no-store" });
      const responseText = await response.text();
      let body;
      try { body = responseText ? JSON.parse(responseText) : {}; }
      catch { throw new Error(`O servidor respondeu sem dados válidos (HTTP ${response.status}). Tente novamente.`); }
      if (!response.ok) throw new Error(body.error || "Não foi possível repor esta versão.");
      const latest = await catalog.refresh();
      setHistory(latest.history || []); setPendingRevert(null);
      setNotice(`Catálogo reposto para a versão ${body.restored?.validFrom || entry.validFrom || "selecionada"}.`);
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  return <section className="mx-auto max-w-[1180px] space-y-6">
    <header><p className="text-xs font-semibold uppercase tracking-[.16em] text-(--orange)">Catálogo e custos</p><h1 className="mt-2 text-3xl font-semibold tracking-[-.05em] text-[#1d1d1f]">Tabelas de fornecedores</h1><div className="mt-5 max-w-3xl rounded-2xl border border-[#e5e5e7] bg-[#f7f7f9] p-4"><h2 className="font-semibold text-[#1d1d1f]">EVORACKS</h2><p className="mt-1 text-sm leading-6 text-[#6e6e73]">Importar tabela de preços, pesos e portes.</p></div><p className="mt-4 max-w-3xl text-sm leading-6 text-[#6e6e73]">Carregue o PDF da EVORACKS para atualizar preços e pesos dos artigos ref. 3 que já vendemos. A pré-visualização mostra as correspondências e permite escolher dimensões novas semelhantes.</p></header>
    <div className="rounded-[26px] border border-[#e5e5e7] bg-white p-5 shadow-sm sm:p-7">
      <label className="block text-sm font-semibold text-[#1d1d1f]" htmlFor="evoracks-pdf">Tabela de preços em PDF</label>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center"><input ref={inputRef} id="evoracks-pdf" type="file" accept="application/pdf,.pdf" onChange={(event) => { setFile(event.target.files?.[0] || null); setPreview(null); setError(""); }} className="min-w-0 flex-1 cursor-pointer rounded-xl border border-[#dedee3] bg-[#f7f7f9] px-3 py-3 text-sm transition hover:border-[#9ac7e3] hover:bg-[#f1f8fc] file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:font-medium" /><button type="button" disabled={!file || busy} onClick={() => submit("preview")} className="cursor-pointer rounded-full bg-[#0879c0] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#0569a9] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50">{busy ? "A processar…" : "Analisar PDF"}</button></div>
      <p className="mt-3 text-xs leading-5 text-[#77777d]">A análise limita-se às famílias ref. 3 já existentes no catálogo. As restantes famílias EVORACKS são ignoradas. Limite do ficheiro: 4 MB.</p>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    </div>
    <section className="rounded-[26px] border border-[#e5e5e7] bg-white p-5 shadow-sm sm:p-7">
      <div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#86868b]">Registo de versões</p><h2 className="mt-1 text-xl font-semibold text-[#1d1d1f]">Histórico de importações</h2><p className="mt-1 text-sm text-[#6e6e73]">Cada importação confirmada guarda preços, pesos e portes. Pode repor uma versão; o estado atual também fica guardado no histórico.</p></div>
      {history.length ? <div className="mt-5 divide-y divide-[#eeeef0] rounded-2xl border border-[#e5e5e7]">
        {[...history].reverse().map((entry) => {
          const isActive = entry.importedAt === catalog.importedAt && entry.sourceFile === catalog.sourceFile;
          return <div key={entry.id} className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-[#25272a]">{entry.sourceFile || "Importação EVORACKS"}{isActive && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">Versão ativa</span>}</p><p className="mt-1 text-xs text-[#737980]">{entry.validFrom || "Validade não identificada"} · {entry.importedAt ? new Date(entry.importedAt).toLocaleString("pt-PT", { dateStyle: "medium", timeStyle: "short" }) : "Data indisponível"}</p>{entry.totals && <p className="mt-1 text-xs text-[#737980]">{entry.totals.matched} artigos revistos · {entry.totals.priceChanges} preços e {entry.totals.weightChanges} pesos alterados · {entry.additions?.length || 0} referências novas aplicadas</p>}</div>
              <button type="button" disabled={busy || isActive} onClick={() => setPendingRevert(entry)} className="w-fit shrink-0 cursor-pointer rounded-full border border-[#d8e2eb] px-4 py-2 text-xs font-semibold text-[#17658f] transition hover:border-[#0879c0] hover:bg-[#f1f8fc] disabled:cursor-not-allowed disabled:opacity-50">{isActive ? "Versão atual" : "Repor esta versão"}</button>
            </div>
            {!!entry.changes?.length && <details className="mt-3 rounded-xl bg-[#f7f8fa] px-3 py-2"><summary className="cursor-pointer text-xs font-semibold text-[#4c5964]">Ver {entry.changes.length} diferenças aplicadas</summary><ul className="mt-2 grid gap-2 text-xs text-[#59636d] sm:grid-cols-2">{entry.changes.map((change, index) => <li key={`${entry.id}-${change.code}-${index}`} className="rounded-lg border border-[#e8ebee] bg-white p-2"><strong className="block">{change.product} · {change.code}</strong>{change.changedPrice && <span className="mt-1 block">Preço: {change.priceOnRequest ? "sob consulta" : euro(change.currentPrice)} → {change.priceOnRequest ? "sob consulta" : euro(change.nextPrice)}</span>}{change.changedWeight && <span className="mt-1 block">Peso: {change.currentWeightKg == null ? "sem peso" : `${change.currentWeightKg} kg`} → {change.nextWeightKg} kg</span>}</li>)}</ul>{!!entry.additions?.length && <p className="mt-2 text-xs text-[#59636d]">Novas referências: {entry.additions.map((item) => `${item.product} (${item.code})`).join(" · ")}</p>}</details>}
          </div>;
        })}
      </div> : <p className="mt-4 rounded-xl bg-[#f7f7f9] p-4 text-sm text-[#737980]">Ainda não há importações guardadas. O histórico começa na próxima atualização confirmada.</p>}
      {pendingRevert && <div role="dialog" aria-modal="true" aria-labelledby="evoracks-revert-title" className="fixed inset-0 z-[120] flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-sm"><div className="w-full max-w-md rounded-[24px] border border-[#e5e5e7] bg-white p-6 shadow-2xl"><h3 id="evoracks-revert-title" className="text-lg font-semibold text-[#1d1d1f]">Repor esta tabela?</h3><p className="mt-2 text-sm leading-6 text-[#6e6e73]">Os preços, pesos e portes passarão para a versão <strong>{pendingRevert.validFrom || pendingRevert.sourceFile}</strong>. O catálogo atual será guardado no histórico para poder voltar atrás.</p><div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" disabled={busy} onClick={() => setPendingRevert(null)} className="cursor-pointer rounded-full border border-[#dedee3] px-4 py-2.5 text-sm font-medium text-[#555b62] hover:bg-[#f7f7f9]">Cancelar</button><button type="button" disabled={busy} onClick={() => revert(pendingRevert)} className="cursor-pointer rounded-full bg-[#0879c0] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0569a9] disabled:opacity-60">{busy ? "A repor…" : "Confirmar reposição"}</button></div></div></div>}
    </section>
    <section className="rounded-[26px] border border-[#e5e5e7] bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#86868b]">EVORACKS · Portugal continental</p><h2 className="mt-1 text-xl font-semibold text-[#1d1d1f]">Portes por peso</h2><p className="mt-1 text-sm text-[#6e6e73]">{catalog.importedAt ? `Tabela importada · ${catalog.validFrom}` : "Escalões da tabela fornecida · válida desde 13/04/2026"}</p></div><label className="flex cursor-text flex-col gap-1 text-xs font-medium text-[#6e6e73]">Simular peso total (kg)<input type="number" min="0" step="0.1" value={weightForEstimate} onChange={(event)=>setWeightForEstimate(event.target.value)} placeholder="Ex.: 75" className="h-11 w-44 rounded-full border border-[#e5e5e7] bg-[#f7f7f9] px-4 text-sm text-[#1d1d1f] outline-none transition hover:border-[#b7c8d3] focus:border-(--blue)" /></label></div>
      {weightForEstimate && Number(weightForEstimate) > 0 && <p className="mt-4 rounded-xl bg-[#eef8ff] p-3 text-sm text-[#075985]">Portes estimados para {Math.ceil(Number(weightForEstimate)).toLocaleString("pt-PT")} kg: <strong>{estimatedFreight == null ? "sem escalão na tabela" : euro(estimatedFreight)}</strong></p>}
      <div className="mt-5 overflow-x-auto rounded-2xl border border-[#e5e5e7]"><table className="w-full min-w-[380px] text-sm"><thead className="bg-[#f5f5f7] text-left text-xs uppercase text-[#6e6e73]"><tr><th className="p-3">Peso total</th><th className="p-3">Porte</th></tr></thead><tbody>{ratesToShow.map((rate)=><tr key={`${rate.minKg}-${rate.maxKg}`} className="border-t border-[#eeeef0]"><td className="p-3">{rate.maxKg == null ? `A partir de ${rate.minKg.toLocaleString("pt-PT")} kg` : `${rate.minKg.toLocaleString("pt-PT")}–${rate.maxKg.toLocaleString("pt-PT")} kg`}</td><td className="p-3 font-semibold">{rate.pricePerKg ? `${euro(rate.pricePerKg)} / kg` : euro(rate.price)}</td></tr>)}</tbody></table></div>
      <p className="mt-3 text-xs leading-5 text-[#77777d]">A tabela do fornecedor indica envio gratuito a partir de 500 €. O simulador apresenta os portes por peso; confirma a condição de oferta conforme o valor líquido da encomenda ao fornecedor.</p>
    </section>
    {preview && <div role="presentation" onMouseDown={(event)=>{if(event.target===event.currentTarget&&!busy){setPreview(null);setSelected([]);setNotice("");}}} className="fixed inset-0 z-[100] flex items-center justify-center bg-[#111827]/55 p-3 backdrop-blur-sm sm:p-6"><div role="dialog" aria-modal="true" aria-labelledby="evoracks-preview-title" className="max-h-[94vh] w-full max-w-[1320px] space-y-5 overflow-y-auto rounded-[26px] border border-[#e5e5e7] bg-white p-5 shadow-2xl sm:p-7">
      <div className="flex items-start justify-between gap-4"><div><h2 id="evoracks-preview-title" className="text-xl font-semibold text-[#1d1d1f]">Pré-visualização da importação</h2><p className="mt-1 text-sm text-[#6e6e73]">{preview.sourceFile} · {preview.validFrom || "Data de validade não identificada"}</p></div><button type="button" disabled={busy} onClick={()=>{setPreview(null);setSelected([]);setNotice("");setError("");}} aria-label="Fechar pré-visualização" className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#f5f5f7] text-xl text-[#55555b] transition hover:bg-[#e9e9ed] disabled:cursor-not-allowed disabled:opacity-50">×</button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{[["Referências encontradas",preview.totals.matched],["Preços alterados",preview.totals.priceChanges],["Pesos alterados",preview.totals.weightChanges],["Artigos do site sem correspondência",preview.totals.unmatchedInPdf],["Artigos do PDF fora do catálogo",preview.totals.notInSite]].map(([label,value])=><div key={label} className="rounded-2xl bg-[#f5f5f7] p-4"><div className="text-2xl font-semibold">{value}</div><div className="mt-1 text-xs text-[#6e6e73]">{label}</div></div>)}</div>
      <div className="rounded-2xl border border-[#e5e5e7] p-4"><h3 className="font-semibold text-[#1d1d1f]">Alterações detetadas ({changedMatches.length})</h3><p className="mt-1 text-xs text-[#6e6e73]">Só aparecem aqui os artigos com pelo menos uma diferença. Vermelho indica o valor atual; verde indica o valor da nova tabela.</p>{changedMatches.length ? <div className="mt-3 overflow-x-auto rounded-xl border border-[#e5e5e7]"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-[#f5f5f7] text-xs uppercase text-[#6e6e73]"><tr><th className="p-3">Artigo do site</th><th className="p-3">Ref.</th><th className="p-3">Preço atual → novo</th><th className="p-3">Peso atual → novo</th><th className="p-3">PDF</th></tr></thead><tbody>{changedMatches.map((item)=><tr key={`${item.key}-${item.code}`} className="border-t border-[#eeeef0]"><td className="p-3">{item.product}</td><td className="p-3">{item.code}</td><td className="p-3">{item.changedPrice ? <><span className="font-semibold text-red-700">{euro(item.currentPrice)}</span> <span className="text-[#86868b]">→</span> <strong className="text-emerald-700">{euro(item.nextPrice)}</strong></> : <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-800">Igual · {item.priceOnRequest ? "sob consulta" : euro(item.currentPrice)}</span>}</td><td className="p-3">{item.changedWeight ? <><span className="font-semibold text-red-700">{item.currentWeightKg == null ? "Sem peso" : `${item.currentWeightKg.toLocaleString("pt-PT")} kg`}</span> <span className="text-[#86868b]">→</span> <strong className="text-emerald-700">{item.nextWeightKg.toLocaleString("pt-PT")} kg</strong></> : <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-800">Igual · {item.nextWeightKg.toLocaleString("pt-PT")} kg</span>}</td><td className="p-3">p. {item.page}</td></tr>)}</tbody></table></div> : <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Não foram detetadas alterações de preço ou peso nos artigos correspondentes.</p>}</div>
      {!!unchangedMatches.length && <details className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4"><summary className="cursor-pointer text-sm font-semibold text-[#735b17]">Artigos detetados iguais ({unchangedMatches.length}) · sem alterações</summary><div className="mt-3 overflow-x-auto rounded-xl border border-amber-200 bg-white"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-amber-50 text-xs uppercase text-amber-800"><tr><th className="p-3">Artigo do site</th><th className="p-3">Ref.</th><th className="p-3">Preço igual</th><th className="p-3">Peso igual</th><th className="p-3">PDF</th></tr></thead><tbody>{unchangedMatches.map((item)=><tr key={`${item.key}-${item.code}`} className="border-t border-amber-100"><td className="p-3">{item.product}</td><td className="p-3">{item.code}</td><td className="p-3 font-medium text-amber-800">{item.priceOnRequest ? "Sob consulta" : euro(item.currentPrice)}</td><td className="p-3 font-medium text-amber-800">{item.nextWeightKg.toLocaleString("pt-PT")} kg</td><td className="p-3">p. {item.page}</td></tr>)}</tbody></table></div></details>}
      {!!preview.additions.length && <div><h3 className="font-semibold">Novas medidas semelhantes ({preview.additions.length})</h3><div className="mt-2 grid gap-2 sm:grid-cols-2">{preview.additions.map((item)=><label key={item.key} className="flex cursor-pointer gap-3 rounded-xl border border-[#e5e5e7] p-3 text-sm transition hover:border-[#9ac7e3] hover:bg-[#f5faff]"><input type="checkbox" className="cursor-pointer" checked={selected.includes(item.key)} onChange={(event)=>setSelected((current)=>event.target.checked?[...current,item.key]:current.filter((key)=>key!==item.key))}/><span className="min-w-0"><strong className="block">{item.product}</strong><span className="text-xs text-[#6e6e73]">{item.code} · {euro(item.nextPrice)} · {item.nextWeightKg} kg · p. {item.page}</span></span></label>)}</div></div>}
      <div className="rounded-xl bg-[#fff9e8] p-4 text-sm leading-6 text-[#735b17]">A comparação encontrou {preview.totals.priceChanges} diferenças de preço e {preview.totals.weightChanges} de peso. Os preços sob consulta não são convertidos em valores inventados. Os portes serão calculados com base no peso total dos artigos ref. 3 selecionados. A tabela também indica envio gratuito a partir de 500 €; esse benefício fica registado como condição informativa, pois o PDF apresenta PVP e não confirma o valor líquido da compra à Vasto Império.</div>
      {!!preview.unmatchedProducts.length && <details className="rounded-2xl border border-[#e5e5e7] p-4"><summary className="cursor-pointer text-sm font-semibold">Ver {preview.unmatchedProducts.length} artigos atuais sem correspondência</summary><ul className="mt-3 grid gap-x-6 gap-y-1 text-xs text-[#6e6e73] sm:grid-cols-2">{preview.unmatchedProducts.map((name)=><li key={name}>{name}</li>)}</ul></details>}
      <div className="flex flex-wrap gap-3 border-t border-[#eeeef0] pt-5"><button type="button" disabled={busy} onClick={()=>submit("apply")} className="cursor-pointer rounded-full bg-[#0879c0] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#0569a9] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50">{busy?"A guardar…":"Confirmar e atualizar catálogo"}</button><button type="button" disabled={busy} onClick={()=>{setPreview(null);setSelected([]);setNotice("");setError("");}} className="cursor-pointer rounded-full border border-[#d9dce1] bg-white px-6 py-3 text-sm font-semibold text-[#50545a] transition hover:border-[#aeb8c2] hover:bg-[#f7f8fa] disabled:cursor-not-allowed disabled:opacity-50">Cancelar sem guardar</button></div>
    </div></div>}
  </section>;
}
