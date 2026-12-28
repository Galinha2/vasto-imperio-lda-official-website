import { quoteFilename } from "../../lib/quote-filenames.mjs";
import { sendMailWithSentCopy } from "../../lib/email/send-with-sent-copy.mjs";
import nodemailer from "nodemailer";
import formidable from "formidable";
import fs from "fs";
import { saveSimulatorOrderToSales } from "../../lib/admin/simulator-order-sales.mjs";

export const config = { api: { bodyParser: false }, maxDuration: 60 };

const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]));

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  let temporaryFiles = [];
  try {
    const form = formidable({ multiples: false, maxFiles: 3, maxFileSize: 15 * 1024 * 1024 });
    const { fields, files } = await new Promise((resolve, reject) => {
      form.parse(req, (error, parsedFields, parsedFiles) => {
        if (error) reject(error);
        else resolve({ fields: parsedFields, files: parsedFiles });
      });
    });
    temporaryFiles = Object.values(files).flat().filter(Boolean).map((file) => file.filepath);
    const rawData = Array.isArray(fields.dados) ? fields.dados[0] : fields.dados;
    const data = JSON.parse(rawData || "{}");
    const { nome, nif, moradaFiscal, moradaEnvioIgual, moradaEnvio, montagem, telefone, email, observacoes, total, detalhes, artigos, idioma, tipoEncomenda, configuracoes } = data;
    const equipmentOrder = tipoEncomenda === "equipamento";
    if (!nome?.trim() || !/^\d{9}$/.test(String(nif || "")) || !moradaFiscal?.trim() || (!moradaEnvioIgual && !moradaEnvio?.trim()) || !telefone?.trim() || !email?.trim() || !Number.isFinite(Number(total))) {
      return res.status(400).json({ error: "Preencha os dados obrigatórios e confirme o NIF." });
    }
    const uploadedImage = Array.isArray(files.imagem) ? files.imagem[0] : files.imagem;
    const uploadedPdf = Array.isArray(files.orcamento) ? files.orcamento[0] : files.orcamento;
    const uploaded3d = Array.isArray(files.imagem3d) ? files.imagem3d[0] : files.imagem3d;
    if (uploaded3d && (uploaded3d.mimetype !== "image/jpeg" || uploaded3d.size > 4 * 1024 * 1024)) return res.status(400).json({ error: "O desenho 3D deve ser JPG e ter até 4 MB." });
    if (!uploadedImage || !uploadedPdf) return res.status(400).json({ error: equipmentOrder ? "A imagem do equipamento e a folha de orçamento são obrigatórios." : "O desenho e a folha de orçamento são obrigatórios." });
    if (!process.env.SMTP_HOST || !process.env.SMTP_PORT || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      throw new Error("Faltam variáveis de ambiente do SMTP");
    }

    const items = Array.isArray(artigos) ? artigos : [];
    const containsPicking = items.some((item) => /picking|^\s*3(?:\.|\s|$)/i.test(`${item?.produto || ""} ${item?.refCompleta || ""}`))
      || /estantes?\s*(?:de\s*)?picking/i.test(String(detalhes || ""))
      || (Array.isArray(configuracoes) && configuracoes.some((item) => /picking/i.test(`${item?.label || ""} ${item?.details || ""}`)));
    const listRows = items.map((item) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e5e5e7">${escapeHtml(item.refCompleta || "")}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e5e7">${escapeHtml(item.produto || "")}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e5e7;text-align:right">${escapeHtml(item.unidades || 0)}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e5e7;text-align:right">${Number(item.total || 0).toFixed(2).replace(".", ",")} €</td>
      </tr>`).join("");
    const confirmationItemRows = items.map((item) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e5e5e7">${escapeHtml(item.refCompleta || "")}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e5e7">${escapeHtml(item.produto || "")}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e5e7;text-align:right">${escapeHtml(item.unidades || 0)}</td>
      </tr>`).join("");
    const row = (label, value) => `<tr><td style="padding:7px 0;width:180px;color:#6e6e73"><strong>${label}</strong></td><td style="padding:7px 0">${escapeHtml(value || "—")}</td></tr>`;
    const shippingAddress = moradaEnvioIgual ? moradaFiscal : moradaEnvio;
    const html = `
      <div style="font-family:Arial,sans-serif;color:#1d1d1f;max-width:760px;margin:auto">
        <h2 style="margin-bottom:6px">${equipmentOrder ? "Nova encomenda de equipamento" : "Nova encomenda do simulador"}</h2>
        <p style="margin-top:0;color:#6e6e73">Pedido recebido através do website Vasto Império.</p>
        <table style="width:100%;border-collapse:collapse;margin:24px 0">
          ${row("Nome", nome)}${row("NIF", nif)}${row("Morada fiscal", moradaFiscal)}${row("Morada de envio", shippingAddress)}${equipmentOrder ? "" : row("Montagem", montagem ? "Sim" : "Não")}${row("Telefone", telefone)}${row("Email", email)}${row("Observações", observacoes)}
        </table>
        <h3 style="margin-bottom:8px">Lista técnica · uso interno Vasto Império</h3>
        <p style="white-space:pre-line;color:#424245">${escapeHtml(detalhes || "")}</p>
        <table style="width:100%;border-collapse:collapse;margin-top:14px">
          <thead><tr style="background:#f5f5f7;text-align:left"><th style="padding:8px">Ref.</th><th style="padding:8px">Artigo</th><th style="padding:8px;text-align:right">Qtd.</th><th style="padding:8px;text-align:right">Total</th></tr></thead>
          <tbody>${listRows}</tbody>
        </table>
        <p style="margin-top:20px;font-size:18px"><strong>Valor final: ${Number(total).toFixed(2).replace(".", ",")} € + IVA à taxa legal em vigor. Transporte não incluído.</strong></p>
        ${containsPicking ? `<div style="margin-top:20px;padding:16px 18px;border:1px solid #dfe3e8;border-radius:12px;background:#f7f8fa"><h3 style="margin:0 0 10px;color:#1d1d1f">Opções de entrega</h3><p style="margin:6px 0"><strong>Entrega prioritária:</strong> através de transportadora, com um custo adicional de 73,90 €, para que receba o material com a maior brevidade possível.</p><p style="margin:6px 0"><strong>Entrega gratuita:</strong> oferecemos o transporte, mediante um prazo de entrega que poderá estender-se até 15 dias.</p></div>` : ""}
      </div>`;

    const english = idioma === "en";
    const confirmationRow = (label, value) => `<tr><td style="padding:8px 0;width:190px;color:#6e6e73;vertical-align:top"><strong>${escapeHtml(label)}</strong></td><td style="padding:8px 0">${escapeHtml(value || "—")}</td></tr>`;
    const confirmationHtml = `
      <div style="font-family:Arial,sans-serif;color:#1d1d1f;max-width:760px;margin:auto">
        <h2 style="margin-bottom:6px">${english ? "Order confirmation" : "Confirmação da encomenda"}</h2>
        <p style="margin-top:0;color:#6e6e73">${english ? `Hello ${escapeHtml(nome)}, we received your order request. Here is a copy of the information you submitted.` : `Olá ${escapeHtml(nome)}, recebemos o seu pedido de encomenda. Segue uma cópia dos dados que submeteu.`}</p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0">
          ${confirmationRow(english ? "Name" : "Nome", nome)}
          ${confirmationRow(english ? "Tax number" : "NIF", nif)}
          ${confirmationRow(english ? "Billing address" : "Morada fiscal", moradaFiscal)}
          ${confirmationRow(english ? "Shipping address" : "Morada de envio", shippingAddress)}
          ${equipmentOrder ? "" : confirmationRow(english ? "Assembly" : "Montagem", montagem ? (english ? "Yes" : "Sim") : (english ? "No" : "Não"))}
          ${confirmationRow(english ? "Phone" : "Contacto telefónico", telefone)}
          ${confirmationRow(english ? "Email" : "Email", email)}
          ${confirmationRow(english ? "Notes" : "Observações", observacoes)}
          ${confirmationRow(english ? "Configuration" : "Configuração", detalhes)}
        </table>
        <h3 style="margin:24px 0 8px">${english ? "Items" : "Artigos"}</h3>
        <table style="width:100%;border-collapse:collapse">
          <thead><tr style="background:#f5f5f7;text-align:left"><th style="padding:8px">Ref.</th><th style="padding:8px">${english ? "Item" : "Artigo"}</th><th style="padding:8px;text-align:right">${english ? "Qty." : "Qtd."}</th></tr></thead>
          <tbody>${confirmationItemRows}</tbody>
        </table>
        <p style="margin-top:20px;font-size:18px"><strong>${english ? "Final value" : "Valor final"}: ${Number(total).toFixed(2).replace(".", ",")} € ${english ? "+ VAT at the applicable rate. Delivery is not included." : "+ IVA à taxa legal em vigor. Transporte não incluído."}</strong></p>
        ${containsPicking ? english ? `<div style="margin-top:20px;padding:16px 18px;border:1px solid #dfe3e8;border-radius:12px;background:#f7f8fa"><h3 style="margin:0 0 10px;color:#1d1d1f">Delivery options</h3><p style="margin:6px 0"><strong>Priority delivery:</strong> by carrier, with an additional cost of €73.90, so you can receive the goods as soon as possible.</p><p style="margin:6px 0"><strong>Free delivery:</strong> delivery is included, with a lead time that may extend up to 15 days.</p></div>` : `<div style="margin-top:20px;padding:16px 18px;border:1px solid #dfe3e8;border-radius:12px;background:#f7f8fa"><h3 style="margin:0 0 10px;color:#1d1d1f">Opções de entrega</h3><p style="margin:6px 0"><strong>Entrega prioritária:</strong> através de transportadora, com um custo adicional de 73,90 €, para que receba o material com a maior brevidade possível.</p><p style="margin:6px 0"><strong>Entrega gratuita:</strong> oferecemos o transporte, mediante um prazo de entrega que poderá estender-se até 15 dias.</p></div>` : ""}
        <p style="color:#6e6e73">${english ? "Our team will contact you to follow up on your request." : "A equipa da Vasto Império entrará em contacto para dar seguimento ao pedido."}</p>
      </div>`;

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      tls: { rejectUnauthorized: false },
    });
    const imageAttachment = fs.readFileSync(uploadedImage.filepath);
    const pdfBuffer = fs.readFileSync(uploadedPdf.filepath);
    const fileInfo = { customerName: nome, details: detalhes, lines: items };
    const imageFilename = quoteFilename(fileInfo, equipmentOrder ? "Equipamento" : "Desenho", "jpg");
    const drawing3d = uploaded3d ? { filename: quoteFilename(fileInfo, "Desenho 3D", "jpg"), content: fs.readFileSync(uploaded3d.filepath), contentType: "image/jpeg" } : null;
    await sendMailWithSentCopy(transporter, {
      from: process.env.SMTP_USER,
      to: "geral@vastoimperio.pt",
      replyTo: email,
      subject: `${equipmentOrder ? "Encomenda de equipamento" : "Encomenda do simulador"} | ${nome.trim()}`,
      html,
      attachments: [
        { filename: imageFilename, content: imageAttachment, contentType: "image/jpeg" },
        { filename: quoteFilename(fileInfo), content: pdfBuffer, contentType: "application/pdf" },
        ...(drawing3d ? [drawing3d] : []),
      ],
    });
    await sendMailWithSentCopy(transporter, {
      from: process.env.SMTP_USER,
      to: email,
      replyTo: "geral@vastoimperio.pt",
      subject: `${english ? "Order confirmation" : "Confirmação da encomenda"} | ${nome.trim()}`,
      html: confirmationHtml,
      attachments: [
        { filename: imageFilename, content: imageAttachment, contentType: "image/jpeg" },
        { filename: quoteFilename(fileInfo), content: pdfBuffer, contentType: "application/pdf" },
        ...(drawing3d ? [drawing3d] : []),
      ],
    });
    const imageBuffer = imageAttachment;
    const cleanText = (value, maxLength) => typeof value === "string" ? value.trim().slice(0, maxLength) : "";
    const salesOrderDetails = {
      email: cleanText(email, 254),
      telefone: cleanText(telefone, 40),
      moradaFiscal: cleanText(moradaFiscal, 500),
      moradaEnvio: cleanText(shippingAddress, 500),
      montagem: equipmentOrder ? null : Boolean(montagem),
      observacoes: cleanText(observacoes, 2000),
      detalhes: cleanText(detalhes, 20000),
      configuracoes: tipoEncomenda === "carrinho" && Array.isArray(configuracoes) ? configuracoes.slice(0, 10).map((entry) => ({ nome: cleanText(entry.label, 100), quantidade: Number(entry.quantity) || 1, detalhes: cleanText(entry.details, 2000) })) : undefined,
      artigos: items.filter((item) => item && typeof item === "object").slice(0, 1000).map((item) => ({
        refCompleta: cleanText(item.refCompleta, 80),
        produto: cleanText(item.produto, 180),
        unidades: Number.isFinite(Number(item.unidades)) ? Number(item.unidades) : 0,
        total: Number.isFinite(Number(item.total)) ? Number(item.total) : 0,
      })),
    };
    await saveSimulatorOrderToSales({
      pdfBuffer,
      imageBuffer,
      imageName: imageFilename,
      imageContentType: uploadedImage.mimetype || "image/jpeg",
      additionalImages: drawing3d ? [{ buffer: drawing3d.content, name: drawing3d.filename, contentType: drawing3d.contentType }] : [],
      orderDetails: salesOrderDetails,
    });
    return res.status(200).json({ message: "Encomenda enviada com sucesso." });
  } catch (error) {
    console.error("Erro ao enviar encomenda do simulador:", error);
    return res.status(500).json({ error: "Não foi possível enviar a encomenda neste momento." });
  } finally {
    temporaryFiles.forEach((filepath) => {
      try { fs.unlinkSync(filepath); } catch { /* temporary upload may already be removed */ }
    });
  }
}
