import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const dataDirectory = () => path.resolve(process.env.ADMIN_DATA_DIR || path.join(process.cwd(), ".admin-data"));
const fail = (message, status = 503) => Object.assign(new Error(message), { status });

async function cloudRequest(endpoint, options = {}) {
  const response = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, "")}${endpoint}`, {
    ...options,
    cache: "no-store",
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      ...options.headers,
    },
  });
  if (!response.ok) {
    throw fail(response.status === 404
      ? "Falta criar a tabela do catálogo EVORACKS. Execute supabase/evoracks-catalog.sql no projeto Supabase."
      : "Não foi possível guardar ou consultar o catálogo EVORACKS no Supabase.", response.status === 404 ? 404 : 503);
  }
  return response;
}

export async function getEvoracksCatalog() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const rows = await (await cloudRequest("/rest/v1/admin_evoracks_catalog?id=eq.current&select=record&limit=1")).json();
      return rows[0]?.record || null;
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }
  if (process.env.SUPABASE_URL || process.env.SUPABASE_SERVICE_ROLE_KEY) throw fail("A configuração Supabase para o catálogo EVORACKS está incompleta.");
  if (process.env.VERCEL) throw fail("O catálogo EVORACKS ainda não está configurado. Execute supabase/evoracks-catalog.sql e configure o Supabase.");
  try { return JSON.parse(await readFile(path.join(dataDirectory(), "evoracks-catalog.json"), "utf8")); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

export async function saveEvoracksCatalog(record) {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    await cloudRequest("/rest/v1/admin_evoracks_catalog?on_conflict=id", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ id: "current", record, updated_at: new Date().toISOString() }),
    });
    return;
  }
  if (process.env.SUPABASE_URL || process.env.SUPABASE_SERVICE_ROLE_KEY) throw fail("A configuração Supabase para o catálogo EVORACKS está incompleta.");
  if (process.env.VERCEL) throw fail("O catálogo EVORACKS ainda não está configurado. Execute supabase/evoracks-catalog.sql e configure o Supabase.");
  const directory = dataDirectory();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, "evoracks-catalog.json");
  const temp = `${file}.${randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(record), { mode: 0o600 });
  await rename(temp, file);
}
