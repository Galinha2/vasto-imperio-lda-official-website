import { notifyNewSale } from "@/lib/admin/push.mjs";
import { sameQuoteCustomer } from "@/lib/admin/quote-groups.mjs";
import { customerPhone } from "@/lib/admin/customer-phone.mjs";
import { customerEmail } from "@/lib/admin/customer-email.mjs";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { assertSession, assertOrigin } from "@/lib/admin/auth.mjs";
import { listSales, createSale, addSaleImage, deleteSale, getSale, getSaleImage, storageMode } from "@/lib/admin/store.mjs";
import { parseSalePdf } from "@/lib/admin/pdf.mjs";
import { getEvoracksCatalog, saveEvoracksCatalog } from "@/lib/admin/evoracks-storage.mjs";
import { inspectEvoracksPdf, applyEvoracksPreview } from "@/lib/admin/evoracks-catalog.mjs";
import evoracksInitial from "@/assets/evoracks-catalog-initial.json";
import { evoracksDefaultShippingRates } from "@/lib/evoracks-default-rates.mjs";
import orcamento from "@/assets/orcamento.json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function errorResponse(error) {
  return NextResponse.json({ error: error.status ? error.message : "Não foi possível consultar ou guardar a encomenda." }, { status: error.status || 500 });
}

export async function GET(request) {
  try {
    assertSession(request);
    const params = new URL(request.url).searchParams;
    if (params.get("resource") === "evoracks-catalog") {
      const saved = await getEvoracksCatalog();
      const active = saved || evoracksInitial;
      return NextResponse.json({ products: active.products || orcamento.produtos.filter((product) => product.ref === 3), shipping: active.shipping || evoracksDefaultShippingRates, validFrom: active.validFrom || "Válida a partir de 13/04/2026", importedAt: active.importedAt || "", history: active.history || [] }, { headers: { "Cache-Control": "no-store" } });
    }
    const view = params.get('view');
    const projection = ['statistics', 'commissions'].includes(view) ? view : undefined;
    return NextResponse.json({ sales: await listSales({ projection }), storage: storageMode() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request) {
  try {
    assertSession(request);
    assertOrigin(request);
    const data = await request.formData();
    if (data.get("resource") === "evoracks-import") {
      const action = String(data.get("action") || "preview");
      const previousCatalog = await getEvoracksCatalog();
      if (action === "revert") {
        const history = Array.isArray(previousCatalog?.history) ? previousCatalog.history : [];
        const target = history.find((entry) => entry.id === String(data.get("historyId") || ""));
        if (!target?.snapshot?.products || !Array.isArray(target.snapshot.shipping)) {
          return NextResponse.json({ error: "Esta versão já não está disponível para reposição." }, { status: 404 });
        }
        const now = new Date().toISOString();
        const currentSnapshot = previousCatalog ? {
          products: previousCatalog.products || [], shipping: previousCatalog.shipping || [], shippingFreeFrom: previousCatalog.shippingFreeFrom || 500,
          sourceFile: previousCatalog.sourceFile || "Catálogo atual", validFrom: previousCatalog.validFrom || "", importedAt: previousCatalog.importedAt || now,
        } : null;
        const historyNext = [...history];
        if (currentSnapshot) historyNext.push({
          id: randomUUID(), sourceFile: `Estado anterior à reposição · ${currentSnapshot.sourceFile}`,
          validFrom: currentSnapshot.validFrom, importedAt: now, totals: null, snapshot: currentSnapshot,
        });
        const restored = { ...target.snapshot, history: historyNext.slice(-12) };
        await saveEvoracksCatalog(restored);
        return NextResponse.json({ ok: true, restored: { sourceFile: target.sourceFile, validFrom: target.validFrom } });
      }
      const file = data.get("pdf");
      if (!file || typeof file.arrayBuffer !== "function" || file.type !== "application/pdf" || file.size < 100 || file.size > 4 * 1024 * 1024) {
        return NextResponse.json({ error: "Escolha um PDF válido com até 4 MB." }, { status: 400 });
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      if (buffer.subarray(0, 5).toString() !== "%PDF-") return NextResponse.json({ error: "O ficheiro selecionado não é um PDF válido." }, { status: 400 });
      let preview;
      try {
        preview = await inspectEvoracksPdf(buffer);
      } catch (error) {
        return NextResponse.json({ error: error?.status ? error.message : (error?.message || "Não foi possível analisar esta tabela EVORACKS.") }, { status: error?.status || 422 });
      }
      if (action === "apply") {
        let selected = [];
        try { selected = JSON.parse(String(data.get("selectedAdditions") || "[]")); } catch { /* use none */ }
        if (!Array.isArray(selected)) selected = [];
        const catalog = applyEvoracksPreview(preview, selected.filter((item) => typeof item === "string"));
        const snapshot = {
          products: catalog.products, shipping: catalog.shipping, shippingFreeFrom: catalog.shippingFreeFrom,
          sourceFile: catalog.sourceFile, validFrom: catalog.validFrom, importedAt: catalog.importedAt,
        };
        const selectedKeys = selected.filter((item) => typeof item === "string");
        const changes = preview.matches.filter((item) => item.changedPrice || item.changedWeight).map((item) => ({
          product: item.product, code: item.code, changedPrice: item.changedPrice, currentPrice: item.currentPrice,
          nextPrice: item.nextPrice, priceOnRequest: item.priceOnRequest, changedWeight: item.changedWeight,
          currentWeightKg: item.currentWeightKg, nextWeightKg: item.nextWeightKg,
        }));
        const additions = preview.additions.filter((item) => selectedKeys.includes(item.key)).map((item) => ({ product: item.product, code: item.code, price: item.nextPrice, weightKg: item.nextWeightKg }));
        const prior = previousCatalog || evoracksInitial;
        const priorHistory = Array.isArray(prior.history) ? prior.history : [];
        const priorAlreadyArchived = priorHistory.some((entry) => entry.importedAt === prior.importedAt && entry.sourceFile === prior.sourceFile);
        const historyBeforeImport = priorAlreadyArchived || !prior.importedAt ? priorHistory : [...priorHistory, {
          id: randomUUID(), sourceFile: prior.sourceFile || "Catálogo anterior", validFrom: prior.validFrom || "", importedAt: prior.importedAt,
          totals: null, changes: [], additions: [],
          snapshot: { products: prior.products || [], shipping: prior.shipping || [], shippingFreeFrom: prior.shippingFreeFrom || 500, sourceFile: prior.sourceFile || "Catálogo anterior", validFrom: prior.validFrom || "", importedAt: prior.importedAt },
        }];
        catalog.history = [
          ...historyBeforeImport,
          { id: randomUUID(), sourceFile: catalog.sourceFile, validFrom: catalog.validFrom, importedAt: catalog.importedAt, totals: preview.totals, changes, additions, snapshot },
        ].slice(-12);
        await saveEvoracksCatalog(catalog);
        return NextResponse.json({ ok: true, totals: preview.totals, catalog: { validFrom: catalog.validFrom, importedAt: catalog.importedAt, shipping: catalog.shipping.length } });
      }
      return NextResponse.json({ preview });
    }
    storageMode();
    const email = customerEmail(data.get("email"));
    const phone = data.has("telefone") ? customerPhone(data.get("telefone")) : undefined;
    const address = data.has("moradaFiscal") ? String(data.get("moradaFiscal") || "").trim().slice(0, 500) : undefined;
    const file = data.get("pdf");
    if (!file || typeof file.arrayBuffer !== "function" || file.size > 6 * 1024 * 1024) {
      return NextResponse.json({ error: "Escolha um ficheiro PDF com até 6 MB." }, { status: 400 });
    }
    const images = [data.get("image"), data.get("image3d")].filter(Boolean);
    if (images.some(image => typeof image.arrayBuffer !== "function" || image.size > 4 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(image.type))) {
      return NextResponse.json({ error: "A imagem deve ser JPG, PNG ou WebP e ter até 4 MB." }, { status: 400 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const record = await parseSalePdf(buffer, file.name);
    const duplicateSourceId = String(data.get("duplicateSourceId") || "");
    const duplicateSource = duplicateSourceId ? await getSale(duplicateSourceId) : null;
    if (duplicateSource && !sameQuoteCustomer(duplicateSource, record)) return NextResponse.json({ error: "A cópia deve manter o cliente do orçamento original." }, { status: 400 });
    const sale = await createSale({ ...record, entryOrigin: "admin", orderDetails: { ...(email ? { email } : {}), telefone: phone ?? record.customerPhone ?? "", ...(address !== undefined ? { moradaFiscal: address } : {}) } }, buffer);
    if (duplicateSource) {
      try {
        const images = [];
        for (const original of duplicateSource.images || []) {
          const saved = await getSaleImage(duplicateSource.id, original.id);
          images.push(await addSaleImage(sale.id, original.fileName || "desenho.jpg", original.contentType, saved.buffer));
        }
        sale.images = images;
      } catch (error) {
        await deleteSale(sale.id);
        throw error;
      }
    }
    if (!images.length) { await notifyNewSale(sale); return NextResponse.json({ sale }, { status: 201, headers: { "Cache-Control": "no-store" } }); }
    try {
      const savedImages = [...(sale.images || [])];
      for (const image of images) savedImages.push(await addSaleImage(sale.id, image.name, image.type, Buffer.from(await image.arrayBuffer())));
      await notifyNewSale(sale);
      return NextResponse.json({ sale: { ...sale, images: savedImages } }, { status: 201, headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      try {
        await deleteSale(sale.id);
      } catch (cleanupError) {
        throw new Error(`${error.message} A simulação ficou registada sem a imagem e a limpeza do registo falhou: ${cleanupError.message}`);
      }
      throw error;
    }
  } catch (error) { return errorResponse(error); }
}
