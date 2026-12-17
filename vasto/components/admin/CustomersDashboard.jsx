"use client";

import CustomerMailingButton from "./CustomerMailingButton";
import { useEffect, useMemo, useState } from "react";
import { IoAddOutline, IoArrowBackOutline, IoBusinessOutline, IoCallOutline, IoCheckmarkCircleOutline, IoCloseOutline, IoCreateOutline, IoLocationOutline, IoMailOutline, IoPeopleOutline, IoSearchOutline } from "react-icons/io5";

const empty = { name: "", nif: "", address: "", email: "", phone: "" };
const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
const identity = customer => customer.nif ? `nif:${customer.nif}` : `name:${normalize(customer.name)}`;
const initials = name => String(name || "").trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
const inputClass = "mt-2 h-12 w-full rounded-xl border border-[#e1e4e8] bg-[#fafbfc] px-4 text-sm text-[#1d1d1f] outline-none transition focus:border-[#0879c0] focus:bg-white focus:ring-4 focus:ring-[#0879c0]/10";

export default function CustomersDashboard() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/admin/customers?all=1", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Não foi possível carregar os clientes.");
    setCustomers(data.customers || []);
    return data.customers || [];
  }
  useEffect(() => { load().catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  useEffect(() => {
    if (!edit) return;
    const onKey = event => { if (event.key === "Escape" && !busy) setEdit(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [edit, busy]);

  const filtered = useMemo(() => customers.filter(c => normalize([c.name, c.nif, c.email, c.phone, c.address].join(" ")).includes(normalize(search))), [customers, search]);
  const openEdit = customer => { setError(""); setEdit(customer ? { ...customer, originalKey: customer.originalKey || identity(customer) } : { ...empty }); };
  async function save(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(edit) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível guardar a ficha.");
      const updated = await load();
      setSelected(updated.find(customer => customer.id === data.customer.id) || data.customer);
      setEdit(null);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-[1500px] px-4 py-8 sm:px-7 lg:px-10 lg:py-10 [&_button:enabled]:cursor-pointer">
    <header className="flex flex-wrap items-end justify-between gap-5"><div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#0879c0]">Relações comerciais</p><h1 className="mt-2 text-[32px] font-semibold tracking-[-.045em] text-[#1d1d1f] sm:text-[38px]">Clientes</h1><p className="mt-1 text-sm leading-6 text-[#74777e]">Os seus contactos, organizados num só lugar.</p></div><div className="flex flex-wrap gap-3"><CustomerMailingButton customers={customers} loading={loading} /><button type="button" onClick={() => openEdit(null)} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0879c0] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0668a4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0879c0]"><IoAddOutline className="text-lg" /> Novo cliente</button></div></header>

    {error && !edit && <p role="alert" className="mt-5 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
    <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(350px,.95fr)] lg:items-start">
      <section aria-label="Lista de clientes" className={`${selected ? "hidden lg:block" : "block"} overflow-hidden rounded-[26px] border border-[#e7e9ed] bg-white shadow-[0_8px_30px_rgba(27,39,51,.035)]`}>
        <div className="border-b border-[#eff0f2] p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold tracking-[-.02em] text-[#1d1d1f]">A sua carteira</h2><p className="mt-1 text-xs text-[#8a8e95]">{loading ? "A carregar…" : `${customers.length} ${customers.length === 1 ? "cliente" : "clientes"}`}</p></div><span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#eef6fb] text-lg text-[#0879c0]"><IoPeopleOutline /></span></div><label className="relative mt-5 block"><IoSearchOutline className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-[#9ba0a7]" /><span className="sr-only">Pesquisar clientes</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Pesquisar por nome, NIF ou contacto" className="h-12 w-full rounded-2xl border border-[#eceef1] bg-[#f7f8fa] pl-11 pr-4 text-sm outline-none transition focus:border-[#0879c0] focus:bg-white focus:ring-4 focus:ring-[#0879c0]/10" /></label></div>
        {loading ? <p className="px-6 py-12 text-center text-sm text-[#92969d]">A carregar clientes…</p> : filtered.length === 0 ? <div className="px-6 py-14 text-center"><IoSearchOutline className="mx-auto text-2xl text-[#b8bec5]" /><p className="mt-3 text-sm font-medium text-[#555b63]">{search ? "Nenhum cliente encontrado" : "Ainda não existem clientes"}</p><p className="mt-1 text-xs leading-5 text-[#969ba2]">{search ? "Experimente outro nome, NIF ou contacto." : "Adicione uma ficha para começar."}</p></div> : <ul className="max-h-[690px] divide-y divide-[#f1f2f4] overflow-y-auto">{filtered.map((customer, index) => <li key={customer.id || identity(customer) + index}><button type="button" onClick={() => setSelected(customer)} aria-pressed={selected && (customer.id ? customer.id === selected.id : identity(customer) === identity(selected)) || false} className="flex w-full items-center gap-3 px-5 py-4 text-left transition hover:bg-[#f8fafc] aria-pressed:bg-[#f0f7fc] sm:px-6"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#eef3f6] text-xs font-semibold tracking-wide text-[#527287]">{initials(customer.name)}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-[#282b2f]">{customer.name}</span><span className="mt-1 block truncate text-xs text-[#92969d]">{customer.nif ? `NIF ${customer.nif}` : "NIF não indicado"}{customer.email ? ` · ${customer.email}` : customer.phone ? ` · ${customer.phone}` : ""}</span></span><span className="text-lg text-[#b7c0c8]" aria-hidden="true">›</span></button></li>)}</ul>}
      </section>

      <section aria-label="Ficha do cliente" className={`${selected ? "block" : "hidden lg:block"} overflow-hidden rounded-[26px] border border-[#e7e9ed] bg-white shadow-[0_8px_30px_rgba(27,39,51,.035)]`}>
        {selected ? <><div className="border-b border-[#eff0f2] px-6 pb-6 pt-5 sm:px-7"><button type="button" onClick={() => setSelected(null)} className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-[#0879c0] lg:hidden"><IoArrowBackOutline /> Voltar aos clientes</button><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex min-w-0 items-center gap-4"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-[20px] bg-[#eaf4fb] text-base font-semibold text-[#0879c0]">{initials(selected.name)}</span><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#9a9fa6]">Ficha de cliente</p><h2 className="mt-1 break-words text-xl font-semibold tracking-[-.035em] text-[#1d1d1f]">{selected.name}</h2></div></div><button type="button" onClick={() => openEdit(selected)} className="inline-flex h-10 items-center gap-2 rounded-full border border-[#dfe5e9] px-4 text-xs font-semibold text-[#424b53] transition hover:bg-[#f5f8fa]"><IoCreateOutline className="text-base" /> Editar ficha</button></div></div>
          <div className="p-6 sm:p-7"><div className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-[#0879c0]" /><h3 className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#91979e]">Dados do cliente</h3></div><dl className="mt-3 divide-y divide-[#f0f1f3]"><Detail icon={IoBusinessOutline} label="NIF" value={selected.nif} /><Detail icon={IoMailOutline} label="Email" value={selected.email} /><Detail icon={IoCallOutline} label="Telefone" value={selected.phone} /><Detail icon={IoLocationOutline} label="Morada" value={selected.address} /></dl><div className="mt-6 flex items-start gap-3 rounded-2xl bg-[#f3f8fb] p-4 text-xs leading-5 text-[#627a89]"><IoCheckmarkCircleOutline className="mt-0.5 shrink-0 text-base text-[#0879c0]" /><p>Estes dados podem ser usados ao selecionar o cliente num novo orçamento.</p></div></div></> : <div className="flex min-h-[420px] flex-col items-center justify-center px-8 text-center"><span className="grid h-16 w-16 place-items-center rounded-[22px] bg-[#f1f6f9] text-2xl text-[#8ca9ba]"><IoPeopleOutline /></span><h2 className="mt-5 text-base font-semibold text-[#353a40]">Selecione um cliente</h2><p className="mt-2 max-w-[260px] text-sm leading-6 text-[#999fa6]">Escolha um nome da lista para consultar e atualizar a respetiva ficha.</p></div>}
      </section>
    </div>

    {edit && <div className="fixed inset-0 z-[150] flex items-end justify-center bg-[#142433]/40 p-0 backdrop-blur-sm sm:items-center sm:p-5" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setEdit(null); }}><form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="customer-form-title" className="max-h-[92dvh] w-full max-w-[600px] overflow-y-auto rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]"><header className="flex items-start justify-between gap-4 border-b border-[#eff0f2] px-6 py-5 sm:px-8"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#0879c0]">Dados do cliente</p><h2 id="customer-form-title" className="mt-1 text-xl font-semibold tracking-[-.035em]">{edit.id || edit.originalKey ? "Editar ficha" : "Novo cliente"}</h2><p className="mt-1 text-xs leading-5 text-[#91979e]">Preencha os dados disponíveis. Apenas o nome é obrigatório.</p></div><button type="button" onClick={() => setEdit(null)} disabled={busy} aria-label="Fechar" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f5f6f7] text-lg text-[#6e7379]"><IoCloseOutline /></button></header>
      <div className="grid gap-4 px-6 py-6 sm:grid-cols-2 sm:px-8">{[["name", "Nome ou empresa", "Nome do cliente"], ["nif", "NIF", "9 dígitos"], ["email", "Email", "nome@empresa.pt"], ["phone", "Telefone", "+351"], ["address", "Morada", "Rua, código postal e localidade"]].map(([field, label, placeholder]) => <label key={field} className={`text-xs font-semibold text-[#646b72] ${field === "name" || field === "address" ? "sm:col-span-2" : ""}`}>{label}{field === "name" && <span className="ml-1 text-[#0879c0]">*</span>}<input autoFocus={field === "name"} required={field === "name"} type={field === "email" ? "email" : "text"} inputMode={field === "nif" ? "numeric" : field === "phone" ? "tel" : undefined} maxLength={field === "nif" ? 9 : undefined} value={edit[field] || ""} onChange={event => setEdit({ ...edit, [field]: field === "nif" ? event.target.value.replace(/\D/g, "") : event.target.value })} placeholder={placeholder} className={inputClass} /></label>)}</div>
      {error && <p role="alert" className="mx-6 mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 sm:mx-8">{error}</p>}<footer className="flex items-center justify-end gap-3 border-t border-[#eff0f2] px-6 py-5 sm:px-8"><button type="button" disabled={busy} onClick={() => setEdit(null)} className="rounded-full px-5 py-3 text-sm font-medium text-[#6e7379] hover:bg-[#f5f6f7]">Cancelar</button><button disabled={busy} className="rounded-full bg-[#0879c0] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0668a4] disabled:opacity-50">{busy ? "A guardar…" : "Guardar ficha"}</button></footer></form></div>}
  </main>;
}

function Detail({ icon: Icon, label, value }) {
  return <div className="flex items-start gap-3 py-4"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f5f7f9] text-base text-[#8094a1]"><Icon /></span><div className="min-w-0 flex-1"><dt className="text-[11px] font-medium text-[#9a9fa6]">{label}</dt><dd className={`mt-1 break-words text-sm ${value ? "font-medium text-[#34393e]" : "text-[#b2b7bc]"}`}>{value || "Não indicado"}</dd></div></div>;
}
