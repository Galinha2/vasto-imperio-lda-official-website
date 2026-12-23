"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "@/components/loadings/LoadingImage";
import SimulatorEstantesLigeiras from "@/components/simulador/SimulatorEstantesLigeiras";
import SimulatorPicking from "@/components/simulador/SimulatorPicking";
import SimulatorRacks from "@/components/simulador/SimulatorRacks";
import SimulatorAdminQuoteTools from "@/components/admin/SimulatorAdminQuoteTools";
import { quoteFilename } from "@/lib/quote-filenames.mjs";
import { hasCustomerName, resolveCustomerName } from "@/lib/customer-identity.mjs";
import QuoteEmailButton from "./QuoteEmailButton";
import generateBudgetPdf from "@/lib/generateBudgetPdf";
import { copyDrawingImage } from "@/lib/copy-drawing-image.mjs";
import { useSimulatorCart, CartContents } from "@/components/simulador/SimulatorCart";
import { cartDrawing } from "@/components/simulador/cart-images";
import orcamento from "@/assets/orcamento.json";
import { useEvoracksCatalog } from "./useEvoracksCatalog";
import { calculateEvoracksFreight } from "@/lib/evoracks-freight.mjs";

const simuladores = [
  { id: "ligeiras", label: "Estantes ligeiras", description: "Carga manual e prateleiras", image: "/prateleira inteira.png", Component: SimulatorEstantesLigeiras },
  { id: "picking", label: "Picking", description: "Estantes de picking", image: "/produtos/9-Porteco Z60/i1.png", Component: SimulatorPicking },
  { id: "racks", label: "Racks", description: "Armazenamento paletizado", image: "/recorte_DSC4798-1_c_laranja-2.png", Component: SimulatorRacks },
  { id: "bancadas", label: "Bancadas", description: "Até 1 m de altura · 1 a 3 níveis", image: "/produtos/14-Bancadas (Workbench)/i2.png", Component: SimulatorPicking },
];

export default function SimulatorAdmin() {
  const evoracks = useEvoracksCatalog();
  const liveCatalog = [...orcamento.produtos.filter((produto) => produto.ref !== 3), ...evoracks.products];
  const cart = useSimulatorCart();
  const [simuladorAtivo, setSimuladorAtivo] = useState("ligeiras");
  const [aExportar, setAExportar] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [mensagemSucesso, setMensagemSucesso] = useState(false);
  const [mensagemDestino, setMensagemDestino] = useState("");
  const [quoteData, setQuoteData] = useState(null);
  const [telefoneCliente, setTelefoneCliente] = useState("");
  const [emailCliente, setEmailCliente] = useState("");
  const [nomeCliente, setNomeCliente] = useState("");
  const [savedCustomer, setSavedCustomer] = useState(null);
  const [nifCliente, setNifCliente] = useState("");
  const [descontoManual, setDescontoManual] = useState(null);
  const [produtosExtra, setProdutosExtra] = useState([]);
  const [produtoExtraAberto, setProdutoExtraAberto] = useState(null);
  const [pesquisaProdutoExtra, setPesquisaProdutoExtra] = useState("");
  const [dadosEmpresa, setDadosEmpresa] = useState(null);
  const [loadingNif, setLoadingNif] = useState(false);
  const capturaRef = useRef(null);
  const quoteNumberRef = useRef(null);
  const receberDadosOrcamento = useCallback((data) => {
    setQuoteData((current) => JSON.stringify(current) === JSON.stringify(data) ? current : data);
  }, []);
  const produtosCatalogo = liveCatalog.map((produto, index, todos) => ({
    ...produto,
    refCompleta: `${produto.ref}.${todos.slice(0, index).filter((item) => item.ref === produto.ref).length + 1}`,
  }));

  useEffect(() => {
    const fecharDropdown = (event) => {
      if (!event.target.closest("[data-produto-extra-dropdown]")) setProdutoExtraAberto(null);
    };
    document.addEventListener("mousedown", fecharDropdown);
    return () => document.removeEventListener("mousedown", fecharDropdown);
  }, []);

  useEffect(() => {
    if (savedCustomer && savedCustomer.nif === nifCliente && savedCustomer.address?.trim()) {
      setDadosEmpresa({ nome: savedCustomer.name, nif: savedCustomer.nif, codigoPostal: savedCustomer.address });
      setLoadingNif(false);
      return;
    }
    if (!/^\d{9}$/.test(nifCliente)) {
      setDadosEmpresa(null);
      setLoadingNif(false);
      return;
    }
    const controller = new AbortController();
    setLoadingNif(true);
    fetch(`/api/nifs?nif=${nifCliente}`, { signal: controller.signal })
      .then((response) => response.json())
      .then((data) => { if (!controller.signal.aborted) setDadosEmpresa({
        nome: data?.nome || "Cliente",
        nif: data?.nif || nifCliente,
        codigoPostal: data?.morada || data?.codigoPostal || "",
      }); })
      .catch((error) => {
        if (error.name !== "AbortError") setDadosEmpresa({ nome: "Cliente", nif: nifCliente, codigoPostal: "" });
      })
      .finally(() => { if (!controller.signal.aborted) setLoadingNif(false); });
    return () => controller.abort();
  }, [nifCliente, savedCustomer]);

  const sourceQuote = cart?.entries.length ? cart.quote : quoteData;
  const currentPriceByName = new Map(evoracks.products.map((product) => [product.produto, product]));
  const effectiveQuote = sourceQuote?.items ? { ...sourceQuote, items: sourceQuote.items.map((line) => {
    const matched = currentPriceByName.get(typeof line.produto === "string" ? line.produto : line.produto?.produto);
    if (!matched) return line;
    const preco = Number(matched["preço"]) || 0;
    return { ...line, preco, peso: Number(matched.peso) || 0, supplierCode: matched.supplierCode || "", total: (Number(line.unidades) || 0) * preco };
  }) } : sourceQuote;
  const simulatorWeightKg = (effectiveQuote?.items || []).reduce((sum, line) => sum + (Number(line.peso) || 0) * (Number(line.unidades) || 0), 0)
    + produtosExtra.reduce((sum, line) => sum + (Number(line.produto?.peso) || 0) * (Number(line.unidades) || 0), 0);
  const simulatorFreightEstimate = calculateEvoracksFreight(simulatorWeightKg, evoracks.shipping);
  async function obterImagem() {
    if (cart?.entries.length) return cartDrawing(cart.entries);
    const drawing = capturaRef.current?.querySelector('svg[role="img"]');
    if (!drawing) throw new Error("O desenho da pré-visualização não está disponível.");
    await document.fonts?.ready;
    const { toJpeg } = await import("html-to-image");
    return toJpeg(drawing, { pixelRatio: 3, quality: .96, backgroundColor: "#ffffff", cacheBust: true });
  }
  async function obterImagem3d() {
    const { capture3dDrawing } = await import("@/lib/admin/rack-3d-export.mjs");
    return capture3dDrawing(cart?.entries.length ? cart.entries : [{ ...quoteData, label: simuladores.find(item => item.id === simuladorAtivo)?.label }]);
  }
  async function copiarImagem(tipo) {
    if (!capturaRef.current || aExportar) return;
    setAExportar(true); setMensagem(""); setMensagemSucesso(false); setMensagemDestino("");
    try {
      await copyDrawingImage(tipo === "3D" ? obterImagem3d : obterImagem);
      setMensagem(`Imagem ${tipo} copiada. Pode colar diretamente na conversa com o cliente.`);
      setMensagemSucesso(true);
    } catch (error) {
      setMensagem(error.name === "NotAllowedError" ? "O navegador bloqueou a cópia. Permita o acesso à área de transferência e tente novamente." : error.message || "Não foi possível copiar a imagem. Tente novamente.");
    } finally { setAExportar(false); }
  }

  function obterDadosPdf() {
    if (!effectiveQuote || effectiveQuote.unavailable || !effectiveQuote.items?.length || aExportar) {
      setMensagem("A configuração atual não tem dados suficientes para gerar o orçamento.");
      return null;
    }
    if (dadosEmpresa?.nome === "NIF não encontrado" && !hasCustomerName(nomeCliente)) {
      setMensagem("Não é possível gerar o PDF: NIF não encontrado.");
      return null;
    }
    return {
      quoteNumberRef,
      telefoneCliente,
      source: "simulador",
      quoteType: cart?.entries.length ? "Conjunto" : simuladorAtivo,
      additionalDetails: effectiveQuote.details || "",
      linhas: [
        ...effectiveQuote.items,
        ...produtosExtra.filter((item) => item.produto).map((item) => {
          const quantidade = Math.max(0, Number(item.unidades) || 0);
          const preco = Number(item.preco ?? item.produto["preço"]) || 0;
          return {
            produto: item.produto.produto,
            refCompleta: item.produto.refCompleta,
            unidades: quantidade,
            preco,
            total: quantidade * preco,
            peso: Number(item.produto.peso) || 0,
            supplierCode: item.produto.supplierCode || "",
            isPortes: String(item.produto.ref) === "0",
          };
        }),
      ],
      descontoSelecionado: cart?.entries.length ? 0 : descontoManual === null ? effectiveQuote.discountPercent : Number(descontoManual || 0),
      dadosEmpresa,
      nif: nifCliente,
      nomeClienteManual: nomeCliente.trim(),
    };
  }

  async function gerarPdf() {
    const dadosPdf = obterDadosPdf();
    if (!dadosPdf) return;
    setAExportar(true);
    setMensagem("");
    setMensagemSucesso(false);
    try {
      await generateBudgetPdf(dadosPdf);
    } catch (error) {
      console.error("Não foi possível gerar o PDF da configuração.", error);
      setMensagem("Não foi possível gerar o PDF. Tente novamente.");
    } finally {
      setAExportar(false);
    }
  }

  async function enviarParaVendas() {
    const dadosPdf = obterDadosPdf();
    if (!dadosPdf) return;
    setAExportar(true);
    setMensagem("");
    setMensagemSucesso(false);
    try {
      const [imagemDataUrl, imagem3dDataUrl, pdf] = await Promise.all([
        obterImagem(), obterImagem3d(), generateBudgetPdf({ ...dadosPdf, returnBlob: true }),
      ]);
      const imagemBlob = await (await fetch(imagemDataUrl)).blob();
      if (imagemBlob.size > 4 * 1024 * 1024) throw new Error("A imagem gerada ultrapassa o limite de 4 MB.");
      if (pdf.size > 6 * 1024 * 1024) throw new Error("O PDF gerado ultrapassa o limite de 6 MB.");

      const imagem3dBlob = await (await fetch(imagem3dDataUrl)).blob();
      if (imagem3dBlob.size + imagemBlob.size + pdf.size > 3.9 * 1024 * 1024) throw new Error("Os desenhos e o PDF excedem o limite de envio. Reduza o número de configurações.");
      const form = new FormData();
      form.append("email", emailCliente.trim());
      form.append("telefone", telefoneCliente.trim());
      form.append("moradaFiscal", dadosEmpresa?.codigoPostal?.trim() || "");
      form.append("pdf", pdf, quoteFilename({ quoteType: cart?.entries.length ? "Conjunto" : simuladorAtivo, customerName: resolveCustomerName(dadosEmpresa, nomeCliente) }));
      form.append("image", imagemBlob, quoteFilename({ quoteType: cart?.entries.length ? "Conjunto" : simuladorAtivo, customerName: resolveCustomerName(dadosEmpresa, nomeCliente) }, "Desenho", "jpg"));
      form.append("image3d", imagem3dBlob, quoteFilename({ quoteType: cart?.entries.length ? "Conjunto" : simuladorAtivo, customerName: resolveCustomerName(dadosEmpresa, nomeCliente) }, "Desenho 3D", "jpg"));
      const response = await fetch("/api/admin/sales", { method: "POST", body: form, cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) throw new Error("A sessão de administração expirou. Inicie sessão novamente.");
      if (!response.ok) throw new Error(result.error || "Não foi possível enviar a configuração para as vendas.");
      window.dispatchEvent(new Event("admin:sales-changed"));
      setMensagemDestino("vendas");
      setMensagem(`Configuração de ${result.sale.customerName} enviada para as vendas com o PDF e os desenhos 2D e 3D.`);
      setMensagemSucesso(true);
    } catch (error) {
      console.error("Não foi possível enviar a configuração para as vendas.", error);
      setMensagem(error.message || "Não foi possível enviar a configuração para as vendas.");
    } finally {
      setAExportar(false);
    }
  }

  const ativo = simuladores.find(({ id }) => id === simuladorAtivo) ?? simuladores[0];
  const Simulator = ativo.Component;
  const adminPanel = (
    <SimulatorAdminQuoteTools
      quoteData={effectiveQuote}
      cartMode={Boolean(cart?.entries.length)}
      cartPanel={cart?.entries.length > 0 && <section className="rounded-3xl border border-[#e5e5e7] bg-white p-5"><h2 className="text-lg font-semibold">Carrinho · {cart.entries.length} configurações</h2><p className="mt-1 text-xs text-[#86868b]">O PDF, o envio por email e o envio para vendas incluem apenas as configurações adicionadas ao carrinho, com os descontos guardados em cada uma, e os artigos extra.</p><CartContents /><p className="mt-3 text-sm font-semibold">Total das configurações: {new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(cart.quote.total)} + IVA</p></section>}
      descontoManual={cart?.entries.length ? 0 : descontoManual}
      setDescontoManual={cart?.entries.length ? () => setMensagem("O carrinho conserva o desconto de cada configuração. Ajuste o desconto antes de adicionar a configuração.") : setDescontoManual}
      produtosExtra={produtosExtra}
      setProdutosExtra={setProdutosExtra}
      produtoExtraAberto={produtoExtraAberto}
      setProdutoExtraAberto={setProdutoExtraAberto}
      pesquisaProdutoExtra={pesquisaProdutoExtra}
      setPesquisaProdutoExtra={setPesquisaProdutoExtra}
      produtosCatalogo={produtosCatalogo}
      shippingEstimate={evoracks.shipping.length && simulatorWeightKg > 0 ? { weightKg: simulatorWeightKg, amount: simulatorFreightEstimate } : null}
      emailCliente={emailCliente} setEmailCliente={setEmailCliente}
      telefoneCliente={telefoneCliente} setTelefoneCliente={setTelefoneCliente}
      onCustomerSelect={(customer) => { setEmailCliente(customer.email || ""); setTelefoneCliente(customer.phone || ""); setSavedCustomer(customer); setNomeCliente(customer.name); setNifCliente(customer.nif); }}
      nomeCliente={nomeCliente}
      setNomeCliente={setNomeCliente}
      nifCliente={nifCliente}
      setNifCliente={setNifCliente}
      loadingNif={loadingNif}
      dadosEmpresa={dadosEmpresa}
      mensagem={mensagem}
      mensagemSucesso={mensagemSucesso}
      mostrarLinkVendas={mensagemDestino === "vendas"}
      aExportar={aExportar}
      copiarImagem2d={() => copiarImagem("2D")}
      copiarImagem3d={() => copiarImagem("3D")}
      gerarPdf={gerarPdf}
      enviarParaVendas={enviarParaVendas}
    />
  );

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#86868b]">Ferramenta interna</p>
            <h1 className="mt-1.5 text-3xl font-semibold tracking-[-0.05em] text-[#1d1d1f] sm:text-4xl">Configurar equipamento</h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#6e6e73]">
              Configure as medidas e prepare a imagem ou o orçamento para o cliente.
            </p>
          </div>
        </header>



        <nav aria-label="Escolher tipo de equipamento" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {simuladores.map(({ id, label, description, image }) => (
            <button
              key={id}
              type="button"
              aria-pressed={simuladorAtivo === id}
              onClick={() => { setSimuladorAtivo(id); setQuoteData(null); setMensagem(""); setMensagemSucesso(false); setDescontoManual(null); setProdutosExtra([]); setProdutoExtraAberto(null); setPesquisaProdutoExtra(""); }}
              className={`flex min-h-[76px] cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                simuladorAtivo === id
                  ? "border-[#0071e3]/30 bg-[#edf4ff] shadow-sm"
                  : "border-[#e5e5e7] bg-white hover:border-[#c8c9cf] hover:bg-[#fbfbfd]"
              }`}
            >
              <span className="relative grid h-12 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-white">
                <Image src={image} alt="" fill sizes="56px" className="object-contain p-1 mix-blend-multiply" />
              </span>
              <span>
                <span className={`block text-sm font-semibold ${simuladorAtivo === id ? "text-[#005fbd]" : "text-[#1d1d1f]"}`}>{label}</span>
                <span className="mt-0.5 block text-xs text-[#86868b]">{description}</span>
              </span>
            </button>
          ))}
        </nav>

        {simuladorAtivo !== "bancadas" && <nav aria-label="Modo de simulação" className="flex flex-wrap gap-2">
          <span className="rounded-full bg-orange-50 px-5 py-3 text-sm font-semibold text-orange-700">Configurar uma fila · 2D</span>
          <Link href={`/admin/simulador/espaco/${simuladorAtivo}`} className="rounded-full border border-[#e5e5e7] bg-white px-5 py-3 text-sm font-semibold text-[#424245] hover:bg-[#f5f5f7]">Planear com as medidas do espaço · Vista de topo</Link>
        </nav>}

        <div className="flex justify-end"><QuoteEmailButton initialEmail={emailCliente} prepare={async () => {
          const data = obterDadosPdf();
          if (!data) throw new Error("Confirme a configuração e os dados do cliente.");
          const [blob, url, url3d] = await Promise.all([generateBudgetPdf({ ...data, returnBlob: true }), obterImagem(), obterImagem3d()]);
          return [{ blob, name: quoteFilename({ quoteType: cart?.entries.length ? "Conjunto" : simuladorAtivo, customerName: resolveCustomerName(dadosEmpresa, nomeCliente) }) }, { blob: await (await fetch(url)).blob(), name: quoteFilename({ quoteType: cart?.entries.length ? "Conjunto" : simuladorAtivo, customerName: resolveCustomerName(dadosEmpresa, nomeCliente) }, "Desenho", "jpg") }, { blob: await (await fetch(url3d)).blob(), name: quoteFilename({ quoteType: cart?.entries.length ? "Conjunto" : simuladorAtivo, customerName: resolveCustomerName(dadosEmpresa, nomeCliente) }, "Desenho 3D", "jpg") }];
        }} /></div>

        <section ref={capturaRef} aria-label={`Configuração de ${ativo.label}`} className="min-w-0">
          <Simulator key={simuladorAtivo} variant={simuladorAtivo === "bancadas" ? "workbench" : undefined} adminMode adminPanel={adminPanel} adminDiscountPercent={descontoManual} onQuoteDataChange={receberDadosOrcamento} />
        </section>
    </div>
  );
}
