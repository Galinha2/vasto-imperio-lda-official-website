// A line override replaces the default discount; transport is never discounted.
export function lineDiscount(line, fallback = 0) {
  return line.isPortes ? 0 : Number(line.discountPercent ?? fallback) || 0;
}
export function lineNet(line, fallback = 0) {
  return line.total * (1 - lineDiscount(line, fallback) / 100);
}

// Selecting a new base rate applies it to all articles; later per-line edits
// can override it, including an explicit 0%. Delivery remains undiscounted.
export function applyBaseDiscount(lines) {
  return lines.map(line => line.isPortes ? line : { ...line, discountPercent: null });
}
