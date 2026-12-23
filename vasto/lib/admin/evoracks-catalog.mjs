import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { getDocument } = require("pdfjs-dist/legacy/build/pdf.js");
const baseCatalog = require("../../assets/orcamento.json");

const PRICE_PAGES = Array.from({ length: 14 }, (_, index) => index + 30);
const RELATED_PAGES = [42, 43];
const clean = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const money = (value) => {
  const match = String(value || "").replace(/\s/g, "").match(/(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})\s*€/);
  return match ? Number(`${match[1].replace(/\./g, "")}.${match[2]}`) : null;
};
const weight = (value) => {
  const match = String(value || "").replace(/\s/g, "").match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(",", ".")) : null;
};

function rowsForPage(items) {
  const buckets = new Map();
  for (const item of items) {
    const text = String(item.str || "").trim();
    if (!text) continue;
    const x = item.transform?.[4] ?? 0;
    const y = item.transform?.[5] ?? 0;
    const row = [...buckets.entries()].find(([existingY]) => Math.abs(existingY - y) <= 1.6);
    if (row) row[1].push({ x, text });
    else buckets.set(y, [{ x, text }]);
  }
  return [...buckets.entries()].map(([y, cells]) => {
    const sorted = cells.sort((a, b) => a.x - b.x);
    const leftText = sorted.filter((cell) => cell.x < 185).map((cell) => cell.text).join(" ").replace(/\s+/g, " ").trim();
    const description = sorted.filter((cell) => cell.x >= 185 && cell.x < 380).map((cell) => cell.text).join(" ").replace(/\s+/g, " ").trim();
    const code = sorted.filter((cell) => cell.x >= 95 && cell.x < 185).map((cell) => cell.text).join("").trim();
    const priceText = sorted.filter((cell) => cell.x >= 420 && cell.x < 490).map((cell) => cell.text).join(" ").trim();
    const finishText = sorted.filter((cell) => cell.x >= 380 && cell.x < 420).map((cell) => cell.text).join(" ").trim();
    const shippingPriceText = sorted.filter((cell) => cell.x >= 250 && cell.x < 380).map((cell) => cell.text).join(" ").trim();
    const weightText = sorted.filter((cell) => cell.x >= 490).map((cell) => cell.text).join(" ").trim();
    return { y, leftText, code, description, finishText, priceText, shippingPriceText, price: money(priceText), weightKg: weight(weightText), page: 0 };
  });
}

function familyOf(name, finish = "") {
  const text = clean(`${name} ${finish}`);
  if (/^viga z ?60\b/.test(text)) return "beam-z60";
  if (/^viga z ?100\b/.test(text)) return "beam-z100";
  if (/bastidor/.test(text) && (/galvaniz/.test(text) || /galvaniz/.test(clean(finish)))) return "frame-galvanized";
  if (/bastidor/.test(text) && (/ral 5005|7035|pintad/.test(text))) return "frame-painted";
  if (/prat\.?\s*(madeira|aglomerado)|prat\. aglom/.test(text)) return "shelf-chipboard";
  if (/prat\.?\s*(painel|paineis).*met|prat\. pain[eé]is met/.test(text)) return "shelf-metal";
  if (/reforco lateral/.test(text)) return "brace-lateral";
  if (/reforco central/.test(text)) return "brace-central";
  if (/reforco para prateleiras metal/.test(text)) return "shelf-metal-reinforcement";
  if (/freio de seguranca/.test(text)) return "safety-brake";
  if (/bancada/.test(text) && /com prateleira/.test(text)) return "workbench-with-shelf";
  if (/bancada/.test(text) && /sem prateleira/.test(text)) return "workbench-no-shelf";
  if (/viga em tubo 50x30/.test(text)) return "vertical-storage-beam";
  if (/bra[cç]o de separa[cç][aã]o/.test(text)) return "vertical-storage-arm";
  if (/base de osb/.test(text)) return "osb-base";
  if (/viga tubo oval/.test(text)) return "oval-beam";
  if (/sapata metalica picking/.test(text)) return "picking-foot";
  if (/uniao de pilares picking/.test(text)) return "picking-upright-joiner";
  if (/distanciador.*picking/.test(text)) return "picking-spacer";
  if (/travessa de reforco para pneus/.test(text)) return "tyre-brace";
  return null;
}

function dimensionsOf(name) {
  const text = String(name || "");
  const beamLength = text.match(/c\/\s*(\d+)\s*mm/i);
  if (beamLength) return beamLength[1];
  const dimensions = text.match(/\d+(?:[.,]\d+)?\s*x\s*\d+(?:[.,]\d+)?(?:\s*x\s*\d+(?:[.,]\d+)?)?/i);
  if (dimensions) return dimensions[0].toLowerCase().replace(/\s/g, "").replace(/,/g, ".");
  const length = text.match(/c\/\s*(\d+)\s*mm/i);
  if (length) return length[1];
  return (text.match(/c\/\s*(\d+)\s*mm/i) || [])[1] || "";
}

function keyOf(name, family) {
  return `${family}|${dimensionsOf(name)}|${family === "frame-galvanized" ? "galvanized" : family === "frame-painted" ? "painted" : ""}`;
}

function parseShippingRows(rows) {
  const rates = [];
  for (const row of rows) {
    const shippingPrice = money(row.shippingPriceText);
    const label = `${row.leftText || ""} ${row.description || ""}`;
    const match = label.match(/(\d+)\s*A\s*(\d+)\s*KG/i);
    if (match && Number(match[2]) <= 1000 && shippingPrice !== null) rates.push({ minKg: Number(match[1]), maxKg: Number(match[2]), price: shippingPrice });
    if (/1001\s*A\s*2499\s*KG/i.test(label) && shippingPrice !== null) rates.push({ minKg: 1001, maxKg: 2499, pricePerKg: shippingPrice });
    if (/2500\s*KG/i.test(label) && shippingPrice !== null) rates.push({ minKg: 2500, maxKg: null, pricePerKg: shippingPrice });
  }
  return rates;
}

export async function inspectEvoracksPdf(buffer) {
  const pdf = await getDocument({ data: new Uint8Array(buffer), useSystemFonts: true }).promise;
  const supplierRows = [];
  let validFrom = "";
  const allRows = [];
  try {
    for (const pageNumber of [...PRICE_PAGES, ...RELATED_PAGES, 75]) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const rows = rowsForPage(content.items).map((row) => ({ ...row, page: pageNumber }));
      allRows.push(...rows);
      if (!validFrom) validFrom = content.items.map((item) => item.str).join(" ").match(/V[aá]lida a partir de\s+\d{2}\/\d{2}\/\d{4}/i)?.[0] || "";
      if (pageNumber === 75) continue;
      for (const row of rows) {
        if (!row.description || (!row.code && !row.leftText) || (!Number.isFinite(row.price) && !/consultar/i.test(row.priceText)) || !Number.isFinite(row.weightKg)) continue;
        if (row.description.length > 180) continue;
        const supplierName = /bastidor/i.test(row.leftText) ? `${row.leftText} ${row.description}` : row.description;
        const family = familyOf(supplierName, row.finishText);
        if (!family) continue;
        supplierRows.push({ ...row, family, sourceName: supplierName, priceOnRequest: /consultar/i.test(row.priceText) });
      }
    }
  } finally {
    await pdf.destroy();
  }

  const existing = baseCatalog.produtos.filter((product) => product.ref === 3);
  const existingByKey = new Map();
  const existingFamilies = new Set();
  for (const product of existing) {
    const family = familyOf(product.produto, product.produto);
    if (!family) continue;
    existingFamilies.add(family);
    const key = keyOf(product.produto, family);
    const items = existingByKey.get(key) || [];
    items.push(product);
    existingByKey.set(key, items);
  }

  const seen = new Set();
  const existingKeySet = new Set(existingByKey.keys());
  const matches = [];
  const additions = [];
  const uncertain = [];
  const skipped = [];
  for (const row of supplierRows) {
    if (!existingFamilies.has(row.family)) { skipped.push(row); continue; }
    const key = keyOf(row.sourceName, row.family);
    const candidates = existingByKey.get(key) || [];
    const current = candidates.find((candidate) => !seen.has(candidate.produto));
    const supplierUnits = Number(current?.supplierUnitsPerPack) || 1;
    if (current) {
      seen.add(current.produto);
      const nextPrice = Number.isFinite(row.price) ? row.price / supplierUnits : Number(current["preço"]) || 0;
      matches.push({
        key: current.produto,
        product: current.produto,
        code: row.code || "",
        page: row.page,
        currentPrice: Number(current["preço"]) || 0,
        nextPrice,
        currentWeightKg: Number(current.peso) || null,
        nextWeightKg: row.weightKg / supplierUnits,
        priceOnRequest: row.priceOnRequest,
        changedPrice: Number.isFinite(row.price) && Math.abs((Number(current["preço"]) || 0) - nextPrice) > 0.0001,
        changedWeight: Math.abs((Number(current.peso) || 0) - row.weightKg / supplierUnits) > 0.0001,
      });
      continue;
    }
    if (existingKeySet.has(key)) continue;
    if (row.priceOnRequest) {
      uncertain.push({ ...row, current: null, reason: "Preço sob consulta na tabela; não é possível importar um valor numérico." });
      continue;
    }
    const exemplar = existing.find((product) => familyOf(product.produto, product.produto) === row.family);
    const sizeKey = `${row.family}|${dimensionsOf(row.sourceName)}`;
    if (exemplar && !seen.has(`new:${sizeKey}`)) {
      seen.add(`new:${sizeKey}`);
      const suffix = row.family === "frame-galvanized" ? " Galvanizado" : row.family === "frame-painted" ? " RAL 5005 / 7035" : "";
      additions.push({
        key: `new:${sizeKey}`,
        product: `${row.sourceName}${suffix}`.replace(/\s+/g, " ").trim(),
        code: row.code || "",
        page: row.page,
        nextPrice: row.price,
        nextWeightKg: row.weightKg,
        family: row.family,
        image: exemplar.image || "/favicon.png",
      });
    }
  }

  const shipping = parseShippingRows(allRows.filter((row) => row.page === 75));
  if (!shipping.length) throw new Error("Não consegui ler a tabela de portes da página 75 do PDF.");
  if (!matches.length) throw new Error("Não encontrei correspondências com os artigos ref. 3 do catálogo atual.");
  return {
    supplier: "EVORACKS",
    sourceFile: "TABELA_EVORACKS_2026.01.pdf",
    validFrom,
    importedAt: new Date().toISOString(),
    matches,
    additions,
    uncertain,
    skippedCount: skipped.length,
    unmatchedProducts: existing.filter((product) => !seen.has(product.produto)).map((product) => product.produto),
    shippingFreeFrom: 500,
    shipping,
    totals: {
      productsInSite: existing.length,
      matched: matches.length,
      priceChanges: matches.filter((item) => item.changedPrice).length,
      weightChanges: matches.filter((item) => item.changedWeight).length,
      additions: additions.length,
      uncertain: uncertain.length,
      notInSite: skipped.length,
      unmatchedInPdf: existing.filter((product) => !seen.has(product.produto)).length,
    },
  };
}

export function applyEvoracksPreview(preview, selectedAdditionKeys = []) {
  const existing = baseCatalog.produtos.filter((product) => product.ref === 3);
  const updates = new Map((preview?.matches || []).map((item) => [item.key, item]));
  const products = existing.map((product) => {
    const update = updates.get(product.produto);
    return update ? { ...product, "preço": update.nextPrice, peso: update.nextWeightKg, supplierCode: update.code, priceOnRequest: !!update.priceOnRequest } : product;
  });
  for (const item of preview?.additions || []) {
    if (!selectedAdditionKeys.includes(item.key)) continue;
    products.push({ ref: 3, produto: item.product, "preço": item.nextPrice, peso: item.nextWeightKg, supplierCode: item.code, image: item.image });
  }
  return { products, shipping: preview.shipping, shippingFreeFrom: preview.shippingFreeFrom || 500, sourceFile: preview.sourceFile, validFrom: preview.validFrom, importedAt: preview.importedAt };
}

