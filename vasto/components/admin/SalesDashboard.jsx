"use client";
import { pendingProposalReview } from "@/lib/proposal-review-status.mjs";
import { pendingProposalContact } from "@/lib/proposal-contact.mjs";
import ProposalStatus from "./ProposalStatus";
import ProposalLinkControls from "./ProposalLinkControls";
import { commissionBalance } from "@/lib/admin/commission-balance.mjs";
import { salePeriodDate as periodDate } from "@/lib/admin/sale-period.mjs";

import { isMonthComplete } from "@/lib/admin/month-completion.mjs";
import { groupQuotes, sameQuoteCustomer } from "@/lib/admin/quote-groups.mjs";
import { isSaleInactive, lastSaleActivity } from "@/lib/admin/sale-activity.mjs";
import QuoteCombinationDialog from "./QuoteCombinationDialog";
import SaleActions from "./SaleActions";
import CustomerPhoneButton from "./CustomerPhoneButton";
import CustomerNotesButton from "./CustomerNotesButton";
import FollowUpAlerts from "./FollowUpAlerts";
import styles from "./SalesDashboard.module.css";
import { salePdfUrl } from "@/lib/admin/sale-pdf-url.mjs";
import { subscribeSaleUpdates } from "@/lib/admin/sale-updates.mjs";
import DashboardPriorities from "./DashboardPriorities";
import MetricCard from "./MetricCard";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { IoAddOutline, IoAlertCircleOutline, IoArrowUpOutline, IoCheckmarkCircleOutline, IoCloudUploadOutline, IoDocumentTextOutline, IoSearchOutline, IoTimeOutline, IoOpenOutline, IoCloseOutline, IoImagesOutline, IoTrashOutline, IoChevronDownOutline, IoWalletOutline, IoUnlinkOutline } from "react-icons/io5";

const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const currency = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
const compactCurrency = (amount) => {
  const absoluteAmount = Math.abs(amount);
  const divisor = absoluteAmount >= 1_000_000 ? 1_000_000 : absoluteAmount >= 1_000 ? 1_000 : 1;
  const suffix = divisor === 1_000_000 ? " mi" : divisor === 1_000 ? " mil" : "";
  const number = (amount / divisor).toFixed(1).replace(/\.0$/, "").replace(".", ",");
  return `${number}${suffix} €`;
};
const dateLabel = (date) => new Intl.DateTimeFormat("pt-PT", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${date}T12:00:00`));
const todayInLisbon = () => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};

const unresolvedDate = (sale) => {
  const activity = lastSaleActivity(sale);
  if (activity === null) return "";
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(activity)).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};
const unresolvedAge = (date) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return "data desconhecida";
  const [year, month, day] = date.split("-").map(Number);
  const now = todayInLisbon().split("-").map(Number);
  let elapsedMonths = (now[0] - year) * 12 + now[1] - month;
  if (now[2] < day) elapsedMonths -= 1;
  if (elapsedMonths > 0) return `há ${elapsedMonths} ${elapsedMonths === 1 ? "mês" : "meses"}`;
  const days = Math.max(0, Math.floor((Date.parse(`${todayInLisbon()}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000));
  return days === 0 ? "desde hoje" : `há ${days} ${days === 1 ? "dia" : "dias"}`;
};
const sum = (records, field = "subtotal") => records.reduce((value, sale) => value + Math.round(sale[field] * 100), 0) / 100;
const quoteStatus = (sale) => sale.quoteNotSelected ? "nao_selecionado" : sale.status;
const quoteStatuses = [
  { value: "nao_selecionado", label: "Não selecionado", color: "bg-slate-100 text-slate-500" },
  { value: "em_preparacao", label: "Aguarda confirmação", color: "bg-amber-50 text-amber-700" },
  { value: "confirmada", label: "Confirmado pelo cliente", color: "bg-sky-50 text-sky-700" },
];
const paymentStatuses = [
  { value: "por_pagar", label: "Por pagar", color: "bg-amber-50 text-amber-700" },
  { value: "entrada_paga", label: "Entrada paga", color: "bg-sky-50 text-sky-700" },
  { value: "pago", label: "Pago", color: "bg-emerald-50 text-emerald-700" },
];
const deliveryStatuses = [
  { value: "por_entregar", label: "Por entregar", color: "bg-orange-50 text-orange-700" },
  { value: "entregue", label: "Entregue", color: "bg-[#f5f5f7] text-[#424245]" },
];
const statusFor = (options, value) => options.find((item) => item.value === value) || options[0];
const isResolved = (sale) => sale.paymentStatus === "pago" && sale.deliveryStatus === "entregue";

function DashboardDropdown({ label, options, value, onChange, className = "", tone = false, disabled = false }) {
  const id = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const selected = options.find((option) => option.value === value) || options[0];

  function updatePosition() {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.max(rect.width, 184);
    const height = Math.min(240, options.length * 40 + 12);
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const opensAbove = below < height && above > below;
    setPosition({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      width,
      top: opensAbove ? Math.max(8, rect.top - height - 8) : rect.bottom + 8,
      maxHeight: Math.max(100, Math.min(240, opensAbove ? above : below)),
    });
  }

  useEffect(() => {
    if (!open) return undefined;
    updatePosition();
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (open) menuRef.current?.querySelector('[aria-selected="true"]')?.focus();
  }, [open]);

  function moveFocus(event, index) {
    const menuOptions = menuRef.current?.querySelectorAll('[role="option"]');
    if (!menuOptions?.length) return;
    let nextIndex = index;
    if (event.key === "ArrowDown") nextIndex = (index + 1) % menuOptions.length;
    else if (event.key === "ArrowUp") nextIndex = (index - 1 + menuOptions.length) % menuOptions.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = menuOptions.length - 1;
    else return;
    event.preventDefault();
    menuOptions[nextIndex].focus();
  }

  return (
    <div ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-options`}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`group inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border pl-3 pr-3 text-left text-sm outline-none transition-all duration-150 focus-visible:ring-2 focus-visible:ring-sky-600/20 disabled:cursor-not-allowed ${tone ? `${selected.color} border-transparent font-semibold hover:brightness-[0.97] hover:shadow-sm` : "border-[#e5e5e7] bg-white text-[#424245] hover:border-[#cbd5e1] hover:bg-[#f8fafc] hover:shadow-sm"} ${className}`}
      >
        <span className="truncate">{selected.label}</span>
        <IoChevronDownOutline className={`shrink-0 text-sm text-current opacity-65 transition-all group-hover:text-sky-700 group-hover:opacity-100 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && position && typeof document !== "undefined" && createPortal(
        <div
          ref={menuRef}
          id={`${id}-options`}
          role="listbox"
          aria-label={label}
          style={{ position: "fixed", left: position.left, top: position.top, width: position.width, maxHeight: position.maxHeight }}
          className="admin-surface z-[100] overflow-y-auto rounded-2xl border border-[#e8e8ed] bg-white p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.14)]"
        >
          {options.map((option, index) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              tabIndex={option.value === value ? 0 : -1}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
                triggerRef.current?.focus();
              }}
              onKeyDown={(event) => moveFocus(event, index)}
              className={`flex min-h-9 w-full cursor-pointer items-center rounded-xl px-3 text-left text-sm transition-colors ${option.value === value ? "bg-sky-50 font-semibold text-sky-800" : "text-[#424245] hover:bg-[#f5f5f7]"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-600/30`}
            >
              {option.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

export default function SalesDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedQuote = searchParams.get("orcamento");
  const openedNotificationQuote = useRef("");
  const inputRef = useRef(null);
  const imageInputRefs = useRef({});
  const [sales, setSales] = useState([]);
  const [commissionData, setCommissionData] = useState(null);
  const [storage, setStorage] = useState("local");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [changing, setChanging] = useState("");
  const [imagePanel, setImagePanel] = useState("");
  const [uploadingImages, setUploadingImages] = useState("");
  const [imageDropTarget, setImageDropTarget] = useState("");
  const [deletingImage, setDeletingImage] = useState("");
  const [saleToDelete, setSaleToDelete] = useState(null);
  const [deliveryPrompt, setDeliveryPrompt] = useState(null);
  const [deliveryDistances, setDeliveryDistances] = useState({});
  const [confirmationPeriodPrompt, setConfirmationPeriodPrompt] = useState(null);
  const [cancelOrderPrompt, setCancelOrderPrompt] = useState(null);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryMoveChoice, setDeliveryMoveChoice] = useState(null);
  const [deletingSale, setDeletingSale] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [tableDropActive, setTableDropActive] = useState(false);
  const tableDragDepth = useRef(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expandedQuoteGroups, setExpandedQuoteGroups] = useState({});
  const [selectedCustomerId, setSelectedCustomerId] = useState("all");
  const [quoteCombination, setQuoteCombination] = useState(null);
  const dragClickBlockedUntil = useRef(0);
  const [draggedQuoteId, setDraggedQuoteId] = useState("");
  const [quoteDropTarget, setQuoteDropTarget] = useState("");
  const [groupingQuotes, setGroupingQuotes] = useState(false);
  const [salesDetail, setSalesDetail] = useState("");
  const [unresolvedExpanded, setUnresolvedExpanded] = useState(false);
  const unresolvedReminderRef = useRef(null);
  const [year, setYear] = useState(() => new Intl.DateTimeFormat("en", { timeZone: "Europe/Lisbon", year: "numeric" }).format(new Date()));
  const [month, setMonth] = useState("all");
  const [status, setStatus] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [deliveryFilter, setDeliveryFilter] = useState("all");
  const [resolutionFilter, setResolutionFilter] = useState("all");
  const [headerSort, setHeaderSort] = useState({ group: "", value: "all" });
  const [search, setSearch] = useState("");
  const [documentView, setDocumentView] = useState("all");

  useEffect(() => {
    if (!salesDetail) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setSalesDetail("");
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [salesDetail]);

  useEffect(() => {
    if (!unresolvedExpanded) return undefined;
    const closeOutside = (event) => {
      if (!unresolvedReminderRef.current?.contains(event.target)) setUnresolvedExpanded(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setUnresolvedExpanded(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [unresolvedExpanded]);

  async function api(url, options) {
    const response = await fetch(url, { ...options, cache: "no-store" });
    const result = await response.json();
    if (response.status === 401) { router.replace("/admin/login"); router.refresh(); }
    if (!response.ok) throw new Error(result.error || "Não foi possível completar o pedido.");
    return result;
  }

  async function calculateDeliveryDistance(sale) {
    setDeliveryDistances((current) => ({ ...current, [sale.id]: { loading: true } }));
    try {
      const result = await api(`/api/admin/sales/${sale.id}?deliveryDistance=1`);
      setDeliveryDistances((current) => ({ ...current, [sale.id]: { ...result, loading: false } }));
    } catch (distanceError) {
      setDeliveryDistances((current) => ({ ...current, [sale.id]: { loading: false, error: distanceError.message } }));
    }
  }

  useEffect(() => {
    let active = true;
    Promise.allSettled([api("/api/admin/sales"), api("/api/admin/commissions")])
      .then(([salesResult, commissionsResult]) => {
        if (!active) return;
        const failures = [];
        if (salesResult.status === "fulfilled") {
          setSales(salesResult.value.sales);
          setStorage(salesResult.value.storage);
        } else failures.push(salesResult.reason.message);
        if (commissionsResult.status === "fulfilled") setCommissionData(commissionsResult.value);
        else failures.push(`Não foi possível carregar o resumo de comissões: ${commissionsResult.reason.message}`);
        if (failures.length) setError(failures.join("\n"));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const updateEmail = (event) => {
      const sent = new Map((event.detail?.sales || []).map((sale) => [sale.id, sale]));
      setSales((current) => current.map((sale) => sent.has(sale.id) ? { ...sale, emailSentAt: sent.get(sale.id).emailSentAt, emailSentTo: sent.get(sale.id).emailSentTo, quoteFollowUpSentAt: sent.get(sale.id).quoteFollowUpSentAt } : sale));
    };
    window.addEventListener("admin:email-sent", updateEmail);
    return () => window.removeEventListener("admin:email-sent", updateEmail);
  }, []);

  useEffect(() => {
    let active = true;
    const apply = (sale) => {
      if (!active) return;
      setSales(current => current.some(item => item.id === sale.id)
        ? current.map(item => item.id === sale.id ? sale : item)
        : [sale, ...current]);
    };
    const unsubscribe = subscribeSaleUpdates(apply, async (id) => {
      try { apply((await api(`/api/admin/sales/${encodeURIComponent(id)}`)).sale); }
      catch (error) { if (active) setError(error.message); }
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    const addIncoming = (event) => setSales((current) => {
      const existing = new Set(current.map((sale) => sale.id));
      return [...event.detail.filter((sale) => !existing.has(sale.id)), ...current];
    });
    window.addEventListener("admin:new-sales", addIncoming);
    return () => window.removeEventListener("admin:new-sales", addIncoming);
  }, []);

  useEffect(() => {
    if (!requestedQuote) { openedNotificationQuote.current = ""; return; }
    if (loading || openedNotificationQuote.current === requestedQuote) return;
    const sale = sales.find((item) => item.id === requestedQuote);
    if (!sale) return;
    openedNotificationQuote.current = requestedQuote;
    const date = periodDate(sale);
    setYear(date.slice(0, 4)); setMonth(date.slice(5, 7));
    setStatus("all"); setPaymentFilter("all"); setDeliveryFilter("all"); setResolutionFilter("all"); setDocumentView("all"); setSearch("");
    const group = groupQuotes(sales).find((item) => item.sales.some((entry) => entry.id === sale.id));
    if (group) setExpandedQuoteGroups((current) => ({ ...current, [group.id]: true }));
    setImagePanel(sale.id);
    let finished = false;
    const timer = window.setTimeout(() => {
      finished = true;
      document.getElementById(`sale-${sale.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      router.replace("/admin", { scroll: false });
    }, 150);
    return () => { window.clearTimeout(timer); if (!finished) openedNotificationQuote.current = ""; };
  }, [requestedQuote, loading, sales, router]);

  async function importFiles(files) {
    if (uploading || loading || !files?.length) return;
    setUploading(true); setError(""); setNotice("");
    const imported = []; const failures = [];
    try {
      for (const file of Array.from(files)) {
        if (!/\.pdf$/i.test(file.name) || file.size > 6 * 1024 * 1024) { failures.push(`${file.name}: escolha um PDF até 6 MB.`); continue; }
        let uploadPath; let completionStarted = false;
        try {
          if (storage === "cloud") {
            const upload = await api("/api/admin/sales/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ size: file.size }) });
            uploadPath = upload.path;
            const response = await fetch(upload.signedUrl, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: file });
            if (!response.ok) throw new Error("Não foi possível carregar o PDF para o armazenamento.");
            completionStarted = true;
            imported.push((await api("/api/admin/sales/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: upload.path, fileName: file.name }) })).sale);
          } else {
            const payload = new FormData(); payload.append("pdf", file);
            imported.push((await api("/api/admin/sales", { method: "POST", body: payload })).sale);
          }
        } catch (failure) {
          let message = failure.message;
          if (uploadPath && !completionStarted) {
            try { await api("/api/admin/sales/upload", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: uploadPath }) }); }
            catch (cleanupFailure) { message += ` A limpeza do envio temporário também falhou: ${cleanupFailure.message}`; }
          }
          failures.push(`${file.name}: ${message}`);
        }
      }
      if (imported.length) {
        setSales((current) => [...imported, ...current]);
        setYear(imported[0].issuedAt.slice(0, 4)); setMonth("all"); setStatus("all"); setPaymentFilter("all"); setDeliveryFilter("all"); setResolutionFilter("all"); setDocumentView("all"); setSearch("");
        setNotice(`${imported.length === 1 ? "Documento registado" : `${imported.length} documentos registados`} com sucesso. Cliente, data e valores identificados automaticamente.`);
      }
      if (failures.length) setError(failures.join("\n"));
    } finally { setUploading(false); if (inputRef.current) inputRef.current.value = ""; }
  }

  async function changeQuoteGroup(sourceId, targetId) {
    if (groupingQuotes || (targetId && sourceId === targetId)) return;
    setGroupingQuotes(true); setError(""); setDraggedQuoteId(""); setQuoteDropTarget("");
    try {
      const result = await api("/api/admin/sales/groups", {
        method: targetId ? "POST" : "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetId ? { sourceId, targetId } : { id: sourceId }),
      });
      setSales(result.sales);
      setNotice(targetId ? "Orçamentos agrupados. Clique em “versões” para expandir." : "Orçamento separado do grupo.");
    } catch (failure) {
      setError(failure.message);
      try { const result = await api("/api/admin/sales"); setSales(result.sales); } catch { /* Keep the grouping error visible. */ }
    } finally { setGroupingQuotes(false); }
  }

  async function updateWorkflow(sale, update, options = {}) {
    if (update.status && update.status !== "confirmada" && sale.status === "confirmada" && !options.allowDowngrade) {
      setError("");
      setCancelOrderPrompt({ sale, update, notifyCustomer: false });
      return false;
    }
    if (update.deliveryDate) {
      setDeliveryDate(update.deliveryDate);
      setDeliveryMoveChoice(null);
      setDeliveryPrompt(sale);
      return;
    }
    if (update.status === "confirmada" && sale.status !== "confirmada" && !update.saleDate) {
      const currentDate = todayInLisbon();
      const existingDate = periodDate(sale)?.slice(0, 10);
      if (existingDate && existingDate.slice(0, 7) !== currentDate.slice(0, 7)) {
        setError("");
        setConfirmationPeriodPrompt({ sale, update, currentDate, existingDate, selectedMonth: currentDate.slice(0, 7) });
        return;
      }
    }
    setChanging(sale.id); setError("");
    try {
      const result = await api(`/api/admin/sales/${sale.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...update, ...(options.notifyCustomer ? { notifyCustomerOfCancellation: true } : {}) }) });
      setSales((current) => result.sales || current.map((item) => item.id === sale.id ? result.sale : item));
      if (result.cancellationNotice?.status === "sent") setNotice(`Encomenda cancelada. Email de aviso enviado para ${result.cancellationNotice.email}.`);
      else if (result.cancellationNotice?.status === "no_email") setNotice("Encomenda cancelada, mas não foi enviado email: este orçamento não tem um endereço de email registado.");
      else if (result.cancellationNotice?.status === "failed") setNotice("Encomenda cancelada, mas não foi possível enviar o email de aviso.");
      else if (options.allowDowngrade) setNotice("Encomenda cancelada. Não foi enviado email ao cliente.");
      if (result.deliveryNotice?.status === "sent") setNotice(`Data de entrega confirmada. Email enviado para ${result.deliveryNotice.email}.`);
      else if (result.deliveryNotice?.status === "no_email") setNotice("Data guardada, mas não foi enviado email: este orçamento não tem um endereço de email registado.");
      else if (result.deliveryNotice?.status === "failed") setNotice("Data guardada, mas não foi possível enviar o email ao cliente. Verifique a configuração de email.");
      if (update.status === "confirmada" || update.saleDate) {
        const date = periodDate(result.sale || sale);
        setYear(date.slice(0, 4));
        setMonth(date.slice(5, 7));
      }
      return true;
    } catch (failure) { setError(failure.message); return false; }
    finally { setChanging(""); }
  }

  async function confirmOrderCancellation() {
    if (!cancelOrderPrompt || changing) return;
    const { sale, update, notifyCustomer } = cancelOrderPrompt;
    if (await updateWorkflow(sale, update, { allowDowngrade: true, notifyCustomer })) setCancelOrderPrompt(null);
  }

  async function chooseConfirmationPeriod(date) {
    if (!confirmationPeriodPrompt || changing) return;
    const { sale, update } = confirmationPeriodPrompt;
    if (await updateWorkflow(sale, { ...update, saleDate: date })) setConfirmationPeriodPrompt(null);
  }

  async function confirmDelivery() {
    if (!deliveryPrompt || !deliveryDate) return;
    const sale = deliveryPrompt;
    const differentMonth = deliveryDate.slice(0, 7) !== todayInLisbon().slice(0, 7);
    if (differentMonth && deliveryMoveChoice === null) return;
    const override = differentMonth ? (deliveryMoveChoice === 'move' ? deliveryDate : periodDate(sale)) : undefined;
    setChanging(sale.id); setError("");
    try {
      const result = await api(`/api/admin/sales/${sale.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deliveryStatus: "entregue", deliveryDate, ...(override && { periodDateOverride: override }) }),
      });
      setSales((current) => result.sales || current.map((item) => item.id === sale.id ? result.sale : item));

      const target = periodDate(result.sale || { ...sale, deliveryStatus: "entregue", deliveryDate, ...(override && { periodDateOverride: override }) });
      setYear(target.slice(0, 4)); setMonth(target.slice(5, 7));
      setNotice(`Entrega de ${sale.customerName} registada em ${dateLabel(deliveryDate)}.`);
      setDeliveryPrompt(null);
    } catch (failure) { setError(failure.message); }
    finally { setChanging(""); }
  }

  async function addImages(sale, files, input) {
    if (!files?.length || uploadingImages) return;
    setUploadingImages(sale.id);
    setError("");
    setNotice("");
    const failures = [];
    let added = 0;
    try {
      for (const file of Array.from(files)) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024) {
          failures.push(`${file.name}: escolha JPG, PNG ou WebP até 4 MB.`);
          continue;
        }
        try {
          const form = new FormData();
          form.append("image", file);
          const result = await api(`/api/admin/sales/${sale.id}/images`, { method: "POST", body: form });
          setSales((current) => current.map((item) => item.id === sale.id ? { ...item, images: [...(item.images || []), result.image] } : item));
          added++;
        } catch (failure) {
          failures.push(`${file.name}: ${failure.message}`);
        }
      }
      if (added) setNotice(`${added === 1 ? "Imagem adicionada" : `${added} imagens adicionadas`} ao orçamento.`);
      if (failures.length) setError(failures.join("\n"));
    } finally {
      setUploadingImages("");
      if (input) input.value = "";
    }
  }

  async function removeImage(sale, image) {
    setDeletingImage(image.id);
    setError("");
    setNotice("");
    try {
      await api(`/api/admin/sales/${sale.id}/images/${image.id}`, { method: "DELETE" });
      setSales((current) => current.map((item) => item.id === sale.id ? { ...item, images: (item.images || []).filter((entry) => entry.id !== image.id) } : item));
      setNotice("Imagem removida do orçamento.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setDeletingImage("");
    }
  }

  async function removeSale() {
    if (!saleToDelete || deletingSale) return;
    setDeletingSale(true);
    setError("");
    setNotice("");
    try {
      await api(`/api/admin/sales/${saleToDelete.id}`, { method: "DELETE" });
      setSales((current) => current.filter((sale) => sale.id !== saleToDelete.id));
      if (imagePanel === saleToDelete.id) setImagePanel("");
      setNotice(`O orçamento de ${saleToDelete.customerName} e os respetivos anexos foram eliminados.`);
      setSaleToDelete(null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setDeletingSale(false);
    }
  }

  const years = [...new Set([year, String(new Date().getFullYear()), ...sales.map((sale) => periodDate(sale).slice(0, 4))])].sort().reverse();
  const period = sales.filter((sale) => periodDate(sale).startsWith(year) && (month === "all" || periodDate(sale).slice(5, 7) === month));
  const confirmed = period.filter((sale) => sale.status !== "em_preparacao");
  const preparing = period.filter((sale) => sale.status === "em_preparacao" && !sale.quoteNotSelected);
  const searchScope = search.trim() ? sales : period;
  const normalizedSearch = search.trim().toLocaleLowerCase("pt-PT");
  const filteredSales = searchScope.filter((sale) => {
    const matchesQuote = status === "all" || quoteStatus(sale) === status;
    const matchesPayment = paymentFilter === "all" || sale.paymentStatus === paymentFilter;
    const matchesDelivery = deliveryFilter === "all" || sale.deliveryStatus === deliveryFilter;
    const matchesResolution = resolutionFilter === "all" || (resolutionFilter === "resolved" ? isResolved(sale) : !isResolved(sale));
    const matchesSearch = !normalizedSearch || [sale.customerName, sale.nif, sale.fileName, sale.quoteProject, sale.quoteNumber, sale.id, sale.emailSentTo, sale.orderDetails?.email, sale.customerPhone, sale.orderDetails?.telefone].filter(Boolean).join(" ").toLocaleLowerCase("pt-PT").includes(normalizedSearch);
    const matchesView = documentView === "all" || (documentView === "waiting" ? sale.status === "em_preparacao" && !sale.quoteNotSelected : documentView === "orders" ? sale.status === "confirmada" : Boolean(sale.deliveryScheduledDate));
    return matchesQuote && matchesPayment && matchesDelivery && matchesResolution && matchesSearch && matchesView;
  });
  const headerSortGroups = {
    quote: (sale, value) => quoteStatus(sale) === value,
    payment: (sale, value) => sale.paymentStatus === value,
    delivery: (sale, value) => sale.deliveryStatus === value,
    resolution: (sale, value) => value === "resolved" ? isResolved(sale) : !isResolved(sale),
  };
  const visibleSales = [...filteredSales].sort((a, b) => {
    const notSelectedOrder = Number(Boolean(a.quoteNotSelected)) - Number(Boolean(b.quoteNotSelected));
    if (notSelectedOrder) return notSelectedOrder;
    if (headerSort.group && headerSort.value !== "all") {
      const matchesA = headerSortGroups[headerSort.group](a, headerSort.value);
      const matchesB = headerSortGroups[headerSort.group](b, headerSort.value);
      if (matchesA !== matchesB) return matchesA ? -1 : 1;
    }
    return periodDate(b).localeCompare(periodDate(a)) || b.uploadedAt.localeCompare(a.uploadedAt);
  });
  const hasActiveFilters = status !== "all" || paymentFilter !== "all" || deliveryFilter !== "all" || resolutionFilter !== "all" || Boolean(search) || documentView !== "all";
  const yearSales = sales.filter((sale) => sale.status !== "em_preparacao" && periodDate(sale).startsWith(year));
  const monthly = months.map((_, index) => {
    const monthSales = yearSales.filter((sale) => periodDate(sale).slice(5, 7) === String(index + 1).padStart(2, "0"));
    return { subtotal: sum(monthSales), total: sum(monthSales, "total"), complete: !loading && isMonthComplete(monthSales, commissionData?.payments?.[`${year}-${String(index + 1).padStart(2, "0")}`], commissionData?.commissionRate) };
  });
  const averageConfirmed = confirmed.length ? sum(confirmed) / confirmed.length : 0;
  const conversionRate = period.length ? Math.round((confirmed.length / period.length) * 100) : 0;
  const resolvedCount = confirmed.filter(isResolved).length;
  const resolvedRate = period.length ? Math.round((resolvedCount / period.length) * 100) : 0;
  const commissionRows = [];
  const commissionBalances = [];
  if (commissionData) {
    const salesByMonth = new Map();
    confirmed.forEach((sale) => {
      const key = periodDate(sale).slice(0, 7);
      salesByMonth.set(key, [...(salesByMonth.get(key) || []), sale]);
    });
    for (const [key, monthlySales] of salesByMonth) {
      const payment = commissionData.payments?.[key];
      const rate = payment?.commissionRate ?? commissionData.commissionRate;
      const totalCents = Math.round(monthlySales.reduce((amount, sale) => amount + Math.round(sale.subtotal * 100), 0) * rate / 100);
      const balance = commissionBalance(totalCents / 100, payment);
      commissionBalances.push(balance);
      const remainingCents = Math.round(balance.remaining * 100);
      let assignedCents = 0;
      monthlySales.forEach((sale, index) => {
        const cents = index === monthlySales.length - 1
          ? remainingCents - assignedCents
          : Math.min(Math.max(0, remainingCents - assignedCents), totalCents > 0 ? Math.round(Math.round(sale.subtotal * 100) * rate / 100 / totalCents * remainingCents) : 0);
        assignedCents += cents;
        commissionRows.push({ sale, key, rate, cents, paid: balance.remaining === 0 });
      });
    }
  }
  const paidCommission = commissionBalances.reduce((amount, item) => amount + Math.round(item.received * 100), 0) / 100;
  const outstandingCommission = commissionBalances.reduce((amount, item) => amount + Math.round(item.remaining * 100), 0) / 100;
  const unresolvedSales = sales
    .filter((sale) => !sale.quoteNotSelected && !isResolved(sale) && isSaleInactive(sale))
    .sort((a, b) => lastSaleActivity(a) - lastSaleActivity(b));
  const emailGroups = new Map(groupQuotes(sales).flatMap((group) => group.sales.map((sale) => [sale.id, group.sales])));
  const quoteGroups = groupQuotes(visibleSales);
  const groupBySale = new Map(quoteGroups.flatMap((group) => group.sales.map((sale) => [sale.id, group])));
  const customerGroups = [];
  const isGenericCustomer = (name) => ["", "cliente", "cliente final", "sem nome", "sem nome indicado"].includes(String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-PT"));
  for (const quoteGroup of quoteGroups) {
    const firstSale = quoteGroup.sales[0];
    let customerGroup = customerGroups.find((group) => {
      const existing = group.sales[0];
      const existingNif = String(existing.nif || "").replace(/\s+/g, "");
      const currentNif = String(firstSale.nif || "").replace(/\s+/g, "");
      if (/^\d{9}$/.test(existingNif) && /^\d{9}$/.test(currentNif)) return existingNif === currentNif;
      return !isGenericCustomer(existing.customerName) && !isGenericCustomer(firstSale.customerName) && sameQuoteCustomer(existing, firstSale);
    });
    if (!customerGroup) {
      const genericName = isGenericCustomer(firstSale.customerName);
      customerGroup = { id: firstSale.id, title: genericName ? `Cliente · ${firstSale.quoteNumber ? `Orçamento #${firstSale.quoteNumber}` : dateLabel(firstSale.issuedAt)}` : firstSale.customerName, sales: [], quoteGroups: [] };
      customerGroups.push(customerGroup);
    }
    customerGroup.sales.push(...quoteGroup.sales);
    customerGroup.quoteGroups.push(quoteGroup);
  }
  const activeCustomerId = customerGroups.some((group) => group.id === selectedCustomerId) ? selectedCustomerId : "all";
  const displayedCustomerGroups = activeCustomerId === "all" ? customerGroups : customerGroups.filter((group) => group.id === activeCustomerId);


  const max = Math.max(...monthly.map(({ subtotal }) => subtotal), 1);
  const periodLabel = month === "all" ? `Ano ${year}` : `${months[Number(month) - 1]} ${year}`;
  const controls = "h-10 rounded-full border border-[#e5e5e7] bg-white py-2 pl-4 pr-4 text-sm text-[#424245] outline-none transition-colors hover:border-[#c7c7cc] hover:bg-[#fbfbfd] focus:border-sky-600 focus:ring-2 focus:ring-sky-600/10";
  const filterGroups = [
    {
      id: "quote",
      label: "Orçamento",
      value: status,
      onChange: setStatus,
      options: [
        { value: "all", label: "Todos" },
        { value: "em_preparacao", label: "Aguarda confirmação" },
                    { value: "nao_selecionado", label: "Não selecionado" },
        { value: "confirmada", label: "Confirmado" },
      ],
    },
    {
      id: "payment",
      label: "Pagamento",
      value: paymentFilter,
      onChange: setPaymentFilter,
      options: [
        { value: "all", label: "Todos" },
        { value: "por_pagar", label: "Por pagar" },
        { value: "entrada_paga", label: "Entrada paga" },
        { value: "pago", label: "Pago" },
      ],
    },
    {
      id: "delivery",
      label: "Entrega",
      value: deliveryFilter,
      onChange: setDeliveryFilter,
      options: [
        { value: "all", label: "Todos" },
        { value: "por_entregar", label: "Por entregar" },
        { value: "entregue", label: "Entregue" },
      ],
    },
    {
      id: "resolution",
      label: "Resolução",
      value: resolutionFilter,
      onChange: setResolutionFilter,
      options: [
        { value: "all", label: "Todos" },
        { value: "resolved", label: "Resolvidos" },
        { value: "unresolved", label: "Não resolvidos" },
      ],
    },
  ];
  const cycleHeaderSort = (group) => {
    const currentValue = headerSort.group === group.id ? headerSort.value : "all";
    const currentIndex = group.options.findIndex((option) => option.value === currentValue);
    const nextValue = group.options[(currentIndex + 1) % group.options.length].value;
    setHeaderSort(nextValue === "all" ? { group: "", value: "all" } : { group: group.id, value: nextValue });
  };
  const salesDetailRows = (records, { valueForSale = (sale) => currency.format(sale.subtotal), detailForSale = (_, detail) => detail } = {}) => records
    .slice()
    .sort((a, b) => periodDate(b).localeCompare(periodDate(a)) || b.uploadedAt.localeCompare(a.uploadedAt))
    .map((sale) => {
      const articles = sale.orderDetails?.artigos;
      const articleDetail = Array.isArray(articles) && articles.length
        ? articles.map((item) => `${item.produto || "Artigo"} × ${Number(item.unidades) || 0}`).join(", ")
        : "Artigos não discriminados";
      return {
        customer: sale.customerName || "Cliente",
        document: sale.fileName || "Documento",
        date: dateLabel(periodDate(sale)),
        status: `${statusFor(quoteStatuses, quoteStatus(sale)).label} · ${statusFor(paymentStatuses, sale.paymentStatus).label} · ${statusFor(deliveryStatuses, sale.deliveryStatus).label}`,
        value: valueForSale(sale),
        detail: detailForSale(sale, articleDetail),
      };
    });
  const salesDetails = {
    confirmed: {
      title: "Encomendas confirmadas",
      description: `Valor total sem IVA das encomendas confirmadas em ${periodLabel}.`,
      rows: salesDetailRows(confirmed),
      metric: currency.format(sum(confirmed)),
      empty: "Não há encomendas confirmadas neste período.",
    },
    gross: {
      title: "Total confirmado com IVA",
      description: `Composição do total com IVA das ${confirmed.length} encomendas confirmadas em ${periodLabel}.`,
      rows: salesDetailRows(confirmed),
      metric: currency.format(sum(confirmed, "total")),
      empty: "Não há encomendas confirmadas neste período.",
    },
    commissions: {
      title: "Comissões por receber",
      description: `Saldo das comissões após os pagamentos recebidos em ${periodLabel}. Os pagamentos parciais de cada mês são distribuídos proporcionalmente pelas encomendas nesta estimativa.`,
      rows: salesDetailRows(commissionRows.filter((item) => !item.paid).map(({ sale, rate, cents }) => ({
        ...sale,
        commissionBase: sale.subtotal,
        commissionRate: rate,
        commissionValue: cents / 100,
      })), {
        valueForSale: (sale) => currency.format(sale.commissionValue),
        detailForSale: (sale, detail) => `${detail} · Base sem IVA: ${currency.format(sale.commissionBase)} · Comissão do mês: ${sale.commissionRate}%`,
      }),
      metric: currency.format(outstandingCommission),
      empty: "Não há comissões por receber neste período.",
    },
    preparing: {
      title: "Orçamentos a aguardar confirmação",
      description: `Documentos pendentes e respetivos valores em ${periodLabel}.`,
      rows: salesDetailRows(preparing),
      metric: currency.format(sum(preparing)),
      empty: "Não há orçamentos a aguardar resposta neste período.",
    },
    documents: {
      title: "Documentos registados",
      description: `Todos os documentos registados em ${periodLabel}.`,
      rows: salesDetailRows(period),
      metric: String(period.length),
      empty: "Não há documentos neste período.",
    },
    average: {
      title: "Valor médio por encomenda",
      description: `Média de ${currency.format(averageConfirmed)} sem IVA, calculada sobre ${confirmed.length} encomendas confirmadas.`,
      rows: salesDetailRows(confirmed),
      metric: currency.format(averageConfirmed),
      empty: "Não há encomendas confirmadas para calcular a média.",
    },
    conversion: {
      title: "Taxa de conversão",
      description: `${confirmed.length} de ${period.length} documentos confirmados · ${conversionRate}% em ${periodLabel}.`,
      rows: salesDetailRows(period),
      metric: `${conversionRate}%`,
      empty: "Não há documentos neste período.",
    },
    resolved: {
      title: "Encomendas resolvidas",
      description: `${resolvedCount} de ${period.length} documentos pagos e entregues · ${resolvedRate}% em ${periodLabel}.`,
      rows: salesDetailRows(period),
      metric: `${resolvedRate}%`,
      empty: "Não há documentos neste período.",
    },
  };
  return (
    <main className={`${styles.dashboard} min-w-0 px-4 py-8 sm:px-6 lg:px-6 lg:py-10 xl:px-8`}>
        <div className="mx-auto w-full max-w-[1500px]">
          <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#86868b]">Gestão comercial</p><h1 className="mt-2 text-4xl font-semibold tracking-[-0.055em] sm:text-[44px]">Orçamentos</h1><p className="mt-2 text-sm text-[#626268]">Encontre clientes e acompanhe encomendas, pagamentos e entregas.</p></div>
          </header>

          <section aria-label="Encontrar orçamento" className="admin-surface mt-6 rounded-[24px] border border-[#e5e5e7] bg-white p-4 shadow-sm sm:p-5">
            <label className="relative block"><span className="sr-only">Pesquisar em todos os orçamentos</span><IoSearchOutline className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-[#6e6e73]"/><input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") document.getElementById("sales-documents")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} placeholder="Pesquisar cliente, NIF, email, telefone ou nº do orçamento" className="h-12 w-full rounded-xl border border-[#d6dbe2] bg-white pl-11 pr-4 text-sm text-[#1d1d1f] outline-none placeholder:text-[#6e6e73] focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15"/></label>
            <p className="mt-2 text-[11px] text-[#626268]">A pesquisa procura em todos os anos, mesmo que esteja selecionado outro período.</p>
            <div className="mt-4 flex flex-wrap gap-2" aria-label="Atalhos de orçamentos">
              {[
                { id: "all", label: "Todos", count: sales.length },
                { id: "waiting", label: "A aguardar confirmação", count: sales.filter((sale) => sale.status === "em_preparacao" && !sale.quoteNotSelected).length },
                { id: "orders", label: "Encomendas confirmadas", count: sales.filter((sale) => sale.status === "confirmada").length },
                { id: "scheduled", label: "Entrega com data marcada", count: sales.filter((sale) => sale.status === "confirmada" && Boolean(sale.deliveryScheduledDate)).length },
              ].map((item) => <button key={item.id} type="button" aria-pressed={documentView === item.id} onClick={() => { setDocumentView(item.id); setStatus("all"); setPaymentFilter("all"); setDeliveryFilter("all"); setResolutionFilter("all"); setHeaderSort({ group: "", value: "all" }); document.getElementById("sales-documents")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${documentView === item.id ? "border-sky-700 bg-sky-700 text-white" : "border-[#dfe3e8] bg-white text-[#343a40] hover:border-sky-300 hover:bg-sky-50"}`}><span>{item.label}</span><span className={`rounded-full px-2 py-0.5 text-[10px] ${documentView === item.id ? "bg-white/20 text-white" : "bg-[#f0f3f6] text-[#424953]"}`}>{loading ? "—" : item.count}</span></button>)}
            </div>
          </section>

          {quoteCombination && <QuoteCombinationDialog {...quoteCombination} onClose={() => setQuoteCombination(null)} onVersions={changeQuoteGroup} onSaved={(updated, separated) => { setSales(updated); setNotice(separated ? "Orçamentos separados. Os documentos originais foram recuperados." : "Orçamento conjunto criado com o PDF e os desenhos. Pode separar em Ações."); }} />}
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(event) => importFiles(event.target.files)} />
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-lg font-semibold tracking-[-0.025em]">{periodLabel}</h2>
            <div className="flex gap-2">
              <DashboardDropdown
                label="Mês"
                options={[{ value: "all", label: "Todos os meses" }, ...months.map((label, index) => ({ value: String(index + 1).padStart(2, "0"), label }))]}
                value={month}
                onChange={setMonth}
              />
              <DashboardDropdown
                label="Ano"
                options={years.map((value) => ({ value, label: value }))}
                value={year}
                onChange={setYear}
              />
            </div>
          </div>

          {error && <div role="alert" className="mt-5 flex items-start justify-between gap-3 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"><p className="whitespace-pre-line">{error}</p><button type="button" aria-label="Fechar aviso" onClick={() => setError("")} className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full transition hover:bg-red-100"><IoCloseOutline className="text-xl" /></button></div>}
          {notice && <p role="status" className="mt-5 flex items-start gap-2 rounded-2xl bg-[#f5f5f7] p-4 text-sm text-[#424245]"><IoCheckmarkCircleOutline className="shrink-0 text-lg text-emerald-600" />{notice}</p>}

          {cancelOrderPrompt && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !changing) setCancelOrderPrompt(null); }}>
            <section data-admin-dialog="true" role="dialog" aria-modal="true" aria-labelledby="cancel-order-title" aria-describedby="cancel-order-description" className="admin-surface w-full max-w-md rounded-[28px] border border-white/70 bg-white p-6 shadow-[0_24px_80px_rgba(0,0,0,0.18)] sm:p-7">
              <div className="flex items-start justify-between gap-4"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">Alterar estado da encomenda</p><h2 id="cancel-order-title" className="mt-2 text-xl font-semibold tracking-tight">Cancelar encomenda?</h2></div><button type="button" aria-label="Fechar" disabled={Boolean(changing)} onClick={() => setCancelOrderPrompt(null)} className="rounded-full p-2 text-[#86868b] hover:bg-[#f5f5f7] disabled:opacity-50"><IoCloseOutline /></button></div>
              <p id="cancel-order-description" className="mt-3 text-sm leading-relaxed text-[#6e6e73]">A encomenda de <strong className="font-semibold text-[#1d1d1f]">{cancelOrderPrompt.sale.customerName}</strong> deixará de estar confirmada e passará para “{statusFor(quoteStatuses, cancelOrderPrompt.update.status).label}”.</p>
              <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-[#e5e5e7] bg-[#fafafa] p-4 text-sm text-[#424245]"><input type="checkbox" checked={cancelOrderPrompt.notifyCustomer} disabled={Boolean(changing)} onChange={(event) => setCancelOrderPrompt((current) => current ? { ...current, notifyCustomer: event.target.checked } : current)} className="mt-0.5 h-4 w-4 accent-sky-700" /><span><strong className="font-semibold text-[#1d1d1f]">Enviar email ao cliente</strong><span className="mt-1 block text-xs leading-relaxed text-[#6e6e73]">Só será enviado se marcar esta opção.</span></span></label>
              {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" disabled={Boolean(changing)} onClick={() => setCancelOrderPrompt(null)} className="rounded-full border border-[#e5e5e7] px-5 py-3 text-sm font-semibold text-[#424245] hover:bg-[#f5f5f7] disabled:opacity-50">Manter encomenda</button><button type="button" disabled={Boolean(changing)} onClick={confirmOrderCancellation} className="rounded-full bg-rose-700 px-5 py-3 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50">{changing ? "A guardar…" : "Cancelar encomenda"}</button></div>
            </section>
          </div>}

          {!loading && <div className="mt-3 flex flex-wrap items-center gap-2"><FollowUpAlerts onSaved={(updated) => setSales((current) => current.map((item) => item.id === updated.id ? { ...item, customerNotes: updated.customerNotes, updatedAt: updated.updatedAt } : item))} /></div>}

          {!loading && unresolvedSales.length > 0 && (
            <section ref={unresolvedReminderRef} aria-labelledby="unresolved-reminder-heading" className={`relative mt-3 ${unresolvedExpanded ? "z-50" : ""}`}>
              <div className={`flex flex-wrap items-center gap-2 ${unresolvedExpanded ? "mb-2" : ""}`}>
                <button
                  type="button"
                  aria-expanded={unresolvedExpanded}
                  aria-controls="unresolved-reminder-list"
                  onClick={() => setUnresolvedExpanded((expanded) => !expanded)}
                  className={`inline-flex max-w-full cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/30 ${unresolvedExpanded ? "bg-amber-100 text-amber-950" : "bg-amber-50 text-amber-900 hover:bg-amber-100"}`}
                >
                  <IoAlertCircleOutline className="shrink-0 text-base" />
                  <span id="unresolved-reminder-heading" className="truncate text-xs font-semibold">
                    {unresolvedSales.length} por resolver · mais antigo {unresolvedAge(unresolvedDate(unresolvedSales[0]))}
                  </span>
                  <IoChevronDownOutline className={`shrink-0 text-xs transition-transform ${unresolvedExpanded ? "rotate-180" : ""}`} />
                </button>
              </div>
              {unresolvedExpanded && (
                <div id="unresolved-reminder-list" className="absolute left-0 top-full z-50 mt-2 w-[min(560px,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[20px] border border-[#e5e5e7] bg-white shadow-[0_18px_54px_rgba(15,23,42,0.18)]">
                  <div className="flex items-center justify-between gap-3 border-b border-[#f0f0f2] px-4 py-3">
                    <div>
                      <p className="text-xs font-semibold text-[#1d1d1f]">Ainda por resolver</p>
                      <p className="mt-0.5 text-[10px] text-[#86868b]">Ordenado do mais antigo</p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-100">
                      {unresolvedSales.length} {unresolvedSales.length === 1 ? "pendente" : "pendentes"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const oldest = unresolvedSales[0];
                      const date = periodDate(oldest);
                      setYear(date.slice(0, 4));
                      setMonth(date.slice(5, 7));
                      setStatus("all");
                      setPaymentFilter("all");
                      setDeliveryFilter("all");
                      setResolutionFilter("all");
                      setDocumentView("all");
                      setSearch(oldest.fileName || oldest.customerName || "");
                      setHeaderSort({ group: "", value: "all" });
                      setUnresolvedExpanded(false);
                      window.setTimeout(() => document.getElementById("sales-documents")?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
                    }}
                    className="mx-3 mb-2 flex h-8 w-[calc(100%-1.5rem)] cursor-pointer items-center justify-center rounded-full bg-amber-50 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/30"
                  >
                    Rever o documento mais antigo
                  </button>
                  <ul className="divide-y divide-[#f0f0f2]">
                    {unresolvedSales.slice(0, 5).map((sale) => {
                      const date = unresolvedDate(sale);
                      const quote = statusFor(quoteStatuses, quoteStatus(sale)).label;
                      const payment = statusFor(paymentStatuses, sale.paymentStatus).label;
                      const delivery = statusFor(deliveryStatuses, sale.deliveryStatus).label;
                      return (
                        <li key={sale.id}>
                          <button
                            type="button"
                            onClick={() => {
                              const targetDate = periodDate(sale);
                              setYear(targetDate.slice(0, 4));
                              setMonth(targetDate.slice(5, 7));
                              setStatus("all");
                              setPaymentFilter("all");
                              setDeliveryFilter("all");
                              setResolutionFilter("all");
                              setDocumentView("all");
                              setSearch(sale.fileName || sale.customerName || "");
                              setHeaderSort({ group: "", value: "all" });
                              setUnresolvedExpanded(false);
                              window.setTimeout(() => document.getElementById("sales-documents")?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
                            }}
                            className="flex w-full cursor-pointer flex-col gap-2 px-4 py-3 text-left transition hover:bg-[#f8fafc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-600/30 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-[#343438]">{sale.customerName || "Cliente"} <span className="font-normal text-[#86868b]">· {sale.fileName || "Documento"}</span></span>
                              <span className="mt-1.5 flex flex-wrap gap-1">
                                <span className={`rounded-full px-2 py-0.5 text-[9px] font-medium ${sale.status === "em_preparacao" ? "bg-amber-50 text-amber-800" : "bg-sky-50 text-sky-800"}`}>{quote}</span>
                                <span className={`rounded-full px-2 py-0.5 text-[9px] font-medium ${sale.paymentStatus === "pago" ? "bg-emerald-50 text-emerald-800" : "bg-[#f5f5f7] text-[#6e6e73]"}`}>{payment}</span>
                                <span className={`rounded-full px-2 py-0.5 text-[9px] font-medium ${sale.deliveryStatus === "entregue" ? "bg-emerald-50 text-emerald-800" : "bg-[#f5f5f7] text-[#6e6e73]"}`}>{delivery}</span>
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                              <span className="text-[10px] font-medium text-amber-800">{unresolvedAge(date)}</span>
                              <span className="text-xs font-semibold tabular-nums text-[#343438]">{currency.format(sale.total)}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {unresolvedSales.length > 5 && (
                    <p className="border-t border-[#f0f0f2] px-4 py-2 text-[11px] font-medium text-amber-900/75">
                      E mais {unresolvedSales.length - 5} {unresolvedSales.length - 5 === 1 ? "documento por resolver" : "documentos por resolver"}.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          <div className="admin-metrics mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { id: "confirmed", label: "Encomendas confirmadas", value: currency.format(sum(confirmed)), detail: "Valor confirmado · sem IVA", icon: <IoArrowUpOutline />, color: "bg-teal-50 text-teal-700 ring-teal-100" },
              { id: "commissions", label: "Comissões por receber", value: commissionData ? currency.format(outstandingCommission) : "—", detail: commissionData ? `Já recebidas: ${currency.format(paidCommission)} · ${periodLabel}` : "Resumo de comissões indisponível", icon: <IoWalletOutline />, color: "bg-amber-50 text-amber-700 ring-amber-100" },
              { id: "preparing", label: "Aguarda confirmação", value: currency.format(sum(preparing)), detail: `${preparing.length} ${preparing.length === 1 ? "orçamento · sem IVA" : "orçamentos · sem IVA"}`, icon: <IoTimeOutline />, color: "bg-slate-50 text-slate-600 ring-slate-200" },
              { id: "documents", label: "Documentos", value: String(period.length).padStart(2, "0"), detail: "Registados neste período", icon: <IoDocumentTextOutline />, color: "bg-violet-50 text-violet-600 ring-violet-100" },
            ].map((card, index) => (
              <MetricCard key={card.id} label={card.label} value={loading ? "—" : card.value}
                detail={card.detail} icon={card.icon} dark={card.id === "confirmed" || card.id === "commissions"}
                tone={index === 1 ? "orange" : index === 3 ? "blue" : "green"}
                onClick={() => setSalesDetail(card.id)} />
            ))}
          </div>

          <section className="admin-surface mt-6 rounded-[28px] border border-[#e8e8ed] bg-white p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div><h2 className="text-base font-semibold tracking-tight">O ano, mês a mês.</h2><p className="mt-1 text-xs text-[#86868b]">Encomendas confirmadas · por data da venda · {year}</p></div>
              <div className="flex flex-col gap-2 sm:text-right">
                <div><p className="text-[10px] font-medium text-[#86868b]">Total sem IVA</p><p className="text-sm font-semibold tracking-tight text-[#1d1d1f]">{currency.format(sum(yearSales))}</p></div>
                <div><p className="text-[10px] font-medium text-[#86868b]">Total com IVA</p><p className="text-sm font-semibold tracking-tight text-sky-700">{currency.format(sum(yearSales, "total"))}</p></div>
              </div>
            </div>
            <div className="mt-7 grid grid-cols-6 gap-x-2 gap-y-4 sm:grid-cols-12 sm:gap-x-4">
              {monthly.map(({ subtotal, total, complete }, index) => <button type="button" key={index} aria-label={`${months[index]} ${year}: ${currency.format(subtotal)} sem IVA, ${currency.format(total)} com IVA${complete ? ". Mês concluído: encomendas pagas e entregues e comissão paga." : ""}`} title={`${months[index]}: ${currency.format(subtotal)} sem IVA · ${currency.format(total)} com IVA${complete ? ". Mês concluído: encomendas pagas e entregues e comissão paga." : ""}`} onClick={() => setMonth(String(index + 1).padStart(2, "0"))} className="group flex h-[105px] min-w-0 cursor-pointer flex-col items-center justify-end gap-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600">
                <span className={`w-full truncate text-center text-[8px] leading-tight sm:text-[9px] ${month === String(index + 1).padStart(2, "0") ? "font-semibold text-orange-700" : "text-[#86868b]"}`}>{compactCurrency(subtotal)}</span>
                <span className={`relative flex w-full items-center justify-center rounded-t-md transition ${month === String(index + 1).padStart(2, "0") ? "bg-orange-600" : "bg-[#dce5ef] group-hover:bg-[#afc1d4]"}`} style={{ height: `${Math.max(complete ? 24 : 4, subtotal / max * 65)}px` }}>{complete && <span className={styles.monthComplete} aria-hidden="true"><IoCheckmarkCircleOutline /></span>}</span>
                <span className={`text-center text-[9px] sm:text-[11px] ${month === String(index + 1).padStart(2, "0") ? "font-semibold text-orange-700" : "text-[#a1a1a6]"}`}>{months[index].slice(0, 3)}</span>
              </button>)}
            </div>
          </section>

          <DashboardPriorities sales={sales} loading={loading} importing={uploading} onImport={()=>inputRef.current?.click()} onOpen={sale=>router.push(`/admin?orcamento=${sale.id}`,{scroll:false})}/>

          <section
            id="sales-documents"
            className={`${styles.documents} relative mt-6 overflow-hidden rounded-[28px] border bg-white transition-colors ${tableDropActive ? "border-2 border-dashed border-orange-400" : "border-[#e8e8ed]"}`}
            onDragEnter={(event) => {
              event.preventDefault();
              if (uploading || loading || !Array.from(event.dataTransfer.items || []).some((item) => item.kind === "file")) return;
              tableDragDepth.current += 1;
              setTableDropActive(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                tableDragDepth.current = 0;
                setTableDropActive(false);
              }
            }}
            onDrop={(event) => {
              event.preventDefault();
              event.stopPropagation();
              tableDragDepth.current = 0;
              setTableDropActive(false);
              importFiles(Array.from(event.dataTransfer.files));
            }}
          >
            {tableDropActive && (
              <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-white/85 backdrop-blur-[2px]" role="status">
                <div className="admin-surface rounded-2xl border border-orange-200 bg-white px-6 py-5 text-center shadow-lg">
                  <IoCloudUploadOutline className="mx-auto text-3xl text-orange-600" />
                  <p className="mt-2 text-sm font-semibold text-[#1d1d1f]">Largue os PDFs para registar</p>
                  <p className="mt-1 text-xs text-[#86868b]">Orçamentos ou configurações · até 6 MB por PDF</p>
                </div>
              </div>
            )}
            <div className="flex flex-col gap-4 border-b border-[#f0f0f2] p-5 sm:p-7 xl:flex-row xl:items-center xl:justify-between">
              <div className="shrink-0"><h2 className="text-base font-semibold tracking-tight">Resultados</h2><p className="mt-1 text-xs text-[#626268]">{customerGroups.length} clientes · {visibleSales.length} de {search.trim() ? sales.length : period.length} orçamentos · {search.trim() ? "todos os anos" : periodLabel}</p></div>
              <div className="flex flex-wrap items-center justify-end gap-2 xl:flex-nowrap">
                <DashboardDropdown
                  label="Filtrar estado do pagamento"
                  options={[
                    { value: "all", label: "Qualquer pagamento" },
                    { value: "por_pagar", label: "Por pagar" },
                    { value: "entrada_paga", label: "Entrada paga" },
                    { value: "pago", label: "Pago" },
                  ]}
                  value={paymentFilter}
                  onChange={setPaymentFilter}
                  className="xl:w-[148px] xl:max-w-[148px] xl:text-xs"
                />
                <DashboardDropdown
                  label="Filtrar estado da entrega"
                  options={[
                    { value: "all", label: "Qualquer entrega" },
                    { value: "por_entregar", label: "Por entregar" },
                    { value: "entregue", label: "Entregue" },
                  ]}
                  value={deliveryFilter}
                  onChange={setDeliveryFilter}
                  className="xl:w-[148px] xl:max-w-[148px] xl:text-xs"
                />
                  {hasActiveFilters && (
                    <button type="button" onClick={() => { setStatus("all"); setPaymentFilter("all"); setDeliveryFilter("all"); setResolutionFilter("all"); setDocumentView("all"); setSearch(""); }} className="h-10 cursor-pointer rounded-full px-3 text-xs font-semibold text-sky-700 transition hover:bg-sky-50">
                      Limpar filtros
                    </button>
                  )}
              </div>
            </div>

            <p className="border-b border-[#f0f0f2] px-5 py-2 text-[11px] text-[#86868b]">{groupingQuotes ? "A guardar agrupamento…" : "Arraste um orçamento para cima de outro para agrupar. O nome do cliente ou o NIF tem de ser igual."}</p>
            {loading ? <div role="status" className="p-16 text-center text-sm text-[#86868b]">A carregar os seus documentos…</div> : visibleSales.length ? (
              <div className={styles.customerWorkspace}>
                <aside className={styles.customerPicker} aria-label="Filtrar orçamentos por cliente">
                  <p className={styles.customerPickerHeading}>CLIENTES <span>{customerGroups.length}</span></p>
                  <button type="button" aria-pressed={activeCustomerId === "all"} onClick={() => setSelectedCustomerId("all")} className={`${styles.customerPickerItem} ${activeCustomerId === "all" ? styles.customerPickerActive : ""}`}><span>Todos os clientes</span><span>{visibleSales.length}</span></button>
                  {customerGroups.map((group) => <button key={group.id} type="button" aria-pressed={activeCustomerId === group.id} onClick={() => setSelectedCustomerId(group.id)} className={`${styles.customerPickerItem} ${activeCustomerId === group.id ? styles.customerPickerActive : ""}`} title={group.title}><span>{group.title}</span><span>{group.sales.length}</span></button>)}
                </aside>
                <div className="min-w-0 max-w-full">
                {activeCustomerId !== "all" && displayedCustomerGroups[0] && <div className={styles.selectedCustomerHeading}><h3>{displayedCustomerGroups[0].title}</h3><span>{displayedCustomerGroups[0].sales.length} orçamentos</span></div>}
                <table className={`${styles.table} text-left`}>
                  <thead className="bg-[#fbfbfd] text-[10px] font-semibold uppercase tracking-[0.1em] text-[#86868b]">
                    <tr>
                      <th className="w-[17%] px-3 py-4">Cliente / documento</th>
                      <th className="w-[14%] px-2 py-4 text-right">Valores</th>
                      {filterGroups.map((group) => {
                        const headerValue = headerSort.group === group.id ? headerSort.value : "all";
                        const selected = group.options.find((option) => option.value === headerValue) || group.options[0];
                        const active = selected.value !== "all";
                        return (
                          <th key={group.label} className={`px-2 py-1.5 ${group.label === "Orçamento" ? "w-[13%]" : group.label === "Pagamento" ? "w-[11%]" : group.label === "Entrega" ? "w-[18%]" : "w-[9%]"}`}>
                            <button
                              type="button"
                              aria-label={`Ordenar por ${group.label.toLocaleLowerCase("pt-PT")}: ${selected.label}. Clique para alternar a prioridade.`}
                              aria-pressed={active}
                              title={`Clique para mostrar primeiro os registos ${selected.value === "all" ? "" : `com estado "${selected.label}" em `}${group.label.toLocaleLowerCase("pt-PT")}`}
                              onClick={() => cycleHeaderSort(group)}
                              className={`flex min-h-7 w-full cursor-pointer items-center rounded-lg px-2 text-left transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/30 ${active ? "font-semibold text-sky-800" : "text-[#86868b]"}`}
                            >
                              <span>{group.label === "Resolução" ? "Estado" : group.label}</span>
                            </button>
                          </th>
                        );
                      })}
                      <th className="w-[18%] px-3 py-4 text-right">Ações</th>
                    </tr>
                  </thead>
                    {displayedCustomerGroups.map((customerGroup) => <tbody key={`customer-${customerGroup.id}`} className={styles.customerGroup}>
                    {activeCustomerId === "all" && <tr className={styles.customerGroupHeading}><td colSpan={7}>
                      <div className={styles.customerGroupDivider}><span>{customerGroup.title}</span><span>{customerGroup.sales.length} {customerGroup.sales.length === 1 ? "orçamento" : "orçamentos"}</span></div>
                    </td></tr>}
                    {customerGroup.quoteGroups.map((quoteGroup) => <Fragment key={quoteGroup.id}>
                    {quoteGroup.sales.map((sale) => (
                      <Fragment key={sale.id}>
                        {(groupBySale.get(sale.id).sales[0].id === sale.id || (expandedQuoteGroups[groupBySale.get(sale.id).id] === true)) && <>

                        {quoteGroup.sales.length > 1 && quoteGroup.sales[0].id === sale.id && <tr className={`${styles.groupHeading} ${(quoteGroup.sales.some(pendingProposalContact) || quoteGroup.sales.some(pendingProposalReview)) ? styles.contactRequestedGroup : ""}`}><td colSpan={7}>
                          <button type="button" aria-expanded={(expandedQuoteGroups[quoteGroup.id] === true)} onClick={() => setExpandedQuoteGroups((current) => ({ ...current, [quoteGroup.id]: current[quoteGroup.id] !== true }))} className={styles.groupToggle}>
                            <span className={styles.groupIcon}><IoDocumentTextOutline aria-hidden="true" /></span>
                            <span className={styles.groupTitle}><strong>{sale.customerName}</strong><span>{quoteGroup.sales.some(pendingProposalReview) ? "● Adjudicação em análise · " : quoteGroup.sales.some(pendingProposalContact) ? "● Contacto solicitado · " : ""}{quoteGroup.sales.length} versões agrupadas · {(expandedQuoteGroups[quoteGroup.id] === true) ? "Todas visíveis abaixo" : "Só a versão principal está visível"}</span></span>
                            <span className={styles.groupToggleLabel}>{(expandedQuoteGroups[quoteGroup.id] === true) ? "Recolher versões" : `Ver as ${quoteGroup.sales.length} versões`}</span>
                            <IoChevronDownOutline aria-hidden="true" className={`${styles.groupChevron} ${(expandedQuoteGroups[quoteGroup.id] === true) ? styles.groupChevronOpen : ""}`} />
                          </button>
                        </td></tr>}
                        <tr id={`sale-${sale.id}`}
                          onClick={(event) => {
                            if (!event.currentTarget.contains(event.target) || Date.now() < dragClickBlockedUntil.current || event.target.closest("button, input, select, textarea, a, [role='dialog'], [role='listbox'], [role='option']") || window.getSelection()?.toString()) return;
                            setImagePanel((current) => current === sale.id ? "" : sale.id);
                          }}
                          draggable={!groupingQuotes && !changing}
                          onDragStart={(event) => {
                            if (event.target.closest("button, input, select, a")) { event.preventDefault(); return; }
                            event.stopPropagation();
                            event.dataTransfer.setData("application/x-vasto-quote", sale.id);
                            event.dataTransfer.effectAllowed = "move";
                            setDraggedQuoteId(sale.id);
                          }}
                          onDragEnd={() => { dragClickBlockedUntil.current = Date.now() + 300; setDraggedQuoteId(""); setQuoteDropTarget(""); }}
                          onDragOver={(event) => {
                            if (!draggedQuoteId) return;
                            event.preventDefault(); event.stopPropagation();
                            const source = sales.find((item) => item.id === draggedQuoteId);
                            const allowed = source && source.id !== sale.id && sameQuoteCustomer(source, sale);
                            event.dataTransfer.dropEffect = allowed ? "move" : "none";
                            setQuoteDropTarget(allowed ? sale.id : "");
                          }}
                          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setQuoteDropTarget(""); }}
                          onDrop={(event) => {
                            const sourceId = event.dataTransfer.getData("application/x-vasto-quote");
                            if (!sourceId) return;
                            event.preventDefault(); event.stopPropagation();
                            const source = sales.find((item) => item.id === sourceId);
                            if (!source || sourceId === sale.id || !sameQuoteCustomer(source, sale)) { setDraggedQuoteId(""); setQuoteDropTarget(""); return; }
                            setDraggedQuoteId(""); setQuoteDropTarget("");
                            setQuoteCombination({ sourceId, targetId: sale.id });
                          }}
                          style={{ "--quote-accent": sale.quoteNotSelected ? "#94a3b8" : isResolved(sale) ? "#10b981" : sale.status === "confirmada" ? "#1687f8" : "#f05252" }}
                          className={`${styles.quoteRow} ${pendingProposalContact(sale) ? styles.contactRequestedRow : ""} ${pendingProposalReview(sale) ? styles.reviewPendingRow : ""} ${quoteGroup.sales.length > 1 ? styles.versionMember : ""} ${quoteGroup.sales.length > 1 && expandedQuoteGroups[quoteGroup.id] === true ? styles.versionEntering : ""} ${quoteDropTarget === sale.id ? "outline-2 -outline-offset-2 outline-[#0879c0] bg-sky-50 " : ""}cursor-pointer transition ${sale.quoteNotSelected ? "text-slate-500" : ""}`}>
                          <td className="px-3 py-5">
                            <div className={styles.quoteIdentity}><IoDocumentTextOutline aria-hidden="true"/><span>{sale.quoteNumber ? `Orçamento #${sale.quoteNumber}` : "Orçamento"}</span><time>{dateLabel(sale.issuedAt)}</time></div>
                            <div className={styles.customerHeading}>
                              <button type="button" aria-expanded={imagePanel === sale.id} aria-label={`${imagePanel === sale.id ? "Fechar" : "Ver"} PDF e desenhos de ${sale.customerName}`} onClick={() => setImagePanel((current) => current === sale.id ? "" : sale.id)} className={styles.customerName}><span>{sale.customerName}</span><IoChevronDownOutline aria-hidden="true" className={`shrink-0 text-xs text-[#a1a1a6] transition-transform ${imagePanel === sale.id ? "rotate-180" : ""}`} /></button>
                              <CustomerPhoneButton inline sale={sale} />
                              <CustomerNotesButton inline sale={sale} onSaved={(updated) => setSales((current) => current.map((item) => item.id === updated.id ? { ...item, customerNotes: updated.customerNotes, updatedAt: updated.updatedAt } : item))} />

                            </div>
                            {quoteGroup.sales.length > 1 && <span className={styles.versionBadge}>Versão {quoteGroup.sales.indexOf(sale) + 1} de {quoteGroup.sales.length}{sale.quoteNumber ? ` · Orçamento ${sale.quoteNumber}` : ""}</span>}

                            <ProposalStatus sale={sale} onSaved={(updated, related = []) => setSales(current => current.map(item => related.find(row => row.id === item.id) || (item.id === updated.id ? updated : item)))} />
                            {(sale.quoteDetails || sale.orderDetails?.detalhes) && <p className={styles.quoteDescription} title={sale.quoteDetails || sale.orderDetails?.detalhes}>{sale.quoteDetails || sale.orderDetails?.detalhes}</p>}
                            <div className={styles.quoteBadges}>
                              <span className={`${styles.stateBadge} ${sale.emailSentAt ? styles.emailSent : styles.emailUnsent}`}>{sale.emailSentAt ? `Email enviado · ${dateLabel(sale.emailSentAt.slice(0, 10))}` : "Email por enviar"}</span>
                            </div>
                          </td>
                          <td data-label="Valores" className="whitespace-nowrap px-2 py-5 text-right">
                            <p className={styles.quoteAmount}>{currency.format(sale.subtotal)}</p><span className={styles.amountLabel}>Sem IVA</span>
                            <p className="mt-1 text-[10px] text-[#86868b]">c/ IVA {currency.format(sale.total)}</p>
                          </td>
                          <td data-label="Orçamento" className="px-2 py-5">
                            <DashboardDropdown
                              label={`Estado do orçamento de ${sale.customerName}`}
                              options={quoteStatuses}
                              value={quoteStatus(sale)}
                              onChange={(value) => updateWorkflow(sale, { status: value })}
                              className={styles.workflowDropdown}
                              disabled={changing === sale.id}
                              tone
                            />
                          </td>
                          <td data-label="Pagamento" className="px-2 py-5">
                            {sale.status === "confirmada" ? (
                            <DashboardDropdown
                              label={`Estado do pagamento de ${sale.customerName}`}
                              options={paymentStatuses}
                              value={sale.paymentStatus}
                              onChange={(value) => updateWorkflow(sale, { paymentStatus: value })}
                              className={styles.workflowDropdown}
                              disabled={changing === sale.id}
                              tone
                            />
                            ) : <span className={styles.notConfirmed}>Após confirmação</span>}
                          </td>
                          <td data-label="Entrega" className="px-2 py-5">
                            {sale.status === "confirmada" ? (
                            <div className={styles.deliveryFields}>
                              <DashboardDropdown
                                label={`Estado da entrega de ${sale.customerName}`}
                                options={deliveryStatuses}
                                value={sale.deliveryStatus}
                                onChange={(value) => {
                                  if (value === "entregue") {
                                    setDeliveryDate(sale.deliveryDate || todayInLisbon());
                                    setDeliveryMoveChoice(null);
                                    setDeliveryPrompt(sale);
                                  } else updateWorkflow(sale, { deliveryStatus: value });
                                }}
                                className={styles.workflowDropdown}
                                disabled={changing === sale.id}
                                tone
                              />
                              {sale.deliveryStatus !== "entregue" && <label className={styles.scheduledDateField}>
                                <span>Data</span>
                                <input type="date" aria-label={`Data de entrega confirmada de ${sale.customerName}`} title="Data de entrega confirmada" value={sale.deliveryScheduledDate || ""} max="9999-12-31" disabled={changing === sale.id} onChange={(event) => updateWorkflow(sale, { deliveryScheduledDate: event.target.value })} />
                              </label>}
                              {sale.deliveryStatus === "entregue" && (
                                <label className="flex min-w-0 items-center text-[10px] font-medium text-[#6e6e73]">
                                  <input
                                    type="date"
                                    aria-label={`Data de entrega de ${sale.customerName}`}
                                    title="Data de entrega"
                                    value={sale.deliveryDate || ""}
                                    max="9999-12-31"
                                    disabled={changing === sale.id}
                                    onChange={(event) => {
                                      if (event.target.value) updateWorkflow(sale, { deliveryDate: event.target.value });
                                    }}
                                    className="h-10 w-[116px] min-w-0 cursor-pointer rounded-full border border-[#e5e5e7] bg-white px-2 text-[10px] text-[#424245] outline-none transition hover:border-[#cbd5e1] hover:bg-[#f8fafc] focus:border-sky-600 focus:ring-2 focus:ring-sky-600/10 disabled:cursor-not-allowed disabled:opacity-60"
                                  />
                                </label>
                              )}
                            </div>
                            ) : <span className={styles.notConfirmed}>Após confirmação</span>}
                          </td>
                          <td data-label="Estado" className="px-2 py-5">
                            {isResolved(sale) && <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e5e5e7] bg-[#f5f5f7] px-2.5 py-1.5 text-[10px] font-semibold text-[#424245]"><IoCheckmarkCircleOutline className="text-sm text-emerald-600" />Pago e entregue</span>}
                          </td>
                          <td className="px-3 py-4">
                            <SaleActions groupSales={emailGroups.get(sale.id)} onSeparate={() => setQuoteCombination({ separateId: sale.id })} sale={sale} imagesOpen={imagePanel === sale.id} onImages={() => setImagePanel((current) => current === sale.id ? "" : sale.id)} onUngroup={() => changeQuoteGroup(sale.id)} grouping={groupingQuotes} onDelete={() => { setError(""); setSaleToDelete(sale); }} />
                          </td>
                        </tr>
                        {imagePanel === sale.id && (
                          <tr key={`${sale.id}-images`} className={`${styles.expanded} border-t border-[#f0f0f2] bg-[#fbfbfd]`}>
                            <td colSpan={7} className="px-5 py-5 sm:px-6">
                              <p className="mb-4 text-[11px] leading-relaxed text-[#737b85]">{sale.nif ? `NIF ${sale.nif}` : "Sem NIF indicado"} · {sale.source === "simulador" ? "Criado no configurador" : "Documento PDF"} · {sale.entryOrigin === "cliente" || (!sale.entryOrigin && sale.orderDetails) ? "Pedido recebido pelo site" : "Introduzido no admin"}{sale.uploadedAt ? ` · Recebido em ${dateLabel(sale.uploadedAt.slice(0, 10))}` : ""}</p>
                              <ProposalLinkControls sale={sale} />
                              <div
                                onDragEnter={(event) => {
                                  event.preventDefault();
                                  if (!uploadingImages) setImageDropTarget(sale.id);
                                }}
                                onDragOver={(event) => event.preventDefault()}
                                onDragLeave={(event) => {
                                  if (!event.currentTarget.contains(event.relatedTarget)) setImageDropTarget("");
                                }}
                                onDrop={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  tableDragDepth.current = 0;
                                  setTableDropActive(false);
                                  setImageDropTarget("");
                                  if ((sale.images?.length ?? 0) < 10) addImages(sale, event.dataTransfer.files);
                                  else setError("Este registo já atingiu o máximo de 10 imagens.");
                                }}
                                className={`mb-5 rounded-2xl border border-dashed p-4 transition-colors sm:p-5 ${imageDropTarget === sale.id ? "border-sky-500 bg-sky-50" : "border-[#dcdce2] bg-white"}`}
                              >
                                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                                  <div>
                                    <h3 className="text-sm font-semibold text-[#1d1d1f]">Imagens do registo</h3>
                                    <p className="mt-1 text-xs text-[#86868b]">Arraste imagens para aqui ou escolha ficheiros · JPG, PNG ou WebP · até 4 MB por imagem · máximo 10.</p>
                                  </div>
                                  <input
                                    ref={(node) => { imageInputRefs.current[sale.id] = node; }}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    multiple
                                    hidden
                                    onChange={(event) => addImages(sale, event.target.files, event.currentTarget)}
                                  />
                                  <button type="button" disabled={Boolean(uploadingImages) || (sale.images?.length ?? 0) >= 10} onClick={() => imageInputRefs.current[sale.id]?.click()} className="inline-flex h-10 w-fit cursor-pointer items-center gap-2 rounded-full bg-orange-600 px-4 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50">
                                    <IoAddOutline />{uploadingImages === sale.id ? "A carregar…" : "Adicionar imagens"}
                                  </button>
                                </div>
                                {sale.images?.length ? (
                                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                                    {sale.images.map((image) => (
                                      <div key={image.id} className="admin-surface group overflow-hidden rounded-2xl border border-[#e8e8ed] bg-white">
                                        <a href={`/api/admin/sales/${sale.id}/images/${image.id}`} target="_blank" rel="noopener noreferrer" className="block aspect-[4/3] bg-[#f5f5f7]">
                                          <img src={`/api/admin/sales/${sale.id}/images/${image.id}`} alt={image.name} loading="lazy" className="h-full w-full object-contain p-2 transition group-hover:scale-[1.02]" />
                                        </a>
                                        <div className="flex items-center justify-between gap-2 px-3 py-2">
                                          <p className="min-w-0 truncate text-[11px] text-[#6e6e73]" title={image.name}>{image.name}</p>
                                          <a href={`/api/admin/sales/${sale.id}/images/${image.id}?download=1`} download={image.name} className="shrink-0 rounded-full bg-orange-50 px-3 py-1.5 text-[11px] font-semibold text-orange-700 hover:bg-orange-100">Transferir</a>
                                          <button type="button" disabled={deletingImage === image.id} aria-label={`Remover imagem ${image.name}`} onClick={() => removeImage(sale, image)} className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-[#a1a1a6] transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"><IoTrashOutline /></button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="mt-4 rounded-xl bg-[#fbfbfd] px-4 py-5 text-center text-xs text-[#86868b]">Ainda não foram adicionadas imagens. Pode arrastá-las para esta área.</p>
                                )}
                              </div>
                              <section className="admin-surface mb-5 overflow-hidden rounded-2xl border border-[#e8e8ed] bg-white">
                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8e8ed] px-4 py-3"><h3 className="text-sm font-semibold">Orçamento PDF</h3><div className="flex items-center gap-3"><a href={salePdfUrl(sale)} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-[#6e6e73] hover:underline">Abrir</a><a href={salePdfUrl(sale, true)} download className="rounded-full bg-orange-50 px-4 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100">Transferir PDF</a></div></div>
                                <iframe key={salePdfUrl(sale)} src={salePdfUrl(sale)} title={`Orçamento de ${sale.customerName}`} loading="lazy" className="h-[520px] w-full border-0" />
                              </section>
                              {sale.orderDetails && (
                                <section className="admin-surface mb-5 rounded-2xl border border-[#e8e8ed] bg-white p-4 sm:p-5">
                                  <h3 className="text-sm font-semibold text-[#1d1d1f]">Detalhes da encomenda</h3>
                                  <dl className="mt-3 grid gap-x-6 gap-y-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                                    <div><dt className="text-[#86868b]">Email</dt><dd className="mt-0.5 break-all font-medium text-[#424245]">{sale.orderDetails.email || "—"}</dd></div>
                                    <div><dt className="text-[#86868b]">Contacto telefónico</dt><dd className="mt-0.5 font-medium text-[#424245]">{sale.orderDetails.telefone || "—"}</dd></div>
                                    <div><dt className="text-[#86868b]">Montagem</dt><dd className="mt-0.5 font-medium text-[#424245]">{sale.orderDetails.montagem === null ? "Não aplicável" : sale.orderDetails.montagem ? "Sim" : "Não"}</dd></div>
                                    <div><dt className="text-[#86868b]">Morada fiscal</dt><dd className="mt-0.5 font-medium text-[#424245]">{sale.orderDetails.moradaFiscal || "—"}</dd></div>
                                    <div className="sm:col-span-2 lg:col-span-3">
                                      <dt className="text-[#86868b]">Morada de envio</dt>
                                      <dd className="mt-0.5 font-medium text-[#424245]">{sale.orderDetails.moradaEnvio || sale.orderDetails.moradaFiscal || "—"}</dd>
                                      {(sale.orderDetails.moradaEnvio || sale.orderDetails.moradaFiscal) && <div className="mt-2">
                                        <button type="button" disabled={deliveryDistances[sale.id]?.loading} onClick={() => calculateDeliveryDistance(sale)} className="inline-flex h-8 cursor-pointer items-center rounded-full border border-[#d8e6f0] bg-[#f5faff] px-3 text-xs font-semibold text-[#176b9b] transition hover:bg-[#eaf5fc] disabled:cursor-wait disabled:opacity-60">
                                          {deliveryDistances[sale.id]?.loading ? "A calcular distância…" : deliveryDistances[sale.id]?.distanceKm !== undefined ? "Calcular novamente" : "Calcular distância desde a Benedita"}
                                        </button>
                                        {deliveryDistances[sale.id]?.distanceKm !== undefined && <div className={`mt-2 rounded-xl border px-3 py-2 text-xs ${deliveryDistances[sale.id].withinRadius ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                                          <p className="font-semibold">{deliveryDistances[sale.id].withinRadius ? "Entrega gratuita: dentro de 50 km de uma das sedes" : "Fora do raio gratuito de 50 km das duas sedes"}</p>
                                          <p className="mt-1 font-normal">{deliveryDistances[sale.id].distances?.map((base) => `${base.name}: ${base.distanceKm.toLocaleString("pt-PT", { maximumFractionDigits: 1 })} km`).join(" · ")}</p>
                                          <p className="mt-1 break-words font-normal opacity-80">{deliveryDistances[sale.id].locationPrecision === "postal_code" ? "Localização aproximada pelo código postal" : "Localização encontrada"}: {deliveryDistances[sale.id].matchedAddress}</p>
                                          <p className="mt-1 font-normal opacity-80">Estimativa em linha reta desde o centro de cada localidade; a distância por estrada será diferente.</p>
                                        </div>}
                                        {deliveryDistances[sale.id]?.error && <p role="status" className="mt-2 text-xs text-red-600">{deliveryDistances[sale.id].error}</p>}
                                        <p className="mt-1 text-[10px] text-[#86868b]">Ao calcular, a morada é consultada no OpenStreetMap. O resultado não fica guardado.</p>
                                      </div>}
                                    </div>
                                    {sale.orderDetails.observacoes && <div><dt className="text-[#86868b]">Observações</dt><dd className="mt-0.5 whitespace-pre-wrap font-medium text-[#424245]">{sale.orderDetails.observacoes}</dd></div>}
                                  </dl>
                                  {sale.orderDetails.detalhes && <div className="mt-4 border-t border-[#f0f0f2] pt-3"><p className="text-[11px] font-medium text-[#86868b]">Configuração</p><p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#424245]">{sale.orderDetails.detalhes}</p></div>}
                                  {sale.orderDetails.artigos?.length > 0 && (
                                    <div className="mt-4 overflow-x-auto border-t border-[#f0f0f2] pt-3">
                                      <p className="mb-2 text-[11px] font-medium text-[#86868b]">Artigos encomendados</p>
                                      <table className="w-full table-fixed text-left text-xs break-words">
                                        <thead className="text-[10px] uppercase tracking-wide text-[#86868b]"><tr><th className="py-1 pr-3">Ref.</th><th className="py-1 pr-3">Artigo</th><th className="py-1 pr-3 text-right">Qtd.</th><th className="py-1 text-right">Total</th></tr></thead>
                                        <tbody>{sale.orderDetails.artigos.map((item, index) => <tr key={`${item.refCompleta}-${index}`} className="border-t border-[#f0f0f2] text-[#424245]"><td className="py-2 pr-3">{item.refCompleta || "—"}</td><td className="py-2 pr-3">{item.produto || "—"}</td><td className="py-2 pr-3 text-right">{item.unidades}</td><td className="py-2 text-right">{currency.format(item.total)}</td></tr>)}</tbody>
                                      </table>
                                    </div>
                                  )}
                                </section>
                              )}

                            </td>
                          </tr>
                        )}
                        {quoteGroup.sales.length > 1 && (((expandedQuoteGroups[quoteGroup.id] !== true) && quoteGroup.sales[0].id === sale.id) || ((expandedQuoteGroups[quoteGroup.id] === true) && quoteGroup.sales.at(-1).id === sale.id)) && <tr className={styles.groupEnd}><td colSpan={7}><button type="button" className={styles.groupFooterButton} aria-expanded={expandedQuoteGroups[quoteGroup.id] === true} onClick={() => setExpandedQuoteGroups((current) => ({ ...current, [quoteGroup.id]: current[quoteGroup.id] !== true }))}>{expandedQuoteGroups[quoteGroup.id] === true ? `Recolher as versões do grupo` : `Ver as ${quoteGroup.sales.length - 1} versões anteriores`}<IoChevronDownOutline aria-hidden="true" className={expandedQuoteGroups[quoteGroup.id] === true ? styles.groupChevronOpen : ""}/></button></td></tr>}
                        </>}
                      </Fragment>
                    ))}
                    </Fragment>)}
                    </tbody>)}
                </table>
                </div>
              </div>
            ) : <div className="px-6 py-14 text-center"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#f5f5f7] text-2xl text-[#a1a1a6]"><IoDocumentTextOutline /></span><h3 className="mt-4 text-lg font-semibold tracking-tight">{sales.length ? "Ainda sem documentos neste período." : "Tudo começa com o primeiro PDF."}</h3><p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#86868b]">{sales.length ? "Escolha outro mês ou ajuste os filtros para consultar as suas encomendas." : "Importe um orçamento ou uma configuração. Os dados ficam organizados automaticamente."}</p></div>}
          </section>

          <button type="button" disabled={uploading || loading} onClick={() => inputRef.current?.click()} onDragOver={(event) => { event.preventDefault(); if (!uploading && !loading) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); importFiles(Array.from(event.dataTransfer.files)); }} className={`mt-6 flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-full border-2 border-dashed p-7 transition disabled:cursor-wait disabled:opacity-60 sm:flex-row sm:gap-5 ${dragging ? "border-orange-400 bg-orange-50" : "border-[#dcdce2] hover:border-orange-300 hover:bg-orange-50/50"}`}><IoCloudUploadOutline className="text-3xl text-orange-600" /><span className="text-center sm:text-left"><span className="block text-sm font-semibold">{uploading ? "A ler e registar os documentos…" : "Arraste os seus PDFs para aqui."}</span><span className="mt-1 block text-xs text-[#86868b]">Ou clique para escolher · Orçamentos e configurador · Até 6 MB por PDF</span></span></button>
          <p className="mt-5 text-center text-[11px] leading-relaxed text-[#a1a1a6]">As vendas contam no mês de confirmação pelo cliente. Exceção: os orçamentos emitidos antes de setembro de 2026 e já entregues contam no mês da entrega registada. Os orçamentos a aguardar resposta contam no mês de emissão.</p>
        </div>
        {salesDetail && (
          <div
            className="fixed inset-0 z-[55] flex items-center justify-center bg-[#1d1d1f]/35 p-4 backdrop-blur-[2px]"
            onMouseDown={(event) => { if (event.target === event.currentTarget) setSalesDetail(""); }}
          >
            <section
              data-admin-dialog="true" role="dialog"
              aria-modal="true"
              aria-labelledby="sales-detail-title"
              className="admin-surface max-h-[min(85vh,48rem)] w-full max-w-3xl overflow-y-auto rounded-[26px] border border-[#e8e8ed] bg-white shadow-[0_24px_80px_rgba(0,0,0,0.22)]"
            >
              <div className="border-b border-[#e8e8ed] bg-gradient-to-br from-sky-50 via-white to-white px-5 py-5 sm:px-7 sm:py-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-sky-700">Detalhe das vendas · {periodLabel}</p>
                    <h2 id="sales-detail-title" className="mt-1.5 text-xl font-semibold tracking-tight text-[#1d1d1f]">{salesDetails[salesDetail].title}</h2>
                    <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#6e6e73]">{salesDetails[salesDetail].description}</p>
                  </div>
                  <button type="button" aria-label="Fechar detalhe" onClick={() => setSalesDetail("")} className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full border border-[#e5e5e7] bg-white text-[#6e6e73] transition hover:border-[#c8c9cf] hover:bg-[#f5f5f7] hover:text-[#1d1d1f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/30">
                    <IoCloseOutline className="text-xl" />
                  </button>
                </div>
              </div>
              {salesDetails[salesDetail].rows.length ? (
                <div className="p-5 sm:p-7">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#1d1d1f]">Registos incluídos</p>
                      <p className="mt-0.5 text-xs text-[#86868b]">A tabela de vendas continua visível por trás deste detalhe.</p>
                    </div>
                    <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 ring-1 ring-sky-100">
                      {salesDetails[salesDetail].rows.length} {salesDetails[salesDetail].rows.length === 1 ? "registo" : "registos"} · {salesDetails[salesDetail].metric}
                    </span>
                  </div>
                  <div className="overflow-hidden rounded-2xl border border-[#e8e8ed]">
                    <div className="max-h-[min(48vh,25rem)] overflow-auto">
                      <table className="w-full min-w-[700px] text-left text-xs">
                        <thead className="sticky top-0 z-10 bg-[#f7f8fa] text-[10px] font-semibold uppercase tracking-[0.1em] text-[#86868b]">
                          <tr>
                            <th className="px-3 py-3">Cliente / documento</th>
                            <th className="px-3 py-3">Data e estado</th>
                            <th className="px-3 py-3">Artigos</th>
                            <th className="px-3 py-3 text-right">Valor</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f0f0f2]">
                          {salesDetails[salesDetail].rows.map((row, index) => (
                            <tr key={`${row.document}-${index}`} className="align-top transition-colors odd:bg-white even:bg-[#fbfbfd] hover:bg-sky-50/70">
                              <td className="max-w-[16rem] px-3 py-3">
                                <span className="block font-semibold text-[#343438]">{row.customer}</span>
                                <span className="mt-1 block break-words text-[#86868b]">{row.document}</span>
                              </td>
                              <td className="max-w-[15rem] px-3 py-3">
                                <span className="block text-[#424245]">{row.date}</span>
                                <span className="mt-1 block leading-relaxed text-[#86868b]">{row.status}</span>
                              </td>
                              <td className="max-w-[18rem] px-3 py-3 leading-relaxed text-[#6e6e73]">{row.detail}</td>
                              <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-[#1d1d1f]">{row.value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-5 sm:p-7">
                  <div className="rounded-2xl border border-dashed border-[#d9dce3] bg-[#fafbfc] px-5 py-10 text-center">
                    <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-sky-50 text-sky-700"><IoDocumentTextOutline className="text-xl" /></span>
                    <p className="mt-3 text-sm font-semibold text-[#343438]">Sem registos para apresentar</p>
                    <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#86868b]">{salesDetails[salesDetail].empty}</p>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
        {confirmationPeriodPrompt && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
          <section data-admin-dialog="true" role="dialog" aria-modal="true" aria-labelledby="confirmation-period-title" aria-describedby="confirmation-period-description" className="admin-surface w-full max-w-md rounded-[28px] border border-white/70 bg-white p-6 shadow-[0_24px_80px_rgba(0,0,0,0.18)] sm:p-7">
            <div className="flex items-start justify-between gap-4"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700">Confirmado pelo cliente</p><h2 id="confirmation-period-title" className="mt-2 text-xl font-semibold tracking-tight">Em que mês fica a venda?</h2></div><button type="button" aria-label="Cancelar confirmação" disabled={Boolean(changing)} onClick={() => setConfirmationPeriodPrompt(null)} className="cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed rounded-full p-2 text-[#86868b] hover:bg-[#f5f5f7]"><IoCloseOutline /></button></div>
            <p id="confirmation-period-description" className="mt-3 text-sm leading-relaxed text-[#6e6e73]">O orçamento de {confirmationPeriodPrompt.sale.customerName} está em {new Intl.DateTimeFormat("pt-PT", { month: "long", year: "numeric" }).format(new Date(`${confirmationPeriodPrompt.existingDate}T12:00:00`))}. Pode colocar no mês atual, manter no mês do orçamento ou escolher outro mês.</p>
            {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
            <div className="mt-6 flex flex-col gap-3">
              <button type="button" disabled={Boolean(changing)} onClick={() => chooseConfirmationPeriod(confirmationPeriodPrompt.currentDate)} className="cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed rounded-full bg-sky-700 px-5 py-3 text-sm font-semibold text-white enabled:hover:bg-sky-800 disabled:opacity-50">Colocar no mês atual · {new Intl.DateTimeFormat("pt-PT", { month: "long", year: "numeric" }).format(new Date(`${confirmationPeriodPrompt.currentDate}T12:00:00`))}</button>
              <button type="button" disabled={Boolean(changing)} onClick={() => chooseConfirmationPeriod(confirmationPeriodPrompt.existingDate)} className="enabled:hover:bg-[#f5f5f7] enabled:hover:text-[#1d1d1f] cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed rounded-full border border-[#e5e5e7] px-5 py-3 text-sm font-semibold text-[#424245] disabled:opacity-50">Manter no mês do orçamento</button>
              <div className="mt-1 border-t border-[#e5e5e7] pt-4">
                <label htmlFor="confirmation-month" className="mb-2 block text-xs font-medium text-[#6e6e73]">Escolher outro mês e ano</label>
                <input id="confirmation-month" type="month" min="1000-01" max="9999-12" value={confirmationPeriodPrompt.selectedMonth || ""} disabled={Boolean(changing)} onChange={(event) => setConfirmationPeriodPrompt((current) => current ? { ...current, selectedMonth: event.target.value } : current)} className="cursor-pointer transition-colors hover:border-[#a1a1a6] disabled:cursor-not-allowed w-full rounded-xl border border-[#d2d2d7] bg-white px-4 py-3 text-sm outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/10" />
                <button type="button" disabled={Boolean(changing) || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(confirmationPeriodPrompt.selectedMonth || "")} onClick={() => {
                  const { selectedMonth, currentDate, existingDate } = confirmationPeriodPrompt;
                  const date = selectedMonth === currentDate.slice(0, 7) ? currentDate : selectedMonth === existingDate.slice(0, 7) ? existingDate : `${selectedMonth}-01`;
                  chooseConfirmationPeriod(date);
                }} className="cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed mt-3 w-full rounded-full border border-[#e5e5e7] px-5 py-3 text-sm font-semibold text-[#424245] hover:bg-[#f5f5f7] disabled:opacity-50">Confirmar no mês escolhido</button>
              </div>
              <button type="button" disabled={Boolean(changing)} onClick={() => setConfirmationPeriodPrompt(null)} className="enabled:hover:bg-[#f5f5f7] enabled:hover:text-[#1d1d1f] cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed py-2 text-sm text-[#86868b]">Cancelar</button>
            </div>
          </section>
        </div>
      )}
      {deliveryPrompt && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1d1d1f]/35 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !changing) setDeliveryPrompt(null); }}>
            <section data-admin-dialog="true" role="dialog" aria-modal="true" aria-labelledby="delivery-date-title" aria-describedby="delivery-date-description" className="admin-surface w-full max-w-md rounded-[28px] border border-white/70 bg-white p-6 shadow-[0_24px_80px_rgba(0,0,0,0.18)] sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-700">Concluir entrega</p>
                  <h2 id="delivery-date-title" className="mt-2 text-xl font-semibold tracking-tight text-[#1d1d1f]">Qual foi a data da entrega?</h2>
                </div>
                <button type="button" aria-label="Fechar" disabled={Boolean(changing)} onClick={() => setDeliveryPrompt(null)} className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#86868b] transition hover:bg-[#f5f5f7] disabled:opacity-50"><IoCloseOutline className="text-xl" /></button>
              </div>
              <p id="delivery-date-description" className="mt-3 text-sm leading-relaxed text-[#6e6e73]">
                Ao registar a entrega de <strong className="font-semibold text-[#1d1d1f]">{deliveryPrompt.customerName}</strong>, a data da entrega fica guardada. Se escolher outro mês, poderá decidir se o orçamento também muda de mês.
              </p>
              <label className="mt-5 flex flex-col gap-2 text-sm font-medium text-[#424245]">
                Data de entrega
                <input
                  autoFocus
                  required
                  type="date"
                  value={deliveryDate}
                  max="9999-12-31"
                  onChange={(event) => { setDeliveryDate(event.target.value); setDeliveryMoveChoice(null); }}
                  className="h-11 cursor-pointer rounded-full border border-[#e5e5e7] bg-white px-4 text-sm outline-none transition hover:border-[#cbd5e1] hover:bg-[#f8fafc] focus:border-sky-600 focus:ring-2 focus:ring-sky-600/10"
                />
              </label>
              {deliveryDate && deliveryDate.slice(0, 7) !== todayInLisbon().slice(0, 7) && <fieldset className="mt-5 rounded-2xl border border-[#e5e5e7] p-4">
                <legend className="px-1 text-sm font-semibold">Mover o orçamento para o mês da entrega?</legend>
                <p className="mb-3 text-xs leading-relaxed text-[#86868b]">Escolheu uma entrega fora do mês atual. Indique onde deve ficar o orçamento.</p>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl p-2 text-sm transition hover:bg-[#f5f5f7]"><input type="radio" name="delivery-period" checked={deliveryMoveChoice === 'move'} onChange={() => setDeliveryMoveChoice('move')} disabled={Boolean(changing)} className="accent-sky-700" />Sim, colocar em {new Intl.DateTimeFormat('pt-PT', {month:'long', year:'numeric'}).format(new Date(`${deliveryDate}T12:00:00`))}</label>
                <label className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl p-2 text-sm transition hover:bg-[#f5f5f7]"><input type="radio" name="delivery-period" checked={deliveryMoveChoice === 'keep'} onChange={() => setDeliveryMoveChoice('keep')} disabled={Boolean(changing)} className="accent-sky-700" />Não, manter em {new Intl.DateTimeFormat('pt-PT', {month:'long', year:'numeric'}).format(new Date(`${periodDate(deliveryPrompt)}T12:00:00`))}</label>
              </fieldset>}
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" disabled={Boolean(changing)} onClick={() => setDeliveryPrompt(null)} className="h-10 cursor-pointer rounded-full border border-[#e5e5e7] px-5 text-sm font-semibold text-[#424245] transition hover:bg-[#f5f5f7] disabled:opacity-50">Cancelar</button>
                <button type="button" disabled={!deliveryDate || Boolean(changing) || (deliveryDate.slice(0, 7) !== todayInLisbon().slice(0, 7) && deliveryMoveChoice === null)} onClick={confirmDelivery} className="h-10 cursor-pointer rounded-full bg-sky-700 px-5 text-sm font-semibold text-white transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50">{changing ? "A guardar…" : "Guardar entrega"}</button>
              </div>
            </section>
          </div>
        )}
        {saleToDelete && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1d1d1f]/35 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deletingSale) setSaleToDelete(null); }}>
            <section role="alertdialog" aria-modal="true" aria-labelledby="delete-sale-title" aria-describedby="delete-sale-description" className={`${styles.deleteDialog} admin-surface w-full max-w-md rounded-[28px] border border-white/70 bg-white p-6 shadow-[0_24px_80px_rgba(0,0,0,0.18)] sm:p-7`}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-red-600">Ação permanente</p>
                  <h2 id="delete-sale-title" className="mt-2 text-xl font-semibold tracking-tight text-[#1d1d1f]">Eliminar orçamento?</h2>
                </div>
                <button type="button" aria-label="Fechar" disabled={deletingSale} onClick={() => setSaleToDelete(null)} className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#86868b] transition hover:bg-[#f5f5f7] disabled:opacity-50"><IoCloseOutline className="text-xl" /></button>
              </div>
              <p id="delete-sale-description" className="mt-3 text-sm leading-relaxed text-[#6e6e73]">
                O documento de <strong className="font-semibold text-[#1d1d1f]">{saleToDelete.customerName}</strong>, o PDF original e todas as imagens anexadas serão eliminados. Esta ação não pode ser anulada.
              </p>
              {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm leading-relaxed text-red-700">{error}</p>}
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" disabled={deletingSale} onClick={() => setSaleToDelete(null)} className="h-10 cursor-pointer rounded-full border border-[#e5e5e7] px-5 text-sm font-semibold text-[#424245] transition hover:bg-[#f5f5f7] disabled:opacity-50">Cancelar</button>
                <button type="button" disabled={deletingSale} onClick={removeSale} className="h-10 cursor-pointer rounded-full bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-wait disabled:opacity-60">{deletingSale ? "A eliminar…" : "Eliminar orçamento"}</button>
              </div>
            </section>
          </div>
        )}
    </main>
  );
}
