import { NextResponse } from "next/server";
import { assertSession, assertOrigin } from "@/lib/admin/auth.mjs";
import { updateSaleWorkflow, deleteSale, listSales, getSale, getPdf, rememberCustomerAddressFromQuote } from "@/lib/admin/store.mjs";
import { getEvoracksCatalog } from "@/lib/admin/evoracks-storage.mjs";
import { calculateEvoracksFreight } from "@/lib/evoracks-freight.mjs";
import { parseSalePdf } from "@/lib/admin/pdf.mjs";
import { signedEmail } from "@/lib/email/signature.mjs";
import { sendMailWithSentCopy } from "@/lib/email/send-with-sent-copy.mjs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    assertSession(request);
    const { id } = await params;
    const sale = await getSale(id);
    if (!sale || sale.mergedInto || sale.mergeArchived) return NextResponse.json({ error: 'Orçamento não encontrado.' }, { status: 404 });
    if (new URL(request.url).searchParams.get("deliveryDistance") === "1") {
      const params = new URL(request.url).searchParams;
      let fiscalAddress = String(sale.orderDetails?.moradaFiscal || "").trim();
      let storedAddress = String(sale.orderDetails?.moradaEnvio || fiscalAddress).trim();
      let addressFromPdf = false;
      let customerAddressSaved = null;
      if (!fiscalAddress) {
        try {
          const document = await getPdf(id);
          const parsed = await parseSalePdf(document.buffer, sale.fileName);
          fiscalAddress = String(parsed.customerAddress || "").trim();
          if (fiscalAddress) {
            addressFromPdf = true;
            if (!storedAddress) storedAddress = fiscalAddress;
          }
        } catch (error) {
          if (error.status) console.error("[admin-delivery-address] Não foi possível recuperar a morada fiscal do PDF.");
        }
      }
      if (fiscalAddress) {
        try {
          customerAddressSaved = Boolean(await rememberCustomerAddressFromQuote({ name: sale.customerName, nif: sale.nif, address: fiscalAddress, email: sale.orderDetails?.email, phone: sale.orderDetails?.telefone || sale.customerPhone }));
        } catch { customerAddressSaved = false; }
      }
      const suppliedAddress = String(params.get("address") || "").trim().slice(0, 500);
      const suppliedSource = ["ficha", "historico"].includes(params.get("addressSource")) ? params.get("addressSource") : "nif";
      const address = storedAddress || suppliedAddress;
      if (!address) return NextResponse.json({ error: "Este orçamento não tem uma morada de entrega para localizar." }, { status: 422 });
      // Industrial sites are often absent from map data. A Portuguese postcode
      // gives a dependable area-level location for the 50 km delivery check.
      const postalCode = address.match(/\b(\d{4}-\d{3})(?:\s+([^,]+))?/);
      const geocodingAddress = postalCode
        ? `${postalCode[1]} ${String(postalCode[2] || "").trim()}, Portugal`
        : `${address}, Portugal`;
      const locationPrecision = postalCode ? "postal_code" : "address";
      const query = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "pt", q: geocodingAddress });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${query}`, {
        headers: { "User-Agent": "VastoImperioAdmin/1.0 (geral@vastoimperio.pt)", "Accept-Language": "pt-PT,pt;q=0.9" },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw Object.assign(new Error("O serviço de localização está temporariamente indisponível."), { status: 502 });
      const matches = await response.json();
      const destination = matches?.[0];
      if (!destination || !Number.isFinite(Number(destination.lat)) || !Number.isFinite(Number(destination.lon))) {
        return NextResponse.json({ error: "Não foi possível localizar esta morada. Confirma que inclui localidade e código postal.", customerAddressSaved, matchedAddress: storedAddress || suppliedAddress, addressSource: addressFromPdf || sale.orderDetails?.moradaFiscal ? "orcamento" : suppliedSource }, { status: 422 });
      }
      const origins = [
        { name: "Benedita", lat: 39.4257209, lon: -8.9800702 },
        { name: "Santar (Nelas)", lat: 40.5708793, lon: -7.8958696 },
      ];
      const radians = (degrees) => degrees * Math.PI / 180;
      const distances = origins.map((origin) => {
        const latitudeDelta = radians(Number(destination.lat) - origin.lat);
        const longitudeDelta = radians(Number(destination.lon) - origin.lon);
        const haversine = Math.sin(latitudeDelta / 2) ** 2 + Math.cos(radians(origin.lat)) * Math.cos(radians(Number(destination.lat))) * Math.sin(longitudeDelta / 2) ** 2;
        const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
        return { name: origin.name, distanceKm: Math.round(distanceKm * 10) / 10, withinRadius: distanceKm <= 50 };
      });
      const nearest = distances.reduce((closest, item) => item.distanceKm < closest.distanceKm ? item : closest);
      let freight = null;
      let shippingRates = [];
      try {
        const catalog = await getEvoracksCatalog();
        shippingRates = Array.isArray(catalog?.shipping) ? catalog.shipping : [];
        const lines = sale.quoteLines || sale.orderDetails?.artigos || [];
        const supplierLines = lines.filter((line) => !line.isPortes && (line.supplierCode || /^3\./.test(String(line.refCompleta || ""))));
        const weightKg = supplierLines.reduce((sum, line) => sum + (Number(line.peso) || 0) * (Number(line.unidades) || 0), 0);
        if (catalog?.shipping?.length && weightKg > 0) freight = { weightKg: Math.round(weightKg * 100) / 100, expressPrice: calculateEvoracksFreight(weightKg, catalog.shipping) };
      } catch { /* Distance classification remains available when the supplier catalog is not configured. */ }
      return NextResponse.json({ distances, nearestBase: nearest.name, withinRadius: distances.some((item) => item.withinRadius), matchedAddress: destination.display_name, locationPrecision, addressSource: addressFromPdf || sale.orderDetails?.moradaEnvio || sale.orderDetails?.moradaFiscal ? "orcamento" : suppliedSource, customerAddressSaved, freight, shippingRates }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ sale }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return NextResponse.json({ error: error.status ? error.message : 'Não foi possível consultar o orçamento.' }, { status: error.status || 500 }); }
}

export async function PATCH(request, { params }) {
  try {
    assertSession(request);
    assertOrigin(request);
    const { id } = await params;
    const updates = await request.json();
    const previousSale = updates.deliveryScheduledDate || updates.notifyCustomerOfCancellation ? await getSale(id) : null;
    const sale = await updateSaleWorkflow(id, updates);
    let deliveryNotice;
    if (updates.deliveryScheduledDate && updates.deliveryScheduledDate !== previousSale?.deliveryScheduledDate) {
      const email = String(sale.orderDetails?.email || sale.emailSentTo || "").trim();
      if (!email) deliveryNotice = { status: "no_email" };
      else if (!["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].every((key) => process.env[key])) deliveryNotice = { status: "failed" };
      else {
        try {
          const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT), secure: Number(process.env.SMTP_PORT) === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
          const formattedDate = new Intl.DateTimeFormat("pt-PT", { dateStyle: "long", timeZone: "Europe/Lisbon" }).format(new Date(`${updates.deliveryScheduledDate}T12:00:00Z`));
          const quoteRef = sale.quoteNumber ? `#${sale.quoteNumber}` : `#${sale.id.slice(0, 8)}`;
          const dateChanged = Boolean(previousSale?.deliveryScheduledDate);
          const subject = `${dateChanged ? "Atualização da data de entrega" : "Data de entrega confirmada"} · Orçamento ${quoteRef}`;
          const message = `Olá${sale.customerName ? `, ${sale.customerName}` : ""},\n\n${dateChanged ? `A data de entrega da sua encomenda (${quoteRef}) foi alterada. A nova data confirmada é ${formattedDate}.` : `Confirmamos que a data de entrega da sua encomenda (${quoteRef}) ficou marcada para ${formattedDate}.`}\n\nSe precisar de esclarecer alguma questão, responda a este email ou contacte-nos através do número +351 928 348 117.\n\nObrigado pela confiança.`;
          const signatureLogo = await readFile(path.join(process.cwd(), "public", "logo.png"));
          await sendMailWithSentCopy(transporter, { from: process.env.SMTP_USER, to: email, replyTo: "geral@vastoimperio.pt", subject, ...signedEmail(message), attachments: [{ filename: "vasto-imperio.png", content: signatureLogo, contentType: "image/png", cid: "vasto-signature-logo", contentDisposition: "inline" }] });
          deliveryNotice = { status: "sent", email };
        } catch (error) {
          console.error("[admin-delivery-date-email]", error.message);
          deliveryNotice = { status: "failed" };
        }
      }
    }
    let cancellationNotice;
    if (updates.notifyCustomerOfCancellation === true && previousSale?.status === "confirmada" && sale.status !== "confirmada") {
      const email = String(sale.orderDetails?.email || sale.emailSentTo || "").trim();
      if (!email) cancellationNotice = { status: "no_email" };
      else if (!["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].every((key) => process.env[key])) cancellationNotice = { status: "failed" };
      else {
        try {
          const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT), secure: Number(process.env.SMTP_PORT) === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
          const quoteRef = sale.quoteNumber ? `#${sale.quoteNumber}` : `#${sale.id.slice(0, 8)}`;
          const message = `Olá${sale.customerName ? `, ${sale.customerName}` : ""},\n\nInformamos que a encomenda associada ao orçamento ${quoteRef} foi cancelada e já não se encontra em processamento.\n\nSe esta alteração não corresponder ao que esperava ou precisar de algum esclarecimento, responda a este email ou contacte-nos através do número +351 928 348 117.\n\nCom os melhores cumprimentos,\nVasto Império Lda.`;
          const signatureLogo = await readFile(path.join(process.cwd(), "public", "logo.png"));
          await sendMailWithSentCopy(transporter, { from: process.env.SMTP_USER, to: email, replyTo: "geral@vastoimperio.pt", subject: `Aviso de cancelamento da encomenda · Orçamento ${quoteRef}`, ...signedEmail(message), attachments: [{ filename: "vasto-imperio.png", content: signatureLogo, contentType: "image/png", cid: "vasto-signature-logo", contentDisposition: "inline" }] });
          cancellationNotice = { status: "sent", email };
        } catch (error) {
          console.error("[admin-order-cancellation-email]", error.message);
          cancellationNotice = { status: "failed" };
        }
      }
    }
    return NextResponse.json({ sale, ...(deliveryNotice ? { deliveryNotice } : {}), ...(cancellationNotice ? { cancellationNotice } : {}), ...(updates.status && sale.quoteGroupId ? { sales: await listSales() } : {}) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return NextResponse.json({ error: error.status ? error.message : "Não foi possível atualizar o estado." }, { status: error.status || 500 }); }
}

export async function DELETE(request, { params }) {
  try {
    assertSession(request);
    assertOrigin(request);
    const { id } = await params;
    await deleteSale(id);
    return NextResponse.json({ deleted: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error.status ? error.message : "Não foi possível eliminar o orçamento." }, { status: error.status || 500 });
  }
}
