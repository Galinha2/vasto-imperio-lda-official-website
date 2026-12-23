"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { IoGridOutline, IoDownloadOutline } from "react-icons/io5";
import { AddToSimulatorCart } from "./SimulatorCart";
import SimulatorOrderModal from "./SimulatorOrderModal";
import createQuoteLines from "./createQuoteLines";
import budget from "@/assets/orcamento.json";
import SimulatorDropdown from "./SimulatorDropdown";
import SpacePlannerButton from "./SpacePlannerButton";
import SpacePlannerDimensions from "./SpacePlannerDimensions";
import SpacePlannerBay, { SpacePlannerDrawingDefs } from "./SpacePlannerBay";
import { editSpacePlan, shelfKey, sharesStartFrame } from "@/lib/space-plan-editing.mjs";
import { estimateSpacePlan } from "@/lib/space-catalog.mjs";
import { pickingDiscountRate } from "@/lib/picking-discount.mjs";
import { rackCanReserveFloor } from "@/lib/rack-level-layout.mjs";
import { planSpace } from "@/lib/space-planner.mjs";

const money = (n) => new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(n);
const meters = (n) => Number(n).toLocaleString("pt-PT", { maximumFractionDigits: 2 });
const walls = { top: "Parede de cima", right: "Parede direita", bottom: "Parede de baixo", left: "Parede esquerda" };
const control = "mt-2 h-11 w-full rounded-full border border-[#e5e5e7] bg-[#fbfbfd] px-4 text-sm text-[#1d1d1f] outline-none focus:border-[#ea580c] focus:ring-2 focus:ring-orange-100";

export default function SpacePlanner({ models, initialType, onClose, onTypeChange, embedded = false, initialConfiguration = {}, adminMode = false }) {
  const [form, setForm] = useState(initialConfiguration.form || { width: "3", length: "5", height: initialType === "racks" ? "6" : "3", depth: String(initialType === "racks" ? models.find((m) => m.type === "racks")?.depth || 1.1 : 0.6), aisle: initialType === "racks" ? "3.5" : "1", doorWall: "bottom", doorOffset: "1.4", doorWidth: "1.2", center: false, parallelOnly: false, sameModuleLength: false, moduleLength: "1", rowLayout: "auto", rowCount: "6", rowDirection: "length", levels: "4", optimization: "economico", material: "Aglomerado" });
  const [type, setType] = useState(initialConfiguration.type || initialType || "picking");
  const drawingRef = useRef(null);
  const orderQuoteRef = useRef(null);
  const [orderOpen, setOrderOpen] = useState(false);
  const [selected, setSelected] = useState(initialConfiguration.selected || 0);
  const [excludedWalls, setExcludedWalls] = useState(initialConfiguration.excludedWalls || []);
  const [removedByPlan, setRemovedByPlan] = useState(initialConfiguration.removedByPlan || {});
  const [selectedShelf, setSelectedShelf] = useState(null);
  const update = (key, value) => { setForm((old) => ({ ...old, [key]: value })); setSelected(0); setRemovedByPlan({}); setSelectedShelf(null); };
  function changeType(next) {
    const depths = models.filter((m) => m.type === next).map((m) => m.depth);
    const currentDepth = Number(form.depth);
    setForm((old) => ({ ...old, depth: String(depths.includes(currentDepth) ? currentDepth : depths.includes(0.6) ? 0.6 : Math.min(...depths)), aisle: next === "racks" ? String(Math.max(3.5, Number(old.aisle) || 0)) : type === "racks" && Number(old.aisle) === 3.5 ? "1" : old.aisle, levels: next !== "racks" && Number(old.levels) < 2 ? "2" : old.levels }));
    setType(next); onTypeChange?.(next); setSelected(0); setRemovedByPlan({}); setSelectedShelf(null);
  }
  const depths = [...new Set(models.filter((m) => m.type === type).map((m) => m.depth))].sort((a, b) => a - b);
  const moduleLengths = [...new Set(models.filter((model) => model.type === type && Math.abs(model.depth - Number(form.depth)) < 0.001 && model.height <= Number(form.height) - 0.2 && (!model.material || model.material === form.material)).map((model) => model.nominalWidth))].sort((a, b) => a - b);
  const selectedModuleLength = moduleLengths.includes(Number(form.moduleLength)) ? Number(form.moduleLength) : moduleLengths[0];
  const config = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, ["doorWall", "center", "parallelOnly", "sameModuleLength", "rowLayout", "rowDirection", "material", "optimization"].includes(k) ? v : Number(String(v).replace(",", "."))]));
  config.moduleLength = selectedModuleLength;
  const result = useMemo(() => {
    const catalog = models.filter((m) => m.type === type && (!m.material || m.material === form.material));
    const main = planSpace(config, catalog);
    if (main.error) return main;
    const alternatives = form.center && !(form.parallelOnly && form.rowLayout === "manual") ? [...main.plans, ...planSpace({ ...config, center: false }, catalog).plans] : main.plans;
    const usable = alternatives.filter((p) => p.shelves.length).map((p) => ({ ...p, estimate: p.estimate || estimateSpacePlan(p, catalog, Number(form.levels), form.material) }));
    const maxLength = Math.max(0, ...usable.map((p) => p.runLength));
    const plans = (form.optimization === "economico" ? usable.filter((p) => p.runLength + 1e-7 >= maxLength * 0.95) : usable).sort((a, b) => form.optimization === "economico" ? (a.estimate?.subtotal ?? Infinity) - (b.estimate?.subtotal ?? Infinity) || b.runLength - a.runLength : b.runLength - a.runLength);
    const unique = plans.filter((p, index) => plans.findIndex((other) => JSON.stringify(other.shelves.map(({ x, y, w, h }) => [x, y, w, h].map((n) => Math.round(n * 1000))).sort()) === JSON.stringify(p.shelves.map(({ x, y, w, h }) => [x, y, w, h].map((n) => Math.round(n * 1000))).sort())) === index);
    return { plans: unique.slice(0, 3), error: unique.length ? "" : "Não cabe uma disposição com estas folgas. Experimente menor profundidade, outra posição da porta ou um espaço maior." };
  }, [JSON.stringify(form), type, models]);
  const editablePlans = result.plans.map((p) => editSpacePlan(p, removedByPlan[p.id] || [], excludedWalls));
  const originalPlan = result.plans[selected] || result.plans[0];
  const plan = editablePlans[selected] || editablePlans[0];
  const selectedModule = plan?.shelves.find((shelf) => shelfKey(shelf) === selectedShelf);
  function removeSelectedShelf() {
    if (!selectedModule || !originalPlan) return;
    setRemovedByPlan((old) => ({ ...old, [originalPlan.id]: [...(old[originalPlan.id] || []), selectedShelf] }));
    setSelectedShelf(null);
  }
  function toggleWall(wall) {
    setExcludedWalls((old) => old.includes(wall) ? old.filter((item) => item !== wall) : [...old, wall]);
    setSelectedShelf(null);
  }
  const estimate = plan ? estimateSpacePlan(plan, models.filter((m) => m.type === type), Number(form.levels), form.material) : null;
  const discountRate = !adminMode && type === "picking" ? pickingDiscountRate(estimate?.subtotal || 0) : 0;
  const discountedTotal = (estimate?.subtotal || 0) * (1 - discountRate);
  const validLevels = Number.isInteger(Number(form.levels)) && Number(form.levels) >= (type === "racks" ? 1 : 2) && Number(form.levels) <= 11;
  const floorUnavailable = type === "racks" && Boolean(plan?.shelves.some(shelf => !rackCanReserveFloor(shelf.height, Number(form.levels))));
  const scale = 560 / Math.max(config.width || 1, config.length || 1);
  const W = config.width * scale, H = config.length * scale;
  const pad = 65;
  const field = (key, label, min, max, step = "0.1") => <label className="block text-sm font-semibold text-[#424245]">{label}<input type="number" min={min} max={max} step={step} value={form[key]} onChange={(e) => update(key, e.target.value)} className={control} /></label>;

  function prepareSpaceQuote() {
    if (!estimate || !validLevels || floorUnavailable || !plan?.shelves.length) return;
    const family = type === "ligeiras" ? 1 : type === "picking" ? 3 : 2;
    const entries = estimate.parts.filter((part) => part.quantity > 0).map((part) => ({ product: budget.produtos.find((product) => product.ref === family && product.produto === part.name && product["preço"] === part.price), quantity: part.quantity }));
    if (entries.some((entry) => !entry.product)) return;
    const items = createQuoteLines(entries, family);
    orderQuoteRef.current = {
      simulatorType: type,
      configuration: {kind: "space", form, type, selected, excludedWalls, removedByPlan},
      preview3d: plan.shelves.map((shelf) => {
        const vertical = ["left", "right", "center"].includes(shelf.wall) || (!shelf.wall && shelf.h > shelf.w);
        const model = models.find(item => item.type === type && Math.abs(item.width - (shelf.runWidth || Math.max(shelf.w, shelf.h))) < .001 && item.height === shelf.height && Math.abs(item.depth - (shelf.depth || Math.min(shelf.w, shelf.h))) < .001 && (!item.material || item.material === form.material));
        return { type, modules: [Math.round((model?.nominalWidth || (shelf.runWidth || Math.max(shelf.w, shelf.h)) - .05) * 1000)], height: Math.round(shelf.height * 1000), depth: Math.round((shelf.depth || Math.min(shelf.w, shelf.h)) * 1000), slots: Number(form.levels), finalLength: Math.round((shelf.runWidth || Math.max(shelf.w, shelf.h)) * 1000), floorType: form.material, position: [shelf.x + shelf.w / 2, 0, shelf.y + shelf.h / 2], rotation: vertical ? Math.PI / 2 : 0 };
      }),
      total: discountedTotal, items, discountPercent: discountRate * 100,
      details: `Planeamento de espaço · ${type} · Sala: ${meters(config.width)} × ${meters(config.length)} m · Espaço entre filas: ${meters(config.aisle)} m · Disposição: ${form.parallelOnly ? "Apenas filas paralelas" : "Livre"} · Altura disponível: ${meters(config.height)} m · Porta: ${walls[form.doorWall]}, ${meters(config.doorWidth)} m de largura, a ${meters(config.doorOffset)} m do canto · ${plan.shelves.length} módulos · ${form.levels} níveis · Tampo: ${type === "picking" ? form.material : type === "racks" ? "Sem tampo" : "Metálico"} · Altura das estantes: ${meters(plan.height)} m · Profundidade: ${meters(config.depth)} m.\n${plan.shelves.map((shelf, index) => `Módulo ${index + 1}: posição (${meters(shelf.x)}; ${meters(shelf.y)}) m, ${meters(shelf.w)} × ${meters(shelf.h)} m`).join("\n")}`,
    };
    return orderQuoteRef.current;
  }
  function orderSpace() { if (prepareSpaceQuote()) setOrderOpen(true); }

  function download() {
    const svg = document.getElementById("space-planner-drawing");
    if (!svg) return;
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "planta-estantes-vasto-imperio.svg"; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section ref={drawingRef} className={embedded ? "min-w-0" : "bg-[#f8f8fa] px-4 py-8 sm:px-8"}>
      <div className="mx-auto max-w-[1800px] pt-20">

        {!embedded && <header className="mb-8 mt-6 max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ea580c]">Configurador · Medidas do espaço</p>
          <h2 className="mt-3 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">Estantes à medida do seu espaço.</h2>
          <p className="mt-4 text-base leading-relaxed text-[#6e6e73]">Indique as medidas e a porta. Compare sugestões de estantes numa planta, com entrada livre e aproveitamento dos cantos.</p>
        </header>}
        <SpacePlannerButton type={type} activeView="space" />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(360px,0.78fr)_minmax(0,1.75fr)]">
          <aside className="site-glass relative z-20 space-y-6 rounded-[30px] border border-[#e5e5e7] bg-white p-5 shadow-[0_12px_40px_rgba(0,0,0,0.05)] sm:p-7 lg:p-8">
            <section><h2 className="text-lg font-semibold tracking-tight">1 · O espaço disponível</h2><p className="mt-1 text-xs leading-relaxed text-[#86868b]">Sala retangular: por exemplo, 4 × 8 m tem paredes de 4, 8, 4 e 8 m. Todas as medidas são em metros.</p><div className="mt-4 grid grid-cols-2 gap-4">{field("width", "Largura (m)", 1, 30)}{field("length", "Comprimento (m)", 1, 30)}{field("height", "Altura até ao teto (m)", 1, 12)}</div></section>
            <section className="border-t border-[#f0f0f2] pt-5"><h2 className="text-lg font-semibold tracking-tight">2 · Onde fica a porta?</h2><div className="mt-3"><SimulatorDropdown label="Parede da porta" value={form.doorWall} onChange={(value) => update("doorWall", value)} options={Object.keys(walls)} format={(value) => walls[value]} /></div><div className="mt-4 grid grid-cols-2 gap-4">{field("doorWidth", "Largura da porta (m)", 0.5, 10)}{field("doorOffset", "Distância ao canto (m)", 0, 30)}</div><p className="mt-2 text-[11px] leading-relaxed text-[#86868b]">Distância desde o canto esquerdo nas paredes horizontais, ou desde o canto superior nas verticais. A zona tracejada reserva 1,5 m livres à frente da porta (ou todo o comprimento disponível, se for inferior). Os cantos podem receber estantes a 90°, mesmo que o acesso a alguns módulos fique condicionado. Os corredores escolhidos são mantidos entre filas centrais.</p></section>
            <section className="border-t border-[#f0f0f2] pt-5"><h2 className="text-lg font-semibold tracking-tight">3 · Como quer arrumar?</h2><div className="mt-3"><SimulatorDropdown label="Tipo de estante" value={type} onChange={changeType} options={["ligeiras", "picking", "racks"]} format={(value) => ({ ligeiras: "Estantes ligeiras", picking: "Estantes de picking", racks: "Racks para paletes" }[value])} /></div><div className="mt-4 grid grid-cols-2 gap-4"><SimulatorDropdown label="Profundidade (m)" value={Number(form.depth)} onChange={(value) => update("depth", String(value))} options={depths} format={(value) => `${meters(value)} m`} />{field("aisle", "Espaço livre entre filas (m)", 0.8, 5)}</div><label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl bg-[#fff7ed] p-4"><input type="checkbox" checked={form.parallelOnly} onChange={(event) => update("parallelOnly", event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#ea580c]" /><span><span className="block text-sm font-semibold">Apenas filas paralelas</span><span className="mt-1 block text-xs leading-relaxed text-[#6e6e73]">Todas as filas na mesma direção, com o espaço livre indicado entre elas. Desligue para permitir cantos e outras disposições.</span></span></label>{form.parallelOnly && <div className="mt-4 space-y-4 rounded-2xl border border-orange-100 p-4"><SimulatorDropdown label="Distribuição das filas" value={form.rowLayout} onChange={(value) => update("rowLayout", value)} options={["auto", "manual"]} format={(value) => value === "manual" ? "Eu escolho o número de filas" : "Sugerir automaticamente"} />{form.rowLayout === "manual" && <><div className="grid grid-cols-2 gap-4">{field("rowCount", "Número total de filas", 2, 100, "1")}<SimulatorDropdown label="Direção das filas" value={form.rowDirection} onChange={(value) => update("rowDirection", value)} options={["length", "width"]} format={(value) => value === "length" ? `Ao longo de ${form.length} m` : `Ao longo de ${form.width} m`} /></div><p className="text-xs leading-relaxed text-[#6e6e73]">Duas filas encostadas às paredes laterais. As restantes ficam no meio, com intervalos iguais usando toda a largura disponível. O espaço livre escolhido é o mínimo permitido. A entrada da porta mantém-se livre.</p></>}</div>}<div className="mt-4 rounded-2xl bg-[#f5f5f7] p-4"><label className="flex cursor-pointer items-center gap-3"><input type="checkbox" checked={form.sameModuleLength} onChange={(event) => update("sameModuleLength", event.target.checked)} className="h-4 w-4 accent-[#ea580c]" /><span className="text-sm font-semibold">{type === "ligeiras" ? "Tampos todos da mesma medida" : "Vigas todas da mesma medida"}</span></label>{form.sameModuleLength ? <div className="mt-4"><SimulatorDropdown label={type === "ligeiras" ? "Comprimento dos tampos (m)" : "Comprimento das vigas (m)"} value={selectedModuleLength} onChange={(value) => update("moduleLength", String(value))} options={moduleLengths} format={(value) => `${meters(value)} m`} /></div> : <p className="mt-2 text-xs leading-relaxed text-[#86868b]">Combinar as medidas disponíveis para aproveitar o espaço.</p>}</div><div className="mt-4"><SimulatorDropdown label="Prioridade da proposta" value={form.optimization} onChange={(value) => update("optimization", value)} options={["economico", "capacidade"]} format={(value) => value === "economico" ? "Mais económico" : "Máximo aproveitamento"} /></div><p className="mt-2 text-[11px] leading-relaxed text-[#86868b]">No modo económico, comparamos o preço das combinações avaliadas, aceitando até 5% menos comprimento de estantes. Os níveis, a altura sugerida e o material são mantidos.</p><div className="mt-4 grid grid-cols-2 gap-4"><SimulatorDropdown label="Níveis por módulo" value={Number(form.levels)} onChange={(value) => update("levels", String(value))} options={Array.from({ length: type === "racks" ? 11 : 10 }, (_, index) => index + (type === "racks" ? 1 : 2))} />{type === "picking" && <SimulatorDropdown label="Tipo de tampo" value={form.material} onChange={(value) => update("material", value)} options={["Aglomerado", "Metálica"]} />}</div><label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl bg-[#fff7ed] p-4"><input type="checkbox" disabled={form.parallelOnly && form.rowLayout === "manual"} checked={form.parallelOnly && form.rowLayout === "manual" ? Number(form.rowCount) > 2 : form.center} onChange={(e) => update("center", e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#ea580c]" /><span><span className="block text-sm font-semibold text-[#1d1d1f]">Aproveitar o espaço central</span><span className="mt-1 block text-xs leading-relaxed text-[#6e6e73]">{form.parallelOnly ? "Acrescentar filas paralelas no centro, separadas pelo espaço livre escolhido." : "Testar filas duplas, costas com costas, mantendo os corredores."}</span></span></label></section>
            <section className="border-t border-[#f0f0f2] pt-5"><h2 className="text-lg font-semibold tracking-tight">4 · Paredes a utilizar</h2><p className="mt-2 text-xs leading-relaxed text-[#86868b]">Desmarque uma parede para retirar todas as estantes dessa parede. Pode voltar a ativá-la.</p><div className="mt-3 grid grid-cols-2 gap-3">{Object.entries(walls).map(([key, label]) => <label key={key} className="flex cursor-pointer items-center gap-2 text-xs text-[#6e6e73]"><input type="checkbox" checked={!excludedWalls.includes(key)} onChange={() => toggleWall(key)} className="h-4 w-4 accent-[#ea580c]" />{label}</label>)}</div></section>
          </aside>
          <div className="min-w-0 space-y-5">
            {result.error ? <div role="status" className="site-glass rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">{result.error}</div> : <>
              <section className="site-section site-glass rounded-[30px] border border-[#e5e5e7] bg-white p-5 shadow-[0_12px_40px_rgba(0,0,0,0.05)] sm:p-7 md:p-9">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-wider text-[#86868b]">Visualização · Planta 2D</p><h2 className="mt-1 text-xl font-semibold tracking-tight">{meters(config.width)} × {meters(config.length)} m</h2></div><button type="button" onClick={download} className="inline-flex items-center gap-2 rounded-full border border-[#e5e5e7] px-4 py-2 text-xs text-[#6e6e73] hover:bg-[#f5f5f7]"><IoDownloadOutline />Guardar planta</button></div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f5f5f7] p-4">
                  <div><p className="text-xs font-semibold text-[#1d1d1f]">{selectedModule ? `Estante ${plan.shelves.indexOf(selectedModule) + 1} selecionada` : "Personalize a sua planta"}</p><p className="mt-1 text-[11px] text-[#6e6e73]">{selectedModule ? `${meters(selectedModule.runWidth)} m de comprimento · ${meters(selectedModule.depth)} m de profundidade` : "Selecione um módulo para ver os detalhes ou removê-lo. As etiquetas mostram o comprimento total das filas; as linhas tracejadas medem os corredores."}</p></div>
                  <div className="flex flex-wrap gap-2">{selectedModule && <button type="button" onClick={removeSelectedShelf} className="rounded-full border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">Remover esta estante</button>}{(removedByPlan[originalPlan.id]?.length > 0 || excludedWalls.length > 0) && <button type="button" onClick={() => { setRemovedByPlan({}); setExcludedWalls([]); setSelectedShelf(null); }} className="rounded-full border border-[#e5e5e7] bg-white px-4 py-2 text-xs font-medium text-[#6e6e73] hover:bg-[#edf3f8]">Repor todas as estantes</button>}</div>
                </div>
                <svg data-order-drawing="true" id="space-planner-drawing" xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W + pad * 2} ${H + pad * 2}`} role="group" aria-label={`Planta de ${meters(config.width)} por ${meters(config.length)} metros com ${plan.shelves.length} módulos de estantes e porta na ${walls[form.doorWall].toLowerCase()}`} className="mx-auto mt-5 max-h-[650px] w-full">
                  <SpacePlannerDrawingDefs />
                  <rect width={W + pad * 2} height={H + pad * 2} fill="white" />
                  <g transform={`translate(${pad},${pad})`}>
                    <rect width={W} height={H} fill="#fafbfc" stroke="#b5bdc6" strokeWidth="3" />
                    {plan.reserved.map((r, i) => <rect key={i} x={r.x * scale} y={r.y * scale} width={r.w * scale} height={r.h * scale} fill="#eaf4ef" fillOpacity="0.65" stroke="#b4d1c3" strokeWidth="0.8" strokeDasharray="5 5" />)}
                    {plan.shelves.map((r, i) => <g key={shelfKey(r)} role="button" tabIndex={0} aria-label={`Selecionar estante ${i + 1}, ${meters(r.runWidth)} metros`} aria-pressed={selectedShelf === shelfKey(r)} onClick={() => setSelectedShelf((old) => old === shelfKey(r) ? null : shelfKey(r))} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedShelf((old) => old === shelfKey(r) ? null : shelfKey(r)); } }} className="cursor-pointer focus:outline-none focus:[&>rect]:stroke-[#ff5500] focus:[&>rect]:stroke-[3px]"><title>{`Módulo ${i + 1}: ${meters(Math.max(r.w, r.h))} × ${meters(Math.min(r.w, r.h))} m · altura ${meters(r.height)} m`}</title><rect x={r.x * scale} y={r.y * scale} width={r.w * scale} height={r.h * scale} fill="transparent" /><SpacePlannerBay sharedStart={sharesStartFrame(r, plan.shelves)} shelf={r} scale={scale} type={type} material={form.material} index={i} selected={selectedShelf === shelfKey(r)} /></g>)}
                    <SpacePlannerDimensions shelves={plan.shelves} scale={scale} />
                    {(() => { const horizontal = ["top", "bottom"].includes(form.doorWall); const x = horizontal ? config.doorOffset * scale : form.doorWall === "left" ? 0 : W; const y = horizontal ? form.doorWall === "top" ? 0 : H : config.doorOffset * scale; return <g><line x1={x} y1={y} x2={horizontal ? x + config.doorWidth * scale : x} y2={horizontal ? y : y + config.doorWidth * scale} stroke="#fafbfd" strokeWidth="9" /><line x1={x} y1={y} x2={horizontal ? x + config.doorWidth * scale : x} y2={horizontal ? y : y + config.doorWidth * scale} stroke="#248865" strokeWidth="4" /><text x={horizontal ? x + config.doorWidth * scale / 2 : x + (form.doorWall === "left" ? -10 : 10)} y={horizontal ? y + (form.doorWall === "top" ? -12 : 23) : y + config.doorWidth * scale / 2} textAnchor={horizontal ? "middle" : form.doorWall === "left" ? "end" : "start"} fontSize="11" fontFamily="Arial, sans-serif" fill="#187653">Porta</text></g>; })()}
                    <text x={W / 2} y="-32" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="14" fill="#536579">{meters(config.width)} m</text><text x="-38" y={H / 2} textAnchor="middle" transform={`rotate(-90 -38 ${H / 2})`} fontFamily="Arial, sans-serif" fontSize="14" fill="#536579">{meters(config.length)} m</text>
                  </g>
                </svg>
                <div className="mt-5 flex flex-wrap gap-4 text-[11px] text-[#6e6e73]"><span className="inline-flex items-center gap-2"><i className="h-2 w-4 rounded-sm bg-[#9cabb6]" />Bastidores e vigas</span><span className="inline-flex items-center gap-2"><i className={`h-2 w-4 rounded-sm ${type === "picking" && form.material === "Aglomerado" ? "bg-[#d5b888]" : "bg-[#dce3e9]"}`} />{type === "racks" ? "Estrutura aberta para paletes" : type === "picking" && form.material === "Aglomerado" ? "Tampo em aglomerado" : "Tampo metálico"}</span><span className="inline-flex items-center gap-2"><i className="h-2 w-4 rounded-sm border border-dashed border-[#8ec5b0] bg-[#e5f4ef]" />Passagem reservada</span></div>
                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#f0f0f2] pt-4 sm:grid-cols-4">{[["Módulos", plan.shelves.length], ["Comprimento de estantes", `${meters(plan.runLength)} m`], ["Altura sugerida", `${meters(plan.height)} m`], ["Área ocupada", `${meters(plan.area)} m²`]].map(([label, value]) => <div key={label}><p className="text-[10px] text-[#86868b]">{label}</p><p className="mt-1 text-lg font-semibold tracking-tight">{value}</p></div>)}</div>
                {plan.cornerAccessRestricted && <p className="mt-4 text-xs leading-relaxed text-[#6e6e73]">Esta proposta aproveita os cantos a 90° e pode limitar o acesso frontal a alguns módulos. Mantém a zona livre de 1,5 m à frente da porta.</p>}
                {plan.shelves.length === 0 && <p role="status" className="mt-4 text-xs text-[#6e6e73]">Retirou todas as estantes desta proposta. Ative uma parede ou escolha “Repor todas as estantes” para recuperar o desenho.</p>}
                {form.center && form.rowLayout !== "manual" && !plan.centralCount && <p className="mt-4 text-xs text-[#6e6e73]">Nesta disposição não cabem filas centrais sem reduzir as passagens escolhidas.</p>}
              </section>
              <section aria-label="Soluções para o espaço"><h2 className="mb-3 text-sm font-semibold text-[#1d1d1f]">Compare as soluções</h2>
              <div className="grid gap-3 md:grid-cols-3">{editablePlans.map((p, index) => <button type="button" key={p.id} aria-pressed={index === selected} onClick={() => { setSelected(index); setSelectedShelf(null); }} className={`site-glass rounded-2xl border p-4 text-left transition focus-visible:outline-2 focus-visible:outline-[#ea580c] ${index === selected ? "border-[#ea580c] bg-[#fff7ed]" : "border-[#e5e5e7] bg-white hover:border-[#fdba74]"}`}><span className="block text-[10px] font-semibold uppercase tracking-wide text-[#ea580c]">{index === 0 ? (form.optimization === "economico" ? "Mais económico" : "Mais comprimento de estantes") : "Alternativa"}</span><span className="mt-2 block text-sm font-semibold">{p.label}{p.centralCount ? " · com centro" : " · junto às paredes"}</span><span className="mt-1 block text-xs text-[#6e6e73]">{p.shelves.length} módulos · {meters(p.runLength)} m de estantes</span><span className="mt-2 block text-sm font-semibold text-[#1d1d1f]">{validLevels ? money((() => { const subtotal = estimateSpacePlan(p, models.filter((m) => m.type === type), Number(form.levels), form.material)?.subtotal || 0; return subtotal * (1 - (!adminMode && type === "picking" ? pickingDiscountRate(subtotal) : 0)); })()) : "—"} <span className="text-[10px] font-normal text-[#86868b]">sem IVA</span></span></button>)}</div>
              </section>
              <section className="site-section site-glass rounded-[30px] border border-[#e5e5e7] bg-white p-5 shadow-[0_12px_40px_rgba(0,0,0,0.05)] sm:p-7">
                <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-wider text-[#ea580c]">Estimativa das estantes</p><h2 className="mt-2 text-4xl font-semibold tracking-[-0.04em] text-(--orange)">{estimate && validLevels ? money(discountedTotal) : "—"}<span className="ml-2 text-xs font-normal text-[#86868b]">sem IVA</span></h2></div></div>
                <p className="mt-3 text-xs leading-relaxed text-[#6e6e73]">{plan.shelves.length} módulos · {form.levels} níveis por módulo{type === "picking" ? ` · Tampo: ${form.material}` : ""}. Os módulos seguidos na mesma fila partilham o bastidor: uma fila de N módulos leva N + 1 bastidores. Inclui os componentes do catálogo, sem transporte ou montagem.</p>
                {discountRate > 0 && validLevels && <p className="mt-2 text-sm font-semibold text-[#0879C0]">Desconto de {discountRate * 100}% aplicado: −{money(estimate.subtotal * discountRate)}</p>}
                {!validLevels && <p role="alert" className="mt-3 text-xs text-amber-800">Escolha um número inteiro de níveis entre {type === "racks" ? 1 : 2} e 11 para calcular o preço.</p>}
                {floorUnavailable && <p role="alert" className="mt-3 text-xs text-amber-800">Aumente a altura dos bastidores ou reduza os níveis para reservar espaço para uma palete carregada no chão.</p>}
                <AddToSimulatorCart getQuote={prepareSpaceQuote} drawingRef={drawingRef} label={`Planeamento ${type === "ligeiras" ? "Estantes ligeiras" : type === "picking" ? "Picking" : "Racks"}`} disabled={!estimate || !validLevels || floorUnavailable || !plan.shelves.length} />
                <button type="button" onClick={orderSpace} disabled={!estimate || !validLevels || floorUnavailable || !plan.shelves.length} className="simulator-pill mt-5 flex w-full cursor-pointer items-center justify-center rounded-full bg-(--orange) px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50">Pedir proposta</button>
                <p className="mt-4 text-xs leading-relaxed text-[#86868b]">Ao valor acresce IVA à taxa legal em vigor. Transporte não incluído. Configuração sujeita a validação técnica.</p>
              </section>
              <section className="site-section site-glass rounded-2xl border border-[#e5e5e7] bg-white p-5"><h2 className="flex items-center gap-2 text-sm font-semibold"><IoGridOutline />Do desenho à configuração</h2><p className="mt-2 text-xs leading-relaxed text-[#6e6e73]">Sugestão geométrica baseada nas medidas do catálogo, com folga adicional para bastidores e 20 cm até ao teto. O comprimento indicado soma as filas; não é uma fila contínua. Os corredores para paletes devem ser validados para o equipamento de movimentação utilizado. Esta planta não valida capacidades de carga e ainda não considera pilares, outras portas ou obstáculos. Confirme acessos, abertura da porta e instalação com a nossa equipa.</p><div className="mt-4 flex flex-wrap gap-3"><button type="button" onClick={onClose} className="rounded-full bg-(--orange) px-5 py-2.5 text-xs font-semibold text-white">Voltar à configuração da fila</button><Link href="/orcamento" className="rounded-full border border-[#e5e5e7] px-5 py-2.5 text-xs font-semibold text-[#343438]">Falar com a equipa sobre este espaço</Link></div><p className="mt-3 text-[11px] text-[#86868b]">Ao encomendar, a planta e os componentes desta disposição seguem anexados ao pedido.</p></section>
            </>}
          </div>
        </div>
      </div>
      <SimulatorOrderModal open={orderOpen} onClose={() => setOrderOpen(false)} total={orderQuoteRef.current?.total || 0} details={orderQuoteRef.current?.details} items={orderQuoteRef.current?.items || []} discountPercent={orderQuoteRef.current?.discountPercent || 0} preview3d={orderQuoteRef.current?.preview3d} drawingRef={drawingRef} />
    </section>
  );
}
