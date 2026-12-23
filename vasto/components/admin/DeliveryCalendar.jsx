"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { IoArrowBackOutline, IoArrowForwardOutline, IoCalendarOutline, IoCallOutline, IoRefreshOutline } from "react-icons/io5";

const monthFormat = new Intl.DateTimeFormat("pt-PT", { month: "long", year: "numeric" });
const shortDate = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", year: "numeric" });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit" }).format(new Date());
const dateObj = (value) => new Date(`${value}T12:00:00`);
const mondayOffset = (date) => (date.getDay() + 6) % 7;

export default function DeliveryCalendar() {
  const router = useRouter();
  const [sales, setSales] = useState([]);
  const [month, setMonth] = useState(today);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/sales", { cache: "no-store" });
      const data = await response.json();
      if (response.status === 401) { router.replace("/admin/login"); return; }
      if (!response.ok) throw new Error(data.error || "Não foi possível carregar as entregas.");
      setSales(data.sales || []);
    } catch (failure) { setError(failure.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  const { year, monthNumber } = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return { year: y, monthNumber: m };
  }, [month]);
  const monthStart = useMemo(() => new Date(year, monthNumber - 1, 1, 12), [year, monthNumber]);
  const days = new Date(year, monthNumber, 0).getDate();
  const offset = mondayOffset(monthStart);
  const scheduled = useMemo(() => sales.filter(sale => sale.status === "confirmada" && sale.deliveryScheduledDate && !sale.orderCancelledAt).sort((a, b) => a.deliveryScheduledDate.localeCompare(b.deliveryScheduledDate) || a.customerName.localeCompare(b.customerName)), [sales]);
  const monthSales = scheduled.filter(sale => sale.deliveryScheduledDate.startsWith(month));
  const byDay = useMemo(() => {
    const map = new Map();
    for (const sale of monthSales) map.set(sale.deliveryScheduledDate, [...(map.get(sale.deliveryScheduledDate) || []), sale]);
    return map;
  }, [monthSales]);
  const cells = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  function move(delta) { const date = new Date(year, monthNumber - 1 + delta, 1, 12); setMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`); }
  function openSale(sale) { router.push(`/admin?orcamento=${encodeURIComponent(sale.id)}`, { scroll: false }); }

  return <main className="mx-auto w-full max-w-[1500px] px-4 py-8 sm:px-7 lg:px-10 lg:py-10">
    <header className="flex flex-wrap items-end justify-between gap-5"><div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#0879c0]">Operação</p><h1 className="mt-2 text-[32px] font-semibold tracking-[-.045em] text-[#1d1d1f] sm:text-[38px]">Agenda de entregas</h1><p className="mt-1 text-sm leading-6 text-[#74777e]">Datas combinadas com os clientes e acesso direto a cada encomenda.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setMonth(today())} className="h-10 rounded-full border border-[#dfe5e9] bg-white px-4 text-xs font-semibold text-[#424b53] hover:bg-[#f5f8fa]">Hoje</button><button type="button" onClick={load} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-full border border-[#dfe5e9] bg-white px-4 text-xs font-semibold text-[#0879c0] hover:bg-[#f5f8fa] disabled:opacity-50"><IoRefreshOutline className={loading ? "animate-spin" : ""} />Atualizar</button></div></header>
    {error && <p role="alert" className="mt-5 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    <section className="mt-7 grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,.7fr)]">
      <div className="overflow-hidden rounded-[24px] border border-[#e5e8ed] bg-white shadow-sm">
        <header className="flex items-center justify-between gap-3 border-b border-[#eff0f2] px-4 py-4 sm:px-6"><button type="button" aria-label="Mês anterior" onClick={() => move(-1)} className="grid h-10 w-10 place-items-center rounded-full border border-[#e5e8ed] text-[#59636d] hover:bg-[#f5f8fa]"><IoArrowBackOutline /></button><div className="text-center"><h2 className="text-lg font-semibold capitalize tracking-tight text-[#1d1d1f]">{monthFormat.format(monthStart)}</h2><p className="mt-1 text-xs text-[#86868b]">{loading ? "A atualizar…" : `${monthSales.length} ${monthSales.length === 1 ? "entrega marcada" : "entregas marcadas"}`}</p></div><button type="button" aria-label="Mês seguinte" onClick={() => move(1)} className="grid h-10 w-10 place-items-center rounded-full border border-[#e5e8ed] text-[#59636d] hover:bg-[#f5f8fa]"><IoArrowForwardOutline /></button></header>
        <div className="grid grid-cols-7 border-b border-[#eff0f2] bg-[#fafbfc]">{["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map(day => <div key={day} className="py-2 text-center text-[10px] font-semibold uppercase tracking-wide text-[#8a8e95]">{day}</div>)}</div>
        <div className="grid grid-cols-7">{cells.map((day, index) => {
          const date = day ? `${month}-${String(day).padStart(2, "0")}` : "";
          const entries = byDay.get(date) || [];
          const isToday = date === new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
          return <div key={`${day || "blank"}-${index}`} className={`min-h-[94px] border-b border-r border-[#f0f1f3] p-1.5 sm:min-h-[120px] sm:p-2 ${day ? "bg-white" : "bg-[#fafbfc]"}`}><span className={`grid h-7 w-7 place-items-center rounded-full text-xs ${isToday ? "bg-[#0879c0] font-bold text-white" : day ? "text-[#555d65]" : "text-transparent"}`}>{day || "·"}</span><div className="mt-1 space-y-1">{entries.slice(0, 2).map(sale => <button key={sale.id} type="button" onClick={() => openSale(sale)} title={`${sale.customerName} · ${sale.quoteNumber ? `Orçamento #${sale.quoteNumber}` : "Encomenda"}`} className="block w-full truncate rounded-md border border-sky-100 bg-sky-50 px-1.5 py-1 text-left text-[9px] font-semibold text-sky-800 hover:bg-sky-100 sm:text-[10px]">{sale.customerName}</button>)}{entries.length > 2 && <button type="button" onClick={() => document.getElementById(`delivery-list-${date}`)?.scrollIntoView({ behavior: "smooth", block: "center" })} className="px-1 text-[9px] font-semibold text-[#0879c0]">+{entries.length - 2} mais</button>}</div></div>;
        })}</div>
      </div>
      <aside className="rounded-[24px] border border-[#e5e8ed] bg-white p-4 shadow-sm sm:p-5"><div className="flex items-center justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#0879c0]">Lista do mês</p><h2 className="mt-1 text-lg font-semibold text-[#1d1d1f]">Entregas marcadas</h2></div><IoCalendarOutline className="text-2xl text-[#8bbddd]" /></div>{!loading && !monthSales.length ? <div className="mt-5 rounded-2xl bg-[#f7f9fb] p-5 text-sm leading-6 text-[#727b83]">Não há datas de entrega marcadas neste mês.<a href="/admin/orcamentos" className="mt-3 block font-semibold text-[#0879c0]">Abrir orçamentos →</a></div> : <ul className="mt-4 divide-y divide-[#eff0f2]">{monthSales.map(sale => <li id={`delivery-list-${sale.deliveryScheduledDate}`} key={sale.id} className="py-3"><button type="button" onClick={() => openSale(sale)} className="w-full rounded-xl p-2 text-left transition hover:bg-[#f7fafc]"><span className="text-[10px] font-semibold uppercase tracking-wide text-[#0879c0]">{shortDate.format(dateObj(sale.deliveryScheduledDate))}</span><strong className="mt-1 block text-sm text-[#262a2e]">{sale.customerName}</strong><span className="mt-1 block text-xs text-[#858b91]">{sale.quoteNumber ? `Orçamento #${sale.quoteNumber}` : "Encomenda"} · {sale.deliveryStatus === "entregue" ? "Entregue" : "Por entregar"}</span>{(sale.orderDetails?.telefone || sale.customerPhone) && <span className="mt-2 block text-[10px] text-[#687783]"><IoCallOutline className="mr-1 inline" />{sale.orderDetails?.telefone || sale.customerPhone}</span>}</button></li>)}</ul>}</aside>
    </section>
    {scheduled.length > 0 && <section className="mt-6 rounded-[20px] border border-[#e5e8ed] bg-white p-4 sm:p-5"><h2 className="text-sm font-semibold text-[#333a40]">Próximas entregas</h2><div className="mt-3 flex flex-wrap gap-2">{scheduled.filter(sale => sale.deliveryScheduledDate >= new Date().toISOString().slice(0, 10)).slice(0, 6).map(sale => <button key={sale.id} type="button" onClick={() => { const date = sale.deliveryScheduledDate.slice(0, 7); setMonth(date); }} className="rounded-full border border-[#dce8f2] bg-[#f5f9fc] px-3 py-2 text-xs font-medium text-[#42627b] hover:bg-[#eaf4fb]">{shortDate.format(dateObj(sale.deliveryScheduledDate))} · {sale.customerName}</button>)}</div></section>}
  </main>;
}
