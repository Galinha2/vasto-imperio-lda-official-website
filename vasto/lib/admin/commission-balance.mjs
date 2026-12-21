// Old paid months have no stored amount; preserve their fully-paid meaning.
export function commissionBalance(commission, payment = {}) {
  const total = Math.round(commission * 100);
  const received = payment.paidAmount == null
    ? (payment.paid ? total : 0)
    : Math.round(payment.paidAmount * 100);
  return {
    received: received / 100,
    remaining: Math.max(0, total - received) / 100,
    settled: total > 0 && received >= total,
  };
}
