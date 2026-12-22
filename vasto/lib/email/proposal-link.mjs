const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
export function proposalEmailLink(url, count = 1) {
  const label = count > 1 ? 'Ver propostas e escolher orçamento' : 'Ver orçamento e adjudicar';
  return {
    text: `\n\n${label}: ${url}\nConsulte o orçamento completo e os desenhos, peça para ser contactado ou escolha a modalidade de pagamento para adjudicar. Esta ligação é privada; partilhe-a apenas com quem deve analisar a proposta.`,
    html: `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin-top:24px;border:1px solid #f0dfd4;border-radius:16px;background:#fff9f5"><tr><td style="padding:24px"><p style="margin:0 0 8px;font-size:16px;font-weight:bold;color:#252525">A sua proposta, num só lugar.</p><p style="margin:0 0 20px;font-size:13px;line-height:21px;color:#666">Consulte o orçamento completo e os desenhos, peça para ser contactado ou escolha como pretende adjudicar.</p><a href="${escape(url)}" style="display:inline-block;padding:14px 22px;background:#e64b10;border-radius:8px;color:#fff;text-decoration:none;font-size:14px;font-weight:bold">${label} &rarr;</a><p style="margin:16px 0 0;font-size:11px;line-height:18px;color:#777">Se o botão não funcionar, abra esta ligação:<br><a href="${escape(url)}" style="color:#b43b0d;word-break:break-all">${escape(url)}</a><br>Ligação privada. Partilhe apenas com quem deve analisar a proposta.</p></td></tr></table>`,
  };
}
