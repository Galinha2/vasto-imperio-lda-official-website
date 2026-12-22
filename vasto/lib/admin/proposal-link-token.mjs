import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const secret = () => {
  const value = process.env.ADMIN_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error('A chave privada do admin não está configurada.');
  return createHash('sha256').update('vasto-proposal-link-token-v1\0').update(value).digest();
};

export function sealProposalToken(proposalId, token) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secret(), iv);
  cipher.setAAD(Buffer.from(proposalId));
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
}

export function openProposalToken(proposalId, sealed) {
  const parts = String(sealed || '').split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('A ligação da proposta não está disponível.');
  const [, ivText, tagText, encryptedText] = parts;
  const iv = Buffer.from(ivText, 'base64url');
  const tag = Buffer.from(tagText, 'base64url');
  const encrypted = Buffer.from(encryptedText, 'base64url');
  if (iv.length !== 12 || tag.length !== 16 || encrypted.length > 128) throw new Error('A ligação da proposta não está disponível.');
  const decipher = createDecipheriv('aes-256-gcm', secret(), iv);
  decipher.setAAD(Buffer.from(proposalId));
  decipher.setAuthTag(tag);
  const token = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('A ligação da proposta não está disponível.');
  return token;
}
