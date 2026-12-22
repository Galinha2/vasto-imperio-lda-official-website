export function savedProposalContact(sale, recipient = '', profile = {}) {
  const details = sale?.orderDetails || {};
  return {
    name: String(profile.contactName || details.contactName || details.nomeContacto || profile.name || sale?.customerName || '').trim(),
    email: String(recipient || profile.email || details.email || '').trim(),
    phone: String(profile.phone || details.telefone || sale?.customerPhone || '').trim(),
  };
}
export function pendingProposalContact(sale) {
  const contact = sale?.portalContactRequest;
  if (!contact || contact.handledAt) return false;
  const note = (sale.customerNotes || []).find(note => (contact.noteId && note.id === contact.noteId) || (!contact.noteId && note.category === 'contactos' && note.createdAt === contact.at));
  return !note?.followUpCompletedAt;
}
