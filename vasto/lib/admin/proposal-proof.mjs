import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { storageMode } from './store.mjs';
import { MAX_PROPOSAL_PROOF_BYTES } from '../proposal-proof-policy.mjs';
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const bucket = 'proposal-proofs';
const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const validPath = value => typeof value === 'string' && new RegExp(`^${uuid}/${uuid}\\.(pdf|jpg|png|webp)$`).test(value);
const directory = () => path.resolve(process.env.ADMIN_DATA_DIR || '.admin-data', 'proposal-proofs');
async function cloud(resource, options = {}) {
  const response = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/storage/v1/${resource}`, { ...options, cache: 'no-store', headers: {
    apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, ...options.headers,
  } });
  if (!response.ok) throw fail('Não foi possível guardar ou consultar o comprovativo. Confirme a configuração de supabase/quote-proposals.sql.', 503);
  return response;
}
export async function prepareProposalProof(file, proposalId) {
  if (!file || typeof file.arrayBuffer !== 'function' || !file.size) throw fail('Anexe o comprovativo da transferência para concluir a adjudicação.');
  if (file.size > MAX_PROPOSAL_PROOF_BYTES) throw fail('O comprovativo deve ter até 3 MB.', 413);
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!buffer.length || buffer.length > MAX_PROPOSAL_PROOF_BYTES) throw fail('O comprovativo deve ter até 3 MB.', 413);
  let contentType, extension;
  if (buffer.subarray(0, 5).toString() === '%PDF-' && buffer.subarray(-2048).includes(Buffer.from('%%EOF'))) { contentType = 'application/pdf'; extension = 'pdf'; }
  else {
    try {
      const metadata = await sharp(buffer, { limitInputPixels: 20_000_000 }).metadata();
      const types = { jpeg: ['image/jpeg', 'jpg'], png: ['image/png', 'png'], webp: ['image/webp', 'webp'] };
      if (!types[metadata.format] || !metadata.width || !metadata.height || metadata.width * metadata.height > 20_000_000 || (metadata.pages || 1) > 1) throw new Error();
      [contentType, extension] = types[metadata.format];
    } catch { throw fail('Escolha um comprovativo válido em PDF, JPG, PNG ou WebP.'); }
  }
  const stem = path.basename(String(file.name || 'comprovativo')).replace(/[\u0000-\u001f\u007f]/g, '').replace(/[\\/]/g, '_').replace(/\.[^.]+$/, '').slice(0, 100) || 'comprovativo';
  const name = `${stem}.${extension}`;
  const proof = { id: randomUUID(), name, contentType, size: buffer.length, uploadedAt: new Date().toISOString() };
  proof.storagePath = `${proposalId}/${proof.id}.${extension}`;
  if (!validPath(proof.storagePath)) throw fail('Proposta inválida.');
  return { proof, buffer };
}
export async function saveProposalProof({ proof, buffer }) {
  if (!validPath(proof.storagePath)) throw fail('Comprovativo inválido.');
  if (storageMode() === 'cloud') await cloud(`object/${bucket}/${proof.storagePath}`, { method: 'POST', headers: { 'Content-Type': proof.contentType, 'x-upsert': 'false' }, body: buffer });
  else { const file = path.join(directory(), proof.storagePath); await mkdir(path.dirname(file), { recursive: true, mode: 0o700 }); await writeFile(file, buffer, { flag: 'wx', mode: 0o600 }); }
}
export async function removeProposalProof(proof) {
  if (!validPath(proof.storagePath)) throw fail('Comprovativo inválido.');
  if (storageMode() === 'cloud') await cloud(`object/${bucket}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [proof.storagePath] }) });
  else try { await unlink(path.join(directory(), proof.storagePath)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}
export async function readProposalProof(proof) {
  if (!proof || !validPath(proof.storagePath)) throw fail('Comprovativo não encontrado.', 404);
  const buffer = storageMode() === 'cloud'
    ? Buffer.from(await (await cloud(`object/authenticated/${bucket}/${proof.storagePath}`)).arrayBuffer())
    : await readFile(path.join(directory(), proof.storagePath));
  return { proof, buffer };
}
export function publicProof(proof) {
  if (!proof) return null;
  return { name: proof.name, contentType: proof.contentType, size: proof.size, uploadedAt: proof.uploadedAt };
}
