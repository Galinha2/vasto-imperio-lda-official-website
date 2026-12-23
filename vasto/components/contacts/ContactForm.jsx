"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Spinner from "../loadings/Spinner";
import contentpt from "@/assets/contentpt.json";
import contenten from "@/assets/contenten.json";
import { useLanguage } from "../header/LanguageContext";
import { FiChevronDown, FiUpload } from "react-icons/fi";

export default function ContactForm() {
  const { language } = useLanguage();
  const content = language === "pt" ? contentpt : contenten;
  const item = content.orcamento;
  const contactReasons = language === "pt"
    ? ["Informações sobre produtos", "Pedido de orçamento", "Acompanhar orçamento ou encomenda", "Entrega ou montagem", "Outro assunto"]
    : ["Product information", "Quote request", "Quote or order follow-up", "Delivery or assembly", "Other"];

  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState("");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [topicOpen, setTopicOpen] = useState(false);
  const [formDataState, setFormDataState] = useState({
    name: "",
    phone: "",
    email: "",
    body: "",
    topic: "",
    reference: "",
  });
  const [mounted, setMounted] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  function handleInputChange(e) {
    const { name, value } = e.target;
    setFormDataState((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit() {
    // Validação de campos obrigatórios
    const { name, email, body, topic } = formDataState;
    if (!name.trim() || !email.trim() || !body.trim() || !topic) {
      setFormError(language === "pt" ? "Preencha o nome, email, motivo do contacto e mensagem." : "Please add your name, email, contact reason and message.");
      return;
    } else {
      setFormError("");
    }

    if (files.length > 3) {
      alert("Apenas é permitido até três ficheiros (imagem ou PDF).");
      return;
    }
    if (files.reduce((sum, file) => sum + file.size, 0) > 3 * 1024 * 1024) {
      setFileError(language === "pt" ? "Os anexos não podem exceder 3 MB no total." : "Attachments must not exceed 3 MB in total.");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("name", formDataState.name);
      formData.append("phone", formDataState.phone);
      formData.append("email", formDataState.email);
      formData.append("body", formDataState.body);
      formData.append("topic", formDataState.topic);
      formData.append("reference", formDataState.reference);
      files.forEach((file) => {
        // Todos os ficheiros enviados com o mesmo nome 'attachment'
        formData.append("attachment", file);
      });

      const response = await fetch("/api/orcamento", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        router.replace("/sucesso?enviado=true&tipo=contacto");
      } else {
        const data = await response.json();
        console.error("Erro do backend:", data);
        alert("Erro ao enviar o formulário. Por favor, tente novamente.");
        setIsSubmitting(false);
      }
    } catch (error) {
      console.error("Erro no envio:", error);
      alert("Erro ao enviar o formulário. Por favor, tente novamente.");
      setIsSubmitting(false);
    }
  }

  if (!mounted) return null;
  return (
    <section className="relative mx-auto flex w-full max-w-[1120px] flex-col items-center px-5 pb-16 pt-3 sm:px-8 sm:pb-20 sm:pt-5 lg:pb-24">
      {isSubmitting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/75 backdrop-blur-sm">
          <div className="site-glass flex flex-col items-center justify-center gap-5 rounded-[28px] border border-[#e5e5e7] bg-white px-10 py-8 shadow-xl">
            <Spinner />
            <p className="text-base font-semibold text-[#1d1d1f]">{item.send}</p>
          </div>
        </div>
      )}
      <header className="mx-auto mb-9 max-w-3xl text-center sm:mb-12">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-(--orange)">{language === "pt" ? "Apoio ao cliente · Contacto direto" : "Customer support · Direct contact"}</p>
          <h2 className="mt-5 text-4xl font-semibold leading-[1.04] tracking-[-0.055em] text-[#1d1d1f] sm:text-5xl lg:text-6xl">{item.title}</h2>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#6e6e73] sm:text-lg">
          {language === "pt" ? "Envie uma mensagem diretamente à Vasto Império. A nossa equipa responde assim que possível." : "Send a message directly to Vasto Império. Our team will get back to you as soon as possible."}
        </p>
      </header>
      <div
        id="orcamento-form"
        className="site-glass flex w-full max-w-[960px] flex-col gap-5 rounded-[30px] border border-[#e5e5e7] bg-white p-6 shadow-[0_18px_55px_rgba(29,29,31,0.06)] sm:gap-6 sm:p-9 lg:p-11"
        autoComplete="off"
      >
        <div className="mb-1 flex flex-col gap-3 border-b border-[#ededf0] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-(--orange)">{language === "pt" ? "Contacto direto" : "Direct contact"}</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[#1d1d1f]">{language === "pt" ? "Como podemos ajudar?" : "How can we help?"}</h2>
          </div>
          <p className="max-w-sm text-sm leading-6 text-[#6e6e73]">{language === "pt" ? "Escolha o motivo e escreva-nos. Pode juntar fotografias ou documentos." : "Choose a reason and send us a message. You can attach photos or documents."}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
          <input
            className="input rounded-2xl border border-[#e5e5e7] bg-[#fbfbfc] px-5 py-4 text-base text-[#1d1d1f] shadow-none outline-none transition placeholder:text-[#929299] focus:border-(--blue) focus:bg-white focus:ring-4 focus:ring-[#0879c0]/10"
            type="text"
            name="name"
            placeholder={item.nome}
            required
            value={formDataState.name}
            onChange={handleInputChange}
          />
          <input
            className="input rounded-2xl border border-[#e5e5e7] bg-[#fbfbfc] px-5 py-4 text-base text-[#1d1d1f] shadow-none outline-none transition placeholder:text-[#929299] focus:border-(--blue) focus:bg-white focus:ring-4 focus:ring-[#0879c0]/10"
            type="tel"
            name="phone"
            placeholder={item.phone}
            aria-required="false"
            value={formDataState.phone}
            onChange={handleInputChange}
          />
        </div>
        <input
          className="input rounded-2xl border border-[#e5e5e7] bg-[#fbfbfc] px-5 py-4 text-base text-[#1d1d1f] shadow-none outline-none transition placeholder:text-[#929299] focus:border-(--blue) focus:bg-white focus:ring-4 focus:ring-[#0879c0]/10"
          type="email"
          name="email"
          placeholder={item.mail}
          required
          value={formDataState.email}
          onChange={handleInputChange}
        />
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
          <label className="text-sm font-semibold text-[#424245]">{language === "pt" ? "Motivo do contacto" : "Reason for contacting us"}<div className="relative mt-2" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setTopicOpen(false); }} onKeyDown={(event) => { if (event.key === "Escape") setTopicOpen(false); }}><button type="button" aria-haspopup="listbox" aria-expanded={topicOpen} onClick={() => setTopicOpen((open) => !open)} className={`flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border bg-[#fbfbfc] px-5 py-4 text-left text-base font-normal transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0879c0] ${topicOpen ? "border-[#0879c0] ring-4 ring-[#0879c0]/10" : "border-[#e5e5e7] hover:border-[#c9c9cf]"}`}><span className={formDataState.topic ? "text-[#1d1d1f]" : "text-[#929299]"}>{formDataState.topic || (language === "pt" ? "Selecione um motivo" : "Select a reason")}</span><FiChevronDown aria-hidden="true" className={`shrink-0 text-[#77777e] transition-transform ${topicOpen ? "rotate-180" : ""}`} /></button>{topicOpen && <div role="listbox" aria-label={language === "pt" ? "Motivo do contacto" : "Reason for contacting us"} className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-2xl border border-[#e5e5e7] bg-white p-1.5 shadow-[0_16px_40px_rgba(29,29,31,0.14)]">{contactReasons.map((label) => <button key={label} type="button" role="option" aria-selected={formDataState.topic === label} onClick={() => { setFormDataState((prev) => ({ ...prev, topic: label })); setTopicOpen(false); }} className={`block w-full cursor-pointer rounded-xl px-4 py-3 text-left text-sm font-medium transition ${formDataState.topic === label ? "bg-[#f1f6fa] text-[#0879c0]" : "text-[#424245] hover:bg-[#f5f5f7]"}`}>{label}</button>)}</div>}</div></label>
          <label className="text-sm font-semibold text-[#424245]">{language === "pt" ? "Referência (opcional)" : "Reference (optional)"}<input name="reference" type="text" maxLength={100} value={formDataState.reference} onChange={handleInputChange} placeholder={language === "pt" ? "N.º de orçamento ou encomenda" : "Quote or order number"} className="mt-2 w-full rounded-2xl border border-[#e5e5e7] bg-[#fbfbfc] px-5 py-4 text-base font-normal" /></label>
        </div>
        <textarea
          className="input min-h-[190px] resize-y rounded-2xl border border-[#e5e5e7] bg-[#fbfbfc] px-5 py-4 text-base text-[#1d1d1f] shadow-none outline-none transition placeholder:text-[#929299] focus:border-(--blue) focus:bg-white focus:ring-4 focus:ring-[#0879c0]/10"
          name="body"
          placeholder={item.body}
          required
          value={formDataState.body}
          onChange={handleInputChange}
        />
        <p className="text-sm leading-6 text-[#6e6e73]">{language === "pt" ? "Pode anexar fotografias ou documentos: até 3 ficheiros (imagem ou PDF), com 3 MB no total." : "Attach photos or documents: up to 3 image or PDF files, totalling 3 MB."}</p>
        {files.length < 3 && (
          <label className="flex w-fit cursor-pointer items-center gap-2 rounded-full border border-[#e5e5e7] bg-[#f5f5f7] px-5 py-3 text-sm font-semibold text-[#424245] transition hover:bg-[#eceef2]">
            <div className="flex items-center gap-2">
              <FiUpload aria-hidden="true" />
              {item.anexo}
            </div>
            <input
              type="file"
              name="attachment"
              accept="image/*,application/pdf"
              className="hidden"
              multiple
              onChange={(e) => {
                setFileError("");
                const selected = Array.from(e.target.files);
                if (files.length + selected.length > 3) {
                  setFileError("Apenas é permitido até três ficheiros (imagem ou PDF).");
                  e.target.value = "";
                  return;
                }
                if ([...files, ...selected].reduce((sum, file) => sum + file.size, 0) > 3 * 1024 * 1024) {
                  setFileError(language === "pt" ? "Os anexos não podem exceder 3 MB no total." : "Attachments must not exceed 3 MB in total.");
                  e.target.value = ""; return;
                }
                setFileError("");
                setFiles((prev) => [...prev, ...selected]);
                e.target.value = "";
              }}
            />
          </label>
        )}
        {fileError && (
          <div role="alert" className="mb-2 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-600">{fileError}</div>
        )}

        {formError && (
          <div role="alert" className="mb-2 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-600">{formError}</div>
        )}

        <div className="flex flex-wrap gap-5">
          {files.map((file, index) => (
            <div
              key={index}
              className="flex w-fit items-center gap-3 rounded-full border border-[#e5e5e7] bg-[#f5f5f7] px-4 py-2.5"
            >
              <span className="text-sm max-w-[200px] truncate">
                {file.name}
              </span>
              <button
                type="button"
                aria-label={`Remover ${file.name}`}
                className="cursor-pointer rounded-full p-1 text-(--orange) transition hover:bg-white"
                onClick={() => {
                  setFiles((prev) => prev.filter((_, i) => i !== index));
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="mt-1 inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-full bg-(--orange) px-7 py-3 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(255,85,0,0.2)] transition hover:-translate-y-0.5 hover:bg-(--orange-hover) disabled:cursor-wait disabled:opacity-60 sm:w-fit sm:self-end"
          disabled={isSubmitting}
          onClick={handleSubmit}
        >
          {item.submit}
        </button>
      </div>
    </section>
  );
}
