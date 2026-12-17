import { customerEmail } from './customer-email.mjs';

export function mailingRecipients(customers) {
  const recipients = new Map();
  for (const customer of customers) {
    try {
      const email = customerEmail(customer.email).toLowerCase();
      if (email && !recipients.has(email)) recipients.set(email, { name: customer.name, email });
    } catch { /* Invalid saved addresses are excluded from the mailing. */ }
  }
  return [...recipients.values()];
}

export function selectedMailingRecipients(customers, selected) {
  const allowed = new Set(mailingRecipients(customers).map(item => item.email));
  if (!Array.isArray(selected) || !selected.length || selected.some(email => typeof email !== 'string' || !allowed.has(email))) {
    throw Object.assign(new Error('Reabra a janela e confirme os destinatários guardados.'), { status: 400 });
  }
  return [...new Set(selected)];
}
