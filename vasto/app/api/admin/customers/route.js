import { NextResponse } from "next/server";
import { assertOrigin, assertSession } from "@/lib/admin/auth.mjs";
import { randomUUID } from "node:crypto";
import { listSales, listCustomerProfiles, saveCustomerProfile } from "@/lib/admin/store.mjs";
import { customerSuggestions } from "@/lib/admin/customer-suggestions.mjs";
export const dynamic = "force-dynamic";
const norm = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const key = c => c.nif ? `nif:${c.nif}` : `name:${norm(c.name)}`;
export async function GET(request) {
  try {
    assertSession(request);
    const url = new URL(request.url);
    const query = (url.searchParams.get("q") || "").slice(0, 150);
    const field = url.searchParams.get("field") === "nif" ? "nif" : "name";
    const all = url.searchParams.get('all') === '1';
    if (!all && query.trim().length < (field === 'nif' ? 1 : 2)) return NextResponse.json({customers:[]});
    const [sales, profiles] = await Promise.all([listSales({projection:'customers'}), listCustomerProfiles().catch(error => { if (all) throw error; return []; })]);
    const customers = new Map(customerSuggestions(sales, '', 'name', {all:true}).map(c => [key(c),c]));
    for (const {id,record} of profiles) { if (record.originalKey) customers.delete(record.originalKey); customers.set(key(record), {...record,id}); }
    const filtered = [...customers.values()].filter(c => all || norm(c[field]).startsWith(norm(query))).sort((a,b)=>a.name.localeCompare(b.name,'pt'));
    return NextResponse.json({customers:all ? filtered : filtered.slice(0,8)}, {headers:{'Cache-Control':'private, no-store'}});
  } catch (error) { return NextResponse.json({ error: "Não foi possível consultar clientes anteriores." }, { status: error.status || 500 }); }
}
export async function POST(request) {
  try {
    assertSession(request); assertOrigin(request);
    const input=await request.json();
    const clean=(value,max)=>String(value || '').trim().slice(0,max);
    if (input.action === 'remember-nif-address') {
      const nif = clean(input.nif, 9);
      const address = clean(input.address, 500);
      if (!/^\d{9}$/.test(nif) || !address) return NextResponse.json({error:'NIF ou morada inválidos.'},{status:400});
      const profiles = await listCustomerProfiles();
      const existing = profiles.find(profile => profile.record?.nif === nif);
      if (existing) {
        // A ficha pode ter sido editada manualmente. Nunca substituir uma morada já confirmada.
        if (existing.record.address?.trim()) return NextResponse.json({customer:{...existing.record,id:existing.id},alreadySaved:true});
        const record = {
          ...existing.record,
          name: clean(input.name,150) || existing.record.name || 'Cliente',
          nif,
          address,
        };
        await saveCustomerProfile(existing.id, record);
        return NextResponse.json({customer:{...record,id:existing.id},alreadySaved:false});
      }
      const record = {
        name: clean(input.name,150) || 'Cliente', nif, address,
        email:'', phone:'', originalKey:'',
      };
      const id = randomUUID();
      await saveCustomerProfile(id, record);
      return NextResponse.json({customer:{...record,id},alreadySaved:false});
    }
    const record={name:clean(input.name,150),nif:clean(input.nif,9),address:clean(input.address,500),email:clean(input.email,254),phone:clean(input.phone,80),originalKey:clean(input.originalKey,200)};
    if (!record.name || (record.nif && !/^\d{9}$/.test(record.nif)) || (record.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email))) return NextResponse.json({error:'Confirme o nome, o NIF e o email.'},{status:400});
    const profiles=await listCustomerProfiles();
    if (profiles.some(p=>p.id!==input.id && key(p.record)===key(record))) return NextResponse.json({error:'Já existe uma ficha com este NIF ou nome.'},{status:409});
    const id=input.id || randomUUID();
    await saveCustomerProfile(id,record);
    return NextResponse.json({customer:{...record,id}});
  } catch(error) { return NextResponse.json({error:'Não foi possível guardar o cliente. Confirme se a tabela de clientes foi criada no Supabase.'},{status:error.status || 500}); }
}
