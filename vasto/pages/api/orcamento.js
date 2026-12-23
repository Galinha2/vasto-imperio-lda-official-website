import { sendMailWithSentCopy } from "../../lib/email/send-with-sent-copy.mjs";
// pages/api/orcamento.js
import nodemailer from "nodemailer";
import formidable from "formidable";
import fs from "fs";

export const config = {
  maxDuration: 60,
  api: { bodyParser: false }, // necessário para multipart/form-data
};

const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]));

const fieldValue = (value) => Array.isArray(value) ? String(value[0] || "") : String(value || "");

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  try {
    // validar variáveis de ambiente
    if (!process.env.SMTP_HOST || !process.env.SMTP_PORT || !process.env.SMTP_USER || !process.env.SMTP_PASS || !process.env.RECEIVER_EMAIL) {
      throw new Error("Faltam variáveis de ambiente do SMTP");
    }

    // parse do formulário multipart
    const form = formidable({ multiples: true, maxFiles: 3, maxFileSize: 3 * 1024 * 1024, maxTotalFileSize: 3 * 1024 * 1024, maxFieldsSize: 64 * 1024 });
    const { fields, files } = await new Promise((resolve, reject) => {
      form.parse(req, (err, fields, files) => {
        if (err) reject(err);
        else resolve({ fields, files });
      });
    });

    const nameStr = fieldValue(fields.name).trim();
    const emailStr = fieldValue(fields.email).trim();
    const phoneStr = fieldValue(fields.phone).trim();
    const bodyStr = fieldValue(fields.body).trim();
    const topicStr = fieldValue(fields.topic).trim();
    const referenceStr = fieldValue(fields.reference).trim();

    if (!nameStr || !emailStr || !bodyStr || !topicStr || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr)) {
      return res.status(400).json({ error: "Preencha os campos obrigatórios e indique um email válido." });
    }

    const smtpPort = Number(process.env.SMTP_PORT);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
      tls: {
        rejectUnauthorized: false,        // ignora mismatch de certificado
      },
    });

    const attachments = [];
    if (files.attachment) {
      const fileArray = Array.isArray(files.attachment) ? files.attachment.slice(0, 3) : [files.attachment];
      for (const file of fileArray) {
        if (!file || (!String(file.mimetype || "").startsWith("image/") && file.mimetype !== "application/pdf")) {
          return res.status(400).json({ error: "Os anexos devem ser imagens ou ficheiros PDF." });
        }
        attachments.push({
          filename: String(file.originalFilename || "anexo").replace(/[\r\n]/g, ""),
          content: fs.readFileSync(file.filepath),
        });
      }
    }

    const detailsRow = (label, value) => `<tr><td style="padding:10px 0;width:170px;color:#6e6e73;vertical-align:top"><strong>${escapeHtml(label)}</strong></td><td style="padding:10px 0;color:#1d1d1f">${escapeHtml(value || "—")}</td></tr>`;

    const html = `
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f2f2f2;padding:20px;font-family:Arial,sans-serif;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:8px;padding:20px;">
        <tr>
          <td style="text-align:center;padding-bottom:20px;">
            <h2 style="margin:0;color:#1d1d1f;">Novo contacto pelo site</h2>
          </td>
        </tr>
        <tr>
          <td style="padding:10px 0;">
            <strong>Nome / empresa</strong><br/>
            <span>${escapeHtml(nameStr)}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:10px 0;">
            <strong>Email:</strong><br/>
            <span>${escapeHtml(emailStr)}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:10px 0;">
            <strong>Telemóvel:</strong><br/>
            <span>${escapeHtml(phoneStr || "Não indicado")}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:10px 0;">
            <table width="100%" cellpadding="0" cellspacing="0">${detailsRow("Motivo do contacto", topicStr)}${referenceStr ? detailsRow("Referência", referenceStr) : ""}<tr><td colspan="2" style="padding-top:12px"><strong>Mensagem</strong><div style="margin-top:8px;white-space:pre-line">${escapeHtml(bodyStr)}</div></td></tr></table>
          </td>
        </tr>
        <tr>
          <td style="padding-top:30px;text-align:center;font-size:12px;color:#777;">
            Pedido enviado através do formulário do website
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
`;
    await sendMailWithSentCopy(transporter, {
      from: process.env.SMTP_USER,
      to: process.env.RECEIVER_EMAIL,
      replyTo: emailStr,
      subject: `Contacto pelo site | ${topicStr} | ${nameStr}`.replace(/[\r\n]/g, " ").slice(0, 180),
      html,
      attachments,
    });

    return res.status(200).json({ message: "Enviado com sucesso" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Não foi possível enviar o pedido. Verifique as configurações de email ou tente novamente mais tarde." });
  }
}
