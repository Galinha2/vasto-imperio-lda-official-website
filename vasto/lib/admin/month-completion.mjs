import { commissionBalance } from "./commission-balance.mjs";

// Only client-confirmed orders determine whether a month is settled.
export function isMonthComplete(sales, commissionPayment, defaultRate = 15) {
  const confirmed = sales.filter(sale => sale.status === 'confirmada' && !sale.quoteNotSelected);
  const commission = Math.round(confirmed.reduce((total, sale) => total + Math.round((Number(sale.subtotal) || 0) * 100), 0) * (commissionPayment?.commissionRate ?? defaultRate) / 100) / 100;
  const paid = commissionPayment?.paidAmount == null ? commissionPayment?.paid === true : commissionBalance(commission, commissionPayment).remaining === 0;
  return paid && confirmed.length > 0
    && confirmed.every(sale => sale.paymentStatus === 'pago' && sale.deliveryStatus === 'entregue');
}
