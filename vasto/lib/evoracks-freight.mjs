export function calculateEvoracksFreight(weightKg, rates = []) {
  const kg = Math.ceil(Number(weightKg) || 0);
  if (kg <= 0) return 0;
  const tier = rates.find((item) => kg >= item.minKg && (item.maxKg == null || kg <= item.maxKg));
  if (!tier) return null;
  return Number.isFinite(tier.pricePerKg) ? Number((kg * tier.pricePerKg).toFixed(2)) : tier.price;
}
