export const PROPOSAL_IBAN = 'PT50 0170 3378 0304 0019 8612 2';
export const proposalCurrency = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });

export function paymentAmounts(total) {
  if (!Number.isFinite(total) || total < 0 || total >= 1e10) throw new Error('Total de orçamento inválido.');
  const cents = Math.round(total * 100);
  const deposit = Math.round(cents / 3);
  return { total: cents / 100, deposit: deposit / 100, balance: (cents - deposit) / 100 };
}

// Only explicit public fields determine whether an emailed offer is still current.
export function proposalIdentity(sale) {
  return {
    quoteRevision: sale.quoteRevision || 0,
    customerName: sale.customerName ?? null, nif: sale.nif ?? null,
    subtotal: sale.subtotal ?? null, vat: sale.vat ?? null, total: sale.total ?? null,
    quoteLines: sale.quoteLines ?? null, discountPercent: sale.discountPercent ?? null,
    orderDetails: sale.orderDetails ?? null, images: sale.images || [],
    mergedInto: sale.mergedInto ?? null, mergeArchived: sale.mergeArchived ?? null,
  };
}

export function publicQuote(sale, editable = null) {
  const lines = editable?.lines || [];
  const discount = editable?.discount || 0;
  const articles = lines.map((line) => {
    const rate = line.isPortes ? 0 : Number(line.discountPercent ?? discount) || 0;
    return { reference: String(line.refCompleta || ''), name: String(line.produto || ''), quantity: line.unidades,
      unitPrice: line.preco, discount: rate, net: Math.round(line.total * (1 - rate / 100) * 100) / 100 };
  });
  const discounts = [...new Set(articles.filter(line => line.discount > 0).map(line => line.discount))];
  const discountedArticles = articles.filter((line, index) => !lines[index]?.isPortes);
  const uniformDiscount = discounts.length === 1 && discountedArticles.every(line => line.discount === discounts[0]) ? discounts[0] : null;
  const discountValue = Math.round(lines.reduce((sum, line) => sum + line.total * (line.isPortes ? 0 : Number(line.discountPercent ?? discount) || 0) / 100, 0) * 100) / 100;
  return {
    saleId: sale.id, number: sale.quoteNumber || '', customerName: sale.customerName, nif: sale.nif || '',
    issuedAt: sale.issuedAt, details: sale.quoteDetails || sale.orderDetails?.detalhes || '',
    subtotal: sale.subtotal, vat: sale.vat, total: sale.total, ...paymentAmounts(sale.total),
    articles, discountPercent: uniformDiscount, discountValue,
    images: (sale.images || []).map(image => ({ id: image.id, name: image.name, contentType: image.contentType })),
  };
}
