import { NextResponse } from "next/server";
import { assertOrigin, assertSession } from "@/lib/admin/auth.mjs";
import { inspectEvoracksPdf, applyEvoracksPreview } from "@/lib/admin/evoracks-catalog.mjs";
import { getEvoracksCatalog, saveEvoracksCatalog } from "@/lib/admin/evoracks-storage.mjs";
import orcamento from "@/assets/orcamento.json";
import { evoracksDefaultShippingRates } from "@/lib/evoracks-default-rates.mjs";
import initialCatalog from "@/assets/evoracks-catalog-initial.json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    assertSession(request);
    const saved = await getEvoracksCatalog();
    const active = saved || initialCatalog;
    return NextResponse.json({ products: active.products || orcamento.produtos.filter((product) => product.ref === 3), shipping: active.shipping || evoracksDefaultShippingRates, validFrom: active.validFrom || "Válida a partir de 13/04/2026", importedAt: active.importedAt || "" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: error.status || 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request) {
  try {
    assertSession(request);
    assertOrigin(request);
    const form = await request.formData();
    const file = form.get("pdf");
    if (!(file instanceof File) || file.type !== "application/pdf" || file.size < 100 || file.size > 4 * 1024 * 1024) {
      return NextResponse.json({ error: "Escolha um PDF válido com até 4 MB." }, { status: 400 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.subarray(0, 5).toString() !== "%PDF-") return NextResponse.json({ error: "O ficheiro selecionado não é um PDF válido." }, { status: 400 });
    const preview = await inspectEvoracksPdf(buffer);
    if (form.get("action") === "apply") {
      let selected = [];
      try { selected = JSON.parse(String(form.get("selectedAdditions") || "[]")); } catch { /* use none */ }
      if (!Array.isArray(selected)) selected = [];
      const catalog = applyEvoracksPreview(preview, selected.filter((item) => typeof item === "string"));
      await saveEvoracksCatalog(catalog);
      return NextResponse.json({ ok: true, totals: preview.totals, catalog: { validFrom: catalog.validFrom, importedAt: catalog.importedAt, shipping: catalog.shipping.length } });
    }
    return NextResponse.json({ preview });
  } catch (error) {
    const status = error.status || 500;
    console.error("Falha na importação do catálogo EVORACKS", error);
    return NextResponse.json({ error: status < 500 ? error.message : error.message || "Não foi possível ler o PDF EVORACKS." }, { status });
  }
}
