'use client';
import { proposalReviewStatus } from '@/lib/proposal-review-status.mjs';
import ProposalThanks from './ProposalThanks';
import { MAX_PROPOSAL_PROOF_BYTES, PROPOSAL_PROOF_ACCEPT } from '@/lib/proposal-proof-policy.mjs';
import { useEffect, useState } from 'react';
import { IoArrowForwardOutline, IoArrowDownOutline, IoCheckmarkCircleOutline, IoDocumentTextOutline, IoImagesOutline, IoCallOutline, IoShieldCheckmarkOutline, IoCopyOutline, IoWalletOutline, IoChevronDownOutline, IoCheckmarkOutline, IoCreateOutline, IoTimeOutline, IoFlashOutline } from 'react-icons/io5';
import { proposalCurrency as money } from '@/lib/proposal-terms.mjs';
import s from './ProposalPage.module.css';

export default function ProposalPage({ initial, id, token, initialError = '' }) {
  const [proposal, setProposal] = useState(initial);
  const [selectedId, setSelectedId] = useState(initial?.accepted?.saleId || initial?.quotes?.[0]?.saleId || '');
  const [mode, setMode] = useState(!initial?.accepted && initial?.quotes?.[0]?.canAccept ? 'accept' : '');
  const [method, setMethod] = useState('');
  const [deliveryOptionId, setDeliveryOptionId] = useState(initial?.accepted?.deliveryOptionId || '');
  const [proof, setProof] = useState(null);
  const [proofUnavailable, setProofUnavailable] = useState(false);
  const [noProofPrompt, setNoProofPrompt] = useState(false);
  const [noProofConfirmed, setNoProofConfirmed] = useState(false);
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
  const [awardInView, setAwardInView] = useState(false);
  const quote = proposal?.quotes.find(item => item.saleId === selectedId);
  const selectedDeliveryOption = proposal?.deliveryOptions?.find(option => option.id === (proposal?.accepted?.deliveryOptionId || deliveryOptionId));
  const availablePaymentOptions = proposal?.paymentOptions?.length ? proposal.paymentOptions : ['phased', 'full'];
  const orderTotalCents = Math.round(((quote?.total || 0) + (selectedDeliveryOption?.price || 0)) * 100);
  const orderTotal = orderTotalCents / 100;
  const orderDeposit = Math.round(orderTotalCents / 3) / 100;
  const orderBalance = (orderTotalCents - Math.round(orderTotalCents / 3)) / 100;
  const shownTotal = proposal?.accepted?.saleId === selectedId ? proposal.accepted.total : orderTotal;
  const cancelled = Boolean(quote?.orderCancelledAt);
  const review = proposal?.accepted ? proposalReviewStatus(proposal.accepted) : '';
  const progress = !proposal?.accepted ? 0 : review === 'approved' ? (quote?.deliveryStatus === 'entregue' ? 4 : quote?.deliveryScheduledDate ? 3 : 2) : 1;
  const api = `/api/proposals/${id}/${token}`;
  const file = (asset, download = false) => `${api}/files/${selectedId}/${asset}${download ? '?download=1' : ''}`;
  useEffect(() => {
    if (!initial || new URLSearchParams(window.location.search).has('adminPreview')) return;
    fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'view' }), keepalive: true }).catch(() => {});
  }, [api, initial]);
  useEffect(() => {
    const section = document.getElementById('responder-proposta');
    if (!section || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setAwardInView(entry.isIntersecting), { rootMargin: '0px 0px -90px 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, [selectedId, proposal?.accepted]);
  function selectQuote(item) {
    setSelectedId(item.saleId); setMode(!proposal.accepted && item.canAccept ? 'accept' : ''); setMethod(''); setProof(null); setProofUnavailable(false); setConfirm(false); setNotes(''); setEditing({});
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
    setMode(value); setError(''); setConfirm(false); setNoProofPrompt(false); setNoProofConfirmed(false);
    requestAnimationFrame(() => document.getElementById('responder-proposta')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }));
  }
  function selectProof(event) {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    if (selected.size > MAX_PROPOSAL_PROOF_BYTES) { setError('O comprovativo deve ter até 3 MB.'); return; }
    if (!/\.(pdf|jpe?g|png|webp)$/i.test(selected.name) || !selected.size) { setError('Escolha um comprovativo em PDF, JPG, PNG ou WebP.'); return; }
    setProof(selected); setProofUnavailable(false); setNoProofPrompt(false); setNoProofConfirmed(false); setError('');
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (mode === 'accept' && (!method || (proposal.deliveryOptions?.length && !deliveryOptionId) || (!proof && !proofUnavailable))) { setError('Escolha a entrega e o pagamento, e anexe o comprovativo ou indique que não o consegue enviar.'); return; }
    setBusy(true); setError('');
    try {
      const payload = JSON.stringify({ action: mode, saleId: selectedId, name, email, phone, notes, paymentMethod: method, deliveryOptionId, proofUnavailable, confirm });
      const form = new FormData(); form.append('payload', payload); if (mode === 'accept' && proof) form.append('proof', proof);
      const response = await fetch(api, { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível registar a resposta. Tente novamente.');
      setProposal(result); setJustAccepted(mode === 'accept'); setMode(''); setConfirm(false); setProof(null); setProofUnavailable(false);
      requestAnimationFrame(() => { const receipt = document.getElementById('resposta-registada'); receipt?.focus({ preventScroll: true }); receipt?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' }); });
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function copyIban() {
    try { await navigator.clipboard.writeText(proposal.iban.replace(/\s/g, '')); setCopied(true); }
    catch { setCopied(false); }
  }
  return <div className={`${s.page} ${quote?.canAccept && !proposal?.accepted ? s.hasMobileAward : ""}`}>
    <header className={s.header}><a href="/" aria-label="Vasto Império — início"><img src="/logo.png" alt="Vasto Império" width="108" height="72" /></a><span><IoShieldCheckmarkOutline /> Proposta privada</span><a href="tel:+351928348117" className={s.headerPhone}><IoCallOutline /> +351 928 348 117</a></header>
    {!quote ? <section className={s.unavailable}><IoDocumentTextOutline /><p className={s.eyebrow}>Vasto Império</p><h1>Vamos encontrar a sua proposta.</h1><p role="alert">{error || 'Esta ligação não está disponível. Peça uma nova ligação à nossa equipa.'}</p><a className={s.primary} href="mailto:geral@vastoimperio.pt">Falar com a equipa <IoArrowForwardOutline /></a><a href="tel:+351928348117">+351 928 348 117</a></section> : <>
      <section className={s.hero}>
        <div>
          <p className={s.eyebrow}>VASTO IMPÉRIO · A SUA PROPOSTA</p>
          <h1>O seu orçamento<span>.</span></h1>
          <p>Olá, <strong>{quote.customerName}</strong>.<br />{cancelled ? 'Esta encomenda foi cancelada. Pode continuar a consultar o orçamento e os desenhos abaixo.' : proposal.accepted ? (proposalReviewStatus(proposal.accepted) === 'approved' ? 'Acompanhe abaixo os detalhes e os próximos passos da sua encomenda.' : 'Consulte abaixo o estado da sua adjudicação e contacte a nossa equipa se precisar de esclarecimentos.') : 'Consulte a sua proposta e, quando estiver pronto, carregue em «Adjudicar orçamento» para avançar.'}</p>
          {cancelled && <div role="status" className={s.cancelledNotice}><strong>ENCOMENDA CANCELADA</strong><span>Este orçamento foi cancelado e já não está em processamento. Se precisar de ajuda, contacte a nossa equipa.</span></div>}
          {!cancelled && !proposal.accepted && quote.canAccept && <div className={s.heroAward}><button type="button" className={s.primary} disabled={busy} onClick={() => openMode('accept')}><IoCheckmarkCircleOutline />Adjudicar orçamento<IoArrowForwardOutline /></button><small>Escolha como pagar e anexe o comprovativo ou peça validação do pagamento no banco.</small></div>}
        </div>
      </section>
      <nav className={s.journey} aria-label="Consultar a sua proposta"><a href="#orcamento"><span>01</span> O seu orçamento <IoDocumentTextOutline /></a><a href="#desenhos"><span>02</span> Desenhos do projeto <IoImagesOutline /></a>{!cancelled && !proposal.accepted && quote.canAccept ? <button type="button" className={s.journeyAward} disabled={busy} onClick={() => openMode('accept')}><span>03</span> Adjudicar orçamento <IoArrowForwardOutline /></button> : <a href="#responder-proposta"><span>03</span>{cancelled ? 'Estado do orçamento' : proposal.accepted ? 'Estado da encomenda' : 'Contactar a equipa'}<IoArrowForwardOutline /></a>}</nav>
      <div className={s.content}>
        <div className={s.main}>
          {proposal.quotes.length > 1 && <section className={s.card}><p className={s.eyebrow}>PROPOSTAS PARA COMPARAR</p><h2>Escolha o orçamento que pretende analisar</h2><p>São alternativas. Ao adjudicar, confirma apenas o orçamento selecionado.</p><div className={s.versions}>{proposal.quotes.map((item, index) => <button type="button" disabled={!!proposal.accepted} aria-pressed={selectedId === item.saleId} key={item.saleId} onClick={() => selectQuote(item)} className={selectedId === item.saleId ? s.versionActive : ''}><span>{item.number ? `Orçamento #${item.number}` : `Opção ${index + 1}`}</span><strong>{money.format(item.total)}</strong>{selectedId === item.saleId && <IoCheckmarkCircleOutline />}</button>)}</div></section>}
          {cancelled ? <section role="status" className={`${s.card} ${s.cancellationCard}`}><p className={s.eyebrow}>ESTADO DO ORÇAMENTO</p><h2>Esta encomenda foi cancelada</h2><p>O orçamento continua disponível para consulta, mas a encomenda já não está em processamento. Fale connosco se pretender esclarecer alguma questão.</p><a href="tel:+351928348117"><IoCallOutline /> +351 928 348 117</a></section> : proposal.accepted ? <><ProposalThanks accepted={proposal.accepted} animate={justAccepted} emailStatus={proposal.confirmationEmailStatus} approvalEmailStatus={proposal.approvalEmailStatus} /><section className={s.card}><p className={s.eyebrow}>ACOMPANHAMENTO</p><h2>Estado da encomenda</h2><ol className={s.orderProgress} aria-label="Progresso da encomenda">{['Adjudicado','Confirmado','Data de entrega confirmada','Entregue'].map((label,index)=>{const done=progress>index;const current=progress===index+1;return <li key={label} className={`${done?s.progressDone:''} ${current?s.progressCurrent:''}`}><span className={s.progressDot}>{done?'✓':index+1}</span><strong>{label}</strong>{index<3&&<i aria-hidden="true"/>}</li>})}</ol><p className={s.progressNote}>{review==='pending'?'Recebemos a adjudicação e estamos a analisar o comprovativo.':review==='rejected'?'A adjudicação precisa de esclarecimento. A nossa equipa irá contactar o cliente.':progress===4?'A encomenda foi entregue.':progress===3?<>Data combinada: <strong>{new Date(`${quote.deliveryScheduledDate}T12:00:00`).toLocaleDateString('pt-PT',{day:'numeric',month:'long',year:'numeric'})}</strong></>:'A encomenda foi confirmada e está em preparação. Entraremos em contacto para combinar a entrega.'}</p><p className={s.paymentStatus}>Pagamento: <strong>{proposal.accepted.paymentMethod==='phased'?'Faseado (1/3 na adjudicação)':'Totalidade na adjudicação'}</strong> · {review==='approved'?'Validado pela equipa':'Comprovativo em análise'}</p></section></> : proposal.contact && <section id="resposta-registada" tabIndex={-1} role="status" className={s.success}><IoCheckmarkCircleOutline /><div><h2>Pedido de contacto registado.</h2><p>A nossa equipa irá contactá-lo através dos dados que indicou. Pode continuar a consultar a proposta.</p></div></section>}
          <section className={`${s.card} ${cancelled ? s.cancelledQuote : ''}`} id="orcamento">{cancelled && <span className={s.cancelledStamp} aria-label="Orçamento cancelado">CANCELADO</span>}<div className={s.sectionHeading}><span className={s.icon}><IoDocumentTextOutline /></span><div><p className={s.eyebrow}>A SUA PROPOSTA</p><h2>{quote.number ? `Orçamento #${quote.number}` : 'O orçamento, em detalhe'}</h2></div><a href={file('pdf')} target="_blank" rel="noopener noreferrer" className={s.smallLink}><IoDocumentTextOutline /> Ver folha completa</a></div>
            <div className={s.customer}><div><span>Preparado para</span><strong>{quote.customerName}</strong>{quote.nif && <small>NIF {quote.nif}</small>}</div></div>
            {quote.articles.length > 0 && <div className={s.tableWrap}><table><thead><tr><th>Artigo</th><th>Qtd.</th><th>Valor s/ IVA</th></tr></thead><tbody>{quote.articles.map((line, index) => <tr key={index}><td><div className={s.articleIdentity}>{line.image && <img src={line.image} alt="" width="64" height="64" loading="lazy" decoding="async" className={s.articleThumbnail} onError={event => { event.currentTarget.style.display = "none"; }} />}<div><strong>{line.name}</strong>{line.reference && <small>Ref. {line.reference}</small>}{line.discount > 0 && <span className={s.lineDiscount}>−{line.discount}% de desconto</span>}</div></div></td><td>{line.quantity}</td><td>{money.format(line.net)}</td></tr>)}</tbody></table></div>}
            <details className={s.pdf}><summary><span><IoDocumentTextOutline /> Pré-visualizar orçamento PDF nesta página</span><IoChevronDownOutline /></summary><iframe loading="lazy" src={file('pdf')} title="Orçamento completo em PDF" /><a className={s.smallLink} href={file('pdf', true)}><IoArrowDownOutline /> Descarregar PDF</a></details>
          </section>
          <section className={s.card} id="desenhos"><div className={s.sectionHeading}><span className={s.icon}><IoImagesOutline /></span><div><p className={s.eyebrow}>VISUALIZAR A SOLUÇÃO</p><h2>Desenhos do seu projeto</h2></div><span className={s.count}>{quote.images.length}</span></div>{quote.images.length ? <div className={s.drawings}>{quote.images.map((image, index) => <figure key={image.id}><a href={file(image.id)} target="_blank" rel="noopener noreferrer"><img src={file(image.id)} alt={image.name || `Desenho ${index + 1} do orçamento`} loading="lazy" /></a><figcaption><span>{image.name || `Desenho ${index + 1}`}</span><a href={file(image.id, true)} aria-label={`Descarregar ${image.name}`}><IoArrowDownOutline /></a></figcaption></figure>)}</div> : <p>Ainda não existem desenhos associados a este orçamento. Se precisar de um desenho ou de algum ajuste, peça para ser contactado.</p>}</section>
      <section id="responder-proposta" className={`${s.card} ${s.response} ${cancelled ? s.cancellationCard : ''}`}>
            <p className={s.eyebrow}>{cancelled ? 'ORÇAMENTO CANCELADO' : proposal.accepted ? 'A SUA ENCOMENDA' : mode === 'contact' ? 'FALE COM A NOSSA EQUIPA' : 'AVANÇAR COM A SUA PROPOSTA'}</p>
            <h2>{cancelled ? 'Encomenda cancelada' : proposal.accepted ? (proposalReviewStatus(proposal.accepted) === 'approved' ? 'Encomenda aceite' : 'Estado da adjudicação') : mode === 'contact' ? 'Pedir contacto' : quote.canAccept ? 'Adjudicar orçamento' : 'Como podemos ajudar?'}</h2>
            {cancelled && <p>Esta encomenda foi cancelada e já não está em processamento. Para falar connosco, ligue para <a href="tel:+351928348117">+351 928 348 117</a>.</p>}
            {!cancelled && !proposal.accepted && quote.canAccept && mode !== 'contact' && <><p>É simples: escolha a entrega, selecione o pagamento, anexe o comprovativo e confirme.</p><ol className={s.awardSteps} aria-label="Passos para adjudicar"><li><span>1</span>Entrega e pagamento</li><li><span>2</span>Anexar comprovativo</li><li><span>3</span>Confirmar adjudicação</li></ol></>}
            {mode === 'contact' && <p>Os seus dados já estão preenchidos. Pode alterá-los antes de solicitar o contacto.</p>}
            {!cancelled && !mode && !proposal.accepted && quote.canAccept && <button type="button" disabled={busy} className={s.primary} onClick={() => openMode('accept')}>Adjudicar orçamento<IoArrowForwardOutline /></button>}
            {!cancelled && (mode === 'accept' || proposal.accepted) && <div className={s.award}>
              {proposal.deliveryOptions?.length > 0 && <section className={`mb-7 ${s.deliverySection}`}><div className={s.deliveryHeading}><div><h3>1. Escolha como pretende receber</h3><p>Selecione a modalidade que melhor se ajusta ao seu prazo.</p></div><span className={s.deliveryCaption}>OPÇÕES DE ENTREGA</span></div><div className={s.deliveryOptions}>{proposal.deliveryOptions.map(option => { const selected = (proposal.accepted?.deliveryOptionId || deliveryOptionId) === option.id; const priority = option.id === 'express'; return <label key={option.id} className={`${s.deliveryOption} ${priority ? s.deliveryPriority : ''} ${selected ? s.deliverySelected : ''}`}><input type="radio" name="entrega" value={option.id} checked={selected} disabled={!!proposal.accepted || busy} onChange={() => { setDeliveryOptionId(option.id); setProof(null); setProofUnavailable(false); setConfirm(false); setError(''); }} /><span className={s.deliveryRadio}>{selected && <IoCheckmarkOutline />}</span><span className={s.deliveryIcon}>{priority ? <IoFlashOutline /> : <IoTimeOutline />}</span><span className={s.deliveryCopy}><small>{priority ? 'PRIORITÁRIA' : 'STANDARD'}</small><strong>{option.label}</strong><em>{String(option.description || "").replace(/Expedição prioritária através da transportadora EVORACKS\.?/gi, "Expedição prioritária através de transportadora.")}</em></span><span className={s.deliveryPrice}><small>PORTES</small><b>{money.format(option.price)}</b></span></label>; })}</div></section>}
              <h3>{proposal.accepted ? "Modalidade de pagamento" : proposal.deliveryOptions?.length ? "2. Escolha como pretende pagar" : "1. Escolha como pretende pagar"}</h3><p>{availablePaymentOptions.length === 1 ? 'Esta proposta está disponível para pagamento total por transferência bancária.' : 'Escolha uma das duas opções abaixo. O pagamento é feito por transferência bancária.'}</p>
              <div className={s.paymentOptions}>{availablePaymentOptions.map(value => {
                const selected = (proposal.accepted?.paymentMethod || method) === value;
                return <label key={value} className={selected ? s.paymentSelected : ''}><input type="radio" name="modalidade" value={value} checked={selected} disabled={!!proposal.accepted || busy || Boolean(proposal.deliveryOptions?.length && !deliveryOptionId)} onChange={() => { setMethod(value); setProof(null); setProofUnavailable(false); setNoProofPrompt(false); setNoProofConfirmed(false); setConfirm(false); setError(''); }} /><span className={s.radio}>{selected && <IoCheckmarkOutline />}</span><span><small>{availablePaymentOptions.length === 1 ? 'OPÇÃO DISPONÍVEL' : value === 'phased' ? 'OPÇÃO 1' : 'OPÇÃO 2'}</small><strong>{value === 'phased' ? 'Pagar 1/3 agora' : 'Pagar o total agora'}</strong><b>{money.format(value === 'phased' ? orderDeposit : orderTotal)}</b><em>{value === 'phased' ? `1/3 na adjudicação. Os restantes 2/3 (${money.format(orderBalance)}) após a entrega.` : 'A totalidade do valor no ato da adjudicação.'}</em></span></label>;
              })}</div>
              <div className={s.bank}><span className={s.icon}><IoWalletOutline /></span><div><span>DADOS PARA TRANSFERÊNCIA · IBAN</span><strong>{proposal.iban}</strong><small>Beneficiário: Vasto Império Lda.</small></div><button type="button" onClick={copyIban} aria-label="Copiar IBAN">{copied ? <IoCheckmarkOutline /> : <IoCopyOutline />}{copied ? 'Copiado' : 'Copiar'}</button></div>
              <p className={s.bankHelp}>{proposal.accepted ? (proposalReviewStatus(proposal.accepted) === 'approved' ? 'A encomenda foi aceite. A nossa equipa entrará em contacto para combinar a entrega.' : proposal.accepted.proof ? 'A adjudicação e o comprovativo foram recebidos. O processamento da encomenda só terá início após aprovação da nossa equipa.' : 'A adjudicação foi recebida. Vamos confirmar a transferência diretamente na conta bancária antes de aceitar a encomenda.') : <>Indique {quote.number ? `«Orçamento ${quote.number}» e ` : ''}o nome do cliente na descrição da transferência. Depois de efetuar a transferência, anexe o comprovativo abaixo ou selecione a opção para o confirmarmos diretamente na conta bancária. A adjudicação será analisada antes de a encomenda ser aceite.</>}</p>
            </div>}
            {mode && !cancelled && <form id="proposal-response-form" onSubmit={submit} className={s.form}>
              {mode === 'accept' && <section className={s.proofUpload} aria-label="Comprovativo da transferência"><span className={s.proofStep}>PASSO 2 · COMPROVATIVO</span><h3>{method ? '2. Anexe o comprovativo da transferência' : '2. Adicionar comprovativo'}</h3><p>{method ? `Comprovativo de ${money.format(method === 'phased' ? orderDeposit : orderTotal)} · ${method === 'phased' ? '1/3 na adjudicação' : 'pagamento integral'}.` : 'Selecione as opções de entrega e pagamento acima para continuar.'}</p>{method && <><div className={s.proofActions}><label className={s.uploadButton}><IoDocumentTextOutline />{proof ? 'Escolher outro ficheiro' : 'Adicionar comprovativo'}<input type="file" accept={PROPOSAL_PROOF_ACCEPT} disabled={busy} onChange={selectProof} className={s.fileInput} /></label><button type="button" disabled={busy || Boolean(proof)} className={`${s.noProofButton} ${proofUnavailable ? s.noProofButtonActive : ''}`} onClick={() => { if (proofUnavailable) { setProofUnavailable(false); setNoProofConfirmed(false); setNoProofPrompt(true); } else { setNoProofPrompt(value => !value); setNoProofConfirmed(false); } }}>{proofUnavailable ? 'Sem comprovativo · alterar opção' : 'Já paguei, não consigo enviar'}</button></div><small>PDF, JPG, PNG ou WebP · Até 3 MB</small>{proof && <div className={s.proofSelected}><IoCheckmarkCircleOutline /><span><strong>{proof.name}</strong><small>{(proof.size / 1024).toFixed(0)} KB · Pronto a enviar</small></span><button type="button" disabled={busy} onClick={() => setProof(null)}>Remover</button></div>}{noProofPrompt && !proof && <div className={s.noProofPanel}><p>Só escolha esta opção depois de efetuar a transferência. A Vasto Império irá confirmar a entrada diretamente na conta bancária; a encomenda só será aceite após essa validação.</p><label><input type="checkbox" checked={noProofConfirmed} disabled={busy} onChange={event => setNoProofConfirmed(event.target.checked)} /><span>Confirmo que já efetuei o pagamento e não consigo enviar o comprovativo.</span></label><div><button type="button" disabled={busy || !noProofConfirmed} onClick={() => { setProofUnavailable(true); setNoProofPrompt(false); setNoProofConfirmed(false); setError(''); }}>Confirmar esta opção</button><button type="button" disabled={busy} onClick={() => { setNoProofPrompt(false); setNoProofConfirmed(false); }}>Voltar</button></div></div>}</>}</section>}
              <h3>{mode === 'contact' ? 'Os seus dados de contacto' : '3. Confirme e envie'}</h3><p className={s.contactHint}>Os dados guardados já estão preenchidos. Pode editá-los se o contacto for outra pessoa da empresa.</p>
              <div className={s.fields}>{[
                { field: 'name', label: 'Nome / pessoa de contacto', value: name, set: setName, type: 'text', max: 180, auto: 'name' },
                { field: 'email', label: 'Email', value: email, set: setEmail, type: 'email', max: 254, auto: 'email' },
                { field: 'phone', label: mode === 'contact' ? 'Telefone' : 'Telefone (opcional)', value: phone, set: setPhone, type: 'tel', max: 80, auto: 'tel' },
              ].map(({field,label,value,set,type,max,auto}) => <label key={field}>{label}<span className={s.contactField}><input id={`proposal-contact-${field}`} required={field !== 'phone' || mode === 'contact'} type={type} maxLength={max} value={value} onChange={event => set(event.target.value)} autoComplete={auto} disabled={busy} readOnly={Boolean(quote.contact?.[field] || (field === 'email' && proposal.email)) && !editing[field]} placeholder={field === 'phone' ? 'Indique o número para o qual devemos ligar' : ''} /><button type="button" disabled={busy} aria-label={`Editar ${label.toLowerCase()}`} title={`Editar ${label.toLowerCase()}`} onClick={() => editContact(field)}><IoCreateOutline /></button></span></label>)}
                <label className={s.wide}>Observações (opcional)<textarea rows={3} maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)} disabled={busy} placeholder={mode === 'contact' ? 'Qual é a melhor altura para o contactar? Em que podemos ajudar?' : 'Alguma informação adicional para a nossa equipa?'} /></label>
              </div>
              {mode === 'accept' && method && <label className={s.confirm}><input type="checkbox" required checked={confirm} onChange={event => setConfirm(event.target.checked)} disabled={busy} /><span>Confirmo que revi o orçamento{quote.number ? ` #${quote.number}` : ''} e os desenhos disponíveis e pretendo adjudicar esta proposta pelo total de <strong>{money.format(orderTotal)}</strong>{selectedDeliveryOption ? `, incluindo ${selectedDeliveryOption.label.toLowerCase()} (${money.format(selectedDeliveryOption.price)})` : ''}, com <strong>{method === 'phased' ? `pagamento faseado: ${money.format(orderDeposit)} na adjudicação e ${money.format(orderBalance)} após entrega` : `pagamento integral de ${money.format(orderTotal)} na adjudicação`}</strong>.</span></label>}
              <p className={s.privacy}>Os dados indicados serão utilizados para tratar este pedido. <a href="/politica-de-privacidade-e-cookies" target="_blank" rel="noopener noreferrer">Política de privacidade</a>.</p>
              {error && <p role="alert" className={s.error}>{error}</p>}
              <button type="submit" disabled={busy || (mode === 'accept' && (!confirm || !method || (proposal.deliveryOptions?.length && !deliveryOptionId) || (!proof && !proofUnavailable)))} className={s.primary}>{busy ? (mode === 'accept' ? 'A registar a adjudicação…' : 'A registar…') : mode === 'accept' ? 'Concluir adjudicação' : 'Solicitar contacto'}<IoArrowForwardOutline /></button><button type="button" disabled={busy} className={s.cancel} onClick={() => setMode('')}>Cancelar</button>
              {mode === 'accept' && (!method || (proposal.deliveryOptions?.length && !deliveryOptionId) || (!proof && !proofUnavailable) || !confirm) && <p className={s.nextStepHint}>{proposal.deliveryOptions?.length && !deliveryOptionId ? 'Para continuar, escolha uma modalidade de entrega.' : !method ? 'Para continuar, escolha uma modalidade de pagamento.' : !proof && !proofUnavailable ? 'Anexe o comprovativo ou selecione a opção para confirmarmos o pagamento no banco.' : 'Para concluir, assinale a caixa de confirmação acima.'}</p>}
            </form>}
            <div className={s.contactAlternative}>{mode === 'contact' && !proposal.accepted && quote.canAccept ? <button type="button" disabled={busy} onClick={() => openMode('accept')}><IoArrowForwardOutline />Voltar à adjudicação do orçamento</button> : <><span>Tem alguma dúvida antes de avançar?</span><button type="button" disabled={!!proposal.contact || busy} onClick={requestContact}><IoCallOutline />{proposal.contact ? 'Contacto já solicitado' : 'Prefiro pedir um contacto'}</button></>}</div>
      </section>
        </div>
        <aside className={s.sidebar}><div className={s.summary}><p className={s.eyebrow}>UMA SOLUÇÃO À SUA MEDIDA</p><span className={s.totalLabel}>{selectedDeliveryOption ? 'Total com entrega' : 'Total da proposta'}</span><strong className={s.total}>{money.format(shownTotal)}</strong><span className={s.vatLabel}>{quote.discountValue > 0 ? "IVA e descontos já incluídos" : "IVA incluído"}</span>{selectedDeliveryOption && <p className="mt-1 text-xs text-[#6e6e73]">Inclui {selectedDeliveryOption.label.toLowerCase()}: {money.format(selectedDeliveryOption.price)}</p>}<dl><div><dt>Valor sem IVA</dt><dd>{money.format(quote.subtotal)}</dd></div><div><dt>IVA</dt><dd>{money.format(quote.vat)}</dd></div>{quote.discountValue > 0 && <div className={s.discount}><dt>{quote.discountPercent ? `Desconto de ${quote.discountPercent}% aplicado` : 'Descontos por artigo aplicados'}</dt><dd>−{money.format(quote.discountValue)}</dd></div>}</dl>{(proposal.deliveryIncluded || proposal.assemblyIncluded) && <ul className={s.included}>{proposal.deliveryIncluded && <li><IoCheckmarkCircleOutline /> Entrega incluída</li>}{proposal.assemblyIncluded && <li><IoCheckmarkCircleOutline /> Montagem incluída</li>}</ul>}{!cancelled && !proposal.accepted && quote.canAccept && <button type="button" disabled={busy} className={s.primary} onClick={() => openMode('accept')}>Adjudicar orçamento <IoArrowForwardOutline /></button>}{!cancelled && <button type="button" className={s.secondary} disabled={!!proposal.contact || busy} onClick={requestContact}>{proposal.contact ? 'Contacto solicitado' : 'Prefiro falar convosco'}<IoCallOutline /></button>}<p className={s.help}>Uma equipa disponível, do primeiro desenho à solução final.</p><a href="mailto:geral@vastoimperio.pt" className={s.mail}>geral@vastoimperio.pt</a></div><div className={s.assurance}><IoShieldCheckmarkOutline /><p>Esta proposta é privada.<br />Guarde a ligação do email para voltar a consultar.</p></div></aside>
      </div>
      {!proposal.accepted && quote.canAccept && !awardInView && <div className={s.mobileAward}><span>{selectedDeliveryOption ? 'Total com entrega' : 'Total com IVA'}<strong>{money.format(shownTotal)}</strong></span><button type="button" disabled={busy} className={s.primary} onClick={() => openMode('accept')}>Adjudicar orçamento<IoArrowForwardOutline /></button></div>}
    </>}
    <footer className={s.footer}><strong>Vasto Império Lda.</strong><span>Estamos disponíveis para qualquer esclarecimento.</span><a href="mailto:geral@vastoimperio.pt">geral@vastoimperio.pt</a><a href="tel:+351928348117">+351 928 348 117<small>Chamada para a rede móvel nacional</small></a></footer>
  </div>;
}
