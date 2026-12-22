'use client';
import ProposalThanks from './ProposalThanks';
import { MAX_PROPOSAL_PROOF_BYTES, PROPOSAL_PROOF_ACCEPT } from '@/lib/proposal-proof-policy.mjs';
import { useState } from 'react';
import { IoArrowForwardOutline, IoArrowDownOutline, IoCheckmarkCircleOutline, IoDocumentTextOutline, IoImagesOutline, IoCallOutline, IoShieldCheckmarkOutline, IoCopyOutline, IoWalletOutline, IoChevronDownOutline, IoCheckmarkOutline, IoCreateOutline } from 'react-icons/io5';
import { proposalCurrency as money } from '@/lib/proposal-terms.mjs';
import s from './ProposalPage.module.css';

export default function ProposalPage({ initial, id, token, initialError = '' }) {
  const [proposal, setProposal] = useState(initial);
  const [selectedId, setSelectedId] = useState(initial?.accepted?.saleId || initial?.quotes?.[0]?.saleId || '');
  const [mode, setMode] = useState(initial?.accepted || initial?.contact ? '' : 'contact');
  const [method, setMethod] = useState('');
  const [proof, setProof] = useState(null);
  const [justAccepted, setJustAccepted] = useState(false);
  const [name, setName] = useState(initial?.quotes?.[0]?.contact?.name || '');
  const [email, setEmail] = useState(initial?.quotes?.[0]?.contact?.email || initial?.email || '');
  const [phone, setPhone] = useState(initial?.quotes?.[0]?.contact?.phone || '');
  const [editing, setEditing] = useState({});
  const [notes, setNotes] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [copied, setCopied] = useState(false);
  const quote = proposal?.quotes.find(item => item.saleId === selectedId);
  const api = `/api/proposals/${id}/${token}`;
  const file = (asset, download = false) => `${api}/files/${selectedId}/${asset}${download ? '?download=1' : ''}`;
  function selectQuote(item) {
    setSelectedId(item.saleId); setMode(proposal.accepted || proposal.contact ? '' : 'contact'); setMethod(''); setProof(null); setConfirm(false); setNotes(''); setEditing({});
    setName(item.contact?.name || ''); setEmail(item.contact?.email || proposal.email || ''); setPhone(item.contact?.phone || '');
  }
  function editContact(field) {
    setEditing(current => ({ ...current, [field]: true }));
    requestAnimationFrame(() => { const input = document.getElementById(`proposal-contact-${field}`); input?.focus(); input?.select(); });
  }
  function requestContact() {
    if (mode === 'contact') document.getElementById('proposal-response-form')?.requestSubmit();
    else openMode('contact');
  }
  function openMode(value) {
    setMode(value); setError(''); setConfirm(false);
    requestAnimationFrame(() => document.getElementById('responder-proposta')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }));
  }
  function selectProof(event) {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    if (selected.size > MAX_PROPOSAL_PROOF_BYTES) { setError('O comprovativo deve ter até 3 MB.'); return; }
    if (!/\.(pdf|jpe?g|png|webp)$/i.test(selected.name) || !selected.size) { setError('Escolha um comprovativo em PDF, JPG, PNG ou WebP.'); return; }
    setProof(selected); setError('');
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (mode === 'accept' && (!method || !proof)) { setError('Escolha a modalidade e anexe o comprovativo da transferência.'); return; }
    setBusy(true); setError('');
    try {
      const payload = JSON.stringify({ action: mode, saleId: selectedId, name, email, phone, notes, paymentMethod: method, confirm });
      const form = new FormData(); form.append('payload', payload); if (mode === 'accept') form.append('proof', proof);
      const response = await fetch(api, { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível registar a resposta. Tente novamente.');
      setProposal(result); setJustAccepted(mode === 'accept'); setMode(''); setConfirm(false); setProof(null);
      requestAnimationFrame(() => { const receipt = document.getElementById('resposta-registada'); receipt?.focus({ preventScroll: true }); receipt?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' }); });
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function copyIban() {
    try { await navigator.clipboard.writeText(proposal.iban.replace(/\s/g, '')); setCopied(true); }
    catch { setCopied(false); }
  }
  return <div className={s.page}>
    <header className={s.header}><a href="/" aria-label="Vasto Império — início"><img src="/logo.png" alt="Vasto Império" width="108" height="72" /></a><span><IoShieldCheckmarkOutline /> Proposta privada</span><a href="tel:+351928348117" className={s.headerPhone}><IoCallOutline /> +351 928 348 117</a></header>
    {!quote ? <section className={s.unavailable}><IoDocumentTextOutline /><p className={s.eyebrow}>Vasto Império</p><h1>Vamos encontrar a sua proposta.</h1><p role="alert">{error || 'Esta ligação não está disponível. Peça uma nova ligação à nossa equipa.'}</p><a className={s.primary} href="mailto:geral@vastoimperio.pt">Falar com a equipa <IoArrowForwardOutline /></a><a href="tel:+351928348117">+351 928 348 117</a></section> : <>
      <section className={s.hero}><div><p className={s.eyebrow}>VASTO IMPÉRIO · A SUA PROPOSTA</p><h1>O seu espaço.<br />A nossa solução<span>.</span></h1><p>Olá, <strong>{quote.customerName}</strong>.<br />Uma solução de armazenagem pensada para a sua empresa. Do primeiro desenho à entrega, conte com a nossa equipa.</p></div><div className={s.heroMark}><span className={s.projectLabel}>DO PROJETO À SOLUÇÃO</span><svg viewBox="0 0 240 130" fill="none" aria-hidden="true"><path d="M40 104V28L105 12V86M105 86L203 109V35L138 18M40 104L138 126L203 109M138 126V18" stroke="#0879c0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/><path d="M40 48L138 71L203 54M40 76L138 99L203 82M40 104L138 126L203 109" stroke="#ff5500" strokeWidth="4" strokeLinejoin="round"/><path d="M139 46L202 29M139 73L202 56" stroke="#b6c8d6" strokeWidth="2"/></svg><p>Organizar melhor.<br /><strong>Trabalhar melhor.</strong></p><span className={s.projectNumber}>{quote.number ? `PROPOSTA #${quote.number}` : 'PROPOSTA À SUA MEDIDA'}</span></div></section>
      <nav className={s.journey} aria-label="Consultar a sua proposta"><a href="#orcamento"><span>01</span> O seu orçamento <IoDocumentTextOutline /></a><a href="#desenhos"><span>02</span> Desenhos do projeto <IoImagesOutline /></a><a href="#responder-proposta"><span>03</span> Vamos avançar? <IoArrowForwardOutline /></a></nav>
      <div className={s.content}>
        <div className={s.main}>
          {proposal.quotes.length > 1 && <section className={s.card}><p className={s.eyebrow}>PROPOSTAS PARA COMPARAR</p><h2>Escolha o orçamento que pretende analisar</h2><p>São alternativas. Ao adjudicar, confirma apenas o orçamento selecionado.</p><div className={s.versions}>{proposal.quotes.map((item, index) => <button type="button" disabled={!!proposal.accepted} aria-pressed={selectedId === item.saleId} key={item.saleId} onClick={() => selectQuote(item)} className={selectedId === item.saleId ? s.versionActive : ''}><span>{item.number ? `Orçamento #${item.number}` : `Opção ${index + 1}`}</span><strong>{money.format(item.total)}</strong>{selectedId === item.saleId && <IoCheckmarkCircleOutline />}</button>)}</div></section>}
          {proposal.accepted ? <ProposalThanks accepted={proposal.accepted} animate={justAccepted} emailStatus={proposal.confirmationEmailStatus} /> : proposal.contact && <section id="resposta-registada" tabIndex={-1} role="status" className={s.success}><IoCheckmarkCircleOutline /><div><h2>Pedido de contacto registado.</h2><p>A nossa equipa irá contactá-lo através dos dados que indicou. Pode continuar a consultar a proposta.</p></div></section>}
          <section className={s.card} id="orcamento"><div className={s.sectionHeading}><span className={s.icon}><IoDocumentTextOutline /></span><div><p className={s.eyebrow}>A SUA PROPOSTA</p><h2>{quote.number ? `Orçamento #${quote.number}` : 'O orçamento, em detalhe'}</h2></div><a href={file('pdf', true)} className={s.smallLink}><IoArrowDownOutline /> PDF</a></div>
            <div className={s.customer}><div><span>Preparado para</span><strong>{quote.customerName}</strong>{quote.nif && <small>NIF {quote.nif}</small>}</div><div><span>Data de emissão</span><strong>{quote.issuedAt?.split('-').reverse().join('/')}</strong></div></div>
            {quote.details && <p className={s.details}>{quote.details}</p>}
            {quote.articles.length > 0 && <div className={s.tableWrap}><table><thead><tr><th>Artigo</th><th>Qtd.</th><th>Valor s/ IVA</th></tr></thead><tbody>{quote.articles.map((line, index) => <tr key={index}><td><strong>{line.name}</strong>{line.reference && <small>Ref. {line.reference}</small>}{line.discount > 0 && <span className={s.lineDiscount}>−{line.discount}% de desconto</span>}</td><td>{line.quantity}</td><td>{money.format(line.net)}</td></tr>)}</tbody></table></div>}
            <details className={s.pdf}><summary><span><IoDocumentTextOutline /> Consultar orçamento PDF completo</span><IoChevronDownOutline /></summary><iframe loading="lazy" src={file('pdf')} title="Orçamento completo em PDF" /><a className={s.smallLink} href={file('pdf')} target="_blank" rel="noopener noreferrer">Abrir PDF numa nova página <IoArrowForwardOutline /></a></details>
          </section>
          <section className={s.card} id="desenhos"><div className={s.sectionHeading}><span className={s.icon}><IoImagesOutline /></span><div><p className={s.eyebrow}>VISUALIZAR A SOLUÇÃO</p><h2>Desenhos do seu projeto</h2></div><span className={s.count}>{quote.images.length}</span></div>{quote.images.length ? <div className={s.drawings}>{quote.images.map((image, index) => <figure key={image.id}><a href={file(image.id)} target="_blank" rel="noopener noreferrer"><img src={file(image.id)} alt={image.name || `Desenho ${index + 1} do orçamento`} loading="lazy" /></a><figcaption><span>{image.name || `Desenho ${index + 1}`}</span><a href={file(image.id, true)} aria-label={`Descarregar ${image.name}`}><IoArrowDownOutline /></a></figcaption></figure>)}</div> : <p>Ainda não existem desenhos associados a este orçamento. Se precisar de um desenho ou de algum ajuste, peça para ser contactado.</p>}</section>
          <section id="responder-proposta" className={`${s.card} ${s.response}`}><p className={s.eyebrow}>O PRÓXIMO PASSO É SEU</p><h2>{proposal.accepted ? 'Estamos consigo até à entrega.' : 'Como prefere avançar?'}</h2><p>Ficamos inteiramente ao dispor para qualquer dúvida ou eventual alteração.</p><div className={s.actions}><button type="button" disabled={!!proposal.contact || busy} className={mode === 'contact' ? s.actionActive : ''} onClick={requestContact}><IoCallOutline /><span><strong>{proposal.contact ? 'Contacto solicitado' : 'Quero ser contactado'}</strong><small>Esclarecer dúvidas ou ajustar a solução</small></span><IoArrowForwardOutline /></button>{!proposal.accepted && <button type="button" disabled={!quote.canAccept || busy} className={mode === 'accept' ? s.actionActive : ''} onClick={() => openMode('accept')}><IoCheckmarkCircleOutline /><span><strong>{quote.canAccept ? 'Quero adjudicar' : 'Orçamento já confirmado'}</strong><small>Escolher a modalidade e confirmar</small></span><IoArrowForwardOutline /></button>}</div>
            {(mode === 'accept' || proposal.accepted) && <div className={s.award}>
              <h3>Para formalizar a adjudicação</h3><p>Dispomos de duas modalidades de pagamento por transferência bancária.</p>
              <div className={s.paymentOptions}>{['phased', 'full'].map(value => {
                const selected = (proposal.accepted?.paymentMethod || method) === value;
                return <label key={value} className={selected ? s.paymentSelected : ''}><input type="radio" name="modalidade" value={value} checked={selected} disabled={!!proposal.accepted || busy} onChange={() => { setMethod(value); setProof(null); setConfirm(false); setError(''); }} /><span className={s.radio}>{selected && <IoCheckmarkOutline />}</span><span><small>{value === 'phased' ? 'OPÇÃO 1' : 'OPÇÃO 2'}</small><strong>{value === 'phased' ? 'Pagamento faseado' : 'Pronto pagamento'}</strong><b>{money.format(value === 'phased' ? quote.deposit : quote.total)}</b><em>{value === 'phased' ? `1/3 na adjudicação. Os restantes 2/3 (${money.format(quote.balance)}) após a entrega.` : 'A totalidade do valor no ato da adjudicação.'}</em></span></label>;
              })}</div>
              <div className={s.bank}><span className={s.icon}><IoWalletOutline /></span><div><span>DADOS PARA TRANSFERÊNCIA · IBAN</span><strong>{proposal.iban}</strong><small>Beneficiário: Vasto Império Lda.</small></div><button type="button" onClick={copyIban} aria-label="Copiar IBAN">{copied ? <IoCheckmarkOutline /> : <IoCopyOutline />}{copied ? 'Copiado' : 'Copiar'}</button></div>
              <p className={s.bankHelp}>Indique {quote.number ? `«Orçamento ${quote.number}» e ` : ''}o nome do cliente na descrição da transferência. Depois de efetuar a transferência, anexe o comprovativo abaixo para concluir a adjudicação. O registo da adjudicação não confirma a receção do pagamento.</p>
            </div>}
            {mode && <form id="proposal-response-form" onSubmit={submit} className={s.form}>
              {mode === 'accept' && <section className={s.proofUpload} aria-label="Comprovativo da transferência"><span className={s.proofStep}>PASSO 2 · COMPROVATIVO</span><h3>{method ? 'Anexe o comprovativo da transferência' : 'Escolha primeiro como pretende pagar'}</h3><p>{method ? `Comprovativo de ${money.format(method === 'phased' ? quote.deposit : quote.total)} · ${method === 'phased' ? '1/3 na adjudicação' : 'pagamento integral'}.` : 'Selecione uma das modalidades acima para continuar.'}</p>{method && <><label className={s.uploadButton}><IoDocumentTextOutline />{proof ? 'Escolher outro ficheiro' : 'Adicionar comprovativo'}<input type="file" accept={PROPOSAL_PROOF_ACCEPT} disabled={busy} onChange={selectProof} className={s.fileInput} /></label><small>PDF, JPG, PNG ou WebP · Até 3 MB</small>{proof && <div className={s.proofSelected}><IoCheckmarkCircleOutline /><span><strong>{proof.name}</strong><small>{(proof.size / 1024).toFixed(0)} KB · Pronto a enviar</small></span><button type="button" disabled={busy} onClick={() => setProof(null)}>Remover</button></div>}</>}</section>}
              <h3>{mode === 'contact' ? 'Deixe-nos o seu contacto' : 'Confirme os seus dados'}</h3><p className={s.contactHint}>Os dados guardados já estão preenchidos. Pode editá-los se o contacto for outra pessoa da empresa.</p>
              <div className={s.fields}>{[
                { field: 'name', label: 'Nome / pessoa de contacto', value: name, set: setName, type: 'text', max: 180, auto: 'name' },
                { field: 'email', label: 'Email', value: email, set: setEmail, type: 'email', max: 254, auto: 'email' },
                { field: 'phone', label: mode === 'contact' ? 'Telefone' : 'Telefone (opcional)', value: phone, set: setPhone, type: 'tel', max: 80, auto: 'tel' },
              ].map(({field,label,value,set,type,max,auto}) => <label key={field}>{label}<span className={s.contactField}><input id={`proposal-contact-${field}`} required={field !== 'phone' || mode === 'contact'} type={type} maxLength={max} value={value} onChange={event => set(event.target.value)} autoComplete={auto} disabled={busy} readOnly={Boolean(quote.contact?.[field] || (field === 'email' && proposal.email)) && !editing[field]} placeholder={field === 'phone' ? 'Indique o número para o qual devemos ligar' : ''} /><button type="button" disabled={busy} aria-label={`Editar ${label.toLowerCase()}`} title={`Editar ${label.toLowerCase()}`} onClick={() => editContact(field)}><IoCreateOutline /></button></span></label>)}
                <label className={s.wide}>Observações (opcional)<textarea rows={3} maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)} disabled={busy} placeholder={mode === 'contact' ? 'Qual é a melhor altura para o contactar? Em que podemos ajudar?' : 'Alguma informação adicional para a nossa equipa?'} /></label>
              </div>
              {mode === 'accept' && method && <label className={s.confirm}><input type="checkbox" required checked={confirm} onChange={event => setConfirm(event.target.checked)} disabled={busy} /><span>Confirmo que revi o orçamento{quote.number ? ` #${quote.number}` : ''} e os desenhos disponíveis e pretendo adjudicar esta proposta pelo total de <strong>{money.format(quote.total)}, com IVA</strong>, com <strong>{method === 'phased' ? `pagamento faseado: ${money.format(quote.deposit)} na adjudicação e ${money.format(quote.balance)} após entrega` : `pagamento integral de ${money.format(quote.total)} na adjudicação`}</strong>.</span></label>}
              <p className={s.privacy}>Os dados indicados serão utilizados para tratar este pedido. <a href="/politica-de-privacidade-e-cookies" target="_blank" rel="noopener noreferrer">Política de privacidade</a>.</p>
              {error && <p role="alert" className={s.error}>{error}</p>}
              <button type="submit" disabled={busy || (mode === 'accept' && (!confirm || !method || !proof))} className={s.primary}>{busy ? (mode === 'accept' ? 'A enviar o comprovativo…' : 'A registar…') : mode === 'accept' ? 'Enviar comprovativo e adjudicar' : 'Solicitar contacto'}<IoArrowForwardOutline /></button><button type="button" disabled={busy} className={s.cancel} onClick={() => setMode('')}>Cancelar</button>
            </form>}
          </section>
        </div>
        <aside className={s.sidebar}><div className={s.summary}><p className={s.eyebrow}>UMA SOLUÇÃO À SUA MEDIDA</p><span className={s.totalLabel}>Total da proposta</span><strong className={s.total}>{money.format(quote.total)}</strong><span className={s.vatLabel}>{quote.discountValue > 0 ? "IVA e descontos já incluídos" : "IVA incluído"}</span><dl><div><dt>Valor sem IVA</dt><dd>{money.format(quote.subtotal)}</dd></div><div><dt>IVA</dt><dd>{money.format(quote.vat)}</dd></div>{quote.discountValue > 0 && <div className={s.discount}><dt>{quote.discountPercent ? `Desconto de ${quote.discountPercent}% aplicado` : 'Descontos por artigo aplicados'}</dt><dd>−{money.format(quote.discountValue)}</dd></div>}</dl>{(proposal.deliveryIncluded || proposal.assemblyIncluded) && <ul className={s.included}>{proposal.deliveryIncluded && <li><IoCheckmarkCircleOutline /> Entrega incluída</li>}{proposal.assemblyIncluded && <li><IoCheckmarkCircleOutline /> Montagem incluída</li>}</ul>}{!proposal.accepted && quote.canAccept && <button type="button" className={s.primary} onClick={() => openMode('accept')}>Adjudicar proposta <IoArrowForwardOutline /></button>}<button type="button" className={s.secondary} disabled={!!proposal.contact} onClick={requestContact}>{proposal.contact ? 'Contacto solicitado' : 'Prefiro falar convosco'}<IoCallOutline /></button><p className={s.help}>Uma equipa disponível, do primeiro desenho à solução final.</p><a href="mailto:geral@vastoimperio.pt" className={s.mail}>geral@vastoimperio.pt</a></div><div className={s.assurance}><IoShieldCheckmarkOutline /><p>Esta proposta é privada.<br />Guarde a ligação do email para voltar a consultar.</p></div></aside>
      </div>
    </>}
    <footer className={s.footer}><strong>Vasto Império Lda.</strong><span>Estamos disponíveis para qualquer esclarecimento.</span><a href="mailto:geral@vastoimperio.pt">geral@vastoimperio.pt</a><a href="tel:+351928348117">+351 928 348 117<small>Chamada para a rede móvel nacional</small></a></footer>
  </div>;
}
