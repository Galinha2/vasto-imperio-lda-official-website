import catalogue from '../../assets/orcamento.json' with { type: 'json' };
const normalized = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[×✕]/g, 'x').replace(/\s+/g, '');
const counts = new Map(), references = new Map(), names = new Map();
for (const product of catalogue.produtos) {
  const index = (counts.get(product.ref) || 0) + 1;
  counts.set(product.ref, index);
  const image = typeof product.image === 'string' && product.image.startsWith('/orcamento/') && product.image !== '/orcamento/.png' ? product.image : null;
  const entry = { name: normalized(product.produto), image };
  references.set(`${product.ref}.${index}`, entry);
  if (image) { const candidates = names.get(entry.name) || new Set(); candidates.add(image); names.set(entry.name, candidates); }
}
export function proposalArticleImage(article) {
  const name = normalized(article.name);
  if (!name) return null;
  const match = references.get(String(article.reference || '').trim());
  if (match?.name === name) return match.image;
  // The full product name can still identify older references; never guess a family image.
  const candidates = names.get(name);
  return candidates?.size === 1 ? [...candidates][0] : null;
}
export function withProposalArticleImages(quote) {
  return { ...quote, articles: (quote.articles || []).map(article => ({ ...article, image: proposalArticleImage(article) })) };
}
