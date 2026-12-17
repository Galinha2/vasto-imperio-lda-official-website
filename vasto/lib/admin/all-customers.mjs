import { listSales, listCustomerProfiles } from "./store.mjs";
import { customerSuggestions } from "./customer-suggestions.mjs";
const norm = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const key = c => c.nif ? `nif:${c.nif}` : `name:${norm(c.name)}`;

export async function allCustomers() {
    const [sales, profiles] = await Promise.all([listSales({projection:'customers'}), listCustomerProfiles()]);
    const customers = new Map(customerSuggestions(sales, '', 'name', {all:true}).map(c => [key(c),c]));
    for (const {id,record} of profiles) { if (record.originalKey) customers.delete(record.originalKey); customers.set(key(record), {...record,id}); }
    return [...customers.values()];
}
