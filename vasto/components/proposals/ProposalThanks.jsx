import { IoCallOutline, IoArrowDownOutline, IoDocumentAttachOutline } from 'react-icons/io5';
import { proposalCurrency as money } from '@/lib/proposal-terms.mjs';
import s from './ProposalThanks.module.css';
export default function ProposalThanks({ accepted, animate = false, emailStatus = 'pending' }) {
  return <section id="resposta-registada" tabIndex={-1} role="status" className={`${s.card} ${animate ? s.celebrate : ''}`}>
    <div className={s.particles} aria-hidden="true">{Array.from({ length: 24 }, (_, index) => <span key={index} style={{ '--i': index }} />)}</div>
    <div className={s.seal} aria-hidden="true"><svg viewBox="0 0 80 80" fill="none"><circle cx="40" cy="40" r="34" /><path d="M24 41L35 52L57 29" /></svg></div>
    <p className={s.eyebrow}>ENCOMENDA REGISTADA · OBRIGADO PELA CONFIANÇA</p>
    <h2>Obrigado por escolher<br />a Vasto Império<span>.</span></h2>
    <p className={s.message}>{accepted.proof ? 'Recebemos a sua adjudicação e o comprovativo da transferência.' : 'Recebemos a sua adjudicação.'} A nossa equipa vai {accepted.proof ? 'validar o comprovativo e ' : ''}entrar em contacto consigo para combinar os próximos passos.</p>
    <div className={s.receipt}><div><span>MODALIDADE ESCOLHIDA</span><strong>{accepted.paymentMethod === 'phased' ? 'Pagamento de 1/3 na adjudicação' : 'Pagamento da totalidade'}</strong></div><b>{money.format(accepted.dueNow)}</b>{accepted.proof && <p><IoDocumentAttachOutline /><span>{accepted.proof.name}</span><em>Recebido · por verificar</em></p>}</div>
    <div className={s.steps} aria-label="Próximos passos"><div><span>✓</span>Adjudicação recebida</div><div><span>2</span>Validação do comprovativo</div><div><span>3</span>Contacto e preparação</div></div>
    <p className={s.invoice}>{accepted.paymentMethod === 'phased' ? 'A fatura será enviada após a liquidação do último pagamento.' : 'Após validação da transferência, entraremos em contacto consigo e enviaremos a sua fatura.'} {emailStatus === 'sent' ? 'Enviámos para o email indicado a confirmação da encomenda e uma cópia do comprovativo.' : ['failed','unknown','sending'].includes(emailStatus) ? 'A encomenda está registada. Se não receber o email de confirmação, contacte a nossa equipa.' : 'Receberá no email indicado a confirmação da encomenda e uma cópia do comprovativo.'}</p>
    <p className={s.help}>Prefere falar connosco agora? Estamos disponíveis para ajudar.</p>
    <a className={s.call} href="tel:+351928348117"><IoCallOutline />Ligar à nossa equipa<span>+351 928 348 117</span></a>
    <small className={s.network}>Chamada para a rede móvel nacional</small>
    <a className={s.continue} href="#orcamento">Continuar a consultar a proposta <IoArrowDownOutline /></a>
  </section>;
}
