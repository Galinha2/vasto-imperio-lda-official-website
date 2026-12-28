"use client";
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { mailingRecipients } from '@/lib/admin/customer-mailing.mjs';
import { attachmentAccept, attachmentType } from '@/lib/email/attachments.mjs';
import { emailSignature } from '@/lib/email/signature.mjs';
import styles from './QuoteEmailButton.module.css';
import AdminEmailSendingOverlay from './AdminEmailSendingOverlay';
import { playSuccessCue, prepareSuccessCue } from '@/lib/ui/send-cue.mjs';

export default function CustomerMailingButton({ customers, loading }) {
  const recipients = useMemo(() => mailingRecipients(customers), [customers]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  function start() { setSelected(recipients.map(item => item.email)); setFiles([]); setError(''); setResult(null); setConfirmed(false); setOpen(true); }
  function addFiles(event) {
    const next = [...files, ...event.target.files]; event.target.value = '';
    if (next.length > 10 || next.some(file => !file.size || !attachmentType(file.name)) || next.reduce((sum,file) => sum + file.size, 0) > 3.7 * 1024 * 1024) { setError('Escolha até 10 ficheiros válidos, com um máximo total de 3,7 MB.'); return; }
    setFiles(next); setError(''); setConfirmed(false);
  }
  async function send(event) {
    event.preventDefault(); if (busy || !confirmed || !selected.length) return;
    prepareSuccessCue();
    setBusy(true); setError('');
    try {
      const body = new FormData(); body.append('subject', subject); body.append('message', message); body.append('recipients', JSON.stringify(selected)); files.forEach(file => body.append('attachments', file));
      const response = await fetch('/api/admin/customer-email', {method:'POST', body});
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Não foi possível confirmar o envio. Consulte os Enviados antes de repetir.');
      if (data.sent > 0) playSuccessCue();
      setResult(data);
    } catch (failure) { setError(failure.message); setConfirmed(false); }
    finally { setBusy(false); }
  }
  return <>
    <button type="button" disabled={loading || !recipients.length} onClick={start} className="h-11 cursor-pointer rounded-full border border-[#0879c0] px-5 text-sm font-semibold text-[#0879c0] disabled:opacity-40">Email a todos os clientes</button>
    {open && createPortal(<div className={styles.overlay}><form onSubmit={send} role="dialog" aria-modal="true" aria-busy={busy} aria-label="Email a todos os clientes" data-admin-dialog="true" className={styles.dialog}>
      {busy && <AdminEmailSendingOverlay title="A enviar o email aos clientes" text={`Estamos a enviar a mensagem e os anexos para ${selected.length} clientes.`} />}
      <header className={styles.header}><div><p>COMUNICAÇÃO COM CLIENTES</p><h2>Email a todos os clientes</h2><span>Destinatários em cópia oculta. Emails repetidos e inválidos são excluídos.</span></div></header>
      {result ? <div className="overflow-y-auto p-7" role="status"><p>O servidor aceitou o envio para {result.sent} cliente(s).</p>{!!result.rejected.length && <p className="mt-3 text-red-700">Não enviados: {result.rejected.join(', ')}. Não repita o envio para todos.</p>}{!result.sentCopySaved && <p className="mt-3 text-amber-700">O envio foi efetuado, mas não foi possível guardar a cópia nos Enviados. Não volte a enviar por esse motivo.</p>}</div> : <div className={styles.columns}>
        <fieldset disabled={busy} className={styles.editor}>
          <button type="button" onClick={() => {setSubject('Feliz Natal e um Próspero Ano Novo · Vasto Império'); setMessage('Caros clientes,\n\nA equipa da Vasto Império deseja-vos um Feliz Natal e um Próspero Ano Novo, com muita saúde, alegria e sucesso.\n\nAgradecemos a confiança e a preferência ao longo deste ano. É um prazer continuar a trabalhar convosco!\n\nBoas Festas!'); setConfirmed(false);}} className="rounded-full border px-4 py-2 text-sm text-orange-700">Usar mensagem de Natal</button>
          <label className="block text-sm">Assunto<input required maxLength={180} value={subject} onChange={event => {setSubject(event.target.value); setConfirmed(false);}} className="email-compose-field w-full" /></label>
          <label className="block text-sm">Mensagem<textarea required rows={8} maxLength={10000} value={message} onChange={event => {setMessage(event.target.value); setConfirmed(false);}} className="email-compose-field w-full" /></label>
          <div><p className="text-xs text-gray-500">Assinatura incluída automaticamente</p><div dangerouslySetInnerHTML={{__html:emailSignature('/logo.png')}} /></div>
        </fieldset>
        <fieldset disabled={busy} className={styles.attachments}>
          <details><summary className="cursor-pointer text-sm font-semibold">Rever destinatários ({selected.length} de {recipients.length})</summary><p className="my-2 text-xs text-gray-500">Inclui toda a carteira, independentemente da pesquisa na página.</p><div className="max-h-60 space-y-2 overflow-y-auto">{recipients.map(item => <label key={item.email} className="flex items-start gap-2 text-xs"><input type="checkbox" checked={selected.includes(item.email)} onChange={event => {setSelected(current => event.target.checked ? [...current,item.email] : current.filter(email => email !== item.email)); setConfirmed(false);}} /><span className="break-all">{item.name} · {item.email}</span></label>)}</div></details>
          <label className="block text-sm font-semibold">Adicionar anexos<input type="file" multiple accept={attachmentAccept} onChange={addFiles} className="mt-3 block w-full text-xs" /></label><p className="text-xs text-gray-500">Até 10 anexos · 3,7 MB no total · PDF, imagens, Word, Excel, TXT, CSV ou ZIP.</p>
          {files.map((file,index) => <div key={index} className="flex items-center justify-between gap-2 text-xs"><span className="break-all">{file.name} ({Math.ceil(file.size/1024)} KB)</span><button type="button" onClick={() => {setFiles(current => current.filter((_,i) => i !== index)); setConfirmed(false);}} className="text-red-700">Remover</button></div>)}
          <label className="flex items-start gap-3 rounded-xl border p-4 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /><span>Revi a mensagem, os anexos e os {selected.length} destinatários e quero enviar este email.</span></label>
        </fieldset>
      </div>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <footer className={styles.footer}><button type="button" disabled={busy} onClick={() => setOpen(false)}>Fechar</button>{!result && <button disabled={busy || !confirmed || !selected.length} className="rounded-full bg-orange-600 text-white disabled:opacity-40">{busy ? 'A enviar… Aguarde sem fechar.' : `Enviar a ${selected.length} clientes`}</button>}</footer>
    </form></div>, document.body)}
  </>;
}
